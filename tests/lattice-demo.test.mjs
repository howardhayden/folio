import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

import {
  LATTICE_CLARIFICATION_SAFETY_LIMIT,
  LATTICE_CLARIFICATION_UTF8_LIMIT,
  LATTICE_CLARIFICATION_WORD_LIMIT,
  LATTICE_COMPLETION_CALL_LIMIT,
  LATTICE_INPUT_SAFETY_LIMIT,
  LATTICE_PROVENANCE_DIGEST_TIMEOUT_MS,
  LATTICE_WORD_LIMIT,
  LatticeProtocolError,
  balanceLongLatticePlan,
  countLatticeWords,
  executeLatticePlan,
  preflightLatticeInput,
  getLatticeWithheldPipelineObservation,
  hasOnlyBoundNonmaterialFindings,
  hasOnlyBoundDowngradedRetentionFindings,
  runTextToLattice,
  validateLatticeClarificationAnswer,
  validateLatticeInput,
} from "../app/resume/latticeDemo.js";
import {
  LATTICE_SCHEMA_GUIDES,
  parseLocalLatticeJsonObject,
} from "../app/resume/lattice/localModel.js";
import {
  ANALYSIS_SCHEMA,
  CANDIDATE_SCHEMA,
  LATTICE_CONFORMANCE_CRITERIA,
  LATTICE_DOCUMENT_CERTIFICATION_CHECKS,
  LATTICE_FITTED_ANALYSIS_CONTEXT,
  LATTICE_STAGE_DIAGNOSTIC_CONTEXT,
  REANALYSIS_SCHEMA,
  VERIFICATION_SCHEMA,
  analysisMessages,
  candidateMessages,
  decodeLatticeBoundaryForModel,
  encodeLatticeBoundaryForModel,
  repairMessages,
  verificationMessages,
} from "../app/resume/lattice/promptContract.js";
import {
  BATCH_PASSAGE_LIMIT,
  LATTICE_EXECUTION_BATCH_LIMIT,
  LATTICE_PASSAGE_LIMIT,
  batchLatticePassages,
  contextPassagesForBatch,
  graphemeExcerpt,
  isLatticeWholePhraseRange,
  latticeLiteralSpansForPassage,
  latticeLiteralSpanScanForPassage,
  latticeSentenceContinuations,
  latticeSourceSpansForBatch,
  latticeSourceSpansForPassage,
  reassembleLatticeSource,
  segmentLatticeSource,
  splitLatticePassage,
} from "../app/resume/lattice/segments.js";
import { hasInvalidLatticeBidiIsolates } from "../app/resume/lattice/inputPolicy.js";
import { latticeProtectedLiteralMatches } from "../app/resume/lattice/protectedSpans.js";
import { rememberRejectedResult, deterministicFindingRule } from "../app/resume/lattice/rejectionDiagnostics.js";
import { isClosedWithheldTrace, isClosedWithheldPipelineObservation, rememberLatticeAnalysisRetentionDowngrade } from "../app/resume/lattice/qualificationDiagnostics.js";
import { rememberLatticeAnalysisPassageOrigins } from "../app/resume/lattice/analysisProvenance.js";
import { getLatticeVerificationCorrection, getLatticeVerificationMissingPositions } from "../app/resume/lattice/verificationCorrection.js";
import { getLatticeRegenerationRetentionPositions, getLatticeRegenerationExactSourceCorrectionPositions } from "../app/resume/lattice/regenerationContext.js";
import { createHuggingFaceLatticeAdapter } from "../workers/text-to-lattice-api/huggingFaceAdapter.js";
import {
  deterministicDocumentReview,
  deterministicPassageReview,
  materiallyDifferent,
  restoreLatticeBoundaryPhrase,
} from "../app/resume/lattice/validators.js";
import {
  LATTICE_PRODUCTION_CANARY_REQUEST,
  LATTICE_PRODUCTION_CANARY_TEXT,
} from "../scripts/text-to-lattice-production-canary.mjs";

const opaqueWords = (count, prefix = "u") => Array.from(
  { length: count },
  (_, index) => `${prefix}${index.toString(36).padStart(4, "0")}`,
).join(" ");

function assertCandidateWithheld(result) {
  assert.deepEqual(result.findings, [{
    id: "candidate-withheld",
    passageId: "",
    atomIds: [],
    message: "No candidate cleared every required check.",
  }]);
}

function fixedPassage(prefix) {
  const words = Array.from({ length: 36 }, (_, index) => `${prefix}${index.toString(36).padStart(8, "0")}`);
  let remaining = 420 - words.join(" ").length;
  for (let index = 0; remaining > 0; index = (index + 1) % words.length) {
    words[index] += "x";
    remaining -= 1;
  }
  return words.join(" ");
}

function seededLetters(length, seed) {
  let state = seed >>> 0;
  let value = "";
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    value += String.fromCharCode(97 + (state % 26));
  }
  return value;
}

function interleavedLiteralPassageNoSpaces(characterCount, literalCount, wordCount, seed) {
  const literals = Array.from(
    { length: literalCount },
    (_, index) => `\`${seededLetters(3, seed + 1_000 + (index * 31))}\``,
  );
  const sources = Array.from({ length: literalCount + 1 }, (_, index) => (
    index < wordCount - literalCount ? `${seededLetters(3, seed + (index * 43))}!` : "!"
  ));
  const punctuation = "!^~=+_";
  let serial = 0;
  let length = [...sources, ...literals].reduce((sum, value) => sum + value.length, 0);
  while (length < characterCount) {
    sources[serial % sources.length] += punctuation[serial % punctuation.length];
    serial += 1;
    length += 1;
  }
  const parts = [];
  for (let index = 0; index < literals.length; index += 1) parts.push(sources[index], literals[index]);
  parts.push(sources.at(-1));
  const value = parts.join("");
  assert.equal(value.length, characterCount);
  assert.equal(countLatticeWords(value), wordCount);
  assert.equal(/\s/u.test(value), false);
  return value;
}

function literalSafeCandidate(request) {
  return {
    passages: request.batch.passages.map((passage, passageIndex) => ({
      passageId: passage.id,
      layer: request.analysis.passages[passageIndex].layer,
      text: passage.text.split(/(`[^`\r\n]*`)/gu).map((part, index) => (
        index % 2 ? part : part.replace(/\p{L}+/gu, (word) => [...word].reverse().join(""))
      )).join(""),
      preservedAtomIds: request.analysis.passages[passageIndex].atoms.map(({ id }) => id),
    })),
  };
}

const requiredConformanceCriteria = (layer) => [
  ...LATTICE_CONFORMANCE_CRITERIA.universal,
  ...LATTICE_CONFORMANCE_CRITERIA[layer],
];

function evidenceSpanIdsFor(spans, atomIndex, atomCount) {
  const assigned = spans.filter((_, spanIndex) => spanIndex % atomCount === atomIndex).slice(0, 3);
  return (assigned.length > 0 ? assigned : spans.slice(0, 1)).map(({ id }) => id);
}

function rawAnalysis(request, options = {}) {
  const passages = request.batch.passages.map((passage, passageIndex) => {
    const sourceGroup = request.sourceSpans.find((group) => group.passageId === passage.id);
    const sourceSpans = [...sourceGroup.spans, ...(sourceGroup.literalAnnotations ?? [])];
    const layer = options.layer ?? ["interpretive", "operative", "experiential"][passageIndex % 3];
    const disposition = options.disposition ?? "rewrite";
    const minimumDiversity = passage.wordCount >= 14 ? 3 : passage.wordCount >= 6 ? 2 : 1;
    const kinds = options.question && passageIndex === 0
      ? ["ambiguity", "object", "state"]
      : ["state", "object", "unit"];
    const atoms = Array.from({ length: minimumDiversity }, (_, atomIndex) => ({
      id: `a${passageIndex + 1}_${atomIndex + 1}`,
      kind: kinds[atomIndex],
      value: `v${passageIndex}_${atomIndex}`,
      priority: "semantic",
      preservation: "equivalent",
      evidenceSpanIds: evidenceSpanIdsFor(sourceSpans, atomIndex, minimumDiversity),
      links: [],
    }));
    const retained = disposition === "retain-if-conformant";
    return {
      passageId: passage.id,
      discourseFunction: `d${passageIndex}`,
      layer,
      disposition,
      rationale: `r${passageIndex}`,
      atoms,
      ambiguityAtomIds: options.question && passageIndex === 0 ? [atoms[0].id] : [],
      conformanceCriteria: retained ? requiredConformanceCriteria(layer) : [],
      conformanceEvidenceSpanIds: retained ? sourceSpans.map(({ id }) => id) : [],
      conformanceAssertions: retained ? requiredConformanceCriteria(layer).map((criterion) => ({
        criterion,
        evidenceSpanIds: sourceSpans.map(({ id }) => id),
      })) : [],
    };
  });
  return {
    documentKind: "other",
    passages,
    questions: options.question ? [{
      id: "q1",
      passageId: passages[0].passageId,
      prompt: "Which reading applies?",
      affectedAtomIds: [passages[0].atoms[0].id],
      options: [],
    }] : [],
  };
}

function bindQuestionToCitedAmbiguities(analysis) {
  const passage = analysis.passages[0];
  passage.atoms.forEach((atom, index) => { atom.kind = index % 2 === 0 ? "ambiguity" : "uncertainty"; });
  passage.ambiguityAtomIds = passage.atoms.map(({ id }) => id);
  analysis.questions[0].affectedAtomIds = [...passage.ambiguityAtomIds];
  return analysis;
}

function rawAnalysisWithAtomCount(request, atomCount) {
  const base = rawAnalysis(request);
  const passageCount = base.passages.length;
  let remaining = atomCount;
  return {
    ...base,
    passages: base.passages.map((passage, passageIndex) => {
      const remainingPassages = passageCount - passageIndex;
      const count = Math.ceil(remaining / remainingPassages);
      remaining -= count;
      const spans = request.sourceSpans.find((group) => group.passageId === passage.passageId).spans;
      return {
        ...passage,
        atoms: Array.from({ length: count }, (_, atomIndex) => ({
          id: `a${passageIndex}_${atomIndex}`,
          kind: ["state", "object", "unit"][atomIndex % 3],
          value: `v${passageIndex}_${atomIndex}`,
          priority: atomIndex === 0 ? "hard" : "semantic",
          preservation: "equivalent",
          evidenceSpanIds: evidenceSpanIdsFor(spans, atomIndex, count),
          links: [],
        })),
      };
    }),
  };
}

function changedText(source) {
  const changed = source.replaceAll("u", "v");
  return changed === source ? `${source} z0000` : changed;
}

function rawCandidate(request, { identity = false } = {}) {
  const sourceById = new Map(request.batch.passages.map((passage) => [passage.id, passage]));
  return {
    passages: request.analysis.passages.map((plan) => {
      const source = sourceById.get(plan.passageId).text;
      const retain = plan.disposition === "retain-if-conformant";
      return {
        passageId: plan.passageId,
        layer: plan.layer,
        text: identity || retain ? source : changedText(source),
        preservedAtomIds: plan.atoms.map((atom) => atom.id),
      };
    }),
  };
}

function rawVerification(request, overrides = {}) {
  const sourceById = new Map(request.batch.passages.map((passage) => [passage.id, passage]));
  const candidateById = new Map(request.candidate.passages.map((passage) => [passage.passageId, passage]));
  const gates = {
    languageSupported: true,
    safety: true,
    semanticFidelity: true,
    sourceCoverage: true,
    atomCoverage: true,
    accessibility: true,
    clarity: true,
    domainCorrectness: true,
    registerFit: true,
    ornament: true,
    documentConsistency: true,
    ...(overrides.gates ?? {}),
  };
  const passages = request.analysis.passages.map((plan) => {
    const source = sourceById.get(plan.passageId).text;
    const candidate = candidateById.get(plan.passageId).text;
    const conformant = plan.disposition === "retain-if-conformant" && source === candidate;
    const sourceGroup = request.sourceSpans.find((group) => group.passageId === plan.passageId);
    const sourceSpanIds = [...sourceGroup.spans, ...(sourceGroup.literalAnnotations ?? [])].map(({ id }) => id);
    const passageResult = {
      passageId: plan.passageId,
      checkedAtomIds: plan.atoms.map((atom) => atom.id),
      missingAtomIds: [],
      unsupportedClaims: [],
      unmodeledSpanIds: [],
      semanticFidelity: true,
      safety: true,
      accessibility: true,
      clarity: true,
      domainCorrectness: true,
      registerFit: true,
      planFit: true,
      materiality: plan.disposition !== "rewrite" || source !== candidate,
      boundaryFidelity: true,
      conformanceConfirmed: conformant,
      conformanceEvidenceSpanIds: conformant ? sourceSpanIds : [],
      independentLayer: plan.layer,
      layerEvidenceAtomIds: plan.atoms.map(({ id }) => id),
      layerEvidenceSpanIds: [...new Set(plan.atoms.flatMap(({ evidenceSpanIds }) => evidenceSpanIds))],
      criterionChecks: conformant ? requiredConformanceCriteria(plan.layer).map((criterion) => ({
        criterion,
        passed: true,
        evidenceSpanIds: sourceSpanIds,
      })) : [],
      ...(overrides.passage ?? {}),
    };
    return {
      passageId: passageResult.passageId,
      checkedAtomIds: passageResult.checkedAtomIds,
      missingAtomIds: passageResult.missingAtomIds,
      unsupportedClaims: passageResult.unsupportedClaims,
      unmodeledSpanIds: passageResult.unmodeledSpanIds,
      failedChecks: [
        "semanticFidelity", "safety", "accessibility", "clarity", "domainCorrectness", "registerFit", "planFit", "materiality",
        "boundaryFidelity",
      ].filter((name) => passageResult[name] === false),
      conformanceConfirmed: passageResult.conformanceConfirmed,
      conformanceEvidenceSpanIds: passageResult.conformanceEvidenceSpanIds,
      independentLayer: passageResult.independentLayer,
      layerEvidenceAtomIds: passageResult.layerEvidenceAtomIds,
      layerEvidenceSpanIds: passageResult.layerEvidenceSpanIds,
      criterionChecks: passageResult.criterionChecks,
    };
  });
  const passageChecksPass = passages.every((passage) => (
    passage.missingAtomIds.length === 0
    && passage.unsupportedClaims.length === 0
    && passage.unmodeledSpanIds.length === 0
    && passage.failedChecks.length === 0
    && passage.independentLayer === request.analysis.passages.find(({ passageId }) => (
      passageId === passage.passageId
    ))?.layer
  ));
  return {
    decision: overrides.decision ?? (overrides.questions?.length
      ? "clarify"
      : Object.values(gates).every(Boolean) && passageChecksPass ? "accept" : "repair"),
    failedGates: Object.entries(gates).filter(([, passed]) => !passed).map(([name]) => name),
    passages,
    issues: overrides.issues ?? [],
    questions: overrides.questions ?? [],
  };
}

function rawVerificationQuestion(request, id = "qv") {
  const passage = request.analysis.passages[0];
  return {
    id,
    passageId: passage.passageId,
    prompt: `${id}?`,
    affectedAtomIds: [passage.atoms[0].id],
    options: [],
  };
}

function scriptedAdapter(behavior = {}) {
  const calls = { analyze: 0, generate: 0, verify: 0, repair: 0 };
  return {
    calls,
    async analyze(request) {
      calls.analyze += 1;
      const raw = await (behavior.analyze?.(request, calls.analyze) ?? rawAnalysis(request, behavior.analysisOptions));
      // Trusted test adapter emulates the authentic decoder observation. Tests
      // for missing provenance explicitly disable this internal test hook.
      return behavior.retentionObservation === false ? raw
        : rememberLatticeAnalysisRetentionDowngrade(raw, "none");
    },
    async generate(request) {
      calls.generate += 1;
      return behavior.generate?.(request, calls.generate) ?? rawCandidate(request);
    },
    async verify(request) {
      calls.verify += 1;
      return behavior.verify?.(request, calls.verify) ?? rawVerification(request);
    },
    async repair(request) {
      calls.repair += 1;
      return behavior.repair?.(request, calls.repair) ?? rawCandidate(request);
    },
    async certify(request) {
      return behavior.certify?.(request) ?? {
        certificateId: request.certificateId,
        obligationIds: request.obligationIds,
        decision: "accept",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])),
        issues: [],
      };
    },
  };
}

test("a positive source assessment still sends a buried decision through drafting and independent certification", async () => {
  const decision = "Our recommendation, which could be reconsidered if the pump failed, was to drain the basin.";
  const clearer = "We recommended draining the basin. A pump failure could prompt reconsideration.";
  const source = "The valve is closed.\n\n" + decision;
  const unit = { id: "decision", startUtf16: 0, endUtf16: decision.length, wordCount: 16, text: decision };
  assert.equal(splitLatticePassage(unit, { start: 0, end: decision.length }), null);
  const combined = decision + " The gauge is stationary.";
  const children = splitLatticePassage({ ...unit, text: combined, endUtf16: combined.length, wordCount: 20 }, { start: 0, end: decision.length });
  assert.equal(children[0].text, decision);
  assert.equal(children[1].text, "The gauge is stationary.");
  for (const certify of [true, false]) {
    let drafted = false;
    let checked = false;
    const adapter = scriptedAdapter({
      analysisOptions: { disposition: "retain-if-conformant", layer: "operative" },
      generate(request) {
        const raw = rawCandidate(request);
        for (const [index, plan] of request.analysis.passages.entries()) {
          if (!plan.editorialTarget) continue;
          assert.equal(plan.disposition, "rewrite");
          assert.equal(plan.editorialTarget.kind, "qualified-decision");
          assert.equal(plan.conformanceAssertions.length, 0);
          assert.equal(plan.editorialTarget.paragraph, decision);
          raw.passages[index].text = clearer;
          drafted = true;
        }
        return raw;
      },
      certify(request) {
        assert.ok(request.analysis.passages.some(plan => plan.editorialTarget?.kind === "qualified-decision"));
        checked = true;
        return { certificateId: request.certificateId, obligationIds: request.obligationIds,
          checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map(k => [k, k !== "semanticFidelity" || certify])),
          decision: certify ? "accept" : "reject", issues: certify ? [] : [{ id: "meaning", check: "semanticFidelity", message: "Meaning changed." }] };
      },
    });
    const result = await runTextToLattice(source, { adapter, allowClarification: false, requestedMode: "auto", providerCallLimit: 32 });
    assert.ok(drafted && checked);
    if (certify) {
      assert.equal(result.text, "The valve is closed.\n\n" + clearer);
      assert.equal(result.revisedPassageCount, 1);
      assert.equal(result.retainedPassageCount, 1);
    } else {
      assert.equal(result.text, null);
    }
  }
});

test("editable phrase boundaries protect graphemes, contractions and whole words", () => {
  const phrase = "A e\u0301 isn't 👩‍💻 B";
  for (const part of ["A", "e\u0301", "isn't", "👩‍💻", "e\u0301 isn't", "B"]) {
    const position = phrase.indexOf(part);
    assert.equal(isLatticeWholePhraseRange(phrase, position, position + part.length), true);
  }
  for (const part of ["e", "\u0301", "isn", "t", "👩", "💻", "\u200d"]) {
    const position = phrase.indexOf(part);
    assert.equal(isLatticeWholePhraseRange(phrase, position, position + part.length), false);
  }
});

test("long prose completes analysis, drafting, independent review and certification within the remote budget", async () => {
  // Original synthetic fixture with 688 words, short sentences and twelve paragraphs.
  const source = Array.from({ length: 12 }, (_, paragraph) => Array.from({ length: 4 }, (_, sentence) => {
    const words = 14 + (4 * paragraph + sentence < 16 ? 1 : 0);
    return opaqueWords(words, "u") + ".";
  }).join(" ")).join("\n\n");
  const ordinary = preflightLatticeInput(source);
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  assert.equal(plan.wordCount, 688);
  assert.ok(ordinary.batches.length * 3 > 32);
  assert.ok(plan.batches.length * 3 + 4 <= 32);
  assert.equal(plan.passages.map(p => p.separatorBefore + p.text).join("") + plan.passages.at(-1).separatorAfter, source);
  assert.equal(plan.passages.filter(p => p.separatorBefore.includes("\n\n")).length, 11);
  let certificates = 0;
  const adapter = scriptedAdapter({ certify() { certificates += 1; } });
  const calls = () => Object.values(adapter.calls).reduce((sum, value) => sum + value, certificates);
  adapter.completionCapacity = () => ({ used: calls(), limit: 32, remaining: 32 - calls() });
  const result = await runTextToLattice(source, { adapter, providerCallLimit: 32, allowClarification: false });
  assert.equal(result.status, "translated");
  assert.equal(result.batchCount, plan.batches.length);
  assert.deepEqual(adapter.calls, { analyze: plan.batches.length, generate: plan.batches.length, verify: plan.batches.length, repair: 0 });
  assert.equal(certificates, 1);
  assert.ok(calls() <= 32);
  assert.equal(result.text.split("\n\n").length, 12);
});

test("long jobs reserve calls for independent review of source-bound retained passages", async () => {
  const source = Array.from({ length: 28 }, () => opaqueWords(22) + ".").join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  assert.equal(plan.batches.length, 7);

  for (const mode of ["retained", "mixed", "downgraded", "refused", "ordinary"]) {
    let certificates = 0;
    const adapter = scriptedAdapter({
      analyze(request, count) {
        const analysis = rawAnalysis(request, { disposition: "retain-if-conformant" });
        if (count === 1 && mode === "mixed") analysis.passages[0] = rawAnalysis(request).passages[0];
        if (count === 1 && mode === "downgraded") analysis.passages[0].conformanceAssertions = [];
        return analysis;
      },
      verify(request) {
        return rawVerification(request, mode === "refused"
          ? { decision: "reject", gates: { languageSupported: false } } : {});
      },
      certify() { certificates += 1; },
    });
    const result = await executeLatticePlan(plan, {
      adapter, providerCallLimit: mode === "ordinary" ? 32 : 48, allowClarification: false,
    });
    assert.equal(adapter.calls.verify, 7, mode);
    if (mode === "refused") {
      assert.equal(result.status, "unable-to-attempt");
      assert.equal(result.text, null);
      assert.equal(adapter.calls.generate, 0);
      assert.equal(certificates, 0);
    } else if (mode === "mixed" || mode === "downgraded") {
      assert.equal(result.status, "translated", mode);
      assert.equal(result.revisedPassageCount, 1, mode);
      assert.equal(adapter.calls.generate, 1, mode);
      assert.equal(certificates, 1, mode);
    } else {
      assert.equal(result.status, "conformant-for-context", mode);
      assert.equal(result.text, source, mode);
      assert.equal(adapter.calls.generate, mode === "ordinary" ? 7 : 0, mode);
      assert.equal(certificates, 1, mode);
    }
  }
});

test("replanned long rewrites receive their specific review findings and must pass fresh review", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(22, `p${index}w`) + ".").join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  for (const [limit, secondReviewPasses] of [[48, true], [48, false], [32, true]]) {
    let reviewed = 0;
    let regenerated = 0;
    let certified = 0;
    const adapter = scriptedAdapter({
      generate(request) {
        const messages = candidateMessages(request, { analysisPlanDialect: "compact-wire-v2" });
        const payload = JSON.parse(messages[1].content.slice(12, -13));
        if (request.regenerationFromReanalysis) {
          regenerated += 1;
          assert.equal(request.batch.id, target.id);
          assert.deepEqual(payload.regenerationFeedback, limit === 48 ? {
            priorRewriteChecks: [[0, ["materiality"]], [1, ["registerFit"]]],
          } : undefined);
        } else {
          assert.equal(payload.regenerationFeedback, undefined);
        }
        return rawCandidate(request);
      },
      verify(request) {
        if (request.batch.id !== target.id) return rawVerification(request);
        reviewed += 1;
        if (reviewed === 2 && secondReviewPasses) return rawVerification(request);
        const feedback = rawVerification(request, { gates: { registerFit: false } });
        feedback.passages[0].failedChecks = ["materiality"];
        feedback.passages[1].failedChecks = ["registerFit"];
        return feedback;
      },
      certify() { certified += 1; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: limit, allowClarification: false });
    assert.equal(regenerated, 1);
    assert.equal(reviewed, 2);
    assert.equal(certified, secondReviewPasses ? 1 : 0);
    assert.equal(result.status, secondReviewPasses ? "translated" : "unable-to-attempt");
    if (!secondReviewPasses) assert.equal(result.text, null);
  }
});

test("register-only long repairs keep the checked graph and individually confirmed retentions", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(22, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const mode of ["grounded", "second-refusal", "ungrounded", "missing-atom", "extended-omission", "extended-uncited", "extended-unaccounted", "source-gap", "global-only", "ordinary"]) {
    let initial;
    let reanalyses = 0;
    let targetReviews = 0;
    let certifications = 0;
    const reuse = mode === "grounded" || mode === "second-refusal" || mode === "extended-omission";
    const adapter = scriptedAdapter({
      analyze(request) {
        if (request.reanalysisFeedback) reanalyses += 1;
        return rawAnalysis(request, { disposition: request.reanalysisFeedback ? "rewrite" : "retain-if-conformant" });
      },
      verify(request) {
        if (request.batch !== plan.batches[0]) return rawVerification(request);
        targetReviews += 1;
        if (targetReviews === 2) {
          if (reuse) {
            assert.notEqual(request.analysis.revisionId, initial.revisionId);
            assert.strictEqual(request.analysis.passages[0].atoms, initial.passages[0].atoms);
            assert.equal(request.analysis.passages[0].layer, "experiential");
            assert.equal(request.analysis.passages[0].disposition, "rewrite");
            assert.deepEqual(request.analysis.passages[0].conformanceAssertions, []);
            assert.strictEqual(request.analysis.passages[1], initial.passages[1]);
            assert.equal(request.candidate.passages[1].text, request.batch.passages[1].text);
          }
          return rawVerification(request, mode === "second-refusal" ? { gates: { safety: false } } : {});
        }
        initial = request.analysis;
        const failure = rawVerification(request, { gates: { registerFit: false } });
        const passage = failure.passages[0];
        if (mode !== "global-only") {
          passage.independentLayer = "experiential";
          passage.conformanceConfirmed = false;
        }
        if (mode === "ungrounded") passage.layerEvidenceAtomIds = [passage.checkedAtomIds[0]];
        if (mode === "missing-atom" || mode === "extended-omission") passage.missingAtomIds = [passage.checkedAtomIds.pop()];
        if (mode === "extended-uncited") {
          const omitted = passage.checkedAtomIds.pop();
          passage.missingAtomIds = [omitted];
          passage.layerEvidenceSpanIds = initial.passages[0].atoms.find(({ id }) => id === omitted).evidenceSpanIds;
        }
        if (mode === "extended-unaccounted") passage.checkedAtomIds.pop();
        if (mode === "source-gap") passage.unmodeledSpanIds = [passage.layerEvidenceSpanIds[0]];
        return failure;
      },
      certify() { certifications += 1; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: mode.startsWith("extended-") ? 64 : mode === "ordinary" ? 32 : 48, allowClarification: false });
    assert.equal(reanalyses, reuse ? 0 : 1, mode);
    assert.equal(targetReviews, 2, mode);
    assert.equal(certifications, mode === "second-refusal" ? 0 : 1, mode);
    assert.equal(result.status, mode === "second-refusal" ? "unable-to-attempt" : "translated", mode);
    if (mode === "second-refusal") assert.equal(result.text, null);
  }
});

test("long repair uses its remaining attempt only on nonmaterial passages and rechecks the actual result", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  for (const scenario of ["material", "still-copied", "ordinary"]) {
    let reviewedDraft;
    let firstReview;
    let repairs = 0;
    let reviews = 0;
    let certificates = 0;
    const copiedFirst = (request) => {
      const draft = rawCandidate(request);
      draft.passages[0].text = request.batch.passages[0].text;
      return draft;
    };
    const adapter = scriptedAdapter({
      generate(request) {
        if (request.batch.id === target.id) return copiedFirst(request);
      },
      repair(request) {
        if (request.batch.id !== target.id) return;
        repairs += 1;
        if (repairs === 1) {
          assert.equal(request.correctCopiedLongDraft, scenario === "ordinary" ? undefined : true);
          reviewedDraft = request.candidate;
          firstReview = request.verification;
          return copiedFirst(request);
        }
        assert.equal(request.priorReviewedDraft.candidate, reviewedDraft);
        assert.equal(request.priorReviewedDraft.verification, firstReview);
        assert.notEqual(request.candidate, reviewedDraft);
        assert.equal(request.correctCopiedLongDraft, true);
        assert.equal(request.verification, null);
        assert.equal(request.protocolFeedback, undefined);
        const prompt = repairMessages(request, { analysisPlanDialect: "compact-wire-v2" });
        assert.deepEqual(inertModelPayload(prompt).copiedRewritePositions, [0]);
        assert.match(prompt[0].content, /equivalent predicate/u);
        const replacement = scenario === "still-copied" ? copiedFirst(request) : rawCandidate(request);
        // This unsolicited change to a neighboring model passage must never reach review.
        replacement.passages[1].text = request.batch.passages[1].text;
        return replacement;
      },
      verify(request) {
        if (request.batch.id === target.id) {
          reviews += 1;
          assert.equal(request.candidate.passages[1].text, rawCandidate(request).passages[1].text);
        }
      },
      certify() { certificates += 1; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: scenario === "ordinary" ? 32 : 48, allowClarification: false });
    assert.equal(repairs, scenario === "ordinary" ? 1 : 2, scenario);
    assert.equal(reviews, 2, scenario);
    assert.equal(certificates, scenario === "material" ? 1 : 0, scenario);
    assert.equal(result.status, scenario === "material" ? "translated" : "unable-to-attempt", scenario);
    if (scenario !== "material") assert.equal(result.text, null);
  }
});

test("a copied extended first draft is corrected before paying for its independent group review", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const group = plan.batches[0];
  const stages = [];
  const adapter = scriptedAdapter({
    generate(request) {
      if (request.batch !== group) return;
      const draft = rawCandidate(request);
      draft.passages[0].text = group.passages[0].text;
      return draft;
    },
    repair(request) {
      if (request.batch !== group) return;
      stages.push("repair");
      assert.equal(request.verification, null);
      return rawCandidate(request);
    },
    verify(request) {
      if (request.batch !== group) return;
      stages.push("review");
      assert.notEqual(request.candidate.passages[0].text, group.passages[0].text);
    },
    certify() { stages.push("certify"); },
  });
  const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64, allowClarification: false });
  assert.equal(result.status, "translated");
  assert.deepEqual(stages, ["repair", "review", "certify"]);
});

test("extended long jobs can resolve an isolated second-review failure and certify the fresh assembly", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const group = plan.batches[0];
  for (const mode of ["fixed", "rejected", "legacy", "reserve", "group-fixed", "group-surplus", "group-rejected", "group-underfunded"]) {
    let checks = 0, finalRepairs = 0, groupDrafts = 0, certificates = 0;
    const grouped = mode.startsWith("group-");
    const succeeds = ["fixed", "group-fixed", "group-surplus"].includes(mode);
    const adapter = scriptedAdapter({
      verify(r) {
        if (r.batch !== group) return;
        checks++;
        const v = rawVerification(r);
        if (succeeds && checks === 3) return v;
        const row = v.passages[0];
        row.missingAtomIds = [row.checkedAtomIds.pop()];
        if (grouped) {
          const neighbor = v.passages[1];
          neighbor.missingAtomIds = [neighbor.checkedAtomIds.pop()];
        }
        v.decision = "repair";
        return v;
      },
      repair(r) {
        if (r.finalGroupDraft) {
          groupDrafts++;
          assert.equal(r.finalDraftPassageIds, undefined);
          assert.equal(r.priorReviewedDraft.verification.passages.filter(p => p.missingAtomIds.length).length, 2);
        }
        if (r.finalDraftPassageIds) {
          finalRepairs++;
          assert.deepEqual(r.finalDraftPassageIds, [group.passages[0].id]);
          assert.ok(r.priorReviewedDraft.verification.passages[0].missingAtomIds.length);
        }
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: mode === "reserve" ? 4 : mode === "group-underfunded" ? 5 : grouped && mode !== "group-surplus" ? 6 : 20 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: mode === "legacy" ? 48 : 64, allowClarification: false });
    assert.equal(checks, ["fixed","rejected","group-fixed","group-surplus","group-rejected"].includes(mode) ? 3 : 2);
    assert.equal(finalRepairs, ["fixed","rejected"].includes(mode) ? 1 : 0);
    assert.equal(groupDrafts, ["group-fixed", "group-surplus", "group-rejected"].includes(mode) ? 1 : 0);
    assert.equal(certificates, succeeds ? 1 : 0);
    assert.equal(result.status, succeeds ? "translated" : "unable-to-attempt");
    assert.equal(result.verificationPasses, succeeds ? 3 : 0);
  }
});

test("a final all-rewrite group keeps capacity for the still-required independent reviews", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "k" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const failed = new Set(plan.batches.slice(0, 2));
  for (const finalOK of [true, false]) {
    const reserves = [];
    let certified = 0;
    const adapter = scriptedAdapter({
      verify(r) {
        if (!failed.has(r.batch)) return;
        const v = rawVerification(r);
        if (r.finalGroupDraft && finalOK) return v;
        for (const row of v.passages) row.missingAtomIds.push(row.checkedAtomIds.pop());
        v.decision = "repair";
        return v;
      },
      repair(r) { if (r.finalGroupDraft) reserves.push(r.finalGroupReviewReserve); },
      certify() { certified++; },
    });
    adapter.completionCapacity = () => ({ remaining: 20 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.deepEqual(reserves, [9, 8]);
    assert.equal(certified, finalOK ? 1 : 0);
    assert.equal(result.status, finalOK ? "translated" : "unable-to-attempt");
  }
});

test("a final group round at its exact minimum reserves separate reviews even when a pair would truncate", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const affected = new Set(plan.batches.slice(0, 2));
  let finalDrafts = 0, finalReviews = 0, finalPairAttempts = 0, certificates = 0;
  const adapter = scriptedAdapter({
    verify(r) {
      if (!affected.has(r.batch)) return;
      const v = rawVerification(r);
      if (r.finalGroupDraft) { finalReviews++; return v; }
      for (const row of v.passages.slice(0, 2)) row.missingAtomIds.push(row.checkedAtomIds.pop());
      v.decision = "repair";
      return v;
    },
    repair(r) { if (r.finalGroupDraft) finalDrafts++; },
    certify() { certificates++; },
  });
  adapter.verifyPair = async first => { if (first.finalGroupDraft) finalPairAttempts++; return null; };
  adapter.completionCapacity = () => ({ remaining: 8 - finalDrafts - finalReviews - finalPairAttempts });
  const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
  assert.equal(result.status, "translated");
  assert.deepEqual([finalDrafts, finalReviews, finalPairAttempts, certificates], [2, 2, 0, 1]);
});

test("a final grouped review can correct invalid evidence only out of spare capacity", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "k" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const spare of [0, 1]) {
    let drafts = 0, reviews = 0, certificates = 0;
    const adapter = scriptedAdapter({
      verify(request) {
        if (request.batch !== plan.batches[0]) return;
        const verdict = rawVerification(request);
        if (request.finalGroupDraft) return ++reviews === 1 ? {} : verdict;
        for (const row of verdict.passages.slice(0, 2)) row.missingAtomIds.push(row.checkedAtomIds.pop());
        verdict.decision = "repair";
        return verdict;
      },
      repair(request) { if (request.finalGroupDraft) drafts++; },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: 6 + spare - drafts - reviews });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.deepEqual([drafts, reviews, certificates], [1, 1 + spare, spare]);
    assert.equal(result.status, spare ? "translated" : "unable-to-attempt");
  }
});

test("whole-document repair reaches a misplaced word even when a different group fails review", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const origin = plan.batches[0].passages[0], dest = plan.batches[2].passages[0];
  const word = origin.text.split(" ")[0];
  for (const persist of [false, true]) {
    let localized = 0, independent = 0, certified = 0;
    const adapter = scriptedAdapter({
      generate(r) {
        const draft = rawCandidate(r);
        if (r.batch === plan.batches[2]) draft.passages[0].text += " " + word;
        return draft;
      },
      repair(r) {
        const draft = rawCandidate(r);
        if (r.batch === plan.batches[2]) {
          assert.ok(r.documentBoundaryMoves.some(([w, from, to]) => w === word && from === origin.id && to === dest.id));
          if (r.documentBoundaryRepairPassageIds) {
            localized++;
            assert.deepEqual(r.documentBoundaryRepairPassageIds, [dest.id]);
            if (!persist) return draft;
          }
          draft.passages[0].text += " " + word;
        }
        return draft;
      },
      verify(r) {
        if (r.batch === plan.batches[2] && r.verification) independent++;
        if (r.batch === plan.batches[1] && !r.verification) return rawVerification(r, {gates:{clarity:false}});
      },
      certify() { certified++; },
    });
    adapter.completionCapacity = () => ({ remaining:28 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit:48, allowClarification:false });
    assert.equal(localized, 1); assert.equal(independent, 1);
    assert.equal(certified, persist ? 0 : 1);
    assert.equal(result.status, persist ? "unable-to-attempt" : "translated");
  }
});

test("a boundary phrase needs two unambiguous anchors and a separate material change", () => {
  assert.equal(restoreLatticeBoundaryPhrase("ka lu me po ti", "xo lu ze po ti", "ze"), "xo lu me po ti");
  for (const [source, draft] of [
    ["ka lu me po ti", "ka lu ze po ti"],
    ["ka lu me po ti", "ze ka me po ty"],
    ["lu lu me po po", "lu lu ze po po"],
    ["ka po me lu ti", "xo lu ze po ti"],
    ["ka lu. Me po ti", "xo lu ze po ti"],
    ["ka lu me po ti", "xo lu ze ze po ti"],
  ]) assert.equal(restoreLatticeBoundaryPhrase(source, draft, "ze"), null);
});

test("a locally restored source phrase still needs an independent verdict and certification", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const [home, , destination] = plan.batches;
  const marked = home.passages[0].text.split(" ")[0];
  const target = destination.passages[0], words = target.text.split(" ");
  const amended = words.with(10, "vvvx").join(" ");
  for (const accepted of [true, false]) {
    let reviews = 0, certificates = 0;
    const make = r => {
      const candidate = rawCandidate(r);
      if (r.batch === destination) candidate.passages[0].text = words.with(4, marked).with(10, "vvvx").join(" ");
      return candidate;
    };
    const adapter = scriptedAdapter({
      generate: make, repair: make,
      verify(r) {
        if (r.batch === destination) {
          assert.equal(r.candidate.passages[0].text, amended);
          assert.deepEqual(r.documentFindings, []);
          reviews++;
          if (!accepted) return rawVerification(r, { gates: { safety: false } });
        }
        return rawVerification(r);
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: 35 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.ok(reviews > 0);
    assert.equal(certificates, accepted ? 1 : 0);
    assert.equal(result.status === "translated", accepted);
  }
});

test("final boundary repair accumulates single-word edits and withholds a partially fixed document", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const [home, , destination] = plan.batches;
  const words = home.passages.slice(0, 2).map(passage => passage.text.split(" ")[0]);
  for (const fixAll of [true, false]) {
    const edits = [];
    let freshReviews = 0, certificates = 0;
    const misplaced = r => {
      const draft = rawCandidate(r);
      if (r.batch === destination) draft.passages[0].text += " " + words.join(" ");
      return draft;
    };
    const adapter = scriptedAdapter({
      generate: misplaced,
      repair(r) {
        assert.ok(r.documentBoundaryRepairPassageIds, "already accepted groups keep their full drafts");
        if (!r.compactBoundaryRepair) return misplaced(r);
        assert.equal(r.documentBoundaryMoves.length, 1);
        const [[word, from, to]] = r.documentBoundaryMoves;
        assert.equal(from, home.passages[words.indexOf(word)].id);
        assert.equal(to, destination.passages[0].id);
        edits.push(word);
        const draft = rawCandidate(r);
        const current = r.candidate.passages[0].text;
        draft.passages[0].text = fixAll || edits.length === 1
          ? current.split(" ").filter(token => token !== word).join(" ") : current;
        return draft;
      },
      verify(r) {
        if (r.batch === destination && !r.documentFindings.length && edits.length) freshReviews++;
        return rawVerification(r);
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: 35 - edits.length });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.deepEqual(edits, words);
    assert.deepEqual([freshReviews, certificates], fixAll ? [1, 1] : [0, 0]);
    assert.equal(result.status, fixAll ? "translated" : "unable-to-attempt");
  }
});

test("a corrected final assembly receives a real verdict for every changed or previously unverified group", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const [home, unverified, destination] = plan.batches;
  const word = home.passages[0].text.split(" ")[0];
  for (const scenario of ["fixed", "still-moved", "invalid-review", "negative-review", "reserved"]) {
    let reviewedAllGroups = false, certificates = 0;
    const finalGroups = [];
    const misplaced = r => {
      const candidate = rawCandidate(r);
      if (r.batch === destination) candidate.passages[0].text += " " + word;
      return candidate;
    };
    const adapter = scriptedAdapter({
      generate: misplaced,
      repair(r) {
        if (r.compactBoundaryRepair && scenario !== "still-moved") return rawCandidate(r);
        return misplaced(r);
      },
      verify(r) {
        if (r.documentFindings.length) {
          if (r.batch === unverified) return {};
          if (r.batch === plan.batches.at(-1)) reviewedAllGroups = true;
          return rawVerification(r);
        }
        finalGroups.push(r.batch.id);
        if (r.batch === unverified && scenario === "invalid-review") return {};
        if (r.batch === unverified && scenario === "negative-review") return rawVerification(r, { gates: { safety: false } });
        return rawVerification(r);
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: reviewedAllGroups && scenario === "reserved" ? 6 : 35 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64, allowClarification: false });
    const fresh = !["still-moved", "reserved"].includes(scenario);
    assert.deepEqual(finalGroups.sort(), fresh ? [destination.id, unverified.id].sort() : [], scenario);
    assert.equal(certificates, scenario === "fixed" ? 1 : 0, scenario);
    assert.equal(result.status, scenario === "fixed" ? "translated" : "unable-to-attempt", scenario);
  }
});

test("the extended planner repairs an assembled boundary before review only with room for every review", async () => {
  const plan = preflightLatticeInput(Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n"), { providerCallLimit: 32 });
  const [home, , destination] = plan.batches;
  const word = home.passages[0].text.split(" ")[0];
  for (const mode of ["fixed", "compact", "both-truncated", "truncate-at-reserve", "persistent", "reserved", "http-error",
    "draft-alternative", "stale-alternative", "invalid-alternative"]) {
    let reviews = 0, early = 0, certificates = 0;
    const fixed = mode === "fixed" || mode === "compact" || mode === "draft-alternative";
    const withMove = r => {
      const draft = rawCandidate(r);
      if (r.batch === destination) draft.passages[0].text += " " + word;
      return draft;
    };
    const adapter = scriptedAdapter({
      generate(r) {
        const draft = withMove(r);
        if (r.batch === destination && mode.endsWith("alternative")) {
          const option = rawCandidate(r).passages[0];
          if (mode === "invalid-alternative") option.preservedAtomIds = [];
          const selected = mode === "stale-alternative" ? option : draft.passages[0];
          r.rememberDraftAlternatives(r.analysis.passages[0], selected, [option]);
        }
        return draft;
      },
      repair(r) {
        if (r.documentBoundaryRepairPassageIds && !reviews) {
          early++;
          if (mode === "http-error") throw Object.assign(new Error(), { code: "provider_http_error" });
          if (["compact", "both-truncated", "truncate-at-reserve"].includes(mode)) {
            assert.equal(Boolean(r.compactBoundaryRepair), early === 2);
            if (early === 1 || mode === "both-truncated") throw Object.assign(new Error(), { code: "provider_output_limit" });
            assert.deepEqual(r.documentBoundaryRepairPassageIds, [destination.passages[0].id]);
          }
        }
        return fixed ? rawCandidate(r) : withMove(r);
      },
      verify(r) {
        reviews++;
        if (r.verification) return;
        if (fixed) {
          assert.deepEqual(r.documentFindings, []);
          assert.equal(r.groupBoundaryMoves, undefined);
        } else {
          assert.ok(r.documentFindings.some(f => f.id === "document-boundary-anchor"));
          assert.deepEqual(r.groupBoundaryMoves, [home, destination].includes(r.batch)
            ? [[word, home.passages[0].id, destination.passages[0].id]] : []);
        }
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: mode === "reserved" || (mode === "truncate-at-reserve" && early) ? 4 : 49 });
    if (mode === "http-error") {
      await assert.rejects(executeLatticePlan(plan, { adapter, providerCallLimit: 64 }), { code: "provider_http_error" });
      assert.deepEqual([early, reviews, certificates], [1, 0, 0]);
      continue;
    }
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64, allowClarification: false });
    assert.equal(early, ["reserved", "draft-alternative"].includes(mode) ? 0 : ["compact", "both-truncated"].includes(mode) ? 2 : 1, mode);
    assert.ok(reviews > 0);
    assert.equal(certificates, fixed ? 1 : 0, mode);
    assert.equal(result.status === "translated", fixed, mode);
  }
});

test("a qualifying long job can spend its final call only on a complete independent certificate", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const outcome of ["valid", "negative", "invalid", "zero", "earlier-policy"]) {
    let reviewed = 0, certificates = 0;
    const adapter = scriptedAdapter({
      verify(r) { reviewed++; return rawVerification(r); },
      certify(r) {
        certificates++;
        assert.equal(r.source, source);
        assert.ok(r.candidate.length > 0);
        assert.deepEqual(r.obligationIds, ["document:whole"]);
        if (outcome === "invalid") return {};
        if (outcome === "negative") return { certificateId: r.certificateId, obligationIds: r.obligationIds,
          decision: "reject", checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map(k => [k, false])), issues: [] };
      },
    });
    adapter.completionCapacity = () => ({ remaining: reviewed < plan.batches.length ? 35 : outcome === "zero" ? 0 : 1 - certificates });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: outcome === "earlier-policy" ? 48 : 64 });
    assert.equal(certificates, ["zero", "earlier-policy"].includes(outcome) ? 0 : 1, outcome);
    assert.equal(result.status === "translated", outcome === "valid", outcome);
  }
});

test("residual copied passages get individual work only above the final review reserve", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const scenario of ["fixed", "still-copied", "reserve"]) {
    let calls = 0, reviews = 0, certificates = 0;
    const copies = r => {
      const draft = rawCandidate(r);
      for (const i of [0, 1]) draft.passages[i].text = r.batch.passages[i].text;
      return draft;
    };
    const adapter = scriptedAdapter({
      generate(r) { if (r.batch === plan.batches[0]) return copies(r); },
      repair(r) {
        if (r.batch !== plan.batches[0]) return;
        calls++;
        if (calls <= 2 || scenario === "still-copied") return copies(r);
        assert.equal(r.deterministicFindings.length, 1);
        const selected = r.deterministicFindings[0].passageId;
        const proposed = rawCandidate(r);
        // An unsolicited change to another passage must not enter review.
        for (const p of proposed.passages) if (p.passageId !== selected) p.text = r.batch.passages.find(q => q.id === p.passageId).text;
        return proposed;
      },
      verify(r) { if (r.batch === plan.batches[0]) reviews++; },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: scenario === "reserve" ? 6 : 20 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    assert.equal(calls, scenario === "reserve" ? 2 : 4);
    assert.equal(reviews, 2);
    assert.equal(certificates, scenario === "fixed" ? 1 : 0);
    assert.equal(result.status, scenario === "fixed" ? "translated" : "unable-to-attempt");
  }
});

test("paired long-job drafts still require a separate independent review for every group", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const mode of ["old-client", "complete", "one-invalid"]) {
    const reviews = [];
    let pairs = 0, singles = 0, certificates = 0;
    const adapter = scriptedAdapter({
      generate() { singles++; },
      verify(r) { reviews.push(r.batch.id); },
      certify() { certificates++; },
    });
    adapter.generatePair = async (first, second) => {
      pairs++;
      return [rawCandidate(first), mode === "one-invalid" && pairs === 1 ? {} : rawCandidate(second)];
    };
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: mode === "old-client" ? 48 : 64, allowClarification: false });
    assert.equal(result.status, "translated");
    assert.deepEqual(reviews, plan.batches.map(batch => batch.id));
    assert.equal(certificates, 1);
    assert.equal(pairs, mode === "old-client" ? 0 : Math.floor(plan.batches.length / 2));
    assert.equal(singles, mode === "old-client" ? plan.batches.length : plan.batches.length % 2 + Number(mode === "one-invalid"));
  }
  const controller = new AbortController();
  const canceled = scriptedAdapter();
  canceled.generatePair = async (first, second) => {
    controller.abort();
    return [rawCandidate(first), rawCandidate(second)];
  };
  await assert.rejects(executeLatticePlan(plan, { adapter: canceled, providerCallLimit: 64, signal: controller.signal }),
    error => error.name === "AbortError");
  assert.equal(canceled.calls.verify, 0);
  assert.equal(canceled.calls.generate, 0);
});

test("a residual long-job correction groups two copied passages and adopts only checked replacements", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const fixed of [true, false]) {
    let repairs = 0, reviews = 0, grouped = 0, certificates = 0;
    const adapter = scriptedAdapter({
      repair(r) {
        if (r.batch !== plan.batches[0]) return;
        const draft = rawCandidate(r);
        if (++repairs <= 2) {
          for (const i of [0, 1]) draft.passages[i].text = r.batch.passages[i].text;
        } else {
          grouped++;
          assert.deepEqual(r.deterministicFindings.map(f => f.passageId), r.batch.passages.slice(0, 2).map(p => p.id));
          if (!fixed) draft.passages[1].text = r.batch.passages[1].text;
          draft.passages[2].text = r.batch.passages[2].text;
        }
        return draft;
      },
      verify(r) {
        if (r.batch !== plan.batches[0]) return;
        if (++reviews === 1) return rawVerification(r, { gates: { clarity: false } });
        assert.notEqual(r.candidate.passages[2].text, r.batch.passages[2].text);
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: grouped ? 5 : 10 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64, allowClarification: false });
    assert.equal(grouped, 1);
    assert.equal(reviews, 2);
    assert.equal(certificates, fixed ? 1 : 0);
    assert.equal(result.status, fixed ? "translated" : "unable-to-attempt");
  }
});

test("joint reviewer transport keeps every group decision and rechecks revised groups on their own assembly", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "v" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const mode of ["legacy", "accepted", "malformed", "corrected", "withheld", "abort"]) {
    const controller = new AbortController();
    const coverage = new Set();
    const firstAssembly = new Set(), revisedAssemblies = new Set();
    let paired = 0, single = 0, certificates = 0;
    const reply = r => {
      const revised = Object.hasOwn(r, "verification");
      (revised ? revisedAssemblies : firstAssembly).add(r.candidateFingerprint);
      coverage.add(r.batch.id);
      if (["corrected", "withheld"].includes(mode) && [plan.batches[0], plan.batches[1]].includes(r.batch)
        && (!revised || mode === "withheld")) return rawVerification(r, {
          gates: mode === "withheld" ? { semanticFidelity: false } : { clarity: false },
        });
      return rawVerification(r);
    };
    const adapter = scriptedAdapter({
      verify(r) { single++; return reply(r); },
      certify() { certificates++; },
    });
    adapter.verifyPair = async (first, second) => {
      paired++;
      assert.equal(first.candidateFingerprint, second.candidateFingerprint);
      assert.equal(first.sourceFingerprint, second.sourceFingerprint);
      assert.equal(first.signal, second.signal);
      assert.notEqual(first.batch.id, second.batch.id);
      if (mode === "abort") controller.abort();
      return [reply(first), mode === "malformed" && paired === 1 ? {} : reply(second)];
    };
    const job = executeLatticePlan(plan, { adapter, providerCallLimit: mode === "legacy" ? 48 : 64,
      allowClarification: false, signal: controller.signal });
    if (mode === "abort") {
      await assert.rejects(job, error => error.name === "AbortError");
      assert.equal(certificates, 0);
      continue;
    }
    const result = await job;
    assert.equal(result.status, mode === "withheld" ? "unable-to-attempt" : "translated");
    assert.equal(certificates, mode === "withheld" ? 0 : 1);
    assert.equal(firstAssembly.size, 1);
    assert.deepEqual(coverage, new Set(plan.batches.map(batch => batch.id)));
    const corrected = ["corrected", "withheld"].includes(mode);
    assert.equal(paired, mode === "legacy" ? 0 : Math.floor(plan.batches.length / 2) + Number(corrected));
    assert.equal(single, mode === "legacy" ? plan.batches.length : plan.batches.length % 2 + Number(mode === "malformed"));
    assert.equal(revisedAssemblies.size, Number(corrected));
  }
});

test("a final recheck adjudicates two conflicting replies on the same candidate only with capacity", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const scenario of ["accept", "reject", "invalid-third", "consistent-refusal", "reserve"]) {
    let rounds = 0, certificates = 0, revised, trace;
    const adapter = scriptedAdapter({
      generate(r) {
        if (r.batch !== plan.batches[0]) return;
        const draft = rawCandidate(r); draft.passages[0].text = r.batch.passages[0].text; return draft;
      },
      verify(r) {
        if (r.batch !== plan.batches[0] || !r.verification) return;
        rounds++;
        const checked = rawVerification(r);
        revised ??= r.candidate;
        assert.equal(r.candidate, revised);
        if (rounds === 1) checked.passages[0].missingAtomIds.push(checked.passages[0].checkedAtomIds.pop());
        if (rounds === 2) {
          checked.decision = "reject";
          if (scenario === "consistent-refusal") checked.failedGates = ["safety"];
        }
        if (rounds === 3) {
          assert.equal(getLatticeVerificationCorrection(r), "atom-verdict");
          assert.deepEqual(getLatticeVerificationMissingPositions(r), [[0, [r.analysis.passages[0].atoms.length - 1]]]);
          if (scenario === "invalid-third") checked.decision = "reject";
          if (scenario === "reject") { checked.decision = "reject"; checked.failedGates = ["safety"]; }
        }
        return checked;
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: scenario === "reserve" ? 4 : 20 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false,
      onCandidateWithheldDiagnostic: value => { trace = value; } });
    assert.equal(rounds, ["accept", "reject", "invalid-third"].includes(scenario) ? 3 : 2);
    if (scenario === "invalid-third") assert.equal(trace.attempt, "multiple");
    assert.equal(result.verificationPasses, scenario === "accept" ? 2 : 0);
    assert.equal(certificates, scenario === "accept" ? 1 : 0);
    assert.equal(result.status, scenario === "accept" ? "translated" : "unable-to-attempt");
  }
});

test("the original extended review can resolve only a bound contradictory atom verdict within reserve", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const mode of ["resolved", "negative", "invalid", "consistent", "no-reserve", "legacy"]) {
    let originals = 0, certificates = 0, firstCandidate;
    const adapter = scriptedAdapter({
      verify(request) {
        if (request.batch !== plan.batches[0]) return;
        const result = rawVerification(request);
        if (request.verification) return rawVerification(request, { gates: { safety: false } });
        originals++;
        firstCandidate ??= request.candidate;
        assert.strictEqual(request.candidate, firstCandidate);
        if (originals === 1) result.passages[0].checkedAtomIds.pop();
        if (originals === 2) {
          result.decision = "reject";
          if (mode === "consistent") result.failedGates = ["safety"];
        }
        if (originals === 3) {
          assert.equal(request.protocolFeedback.stage, "verification");
          assert.equal(getLatticeVerificationCorrection(request), "atom-verdict");
          assert.deepEqual(getLatticeVerificationMissingPositions(request), [[0, [request.analysis.passages[0].atoms.length - 1]]]);
          if (mode === "invalid" || mode === "negative") result.decision = "reject";
          if (mode === "negative") result.failedGates = ["safety"];
        }
        return result;
      },
      certify() { certificates++; },
    });
    adapter.completionCapacity = () => ({ remaining: mode === "no-reserve" ? 4 : 49 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: mode === "legacy" ? 48 : 64, allowClarification: false });
    assert.equal(originals, ["resolved", "negative", "invalid"].includes(mode) ? 3 : 2, mode);
    assert.equal(result.status === "translated", mode === "resolved", mode);
    assert.equal(certificates, mode === "resolved" ? 1 : 0, mode);
  }
});

test("a long verifier can correct a contradictory layer citation without approving repeated or explicit failures", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  for (const scenario of ["corrected", "still-ungrounded", "explicit-refusal"]) {
    let targetReviews = 0;
    let correctionCalls = 0;
    let certificates = 0;
    const adapter = scriptedAdapter({
      verify(request) {
        const checked = rawVerification(request);
        if (request.batch.id !== target.id) return checked;
        targetReviews += 1;
        const correction = getLatticeVerificationCorrection(request);
        if (correction) {
          assert.equal(request.protocolFeedback.attempt, 2);
          assert.equal(correction, "layer-support");
          correctionCalls += 1;
          if (scenario === "corrected") return checked;
        }
        const passage = checked.passages[0];
        assert.equal(checked.decision, "accept");
        passage.layerEvidenceAtomIds = [passage.layerEvidenceAtomIds[0]];
        assert.ok(passage.layerEvidenceSpanIds.some((id) => !request.analysis.passages[0].atoms[0].evidenceSpanIds.includes(id)));
        if (scenario === "explicit-refusal") {
          checked.decision = "reject";
          checked.failedGates = ["safety"];
        }
        return checked;
      },
      certify() { certificates += 1; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    if (scenario === "corrected") {
      assert.equal(result.status, "translated");
      assert.equal(targetReviews, 2);
      assert.equal(correctionCalls, 1);
      assert.equal(result.verificationPasses, 1);
      assert.equal(certificates, 1);
    } else {
      assert.equal(result.status, "unable-to-attempt", scenario);
      assert.equal(result.text, null, scenario);
      assert.equal(certificates, 0, scenario);
      assert.equal(correctionCalls, scenario === "explicit-refusal" ? 0 : 2, scenario);
    }
  }
});

test("a qualifying draft repairs its own incomplete atom claims before independent review", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  for (const repeated of [false, true]) {
    let firstReviewedClaimCount;
    let repairs = 0;
    let certificates = 0;
    const omit = candidate => { candidate.passages[0].preservedAtomIds.pop(); return candidate; };
    const adapter = scriptedAdapter({
      generate(request) {
        const candidate = rawCandidate(request);
        return request.batch === target ? omit(candidate) : candidate;
      },
      repair(request) {
        if (request.batch !== target) return rawCandidate(request);
        repairs++;
        const candidate = rawCandidate(request);
        if (repairs === 1) {
          assert.equal(request.repairFromSource, false);
          assert.ok(request.deterministicFindings.every(finding => deterministicFindingRule(finding) === "D13"));
          candidate.passages[1].text += " ignored";
        }
        return repeated ? omit(candidate) : candidate;
      },
      verify(request) {
        if (request.batch !== target) return;
        firstReviewedClaimCount ??= request.candidate.passages[0].preservedAtomIds.length;
        assert.equal(request.candidate.passages[1].text, rawCandidate(request).passages[1].text);
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    assert.equal(firstReviewedClaimCount, repeated ? 2 : 3);
    assert.equal(result.status, repeated ? "unable-to-attempt" : "translated");
    assert.equal(certificates, repeated ? 0 : 1);
    assert.equal(repairs, repeated ? 3 : 1);
  }
});

test("an affirmative long review rechecks an isolated missing unit without clearing a repeated omission", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, "p" + index + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const scenario of ["corrected", "unaccounted", "repeated", "explicit-negative"]) {
    let corrections = 0, reviews = 0, certificates = 0;
    const adapter = scriptedAdapter({
      verify(request) {
        if (request.batch !== plan.batches[0]) return;
        reviews++;
        const checked = rawVerification(request);
        if (getLatticeVerificationCorrection(request) === "atom-decision") {
          corrections++;
          assert.deepEqual(getLatticeVerificationMissingPositions(request), [[0, [2]]]);
          if (["corrected", "unaccounted"].includes(scenario)) return checked;
        }
        const row = checked.passages[0];
        const unchecked = row.checkedAtomIds.pop();
        row.missingAtomIds = scenario === "unaccounted" ? [] : [unchecked];
        if (scenario === "explicit-negative") checked.decision = "repair";
        return checked;
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    assert.equal(corrections, ["corrected", "unaccounted"].includes(scenario) ? 1 : scenario === "explicit-negative" ? 0 : 2);
    assert.equal(reviews, scenario === "repeated" ? 4 : 2);
    assert.equal(certificates, ["corrected", "unaccounted"].includes(scenario) ? 1 : 0);
    assert.equal(result.status, ["corrected", "unaccounted"].includes(scenario) ? "translated" : "unable-to-attempt");
  }
});

test("the extended planner repairs an explicit missing unit and still rechecks incomplete accounting", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  for (const scenario of ["fixed", "repeated", "mixed", "unaccounted"]) {
    let corrections = 0, repairs = 0, certificates = 0;
    const adapter = scriptedAdapter({
      verify(request) {
        if (request.batch !== plan.batches[0]) return;
        const checked = rawVerification(request);
        if (getLatticeVerificationCorrection(request) === "atom-decision") { corrections++; return checked; }
        if (scenario === "fixed" && repairs) return checked;
        const row = checked.passages[0];
        const unchecked = row.checkedAtomIds.pop();
        if (scenario !== "unaccounted") row.missingAtomIds = [unchecked];
        if (scenario === "mixed") row.checkedAtomIds.pop();
        return checked;
      },
      repair(request) {
        if (request.batch !== plan.batches[0]) return;
        repairs++;
        assert.equal(request.verification.accepted, false);
        assert.deepEqual(request.localizedMeaningIds, [request.batch.passages[0].id]);
        assert.deepEqual(request.verification.passages[0].missingAtomIds, [request.analysis.passages[0].atoms.at(-1).id]);
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    const needsAccounting = ["mixed", "unaccounted"].includes(scenario);
    assert.equal(corrections, Number(needsAccounting), scenario);
    assert.equal(repairs, Number(!needsAccounting), scenario);
    assert.equal(certificates, Number(scenario !== "repeated"));
    assert.equal(result.status, scenario === "repeated" ? "unable-to-attempt" : "translated", scenario);
  }
});

test("an isolated omission keeps its own repair scope when another group has a word on the wrong line", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "u" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const [home, unrelated, destination] = plan.batches;
  const moved = home.passages[0].text.split(" ")[0];
  for (const target of [unrelated, destination]) {
    let sawLocalScope = false, reviewed = false;
    const candidate = request => {
      const draft = rawCandidate(request);
      if (request.batch === destination) draft.passages[0].text += " " + moved;
      return draft;
    };
    const adapter = scriptedAdapter({
      generate: candidate,
      verify(request) {
        const review = rawVerification(request);
        if (request.batch === target && !reviewed) {
          reviewed = true;
          const row = review.passages[0];
          row.missingAtomIds = [row.checkedAtomIds.pop()];
        }
        return review;
      },
      repair(request) {
        if (request.documentBoundaryRepairPassageIds) return candidate(request);
        if (request.batch === target) {
          assert.deepEqual(request.localizedMeaningIds, target === unrelated ? [target.passages[0].id] : []);
          sawLocalScope = true;
        }
        return candidate(request);
      },
    });
    adapter.completionCapacity = () => ({ remaining: 35 });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.ok(sawLocalScope);
    assert.equal(result.status, "unable-to-attempt", "a word still crosses a line");
  }
});

test("a missing commitment in verbatim retained wording reopens its source graph before a fresh review", async () => {
  const source = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "n" + i + "w")).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  let analyses = 0, reviews = 0, certificates = 0;
  const target = plan.batches[0];
  const adapter = scriptedAdapter({
    analyze(request) {
      if (request.batch !== target) return;
      analyses++;
      if (request.reanalysisFeedback) assert.deepEqual(request.exactRetainedDisputes, [target.passages[0].id]);
      return rawAnalysis(request, { disposition: request.reanalysisFeedback ? "rewrite" : "retain-if-conformant" });
    },
    verify(request) {
      if (request.batch !== target) return;
      reviews++;
      const result = rawVerification(request);
      if (reviews === 1) {
        assert.equal(request.candidate.passages[0].text, target.passages[0].text);
        const row = result.passages[0];
        row.missingAtomIds = [row.checkedAtomIds.pop()];
      }
      return result;
    },
    certify() { certificates++; },
  });
  const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
  assert.deepEqual([analyses, reviews, certificates], [2, 2, 1]);
  assert.equal(result.status, "translated");
});

test("an unchanged short dialogue frame gets its existing first-draft correction", async () => {
  const quote = "“" + opaqueWords(2, "q") + "?”";
  const frame = " " + opaqueWords(2, "a");
  const source = [quote + frame, ...Array.from({ length: 28 }, (_, i) => opaqueWords(20, "p" + i + "w"))].join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  let corrections = 0;
  const adapter = scriptedAdapter({
    generate(request) {
      const candidate = rawCandidate(request);
      if (request.batch === target) candidate.passages[0].text = request.batch.passages[0].text;
      return candidate;
    },
    repair(request) {
      const candidate = rawCandidate(request);
      if (request.batch === target) {
        corrections++;
        assert.equal(request.correctCopiedLongDraft, true);
        assert.ok(request.deterministicFindings.some(finding => deterministicFindingRule(finding) === "D14"));
        candidate.passages[0].text = quote + frame.replaceAll("a", "b");
      }
      return candidate;
    },
    verify(request) {
      if (request.batch === target) assert.equal(request.candidate.passages[0].text, quote + frame.replaceAll("a", "b"));
      return rawVerification(request);
    },
  });
  const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
  assert.equal(corrections, 1);
  assert.equal(result.status, "translated");
});

test("a long draft corrects a changed question before review and preserves a reviewed neighbor during repair", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const target = plan.batches[0];
  for (const repeatedOmission of [false, true]) {
    let reviews = 0, repairs = 0, certificates = 0;
    const adapter = scriptedAdapter({
      generate(request) {
        const candidate = rawCandidate(request);
        if (request.batch === target) candidate.passages[0].text += "?";
        return candidate;
      },
      repair(request) {
        const candidate = rawCandidate(request);
        if (request.batch !== target) return candidate;
        repairs++;
        if (repairs === 1) {
          assert.ok(request.deterministicFindings.some(finding => deterministicFindingRule(finding) === "D10"));
          assert.equal(request.repairFromSource, false);
        }
        candidate.passages[1].text += " zz";
        return candidate;
      },
      verify(request) {
        if (request.batch !== target) return;
        const checked = rawVerification(request);
        reviews++;
        assert.ok(!request.candidate.passages[0].text.includes("?"));
        assert.equal(request.candidate.passages[1].text, rawCandidate(request).passages[1].text);
        if (reviews === 1 || repeatedOmission) {
          const passage = checked.passages[0];
          passage.missingAtomIds = [passage.checkedAtomIds.pop()];
          checked.decision = "repair";
        }
        return checked;
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    assert.equal(repairs, 2);
    assert.equal(reviews, 2);
    assert.equal(certificates, repeatedOmission ? 0 : 1);
    assert.equal(result.status, repeatedOmission ? "unable-to-attempt" : "translated");
  }
});

test("linked long groups keep the original register proposal until fresh evidence supports it", async () => {
  const source = Array.from({ length: 28 }, (_, index) => opaqueWords(20, `p${index}w`)).join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const [upstream, dependent] = plan.batches;
  for (const scenario of ["corrected", "unsupported-again", "different-layer", "changed-meaning"]) {
    const requiresNewGraph = scenario === "different-layer" || scenario === "changed-meaning";
    const reviewed = new Set();
    let certificates = 0;
    let analysesRepeated = 0;
    let revisedLinks = 0;
    let upstreamAtom;
    const adapter = scriptedAdapter({
      analyze(request) {
        const analysis = rawAnalysis(request);
        if (request.reanalysisFeedback) analysesRepeated++;
        if (request.batch.id === dependent.id && !request.reanalysisFeedback) {
          const target = request.documentLedger.find(atom => atom.passageId === upstream.passages[0].id);
          upstreamAtom = target.id;
          analysis.passages[0].atoms[0].links = [{ relation: "related-to", targetAtomId: upstreamAtom }];
        }
        return analysis;
      },
      generate(request) {
        return rawCandidate(request, { identity: request.batch.id === dependent.id && !request.regenerationFromReanalysis });
      },
      verify(request) {
        const checked = rawVerification(request);
        if (request.batch.id !== upstream.id) return checked;
        const first = !reviewed.has(request.batch.id);
        reviewed.add(request.batch.id);
        if (first && scenario === "changed-meaning") return rawVerification(request, { gates: { sourceCoverage: false } });
        if (first || scenario === "unsupported-again") {
          // A selected span has no citation from the selected atom.
          checked.decision = "repair";
          checked.passages[0].failedChecks = ["registerFit"];
          checked.passages[0].layerEvidenceAtomIds = [request.analysis.passages[0].atoms[0].id];
          if (scenario === "different-layer") checked.passages[0].independentLayer =
            request.analysis.passages[0].layer === "operative" ? "experiential" : "operative";
        }
        return checked;
      },
      repair(request) {
        if (request.batch.id === dependent.id) {
          assert.ok(request.requiredDocumentLedgerAtomIds.includes(upstreamAtom));
          assert.ok(request.documentLedger.some(atom => atom.id === upstreamAtom));
          revisedLinks++;
        }
        return rawCandidate(request);
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 48, allowClarification: false });
    assert.equal(result.status, scenario === "corrected" ? "translated" : "unable-to-attempt", scenario);
    assert.equal(analysesRepeated, requiresNewGraph ? 1 : 0, scenario);
    assert.equal(revisedLinks, requiresNewGraph ? 0 : 1, scenario);
    if (scenario === "corrected") assert.ok(certificates > 0);
    else { assert.equal(result.text, null); assert.equal(certificates, 0); }
  }
});

test("nine required groups avoid speculative splits and can finish grounded repairs within 48 calls", async () => {
  const lengths = [...Array(18).fill(32), ...Array(18).fill(4)];
  const source = lengths.map((length, index) => opaqueWords(length, `p${index}w`)).join("\n\n");
  const initial = preflightLatticeInput(source, { providerCallLimit: 32 });
  assert.equal(initial.batches.length, 9);
  assert.strictEqual(balanceLongLatticePlan(initial, 48), initial);

  const reviewed = new Set();
  let certificates = 0;
  const adapter = scriptedAdapter({
    analyze(request) {
      assert.equal(request.reanalysisFeedback, undefined);
      const allRetained = initial.batches.indexOf(request.batch) % 3 === 0;
      const analysis = rawAnalysis(request, { disposition: allRetained ? "retain-if-conformant" : "rewrite" });
      if (request.documentLedger.length) {
        analysis.passages[0].atoms[0].links = [{ relation: "related-to", targetAtomId: request.documentLedger[0].id }];
      }
      return analysis;
    },
    verify(request) {
      if (reviewed.has(request.batch.id)) return rawVerification(request);
      reviewed.add(request.batch.id);
      const result = rawVerification(request, { gates: { registerFit: false } });
      result.passages[0].independentLayer = "experiential";
      return result;
    },
    certify() { certificates += 1; },
  });
  adapter.completionCapacity = () => {
    const used = certificates + Object.values(adapter.calls).reduce((sum, count) => sum + count, 0);
    return { used, remaining: 48 - used, limit: 48 };
  };
  const result = await executeLatticePlan(initial, { adapter, providerCallLimit: 48, allowClarification: false });
  assert.equal(result.status, "translated");
  assert.equal(result.verificationPasses, 2);
  assert.equal(certificates, 1);
  assert.deepEqual(adapter.calls, { analyze: 9, generate: 15, verify: 18, repair: 0 });
  assert.equal(adapter.completionCapacity().used, 43);
});

test("long-job balancing avoids redundant analysis calls and preserves every passage through certification", async () => {
  const lengths = [...Array(16).fill(32), ...Array(12).fill(3)];
  const source = lengths.map((length, index) => opaqueWords(length, `p${index}w`) + ".").join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32 });
  const balanced = balanceLongLatticePlan(plan, 48);
  assert.equal(plan.batches.length, 7);
  assert.equal(balanced.batches.length, 11);
  assert.strictEqual(balanced.passages, plan.passages);
  assert.deepEqual(balanced.batches.flatMap(batch => batch.passages), plan.passages);
  assert.equal(balanced.source, source);
  assert.ok(balanced.batches.every(batch => batch.wordCount <= 72));

  async function run(work) {
    let certificates = 0;
    const adapter = scriptedAdapter({
      analyze({ batch }) {
        if (batch.wordCount > 72) throw Object.assign(new Error("Analysis output limit"), { code: "provider_output_limit" });
      },
      certify() { certificates += 1; },
    });
    const calls = () => certificates + Object.values(adapter.calls).reduce((sum, count) => sum + count, 0);
    adapter.completionCapacity = () => ({ used: calls(), limit: 48, remaining: 48 - calls() });
    const result = await executeLatticePlan(work, { adapter, allowClarification: false });
    assert.equal(result.status, "translated");
    assert.equal(result.text.split("\n\n").length, lengths.length);
    assert.ok(certificates > 0);
    assert.ok(calls() <= 48);
    return calls();
  }

  const originalCalls = await run(plan);
  const balancedCalls = await run(balanced);
  assert.ok(balancedCalls < originalCalls);
});

test("a tight long-job plan reduces peak analysis size inside the same group budget", async () => {
  const lengths = [...Array(11).fill(17), ...Array(10).fill(3), ...Array(12).fill(25)];
  const source = lengths.map((length, index) => opaqueWords(length, `p${index}w`)).join("\n\n");
  const original = preflightLatticeInput(source, { providerCallLimit: 32 });
  const balanced = balanceLongLatticePlan(original, 48);
  assert.equal(original.batches.length, 9);
  assert.equal(balanced.batches.length, 9);
  assert.equal(Math.max(...original.batches.map(({ wordCount }) => wordCount)), 100);
  assert.equal(Math.max(...balanced.batches.map(({ wordCount }) => wordCount)), 78);
  assert.deepEqual(balanced.batches.flatMap(({ passages }) => passages), original.passages);
  let certificates = 0;
  const adapter = scriptedAdapter({
    analyze({ batch }) {
      if (batch.wordCount > 80) throw Object.assign(new Error("Analysis output limit"), { code: "provider_output_limit" });
    },
    certify() { certificates += 1; },
  });
  const result = await executeLatticePlan(balanced, { adapter, providerCallLimit: 48, allowClarification: false });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.analyze, 9);
  assert.equal(adapter.calls.verify, 9);
  assert.equal(certificates, 1);
});

test("an ordinary final partial group alone adds no analysis, drafting or review calls to a long job", () => {
  const lengths = [...Array(24).fill(26), ...Array(4).fill(2)];
  const source = lengths.map((length, index) => opaqueWords(length, `p${index}w`) + ".").join("\n\n");
  const initial = preflightLatticeInput(source, { providerCallLimit: 32 });
  assert.deepEqual(initial.batches.map(batch => batch.wordCount), [104, 104, 104, 104, 104, 104, 8]);
  assert.strictEqual(balanceLongLatticePlan(initial, 48), initial);
});

test("long groups keep a sentence together within the existing repair budget", () => {
  const source = Array.from({ length: 27 }, (_, i) => opaqueWords(i === 3 ? 45 : 23, `j${i}w`) + ".").join("\n\n");
  const plan = preflightLatticeInput(source, { providerCallLimit: 32, longJobCallLimit: 64 });
  const joins = latticeSentenceContinuations(source, plan.passages);
  assert.equal(joins.length, 1);
  const [{ left, right }] = joins;
  const sameGroup = group => group.passages.some(p => p.id === left) && group.passages.some(p => p.id === right);
  assert.equal(plan.batches.some(sameGroup), false);
  const aligned = balanceLongLatticePlan(plan, 48);
  assert.ok(aligned.batches.some(sameGroup));
  assert.ok(aligned.batches.length * 5 + 4 <= 48);
  assert.ok(aligned.batches.every(b => b.passages.length <= 4));
  assert.deepEqual(aligned.batches.flatMap(b => b.passages), plan.passages);
  assert.equal(reassembleLatticeSource(source, aligned.passages, aligned.passages.map(p => ({ passageId: p.id, text: p.text }))), source);
  assert.equal(latticeSentenceContinuations(source, plan.passages.map(p =>
    p.id === right ? { ...p, protected: true } : p)).length, 0);
});

test("review distinguishes a broken source dependency from names and complete new sentences", () => {
  const join = { left: "p0001", right: "p0002", before: "She searched for", gap: " ", after: "a missing blue tile." };
  const original = join.before + join.gap + join.after;
  const codes = (left, right) => deterministicDocumentReview(original, left + " " + right, [join],
    new Map([[join.left, { text: left }], [join.right, { text: right }]])).map(deterministicFindingRule);
  assert.ok(codes("She searched for", "The report offers an example.").includes("D47"));
  assert.ok(codes("She searched,", "This room fulfilled the request.").includes("D47"));
  assert.ok(!codes("She searched for", "The Hague.").includes("D47"));
  assert.ok(!codes("She searched.", "The blue tile remained missing.").includes("D47"));
  assert.ok(!codes(join.before, join.after).includes("D47"));
});

test("adjacent repeated propositions retain polarity, participants and deliberate repetition", () => {
  const codes = (src, out) => deterministicDocumentReview(src, out).map(deterministicFindingRule);
  const first = "The curtain rose after the last chord.";
  const second = "The curtain rose following the last chord.";
  assert.ok(codes(first, first + " " + second).includes("D48"));
  assert.ok(!codes(first + " " + second, first + " " + first).includes("D48"));
  const restated = "The drape lifted after the final chord.";
  assert.ok(!codes(first + " " + second, restated + " " + restated).includes("D48"));
  assert.ok(!codes(first, first + " The curtain did not rise after the last chord.").includes("D48"));
  const place = "At the pier the skiff drifted slowly.";
  assert.ok(codes(place, place + " Although the skiff at the pier drifted slowly, it reached shore.").includes("D48"));
  const reversed = "The pilot watched the guard at the pier. The guard watched the pilot at the pier.";
  assert.ok(!codes(reversed.split(". ")[0] + ".", reversed).includes("D48"));
});

test("an already feasible remote request keeps its original passages and batches", () => {
  const source = "Meet at the west entrance. Bring the visitor notebook.\nReturn it to the desk.";
  assert.deepEqual(preflightLatticeInput(source, { providerCallLimit: 32 }), preflightLatticeInput(source));
});

function withPassageOrigins(raw, request, downgraded = []) {
  return rememberLatticeAnalysisPassageOrigins(raw, raw.passages.map((passage, index) => ({
    passage, source: request.batch.passages[index], retentionDowngraded: downgraded.includes(index),
  })));
}

test("downgraded retention reanalyzes before its existing replacement and independent checks", async () => {
  const events = [];
  const adapter = scriptedAdapter({
    analyze(request, count) {
      events.push(`analyze:${count}`);
      if (count === 2) {
        assert.ok(request.reanalysisFeedback);
        assert.ok(request.reanalysisFeedback.passages.some((passage) => passage.materiality === false));
      }
      return withPassageOrigins(rawAnalysis(request), request, count === 1 ? [0] : []);
    },
    generate(request, count) {
      events.push(`generate:${count}`);
      assert.equal(request.regenerationFromReanalysis === true, count === 2);
      return rawCandidate(request, { identity: count === 1 });
    },
    verify(request, count) { events.push(`verify:${count}`); return rawVerification(request); },
    repair() { assert.fail("authenticated downgraded retention must use reanalysis/regeneration"); },
    certify(request) { events.push("certify"); return { certificateId: request.certificateId,
      obligationIds: request.obligationIds, decision: "accept",
      checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] }; },
  });
  const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(events, ["analyze:1", "generate:1", "verify:1", "analyze:2", "generate:2", "verify:2", "certify"]);
  assert.equal(adapter.calls.repair, 0);
});

test("downgraded retention can establish fresh complete unchanged conformance only after reanalysis", async () => {
  const source = `${opaqueWords(12)}\n`; let certified = 0;
  const adapter = scriptedAdapter({
    analyze(request, count) { return withPassageOrigins(rawAnalysis(request,
      count === 1 ? {} : { disposition: "retain-if-conformant" }), request, count === 1 ? [0] : []); },
    generate(request) { return rawCandidate(request, { identity: true }); },
    repair() { assert.fail("no direct repair after reanalysis selection"); },
    certify(request) { certified += 1; return { certificateId: request.certificateId,
      obligationIds: request.obligationIds, decision: "accept",
      checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] }; },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "conformant-for-context");assert.equal(result.text, source);
  assert.equal(adapter.calls.analyze, 2);assert.equal(adapter.calls.generate, 2);assert.equal(adapter.calls.verify, 2);assert.equal(certified, 1);
});

test("retention reanalysis requires each authentic initial passage origin and unchanged identities", async (context) => {
  for (const kind of ["explicit rewrite", "missing origin", "copied analysis", "proxied analysis", "copied passage",
    "wrong source", "property spoof", "mixed affected origins", "only unrelated passage downgraded", "mixed deterministic findings"]) await context.test(kind, async () => {
    let firstRequest;
    const source = kind.includes("passage") || kind.includes("mixed affected")
      ? `${opaqueWords(12)}\n\n${opaqueWords(12, "z")}\n` : `${opaqueWords(12)}\n`;
    const adapter = scriptedAdapter({
      analyze(request) {
        firstRequest = request;const raw = rawAnalysis(request);
        const marked = kind === "explicit rewrite" ? [] : [0];
        if (kind !== "missing origin" && kind !== "property spoof") {
          rememberLatticeAnalysisPassageOrigins(raw, raw.passages.map((passage, index) => ({ passage,
            source: kind === "wrong source" ? { ...request.batch.passages[index] } : request.batch.passages[index],
            retentionDowngraded: marked.includes(index) })));
        }
        if (kind === "copied analysis") return { ...raw };
        if (kind === "proxied analysis") return new Proxy(raw, {});
        if (kind === "copied passage") raw.passages[0] = { ...raw.passages[0] };
        if (kind === "property spoof") Object.defineProperty(raw, "retentionDowngraded", { value: true });
        return raw;
      },
      generate(request) {
        const candidate = rawCandidate(request, { identity: true });
        if (kind === "only unrelated passage downgraded") candidate.passages[0].text = rawCandidate(request).passages[0].text;
        if (kind === "mixed deterministic findings") candidate.passages[0].layer = "experiential";
        return candidate;
      },
      repair(request) { assert.equal(request.regenerationFromReanalysis, undefined);return rawCandidate(request); },
    });
    await runTextToLattice(source, { adapter });
    assert.ok(firstRequest);assert.equal(adapter.calls.analyze, 1);assert.equal(adapter.calls.repair, 1);
  });

  await context.test("initial candidate, analysis, source batch, passage and finding identities all bind selection", async () => {
    let checked = false;
    const adapter = scriptedAdapter({
      analyze(request) { return withPassageOrigins(rawAnalysis(request), request, [0]); },
      generate(request, count) { return rawCandidate(request, { identity: count === 1 }); },
      verify(request, count) {
        if (count === 1) {
          assert.equal(hasOnlyBoundDowngradedRetentionFindings(request), true);checked = true;
          for (const replacement of [{ analysis: { ...request.analysis } },{ analysis: new Proxy(request.analysis, {}) },
            { candidate: { ...request.candidate } },{ batch: { ...request.batch } },
            { deterministicFindings: request.deterministicFindings.map((finding) => ({ ...finding })) }]) {
            assert.equal(hasOnlyBoundDowngradedRetentionFindings({ ...request, ...replacement }), false);
          }
          assert.ok(Object.isFrozen(request.analysis));assert.ok(Object.isFrozen(request.analysis.passages[0]));
        }
        return rawVerification(request);
      },
    });
    await runTextToLattice(`${opaqueWords(12)}\n`, { adapter });assert.equal(checked, true);
  });
});

test("host retention downgrade extends only authenticated decoder passage origins", async (context) => {
  for (const authenticated of [false, true]) await context.test(String(authenticated), async () => {
    const adapter = scriptedAdapter({
      analyze(request, count) {
        const raw = rawAnalysis(request, count === 1 ? { disposition: "retain-if-conformant" } : {});
        if (count === 1) raw.passages[0].conformanceEvidenceSpanIds.pop();
        return authenticated ? withPassageOrigins(raw, request) : raw;
      },
      generate(request, count) { return rawCandidate(request, { identity: count === 1 }); },
    });
    const result = await runTextToLattice(`${opaqueWords(36)}\n`, { adapter });
    assert.equal(result.status, "translated");assert.equal(adapter.calls.analyze, authenticated ? 2 : 1);
    assert.equal(adapter.calls.repair, authenticated ? 0 : 1);
  });
});

test("retention reanalysis preserves negative review feedback and requires all affected passage origins", async () => {
  let analyses = 0;
  const adapter = scriptedAdapter({
    analyze(request, count) {
      analyses += 1;assert.equal(request.batch.passages.length, 2);
      if (count === 2) {
        assert.equal(request.reanalysisFeedback.decision, "reject");
        assert.equal(request.reanalysisFeedback.gates.safety, false);
        assert.ok(request.reanalysisFeedback.passages.every((passage) => passage.materiality === false));
      }
      return withPassageOrigins(rawAnalysis(request), request, [0, 1]);
    },
    generate(request, count) { return rawCandidate(request, { identity: count === 1 }); },
    verify(request, count) { return rawVerification(request, count === 1 ? { decision: "reject", gates: { safety: false } } : {}); },
    repair() { assert.fail("both bound positive origins use existing reanalysis"); },
  });
  const result = await runTextToLattice(`${opaqueWords(12)}\n\n${opaqueWords(12, "z")}\n`, { adapter });
  assert.equal(result.status, "translated");assert.equal(analyses, 2);assert.equal(adapter.calls.verify, 2);
});

test("downgraded retention preserves unavailable and unsupported-language recovery guards", async (context) => {
  for (const mode of ["unavailable", "unsupported language", "empty support exception"]) await context.test(mode, async () => {
    const adapter = scriptedAdapter({
      analyze(request) { return withPassageOrigins(rawAnalysis(request), request, [0]); },
      generate(request) { return rawCandidate(request, { identity: true }); },
      verify(request, count) {
        if (mode === "unavailable") return {};
        if (mode === "unsupported language") return rawVerification(request, { gates: { languageSupported: false } });
        return count <= 2 ? rememberRejectedResult({}, "coverage", count === 1 ? "V16M" : "V17M") : rawVerification(request);
      },
    });
    await runTextToLattice(`${opaqueWords(12)}\n`, { adapter });
    assert.equal(adapter.calls.analyze, 1);assert.equal(adapter.calls.repair, mode === "empty support exception" ? 1 : 0);
  });
});

test("retention reanalysis failures cannot add a later repair or replacement loop", async (context) => {
  for (const mode of ["reanalysis", "regeneration", "reverification", "still copied", "semantic rejection", "certification rejection"]) await context.test(mode, async () => {
    let trace, originalRevision, finalRevision;let certifications = 0;
    const adapter = scriptedAdapter({
      analyze(request, count) {
        originalRevision ??= request.analysisRevisionId;
        return mode === "reanalysis" && count > 1 ? {} : withPassageOrigins(rawAnalysis(request), request, count === 1 ? [0] : []);
      },
      generate(request, count) {
        if (mode === "regeneration" && count > 1) return {};
        return rawCandidate(request, { identity: count === 1 || mode === "still copied" });
      },
      verify(request, count) {
        finalRevision = request.analysisRevisionId;
        if (mode === "reverification" && count > 1) return {};
        return rawVerification(request, mode === "semantic rejection" && count > 1 ? { gates: { safety: false } } : {});
      },
      repair() { assert.fail("selected reanalysis cannot fall back to repair"); },
      certify(request) { certifications += 1;return { certificateId: request.certificateId,
        obligationIds: request.obligationIds, decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, name !== "boundaryFidelity"])), issues: [] }; },
    });
    const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);assert.equal(adapter.calls.repair, 0);
    assert.equal(adapter.calls.analyze, mode === "reanalysis" ? 3 : 2);
    assert.equal(adapter.calls.generate, mode === "reanalysis" ? 1 : mode === "regeneration" ? 3 : 2);
    assert.equal(adapter.calls.verify, ["reanalysis", "regeneration"].includes(mode) ? 1 : mode === "reverification" ? 3 : 2);
    assert.equal(certifications, mode === "certification rejection" ? 1 : 0);
    assert.equal(getLatticeWithheldPipelineObservation(trace).candidateLineage,
      ["reanalysis", "regeneration", "reverification"].includes(mode) ? "initial" : "regeneration");
    if (["reanalysis", "regeneration"].includes(mode)) assert.equal(finalRevision, originalRevision);
  });
});

function collectSchemaEnums(value, result = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) collectSchemaEnums(item, result);
    return result;
  }
  if (!value || typeof value !== "object") return result;
  if (Array.isArray(value.enum)) {
    for (const item of value.enum) result.add(item);
  }
  for (const item of Object.values(value)) collectSchemaEnums(item, result);
  return result;
}

function inertModelPayload(stageMessages) {
  const content = stageMessages.find(({ role }) => role === "user")?.content ?? "";
  const opening = "<INERT_DATA>";
  const start = content.indexOf(opening);
  const end = content.indexOf("</INERT_DATA>", start + opening.length);
  assert.ok(start >= 0 && end > start);
  return JSON.parse(content.slice(start + opening.length, end));
}

async function productionResumeFiles(directoryUrl) {
  const entries = await readdir(directoryUrl, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const child = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directoryUrl);
    if (entry.isDirectory()) files.push(...await productionResumeFiles(child));
    else if (/\.(?:js|jsx|ts|tsx)$/u.test(entry.name)) files.push(child);
  }
  return files;
}

test("accepts one through 700 generated words and rejects 701", () => {
  assert.equal(countLatticeWords(opaqueWords(1)), 1);
  assert.equal(validateLatticeInput(opaqueWords(LATTICE_WORD_LIMIT)).wordCount, LATTICE_WORD_LIMIT);
  assert.throws(() => validateLatticeInput(opaqueWords(LATTICE_WORD_LIMIT + 1)), RangeError);
  const cjkBoundary = Array.from({ length: 700 }, () => "가".repeat(15)).join(" ");
  assert.equal(cjkBoundary.length, 11_199);
  assert.equal(validateLatticeInput(cjkBoundary).wordCount, 700);
});

test("source and clarification hardening reject pathological representations without truncation", () => {
  const exactSource = `word${" ".repeat(LATTICE_INPUT_SAFETY_LIMIT - 4)}`;
  assert.equal(validateLatticeInput(exactSource).source.length, LATTICE_INPUT_SAFETY_LIMIT);
  assert.throws(() => validateLatticeInput(`${exactSource} `), /12,000-character safety limit/u);
  assert.throws(() => validateLatticeInput(`word ${"☃".repeat(11_995)}`), /too large to process safely/u);
  assert.throws(() => validateLatticeInput(`w${"x".repeat(512)}`), /overlong word-like token/u);
  assert.throws(() => validateLatticeInput(`word${"\u0301".repeat(64)}`), /character sequence/u);
  assert.throws(() => validateLatticeInput(`word${String.fromCharCode(0x85)}`), /control characters/u);
  assert.throws(() => validateLatticeInput(`word${String.fromCharCode(0x202E)}`), /control characters/u);
  assert.throws(() => validateLatticeInput(`word${String.fromCharCode(0xFDD0)}`), /noncharacter/u);
  assert.throws(() => validateLatticeInput(`word${String.fromCharCode(0x2066)}`), /direction markers/u);
  assert.doesNotThrow(() => validateLatticeInput(`${String.fromCharCode(0x2067)}مرحبا${String.fromCharCode(0x2069)}`));
  for (const filler of ["\u115F", "\u1160", "\u3164", "\uFFA0"]) {
    assert.throws(() => validateLatticeInput(filler.repeat(8)), /at least one word/u);
  }
  assert.throws(
    () => validateLatticeInput(Array.from({ length: 257 }, () => "a\u200C").join(" ")),
    /too many invisible formatting controls/u,
  );

  const exactAnswer = `yes${" ".repeat(LATTICE_CLARIFICATION_UTF8_LIMIT - 3)}`;
  assert.equal(validateLatticeClarificationAnswer(exactAnswer).answer, exactAnswer);
  assert.throws(() => validateLatticeClarificationAnswer("a".repeat(LATTICE_CLARIFICATION_SAFETY_LIMIT + 1)), /characters or fewer/u);
  assert.throws(() => validateLatticeClarificationAnswer(`${exactAnswer} `), /Shorten/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${String.fromCharCode(0xD800)}`), /incomplete Unicode/u);
  assert.throws(() => validateLatticeClarificationAnswer("a ".repeat(LATTICE_CLARIFICATION_WORD_LIMIT + 1)), /words or fewer/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${String.fromCharCode(0)}`), /control characters/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${String.fromCharCode(0x85)}`), /control characters/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${String.fromCharCode(0xFDD0)}`), /noncharacter/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${String.fromCharCode(0x2066)}`), /direction markers/u);
  assert.throws(() => validateLatticeClarificationAnswer(`answer${"\u0301".repeat(64)}`), /character sequence/u);
  assert.throws(() => validateLatticeClarificationAnswer(`a${"x".repeat(512)}`), /characters or fewer/u);
});

test("assembled candidates enforce aggregate Unicode safety limits", () => {
  for (const candidate of [
    `a${"\u0301".repeat(64)}`,
    "x".repeat(513),
    Array.from({ length: 257 }, () => "ا\u200C").join(" "),
  ]) {
    assert.ok(deterministicDocumentReview("source wording", candidate)
      .some(({ id }) => id === "document-unicode-bounds"));
  }
});

test("literal-rich valid input stays within bounded passage and work-group ceilings", () => {
  const literalGroup = `word ${"`!` ".repeat(24)}`;
  for (const repetitions of [33, 34, 66]) {
    const preflight = preflightLatticeInput(literalGroup.repeat(repetitions));
    assert.ok(preflight.passages.length <= 64);
    assert.ok(preflight.batches.length <= 32);
  }
  const denseMarkup = "w<!---->.<!---->".repeat(700);
  const densePreflight = preflightLatticeInput(denseMarkup);
  assert.equal(densePreflight.wordCount, 700);
  assert.ok(densePreflight.batches.length <= 32);
  assert.ok(densePreflight.passages.every((passage) => latticeLiteralSpanScanForPassage(passage).complete));
});

test("preflight lifts whole-document bidi frames and bounds their logical text", () => {
  const crossPassageIsolate = `\u2066${opaqueWords(80)}\u2069`;
  assert.doesNotThrow(() => validateLatticeInput(crossPassageIsolate));
  const preflight = preflightLatticeInput(crossPassageIsolate);
  assert.ok(preflight.passages.length > 1);
  assert.equal(preflight.passages.reduce((sum, passage) => sum + passage.wordCount, 0), 80);
  assert.ok(preflight.passages.every(({ text, directionFrames }) => (
    !/[\u2066-\u2069]/u.test(text) && directionFrames?.join(",") === "LRI"
  )));
  assert.equal(reassembleLatticeSource(
    crossPassageIsolate,
    preflight.passages,
    preflight.passages.map(({ id, text }) => ({ passageId: id, text })),
  ), crossPassageIsolate);
  for (const wordCount of [121, 700]) {
    const compact = `\u2066${Array.from({ length: wordCount }, () => "a").join(" ")}\u2069`;
    const compactPreflight = preflightLatticeInput(compact);
    assert.equal(compactPreflight.wordCount, wordCount);
    assert.ok(compactPreflight.passages.length > 1);
    assert.ok(compactPreflight.passages.length <= LATTICE_PASSAGE_LIMIT);
    assert.ok(compactPreflight.passages.every(({ text, directionFrames }) => (
      !hasInvalidLatticeBidiIsolates(text) && directionFrames?.join(",") === "LRI"
    )));
    assert.equal(reassembleLatticeSource(
      compact,
      compactPreflight.passages,
      compactPreflight.passages.map(({ id, text }) => ({ passageId: id, text })),
    ), compact);
  }
  assert.doesNotThrow(() => preflightLatticeInput(`\u2067مرحبا بالعالم\u2069`));
});

test("adaptive splitting uses only whitespace or complete isolate boundaries", () => {
  const source = `before \u2067${opaqueWords(20, "inside")}\u2069 ${opaqueWords(20, "after")}`;
  const [passage] = segmentLatticeSource(source);
  const children = splitLatticePassage(passage);
  assert.ok(children);
  assert.equal(children.length, 2);
  assert.ok(children.every(({ text }) => !hasInvalidLatticeBidiIsolates(text)));
  assert.equal(source.slice(children[0].endUtf16, children[1].startUtf16), children[0].separatorAfter);
  assert.equal(children[0].separatorAfter, children[1].separatorBefore);
  assert.equal(reassembleLatticeSource(source, children, children.map(({ id, text }) => ({ passageId: id, text }))), source);
});

test("malformed source fails before every model stage", async () => {
  const adapter = scriptedAdapter();
  for (const value of [
    "",
    " \n\t ",
    `word${String.fromCharCode(0)}`,
    `word${String.fromCharCode(0xD800)}`,
    opaqueWords(LATTICE_WORD_LIMIT + 1),
    `word${" ".repeat(LATTICE_INPUT_SAFETY_LIMIT)}`,
  ]) {
    await assert.rejects(() => runTextToLattice(value, { adapter }));
  }
  assert.deepEqual(adapter.calls, { analyze: 0, generate: 0, verify: 0, repair: 0 });
});

test("provenance digests have fixed timeout and cancellation boundaries", async () => {
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const timers = [];
  globalThis.setTimeout = (callback, milliseconds) => {
    const timer = { callback, milliseconds, cleared: false };
    timers.push(timer);
    return timer;
  };
  globalThis.clearTimeout = (timer) => { if (timer) timer.cleared = true; };
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { subtle: { digest: () => new Promise(() => {}) } },
  });
  try {
    const timedRun = runTextToLattice("Stable source text.", { adapter: scriptedAdapter() });
    const deadline = timers.find(({ milliseconds, cleared }) => (
      milliseconds === LATTICE_PROVENANCE_DIGEST_TIMEOUT_MS && !cleared
    ));
    assert.ok(deadline);
    deadline.callback();
    await assert.rejects(timedRun, /did not finish an integrity check in time/u);

    const controller = new AbortController();
    const canceledRun = runTextToLattice("Another stable source.", {
      adapter: scriptedAdapter(),
      signal: controller.signal,
    });
    controller.abort();
    await assert.rejects(canceledRun, (error) => error?.name === "AbortError");
    const latestDeadline = timers.findLast(({ milliseconds }) => (
      milliseconds === LATTICE_PROVENANCE_DIGEST_TIMEOUT_MS
    ));
    assert.equal(latestDeadline?.cleared, true);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    if (cryptoDescriptor) Object.defineProperty(globalThis, "crypto", cryptoDescriptor);
    else delete globalThis.crypto;
  }
});

test("candidate fingerprinting replaces a completed stage bar with indeterminate work", async () => {
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const nativeCrypto = globalThis.crypto;
  const nativeDigest = nativeCrypto.subtle.digest.bind(nativeCrypto.subtle);
  let digestCalls = 0;
  let releaseCandidateDigest;
  let announceCandidateDigest;
  const candidateDigestStarted = new Promise((resolve) => { announceCandidateDigest = resolve; });
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: {
      subtle: {
        digest(algorithm, bytes) {
          digestCalls += 1;
          if (digestCalls !== 2) return nativeDigest(algorithm, bytes);
          announceCandidateDigest();
          return new Promise((resolve) => { releaseCandidateDigest = resolve; });
        },
      },
    },
  });
  try {
    const reports = [];
    const running = runTextToLattice("The stable gate opens safely.", {
      adapter: scriptedAdapter(),
      onProgress: (report) => reports.push(report),
    });
    await candidateDigestStarted;
    assert.ok(reports.some(({ phase, progress: value }) => phase === "generating" && value === 1));
    assert.deepEqual(reports.at(-1), {
      phase: "binding-result-integrity",
      progress: null,
      text: "Binding result integrity",
    });
    releaseCandidateDigest(new Uint8Array(32).buffer);
    assert.equal((await running).status, "translated");
  } finally {
    if (cryptoDescriptor) Object.defineProperty(globalThis, "crypto", cryptoDescriptor);
    else delete globalThis.crypto;
  }
});

test("segments and reassembles Unicode source without changing any source unit", () => {
  const units = ["x\u0301", "\u{1F9ED}", "\u{1F1FA}\u{1F1F3}", "\u{1F469}\u200D\u{1F4BB}", "\u{6F22}", "\u{0645}"];
  const source = Array.from({ length: 90 }, (_, index) => units[index % units.length]).join(" \r\n");
  const passages = segmentLatticeSource(source);
  const replacements = passages.map((passage) => ({ passageId: passage.id, text: passage.text }));
  assert.equal(reassembleLatticeSource(source, passages, replacements), source);
  assert.ok(passages.every((passage) => !/^[\u0300-\u036f\u200d]/u.test(passage.text)));
  assert.ok(batchLatticePassages(passages).every((batch) => batch.passages.length <= BATCH_PASSAGE_LIMIT));
});

test("sentence planning keeps attribution and title units without collapsing distinct short functions", () => {
  const fixtures = [
    ["“Leave now!” Imani responded after checking the panel. The doors shut.", ["“Leave now!” Imani responded after checking the panel.", "The doors shut."]],
    ["Asst. Prof. Noor opened the file. A bell sounded.", ["Asst. Prof. Noor opened the file.", "A bell sounded."]],
    ["The meeting is on Jan. 5. The room is ready.", ["The meeting is on Jan. 5.", "The room is ready."]],
    ["Rain fell. Bells rang. Doors closed.", ["Rain fell.", "Bells rang.", "Doors closed."]],
    ["Stop. Workers secured every outer gate.", ["Stop.", "Workers secured every outer gate."]],
    ["“Proceed?” The lamp changed. Everyone moved.", ["“Proceed?”", "The lamp changed.", "Everyone moved."]],
    ["No. Workers must wait outside.", ["No.", "Workers must wait outside."]],
    ["No. 5. Review the latch.", ["No. 5.", "Review the latch."]],
    ["The vendor is Northstar Inc. 5. Review the latch.", ["The vendor is Northstar Inc.", "5. Review the latch."]],
    ["“Proceed?” The sign said stop. Everyone moved.", ["“Proceed?”", "The sign said stop.", "Everyone moved."]],
    ["“Are the gates secure?” The coordinator responded after checking the panel.", ["“Are the gates secure?” The coordinator responded after checking the panel."]],
  ];
  for (const [source, expected] of fixtures) {
    const passages = segmentLatticeSource(source);
    assert.deepEqual(passages.map(({ text }) => text), expected);
    assert.equal(reassembleLatticeSource(source, passages, passages.map((passage) => ({
      passageId: passage.id,
      text: passage.text,
    }))), source);
  }
});

test("model stages receive exact space, line, paragraph, and stanza boundaries", async () => {
  const separators = [" ", "\n", "\r", "\r\n", "\u2028", "\n\n", "\u2029", "\r\n\u2028\u2029"];
  let certificationCalls = 0;
  for (const separator of separators) {
    const certificationCallsBefore = certificationCalls;
    const source = `First gate opens.${separator}Second gate closes.`;
    const passages = segmentLatticeSource(source);
    assert.equal(passages.length, 2);
    assert.equal(passages[0].separatorAfter, separator);
    assert.equal(passages[1].separatorBefore, separator);
    const batch = batchLatticePassages(passages)[0];
    const sourceSpans = latticeSourceSpansForBatch(batch);
    const serialized = analysisMessages({
      batch,
      sourceSpans,
      context: contextPassagesForBatch(passages, batch),
      documentLedger: [],
      clarificationAnswers: [],
    });
    const inert = serialized.find(({ role }) => role === "user").content;
    const payload = JSON.parse(inert.slice("<INERT_DATA>".length, -"</INERT_DATA>".length));
    assert.deepEqual(payload.sourceBoundaries, [
      [],
      encodeLatticeBoundaryForModel(separator),
      [],
    ]);
    assert.equal(decodeLatticeBoundaryForModel(payload.sourceBoundaries[1]), separator);
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({ certify() { certificationCalls += 1; } }),
    });
    assert.equal(result.batchCount, 1);
    assert.equal(result.status, "translated");
    assert.equal(certificationCalls - certificationCallsBefore, separator === " " ? 0 : 1);
  }
  assert.equal(certificationCalls, separators.length - 1);
});

test("model boundary encodings are lossless when compact and bounded otherwise", () => {
  const compact = "\r\n\r\n\t  \u2028\u2029";
  const repeated = "\u2028\u2029".repeat(700);
  assert.equal(decodeLatticeBoundaryForModel(encodeLatticeBoundaryForModel(compact)), compact);
  assert.equal(decodeLatticeBoundaryForModel(encodeLatticeBoundaryForModel(repeated)), repeated);

  const irregular = Array.from({ length: 512 }, (_, index) => (
    ["\n", "\r", "\t", " ", "\u2028", "\u2029"][(index * index + index * 3 + 1) % 6]
  )).join("");
  const encoded = encodeLatticeBoundaryForModel(irregular);
  assert.ok(JSON.stringify(encoded).length < 1_000);
  if (encoded.encoding === "host-exact") {
    assert.equal(encoded.utf16Length, irregular.length);
    assert.equal(encoded.scalarCount, [...irregular].length);
    assert.equal(typeof encoded.fingerprint, "string");
  } else {
    assert.equal(decodeLatticeBoundaryForModel(encoded), irregular);
  }
});

test("reassembly rejects duplicate or non-text replacement records", () => {
  const source = "The first panel opened. The second panel closed.";
  const passages = segmentLatticeSource(source);
  const replacements = passages.map((passage) => ({ passageId: passage.id, text: passage.text }));
  assert.throws(() => reassembleLatticeSource(source, passages, [...replacements, replacements[0]]), /one text replacement/u);
  assert.throws(() => reassembleLatticeSource(source, passages, replacements.map((item, index) => (
    index === 0 ? { ...item, text: undefined } : item
  ))), /one text replacement/u);
});

test("an oversized grapheme makes forward progress and remains lossless", () => {
  const oversizedGrapheme = `g${"\u0301".repeat(900)}`;
  const source = `${oversizedGrapheme} ${opaqueWords(3)}`;
  const passages = segmentLatticeSource(source);
  assert.ok(passages.length >= 2);
  assert.equal(passages[0].text, oversizedGrapheme);
  assert.ok(passages.every(({ startUtf16, endUtf16, text }) => endUtf16 > startUtf16 && source.slice(startUtf16, endUtf16) === text));
  assert.equal(
    reassembleLatticeSource(source, passages, passages.map(({ id, text }) => ({ passageId: id, text }))),
    source,
  );
});

test("context excerpts never split a Unicode grapheme", () => {
  const cluster = `g${"\u0301".repeat(4)}`;
  const value = Array.from({ length: 80 }, () => cluster).join("");
  const start = graphemeExcerpt(value, "start", 181);
  const end = graphemeExcerpt(value, "end", 181);
  assert.equal(start.length % cluster.length, 0);
  assert.equal(end.length % cluster.length, 0);
  assert.equal(start, value.slice(0, start.length));
  assert.equal(end, value.slice(value.length - end.length));
  const maximumGrapheme = `a${String.fromCodePoint(0x1D165).repeat(63)}`;
  assert.equal(graphemeExcerpt(`${maximumGrapheme} rest`, "start", 96), maximumGrapheme);
});

test("source-span IDs losslessly disambiguate repeated Unicode text without splitting graphemes", () => {
  const cluster = `g${"\u0301".repeat(3)}\u200d\u{1F9ED}`;
  const source = Array.from({ length: 24 }, () => `u ${cluster}`).join(" ");
  const [passage] = segmentLatticeSource(source);
  const spans = latticeSourceSpansForPassage(passage);
  const graphemeBoundaries = new Set([0, ...[...new Intl.Segmenter("und", { granularity: "grapheme" }).segment(passage.text)]
    .map((part) => part.index + part.segment.length)]);
  assert.equal(spans.map(({ text }) => text).join(""), passage.text);
  assert.equal(new Set(spans.map(({ id }) => id)).size, spans.length);
  assert.ok(spans.every(({ passageId, startUtf16, endUtf16, text }) => (
    passageId === passage.id
    && graphemeBoundaries.has(startUtf16)
    && graphemeBoundaries.has(endUtf16)
    && passage.text.slice(startUtf16, endUtf16) === text
  )));
  const repeatedText = spans.filter(({ text }) => text.trim() === spans[0].text.trim());
  assert.ok(repeatedText.length > 1);
  assert.equal(new Set(repeatedText.map(({ id }) => id)).size, repeatedText.length);
});

test("passage, adaptive, and evidence boundaries never bisect a source grapheme", () => {
  const sources = [
    `${Array.from({ length: 36 }, () => "a").join(" ")} \u0301b`,
    "alpha \u0301 beta",
    "a `!`\u0301 b",
  ];
  for (const source of sources) {
    const boundarySet = new Set([0, source.length]);
    for (const part of new Intl.Segmenter("und", { granularity: "grapheme" }).segment(source)) {
      boundarySet.add(part.index);
      boundarySet.add(part.index + part.segment.length);
    }
    const passages = segmentLatticeSource(source);
    for (const passage of passages) {
      assert.ok(boundarySet.has(passage.startUtf16));
      assert.ok(boundarySet.has(passage.endUtf16));
      for (const span of latticeSourceSpansForPassage(passage)) {
        assert.ok(boundarySet.has(passage.startUtf16 + span.startUtf16));
        assert.ok(boundarySet.has(passage.startUtf16 + span.endUtf16));
      }
      for (const child of splitLatticePassage(passage) ?? []) {
        assert.ok(boundarySet.has(child.startUtf16));
        assert.ok(boundarySet.has(child.endUtf16));
      }
    }
  }
  const [literalPassage] = segmentLatticeSource("a `!`\u0301 b");
  assert.equal(latticeLiteralSpansForPassage(literalPassage)[0].text, "`!`\u0301");
});

test("direction isolates remain balanced inside every model-facing evidence span", () => {
  const source = `\u2067${opaqueWords(14, "term")}\u2069`;
  const [passage] = segmentLatticeSource(source);
  const spans = latticeSourceSpansForPassage(passage);
  assert.equal(spans.map(({ text }) => text).join(""), source.slice(1, -1));
  assert.deepEqual(passage.directionFrames, ["RLI"]);
  assert.ok(spans.every(({ text }) => !hasInvalidLatticeBidiIsolates(text)));
  assert.equal(reassembleLatticeSource(source, [passage], [{ passageId: passage.id, text: passage.text }]), source);
});

test("underscore-delimited identifiers retain their complete case-sensitive values", () => {
  for (const identifier of ["CASE_LABEL_a5cD39", "ASSET_ID_2bc7", "EU_batch_item42"]) {
    const source = `The notebook is labeled ${identifier}.`;
    const [batch] = preflightLatticeInput(source).batches;
    const [group] = latticeSourceSpansForBatch(batch);
    const literals = group.spans.filter(({ literalType }) => literalType === "formal-identifier");
    assert.deepEqual(literals.map(({ text }) => text), [identifier]);
    assert.equal(source.slice(literals[0].startUtf16, literals[0].endUtf16), identifier);
    assert.deepEqual(deterministicDocumentReview(source, `The label reads ${identifier}.`), []);
    const prefix = identifier.slice(0, identifier.lastIndexOf("_"));
    for (const replacement of [prefix, identifier.slice(0, -1), identifier.toUpperCase(), `${identifier} ${identifier}`]) {
      const findings = deterministicDocumentReview(source, source.replace(identifier, replacement));
      assert.ok(findings.some(({ id }) => id === "deterministic-formal-identifier"));
    }
    const moved = `${identifier}\nNext page.`;
    assert.ok(deterministicDocumentReview(moved, `Next page.\n${identifier}`)
      .some(({ id }) => id === "deterministic-formal-identifier-boundary"));
  }
  const [prose] = preflightLatticeInput("NASA-trained crews discuss file names.").batches;
  assert.ok(latticeSourceSpansForBatch(prose)[0].spans.every(({ literalType }) => literalType !== "formal-identifier"));
});

test("exact literals nested in a balanced isolate remain independently citable", () => {
  const source = "\u2067alpha `!` beta\u2069";
  const [passage] = segmentLatticeSource(source);
  const [group] = latticeSourceSpansForBatch(batchLatticePassages([passage])[0]);
  assert.equal(group.spans.map(({ text }) => text).join(""), source.slice(1, -1));
  assert.ok(group.spans.every(({ text }) => !hasInvalidLatticeBidiIsolates(text)));
  assert.deepEqual(group.directionFrames, ["RLI"]);
  assert.equal(group.spans.filter(({ kind }) => kind === "literal").length, 1);
  assert.equal(group.spans.find(({ kind }) => kind === "literal").text, "`!`");
  assert.equal(group.literalAnnotations.length, 0);
  assert.deepEqual(group.literalCoverage, { included: 1, detectedAtLeast: 1, complete: true });
  const serialized = analysisMessages({
    batch: batchLatticePassages([passage])[0],
    sourceSpans: [group],
    context: null,
    documentLedger: [],
    clarificationAnswers: [],
  });
  const system = serialized.find(({ role }) => role === "system").content;
  const user = serialized.find(({ role }) => role === "user").content;
  assert.match(system, /nested literal annotations/iu);
  assert.match(user, /p0001:l01/u);
});

test("nested whole-document direction frames remain host-owned across a rewrite", () => {
  const source = ` \u2066\u2067alpha remains near beta\u2069\u2069 `;
  const candidate = ` \u2066\u2067beta stays beside alpha\u2069\u2069 `;
  assert.equal(
    deterministicDocumentReview(source, candidate).some(({ id }) => id.startsWith("document-bidi")),
    false,
  );

  const localizedSource = "before \u2067alpha remains\u2069 after";
  const localizedCandidate = "before \u2067alpha changes\u2069 after";
  assert.equal(
    deterministicDocumentReview(localizedSource, localizedCandidate)
      .some(({ id }) => id === "document-bidi-sequence"),
    false,
  );
  assert.equal(
    deterministicDocumentReview(localizedSource, "before alpha \u2067remains\u2069 after")
      .some(({ id }) => id === "document-bidi-sequence"),
    true,
  );
});

test("dense astral text inside nested whole-document frames reaches candidate generation", async () => {
  const logicalText = Array.from(
    { length: LATTICE_WORD_LIMIT },
    (_, index) => String.fromCodePoint(0x20000 + (index % 1_000)),
  ).join(" ");
  const source = `\u2066\u2067${logicalText}\u2069\u2069`;
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.ok(adapter.calls.analyze > 0);
  assert.ok(adapter.calls.generate > 0);
  assert.equal(result.status, "translated");
  assert.ok(result.text.startsWith("\u2066\u2067"));
  assert.ok(result.text.endsWith("\u2069\u2069"));
  assert.equal(deterministicDocumentReview(source, result.text).length, 0);
});

test("ordinary prose around an oversized exact literal still reaches candidate generation", async () => {
  const literal = `\`${Array.from(
    { length: 600 },
    (_, index) => `token${index.toString(36).padStart(8, "0")}`,
  ).join(" ")}\``;
  const source = `Lead phrase remains.\n${literal}\nClosing phrase remains.`;
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.equal(adapter.calls.analyze, 2);
  assert.equal(adapter.calls.generate, 2);
  assert.equal(result.status, "translated");
  assert.ok(result.text.includes(literal));
  assert.equal(result.text.match(/`/gu)?.length, 2);
  assert.equal(deterministicDocumentReview(source, result.text).length, 0);
});

test("adaptive atomization recovery never bisects an exact literal", async () => {
  const source = "alpha `bravo charlie` delta";
  const observed = [];
  const adapter = scriptedAdapter({
    analyze(request, count) {
      if (count <= 2) throw new SyntaxError("synthetic invalid analysis");
      observed.push(...request.batch.passages.map(({ text }) => text));
      return rawAnalysis(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(observed.filter((text) => text.includes("`bravo charlie`")).length, 1);
  assert.ok(observed.every((text) => (text.match(/`/gu)?.length ?? 0) % 2 === 0));
});

test("analysis output limits split immediately without an unchanged correction call", async () => {
  const source = "A visitor places a blue notebook on the desk, reads the first page, and closes it.";
  for (const code of ["lattice-output-length", "provider_output_limit"]) {
    const observed = [];
    const adapter = scriptedAdapter({
      analyze(request, count) {
        observed.push(Object.freeze({
          batchId: request.batch.id,
          analysisAtomLimit: request.analysisAtomLimit,
        }));
        if (count === 1) {
          const error = new Error("synthetic bounded output limit");
          error.code = code;
          throw error;
        }
        return rawAnalysis(request);
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "translated", code);
    assert.equal(observed.filter(({ batchId }) => batchId === "b001").length, 1, code);
    assert.equal(observed.length, 3, code);
    assert.deepEqual(observed.map(({ batchId }) => batchId), ["b001", "b001a", "b001b"], code);
    assert.deepEqual(observed.map(({ analysisAtomLimit }) => analysisAtomLimit), [12, 6, 6], code);
    assert.equal(
      observed[1].analysisAtomLimit + observed[2].analysisAtomLimit,
      observed[0].analysisAtomLimit,
      code,
    );
  }
});

test("the production canary still reaches document certification after an adaptive output-limit split", async () => {
  const analysisRequests = [];
  const certificationRequests = [];
  const adapter = scriptedAdapter({
    analyze(request, count) {
      analysisRequests.push(request);
      if (count === 1) {
        const error = new Error("synthetic bounded output limit");
        error.code = "provider_output_limit";
        throw error;
      }
      return rawAnalysis(request, { layer: "operative" });
    },
    certify(request) {
      certificationRequests.push(request);
      return {
        certificateId: request.certificateId,
        obligationIds: request.obligationIds,
        decision: "accept",
        checks: Object.fromEntries(
          LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true]),
        ),
        issues: [],
      };
    },
  });
  const result = await runTextToLattice(LATTICE_PRODUCTION_CANARY_REQUEST.text, {
    adapter,
    requestedMode: LATTICE_PRODUCTION_CANARY_REQUEST.requested_mode,
    allowClarification: false,
    signal: new AbortController().signal,
  });

  assert.equal(result.status, "translated");
  assert.equal(result.wordCount, 16);
  assert.equal(result.passageCount, 2);
  assert.equal(result.batchCount, 2);
  assert.equal(result.revisedPassageCount, 2);
  assert.equal(result.retainedPassageCount, 0);
  assert.equal(result.verificationPasses, 1);
  assert.deepEqual(result.findings, []);
  assert.equal(deterministicDocumentReview(LATTICE_PRODUCTION_CANARY_TEXT, result.text).length, 0);
  assert.deepEqual(analysisRequests.map(({ batch }) => batch.id), ["b001", "b001a", "b001b"]);
  assert.ok(analysisRequests.every(({ requestedMode }) => requestedMode === "operative"));
  assert.ok(analysisRequests.every(({ allowClarification }) => allowClarification === false));
  assert.equal(certificationRequests.length, 1);
  const [certification] = certificationRequests;
  assert.equal(certification.certificateId, "certificate:document");
  assert.deepEqual(certification.obligationIds, ["document:whole"]);
  assert.equal(certification.source, LATTICE_PRODUCTION_CANARY_TEXT);
  assert.equal(certification.candidate, result.text);
  assert.equal(certification.retainConformanceRequired, false);
  assert.equal(certification.analysis.passages.length, 2);
  assert.deepEqual(
    certification.analysis.passages.map(({ passageId }) => passageId),
    ["p0001a", "p0001b"],
  );
});

test("the production canary carries its fitted atom budget through host-validation splitting", async () => {
  const source = "A visitor places a blue notebook on the desk, reads the first page, and closes it.";
  const observed = [];
  const adapter = scriptedAdapter({
    analyze(request) {
      observed.push(Object.freeze({
        batchId: request.batch.id,
        analysisAtomLimit: request.analysisAtomLimit,
      }));
      if (request.batch.id === "b001") throw new SyntaxError("synthetic invalid analysis");
      return rawAnalysis(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(observed, [
    { batchId: "b001", analysisAtomLimit: 12 },
    { batchId: "b001", analysisAtomLimit: 12 },
    { batchId: "b001a", analysisAtomLimit: 6 },
    { batchId: "b001b", analysisAtomLimit: 6 },
  ]);
  assert.equal(adapter.calls.generate, 2);
});

test("adaptive batch and passage splits deterministically preserve their parent atom budgets", async () => {
  const source = [fixedPassage("alpha"), fixedPassage("bravo")].join("\n");
  const observed = [];
  const adapter = scriptedAdapter({
    analyze(request) {
      observed.push(Object.freeze({
        batchId: request.batch.id,
        analysisAtomLimit: request.analysisAtomLimit,
      }));
      if (["b001", "b001a"].includes(request.batch.id)) {
        throw new SyntaxError("synthetic invalid analysis");
      }
      return rawAnalysis(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  const limits = new Map(observed.map(({ batchId, analysisAtomLimit }) => [batchId, analysisAtomLimit]));
  assert.equal(observed.filter(({ batchId }) => batchId === "b001").length, 2);
  assert.equal(observed.filter(({ batchId }) => batchId === "b001a").length, 2);
  assert.equal(limits.get("b001a") + limits.get("b001b"), limits.get("b001"));
  assert.equal(limits.get("b001aa") + limits.get("b001ab"), limits.get("b001a"));
  assert.equal(limits.get("b001"), 24);
});

test("an atom budget below split-child evidence minima fails closed without calling the children", async () => {
  const observed = [];
  const adapter = scriptedAdapter({
    analyze(request) {
      observed.push(Object.freeze({
        batchId: request.batch.id,
        wordCount: request.batch.wordCount,
        analysisAtomLimit: request.analysisAtomLimit,
      }));
      if (request.analysisAtomLimit === 1 || request.batch.wordCount > 2) {
        const error = new Error("synthetic bounded output limit");
        error.code = "provider_output_limit";
        throw error;
      }
      return rawAnalysis(request);
    },
  });
  const result = await runTextToLattice(opaqueWords(16, "a"), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(adapter.calls.generate, 0);
  assert.deepEqual(observed.at(-1), {
    batchId: "b001aab",
    wordCount: 2,
    analysisAtomLimit: 1,
  });
  assert.equal(observed.some(({ batchId }) => batchId.startsWith("b001aaba")), false);
});

test("model-cited span IDs resolve to exact internal UTF-16 evidence records", async () => {
  const source = Array.from({ length: 12 }, () => `u${"\u0301".repeat(2)} \u{1F469}\u200d\u{1F4BB}`).join(" ");
  let resolved;
  const adapter = scriptedAdapter({
    generate(request) {
      resolved = request.analysis.passages.flatMap((passage) => passage.atoms.flatMap((atom) => atom.evidence));
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(resolved.length > 0);
  const passage = segmentLatticeSource(source)[0];
  assert.ok(resolved.every((item) => (
    Object.keys(item).sort().join(",") === "endUtf16,passageId,startUtf16,text"
    && item.passageId === passage.id
    && passage.text.slice(item.startUtf16, item.endUtf16) === item.text
  )));
});

test("unknown source-span IDs fail before generation", async () => {
  const adapter = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      analysis.passages[0].atoms[0].evidenceSpanIds = ["pnone:snone"];
      return analysis;
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.ok(adapter.calls.analyze > 2 && adapter.calls.analyze <= 64);
  assert.equal(adapter.calls.generate, 0);
});

test("ordinary exact preservation is conservatively normalized before canary generation", async () => {
  const source = "A visitor places a blue notebook on the desk, reads the first page, and closes it.";
  const analyzedBatchIds = [];
  let normalizedPreservations;
  const adapter = scriptedAdapter({
    analyze(request) {
      analyzedBatchIds.push(request.batch.id);
      const analysis = rawAnalysis(request);
      analysis.passages[0].atoms[0].preservation = "exact";
      return analysis;
    },
    generate(request) {
      normalizedPreservations = request.analysis.passages[0].atoms.map(({ preservation }) => preservation);
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(analyzedBatchIds, ["b001"]);
  assert.deepEqual(normalizedPreservations, ["equivalent", "equivalent", "equivalent"]);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 1, repair: 0 });
});

test("literal-only exact preservation remains exact after host normalization", async () => {
  const source = "`bravo` alpha beta gamma delta epsilon";
  let normalizedPreservation;
  const adapter = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      const literalId = request.sourceSpans[0].spans.find(({ kind }) => kind === "literal").id;
      const literalAtom = analysis.passages[0].atoms.find(({ evidenceSpanIds }) => (
        evidenceSpanIds.length === 1 && evidenceSpanIds[0] === literalId
      ));
      assert.ok(literalAtom);
      literalAtom.preservation = "exact";
      return analysis;
    },
    generate(request) {
      normalizedPreservation = request.analysis.passages[0].atoms
        .find(({ evidence }) => evidence.some(({ text }) => text === "`bravo`"))
        .preservation;
      return literalSafeCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(normalizedPreservation, "exact");
  assert.equal(adapter.calls.analyze, 1);
  assert.equal(adapter.calls.generate, 1);
});

test("rewrite conformance claims are cleared before canary generation", async () => {
  const source = "A visitor places a blue notebook on the desk, reads the first page, and closes it.";
  const analyzedBatchIds = [];
  let normalizedConformance;
  const adapter = scriptedAdapter({
    analyze(request) {
      analyzedBatchIds.push(request.batch.id);
      const analysis = rawAnalysis(request);
      const passage = analysis.passages[0];
      const criteria = requiredConformanceCriteria(passage.layer);
      const evidenceSpanIds = request.sourceSpans[0].spans.map(({ id }) => id);
      passage.conformanceCriteria = [...criteria];
      passage.conformanceEvidenceSpanIds = [...evidenceSpanIds];
      passage.conformanceAssertions = criteria.map((criterion) => ({
        criterion,
        evidenceSpanIds: [...evidenceSpanIds],
      }));
      return analysis;
    },
    generate(request) {
      const passage = request.analysis.passages[0];
      normalizedConformance = {
        disposition: passage.disposition,
        conformanceCriteria: passage.conformanceCriteria,
        conformanceEvidenceSpanIds: passage.conformanceEvidenceSpanIds,
        conformanceEvidence: passage.conformanceEvidence,
        conformanceAssertions: passage.conformanceAssertions,
      };
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(analyzedBatchIds, ["b001"]);
  assert.deepEqual(normalizedConformance, {
    disposition: "rewrite",
    conformanceCriteria: [],
    conformanceEvidenceSpanIds: [],
    conformanceEvidence: [],
    conformanceAssertions: [],
  });
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 1, repair: 0 });
});

test("an unknown atom link still fails closed before generation", async () => {
  let terminalDiagnostic;
  const adapter = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      analysis.passages[0].atoms[0].links = [{
        relation: "related-to",
        targetAtomId: "missing-atom",
      }];
      return analysis;
    },
  });
  const result = await runTextToLattice("word", {
    adapter,
    onAnalysisTerminalDiagnostic(value) {
      terminalDiagnostic = value;
    },
  });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(adapter.calls.analyze, 2);
  assert.equal(adapter.calls.generate, 0);
  assert.deepEqual(terminalDiagnostic, {
    cause: "host-validation",
    validationCategory: "relation",
    priorValidationCategory: "relation",
    origin: "initial",
    attempt: "2",
    atomLimit: "4",
  });
  assert.equal(Object.isFrozen(terminalDiagnostic), true);
});

test("atomization accepts only links and atom counts visible in its fitted model context", async () => {
  const adapter = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (request.documentLedger.length > 0) {
        analysis.passages[0].atoms[0].links = [{
          relation: "related-to",
          targetAtomId: request.documentLedger[0].id,
        }];
        Object.defineProperty(analysis, LATTICE_FITTED_ANALYSIS_CONTEXT, {
          enumerable: false,
          value: Object.freeze({ analysisAtomLimit: 24, documentLedgerAtomIds: Object.freeze([]) }),
        });
      }
      return analysis;
    },
  });
  const result = await runTextToLattice(opaqueWords(90), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.ok(adapter.calls.analyze > 2);
  assert.equal(adapter.calls.generate, 0);

  const generatedAtomCounts = [];
  const capped = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      Object.defineProperty(analysis, LATTICE_FITTED_ANALYSIS_CONTEXT, {
        enumerable: false,
        value: Object.freeze({ analysisAtomLimit: 1, documentLedgerAtomIds: Object.freeze([]) }),
      });
      return analysis;
    },
    generate(request) {
      generatedAtomCounts.push(request.analysis.passages.flatMap(({ atoms }) => atoms).length);
      return rawCandidate(request);
    },
  });
  const cappedResult = await runTextToLattice(opaqueWords(14), { adapter: capped });
  assert.equal(cappedResult.status, "translated");
  assert.ok(capped.calls.analyze > 2);
  assert.ok(generatedAtomCounts.length > 0 && generatedAtomCounts.every((count) => count <= 1));

  const indivisible = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysisWithAtomCount(request, 2);
      Object.defineProperty(analysis, LATTICE_FITTED_ANALYSIS_CONTEXT, {
        enumerable: false,
        value: Object.freeze({ analysisAtomLimit: 1, documentLedgerAtomIds: Object.freeze([]) }),
      });
      return analysis;
    },
  });
  const indivisibleResult = await runTextToLattice("word", { adapter: indivisible });
  assert.equal(indivisibleResult.status, "unable-to-attempt");
  assert.equal(indivisibleResult.text, null);
  assert.equal(indivisible.calls.generate, 0);
});

test("host normalization enforces its assigned atom cap and forbids fitted-context widening", async () => {
  const source = "A visitor places a blue notebook on the desk, reads the first page, and closes it.";
  const omitted = scriptedAdapter({
    analyze(request) {
      return rawAnalysisWithAtomCount(request, request.analysisAtomLimit + 1);
    },
  });
  const omittedResult = await runTextToLattice(source, { adapter: omitted });
  assert.equal(omittedResult.status, "unable-to-attempt");
  assert.equal(omitted.calls.generate, 0);

  const widened = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request);
      Object.defineProperty(analysis, LATTICE_FITTED_ANALYSIS_CONTEXT, {
        enumerable: false,
        value: Object.freeze({
          analysisAtomLimit: request.analysisAtomLimit + 1,
          documentLedgerAtomIds: Object.freeze([]),
        }),
      });
      return analysis;
    },
  });
  const widenedResult = await runTextToLattice(source, { adapter: widened });
  assert.equal(widenedResult.status, "unable-to-attempt");
  assert.equal(widened.calls.generate, 0);
});

test("fine-grained literal spans preserve exact URL, quantity, and code while surrounding tokens rewrite", async () => {
  const source = "ua ub https://x.invalid/p uc 17kg ud `q_x()` ue uf ug uh";
  let exactEvidence;
  const adapter = scriptedAdapter({
    analyze(request) {
      const passage = request.batch.passages[0];
      const spans = request.sourceSpans[0].spans;
      const coarse = spans.filter(({ kind }) => kind === "source").map(({ id }) => id);
      const literals = new Map(spans.filter(({ kind }) => kind === "literal").map((span) => [span.literalType, span.id]));
      return {
        documentKind: "technical",
        passages: [{
          passageId: passage.id,
          discourseFunction: "d0",
          layer: "operative",
          disposition: "rewrite",
          rationale: "r0",
          atoms: [
            ...coarse.map((spanId, index) => ({
              id: `context${index}`,
              kind: ["state", "object", "unit"][index % 3],
              value: `v0_${index}`,
              priority: "semantic",
              preservation: "equivalent",
              evidenceSpanIds: [spanId],
              links: [],
            })),
            { id: "url", kind: "object", value: "v1", priority: "hard", preservation: "exact", evidenceSpanIds: [literals.get("url")], links: [] },
            { id: "quantity", kind: "quantity", value: "v2", priority: "hard", preservation: "exact", evidenceSpanIds: [literals.get("quantity")], links: [] },
            { id: "code", kind: "other", value: "v3", priority: "hard", preservation: "exact", evidenceSpanIds: [literals.get("inline-code")], links: [] },
          ],
          ambiguityAtomIds: [],
          conformanceCriteria: [],
          conformanceEvidenceSpanIds: [],
          conformanceAssertions: [],
        }],
        questions: [],
      };
    },
    generate(request) {
      exactEvidence = request.analysis.passages[0].atoms
        .filter(({ preservation }) => preservation === "exact")
        .flatMap(({ evidence }) => evidence.map(({ text }) => text));
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(exactEvidence, ["https://x.invalid/p", "17kg", "`q_x()`"]);
  for (const literal of exactEvidence) assert.ok(result.text.includes(literal));
  assert.notEqual(result.text, source);
});

test("model messages distinguish literal spans from lossless source spans", () => {
  const [passage] = segmentLatticeSource("ua https://x.invalid/p ub");
  const batch = batchLatticePassages([passage])[0];
  const sourceSpans = latticeSourceSpansForBatch(batch);
  const serialized = analysisMessages({
    batch,
    sourceSpans,
    context: { preceding: null, following: null },
    documentLedger: [],
    clarificationAnswers: [],
  }).map(({ content }) => content).join("\n");
  assert.match(serialized, /\["p0001:s01","source","ua "\]/u);
  assert.match(serialized, /\["p0001:l01","literal","url","https:\/\/x\.invalid\/p"\]/u);
  assert.match(serialized, /\["p0001:s02","source"," ub"\]/u);
  assert.equal(serialized.match(/https:\/\/x\.invalid\/p/gu)?.length, 1);
});

test("document kind, discourse function, and realization rationale reach every drafting and checking stage", () => {
  const batch = { id: "b001", passages: [{ id: "p0001", text: "Teams close the gate after inspection.", wordCount: 7 }] };
  const sourceSpans = [{
    passageId: "p0001",
    spans: [{ id: "p0001:s01", kind: "source", passageId: "p0001", startUtf16: 0, endUtf16: 38, text: batch.passages[0].text }],
  }];
  const plan = {
    passageId: "p0001",
    discourseFunction: "coordinates a conditional closure sequence",
    layer: "operative",
    disposition: "rewrite",
    rationale: "make the supported actor, condition, and order directly navigable",
    atoms: [{
      id: "b001:a1", kind: "action", value: "close after inspection", priority: "hard", preservation: "equivalent",
      evidenceSpanIds: ["p0001:s01"], evidence: [], links: [],
    }],
    ambiguityAtomIds: [], conformanceCriteria: [], conformanceEvidenceSpanIds: [], conformanceAssertions: [],
  };
  const analysis = { documentKind: "instruction", passages: [plan], questions: [] };
  const candidate = { passages: [{ passageId: "p0001", layer: "operative", text: "After inspection, teams close the gate.", preservedAtomIds: ["b001:a1"] }] };
  const verification = { decision: "repair", gates: { clarity: false }, passages: [], issues: [], questions: [] };
  const request = { batch, sourceSpans, analysis, candidate, verification, documentLedger: [], deterministicFindings: [] };
  for (const factory of [candidateMessages, verificationMessages, repairMessages]) {
    const contract = factory(request).map(({ content }) => content).join("\n");
    assert.match(contract, /instruction/u);
    assert.match(contract, /coordinates a conditional closure sequence/u);
    assert.match(contract, /make the supported actor, condition, and order directly navigable/u);
    assert.doesNotMatch(contract, /Each sentenceJoins entry/u);
    const joined = factory({ ...request,
      sentenceContinuations: [{ left: "previous", right: "p0001", before: "Across the basin", gap: " ", after: "repairs began." }],
      assembledContext: { preceding: { passageId: "previous", sourceExcerpt: "Across the basin", candidateExcerpt: "Across the basin", separatorBefore: "", separatorAfter: " " },
        following: null, protectedSource: [] },
    });
    assert.match(joined[0].content, /governing verb/u);
    assert.match(joined[1].content, /Across the basin repairs began/u);
  }
});

test("literal extraction remains bounded and non-throwing at its maximum", async () => {
  const source = `u ${Array.from({ length: 60 }, () => "``").join(" ")}`;
  const [passage] = segmentLatticeSource(source);
  assert.doesNotThrow(() => latticeSourceSpansForPassage(passage));
  assert.doesNotThrow(() => latticeLiteralSpansForPassage(passage));
  assert.ok(latticeLiteralSpansForPassage(passage).length <= 24);
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(result.text);
});

test("exact literal multisets allow structural reordering while preserving counts", () => {
  const source = "ua 3kg ub 7kg https://x.invalid/a `q_a()` AB-17 [za](https://x.invalid/z) uc";
  const candidate = "vc [za](https://x.invalid/z) AB-17 7kg `q_a()` vb https://x.invalid/a 3kg va";
  const findings = deterministicDocumentReview(source, candidate);
  assert.deepEqual(findings, []);
});

test("quantity lists ignore layout spacing and spaced short numerals are not phone literals", () => {
  const source = "ua 1, 2, 3, 4; > 7 kg; 9-11ms ub";
  const candidate = "vb 9 - 11ms; 4, 3, 2, 1; >7kg va";
  assert.deepEqual(deterministicDocumentReview(source, candidate), []);
  const [passage] = segmentLatticeSource(source);
  const literals = latticeLiteralSpansForPassage(passage);
  assert.equal(literals.some(({ literalType }) => literalType === "phone"), false);
  assert.deepEqual(
    literals.filter(({ literalType }) => literalType === "quantity").map(({ text }) => text),
    ["1, 2, 3, 4; > 7 kg; 9-11ms"],
  );
});

test("literal detection does not bind URL punctuation, comparison prose, or following adjectives", () => {
  const source = "ua https://x.invalid/p). ub x < y > z 17 bright tokens uc";
  const candidate = "vc bright tokens number 17; z exceeds y; vb https://x.invalid/p! va";
  assert.deepEqual(deterministicDocumentReview(source, candidate), []);
  const [passage] = segmentLatticeSource(source);
  const literals = latticeLiteralSpansForPassage(passage);
  assert.equal(literals.find(({ literalType }) => literalType === "url").text, "https://x.invalid/p");
  assert.equal(literals.some(({ literalType }) => literalType === "markup"), false);
  assert.equal(literals.find(({ literalType }) => literalType === "quantity").text, "17");
});

test("protected dialogue and operative instructions stay exact, ordered, and locally scoped", () => {
  const source = "Intro can change. ‘If there’s smoke, crawl low.’ If smoke appears, crawl low and call 911. Ending can change.";
  assert.deepEqual(latticeProtectedLiteralMatches(source).map(({ literalType, text }) => ({ literalType, text })), [
    { literalType: "protected-dialogue", text: "‘If there’s smoke, crawl low.’" },
    { literalType: "protected-instruction", text: "If smoke appears, crawl low and call 911." },
  ]);
  assert.deepEqual(latticeLiteralSpansForPassage({ id: "p1", text: source })
    .filter(({ literalType }) => literalType.startsWith("protected-"))
    .map(({ literalType, text }) => ({ literalType, text })), [
    { literalType: "protected-dialogue", text: "‘If there’s smoke, crawl low.’" },
    { literalType: "protected-instruction", text: "If smoke appears, crawl low and call 911." },
  ]);

  const safeRewrite = "Opening prose differs. ‘If there’s smoke, crawl low.’ If smoke appears, crawl low and call 911. Closing prose differs.";
  assert.equal(deterministicDocumentReview(source, safeRewrite)
    .some(({ id }) => id.startsWith("deterministic-protected-literal")), false);
  for (const candidate of [
    source.replace("crawl low.’", "stand tall.’"),
    source.replace("crawl low and call 911", "stand tall and call 911"),
  ]) {
    assert.ok(deterministicDocumentReview(source, candidate)
      .some(({ id }) => id === "deterministic-protected-literal"));
  }

  assert.ok(deterministicDocumentReview("“First.”\n“Second.”", "“Second.”\n“First.”")
    .some(({ id }) => id === "deterministic-protected-literal-order"));
});

test("direct instructions containing dialogue remain operative without overprotecting quoted commands or dimensions", () => {
  for (const source of [
    "Seek medical care if she says “pain.”",
    "Call emergency services when the sign says “fire.”",
    "Keep the ramp clear when the sign says “open.”",
  ]) {
    assert.deepEqual(latticeProtectedLiteralMatches(source).map(({ literalType }) => literalType), ["protected-instruction"]);
  }
  assert.deepEqual(latticeProtectedLiteralMatches("The sign says “Call emergency services.”")
    .map(({ literalType }) => literalType), ["protected-dialogue"]);
  for (const source of [
    "Contact between surfaces produced heat.",
    "Press coverage continued throughout the day.",
    "Tap water remained available.",
    "The 6\" pipe and 8\" pipe remain.",
  ]) {
    assert.deepEqual(latticeProtectedLiteralMatches(source), []);
  }
});

test("same-kind exact literal bundles remain complete and model-citable", async () => {
  const source = `${opaqueWords(10)} ${Array.from({ length: 49 }, (_, index) => `\`q_${String(index).padStart(2, "0")}\``).join(" ")}`;
  const passages = segmentLatticeSource(source);
  assert.ok(passages.length >= 1);
  assert.ok(passages.every((passage) => latticeLiteralSpanScanForPassage(passage).complete));
  const batches = batchLatticePassages(passages);
  const citedLiterals = batches.flatMap((batch) => latticeSourceSpansForBatch(batch))
    .flatMap(({ spans }) => spans.filter(({ kind }) => kind === "literal"));
  assert.ok(citedLiterals.length >= 1 && citedLiterals.length <= 24);
  for (let index = 0; index < 49; index += 1) {
    assert.ok(citedLiterals.some(({ text }) => text.includes(`q_${String(index).padStart(2, "0")}`)));
  }
  assert.ok(batches.every((batch) => (
    latticeSourceSpansForBatch(batch).flatMap(({ spans }) => spans.filter(({ kind }) => kind === "literal")).length <= 24
  )));
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      analyze(request) {
        const analysis = rawAnalysisWithAtomCount(request, request.analysisAtomLimit);
        analysis.passages = analysis.passages.map((plan) => {
          const sourcePassage = request.batch.passages.find(({ id }) => id === plan.passageId);
          if (sourcePassage.text.replace(/`[^`]*`/gu, "").trim()) return plan;
          const spans = request.sourceSpans.find(({ passageId }) => passageId === plan.passageId).spans;
          return {
            ...plan,
            disposition: "retain-if-conformant",
            conformanceCriteria: requiredConformanceCriteria(plan.layer),
            conformanceEvidenceSpanIds: spans.map(({ id }) => id),
            conformanceAssertions: requiredConformanceCriteria(plan.layer).map((criterion) => ({
              criterion,
              evidenceSpanIds: spans.map(({ id }) => id),
            })),
          };
        });
        return analysis;
      },
    }),
  });
  assert.equal(result.status, "translated");
});

test("mixed exact literals compact without permitting a boundary inside a full-source literal", () => {
  const unit = "<b>`!`[!](#)";
  const source = Array.from({ length: 700 }, () => unit).join(" ");
  const preflight = preflightLatticeInput(source);
  assert.equal(preflight.wordCount, 700);
  assert.ok(preflight.batches.length <= 32);
  const literalTexts = ["<b>", "`!`", "[!](#)"];
  for (let cursor = 0; cursor < source.length;) {
    const unitStart = source.indexOf(unit, cursor);
    if (unitStart < 0) break;
    let literalCursor = unitStart;
    for (const literal of literalTexts) {
      const start = source.indexOf(literal, literalCursor);
      const end = start + literal.length;
      const containers = preflight.passages.filter((passage) => (
        passage.startUtf16 <= start && passage.endUtf16 >= end
      ));
      assert.equal(containers.length, 1, `${literal} at ${start}`);
      assert.equal(source.slice(start, end), literal);
      literalCursor = end;
    }
    cursor = unitStart + unit.length;
  }
  assert.ok(preflight.passages.every(({ text }) => (text.match(/`/gu)?.length ?? 0) % 2 === 0));
});

test("wordless combining separators cannot multiply alternating exact-literal work groups", () => {
  const source = Array.from({ length: 1_200 }, (_, index) => (
    `${index % 24 === 0 ? "w " : ""}${index % 2 === 0 ? "<!---->" : "`!`"}\u0301`
  )).join("");
  assert.equal(source.length, 7_300);
  assert.equal(countLatticeWords(source), 50);
  const preflight = preflightLatticeInput(source);
  assert.ok(preflight.passages.length <= LATTICE_PASSAGE_LIMIT);
  assert.ok(preflight.batches.length <= 32);
  assert.ok(preflight.passages.every(({ text }) => (text.match(/`/gu)?.length ?? 0) % 2 === 0));
});

test("the local JSON parser accepts only Qwen's exact empty-thinking prefix", () => {
  const expected = { k: 1 };
  assert.deepEqual(
    parseLocalLatticeJsonObject(`<think>\n\n</think>\n\n${JSON.stringify(expected)}`),
    expected,
  );
  assert.throws(() => parseLocalLatticeJsonObject(`<think>x</think>${JSON.stringify(expected)}`), SyntaxError);
  assert.throws(() => parseLocalLatticeJsonObject(`~~~${JSON.stringify(expected)}~~~`), SyntaxError);
});

test("each compact schema guide identifies its binding root shape", () => {
  for (const schema of [ANALYSIS_SCHEMA, REANALYSIS_SCHEMA, CANDIDATE_SCHEMA, VERIFICATION_SCHEMA]) {
    const guide = LATTICE_SCHEMA_GUIDES.get(schema);
    assert.equal(typeof guide, "string");
    assert.ok(guide.length < 1_000);
    for (const key of schema.required) assert.ok(guide.includes(key), `schema guide omitted root key ${key}`);
    assert.ok(collectSchemaEnums(schema).size > 0);
  }
});

test("materiality rejects presentation-only edits and admits a real lexical or syntactic change", () => {
  const source = opaqueWords(20);
  const presentationOnly = source.split(" ").join(" \n  ");
  const oneToken = source.split(" ");
  oneToken[9] = "v0009";
  const threshold = source.split(" ");
  threshold[3] = "v0003";
  threshold[9] = "v0009";
  threshold[15] = "v000f";
  assert.equal(materiallyDifferent(source, presentationOnly), false);
  assert.equal(materiallyDifferent(source, oneToken.join(" ")), true);
  assert.equal(materiallyDifferent(source, threshold.join(" ")), true);
  assert.equal(materiallyDifferent("We don’t pause here.", "we don't pause here"), false);
  assert.equal(materiallyDifferent("Straße remains open.", "STRASSE REMAINS OPEN."), false);
  assert.equal(materiallyDifferent("İstanbul remains open.", "istanbul remains open."), false);
  assert.equal(materiallyDifferent("co\u00ADoperate here", "cooperate here"), false);
  assert.equal(materiallyDifferent("section·name remains", "section・name remains"), false);
  assert.equal(materiallyDifferent("well-being remains", "well being remains"), false);
  assert.equal(materiallyDifferent("co-operate now", "cooperate now"), false);
  assert.equal(materiallyDifferent("we’ll proceed", "weʼll proceed"), false);
  assert.equal(materiallyDifferent("Stable markers remain.", "* Stable markers remain."), false);
  assert.equal(materiallyDifferent("Stable markers remain.", "> Stable markers remain."), false);
  assert.equal(materiallyDifferent("Stable markers remain.", "Stable markers remain:"), false);
  assert.equal(materiallyDifferent("Route marker ✈ remains.", "Route marker ✈️ remains."), false);
  assert.equal(materiallyDifferent("Route marker ✈️ remains.", "Route marker ✈ remains."), false);
  assert.equal(materiallyDifferent("Alpha beta", "Ⓐⓛⓟⓗⓐ ⓑⓔⓣⓐ"), false);
  assert.equal(materiallyDifferent("Alpha beta", "A⃝l⃝p⃝h⃝a⃝ b⃝e⃝t⃝a⃝"), false);
  assert.equal(materiallyDifferent("Alpha beta", "A̶l̶p̶h̶a̶ b̶e̶t̶a̶"), false);
  for (const [left, right] of [
    ["Alpha", "Al\u034Fpha"],
    ["café", "cafe\u034F\u0301"],
    ["ᠠ", "ᠠ\u180B"],
    ["ក", "ក\u17B4"],
    ["가", "가\u115F"],
    ["1", "1\uFE0F\u20E3"],
  ]) {
    assert.equal(materiallyDifferent(left, right), false, `${left} -> ${right}`);
    assert.equal(materiallyDifferent(right, left), false, `${right} -> ${left}`);
  }
  for (const [left, right] of [
    ["ano", "año"],
    ["كتب", "كَتب"],
    ["ספר", "סֵפר"],
    ["क", "कि"],
    ["は", "は\u3099"],
    ["x", "x\u20D7"],
  ]) {
    assert.equal(materiallyDifferent(left, right), true, `${left} -> ${right}`);
    assert.equal(materiallyDifferent(right, left), true, `${right} -> ${left}`);
  }
  for (const mark of ["\u0305", "\u0332", "\u0333", "\u0334", "\u0335", "\u0336", "\u0337", "\u0338", "\u033F",
    "\u20D2", "\u20D3", "\u20DD", "\u20DE", "\u20DF", "\u20E0", "\u20E2", "\u20E3", "\u20E4", "\u20E5", "\u20E6", "\u20EB"]) {
    const decorated = [..."Alpha beta"].map((character) => character === " " ? character : `${character}${mark}`).join("");
    assert.equal(materiallyDifferent("Alpha beta", decorated), false,
      `added presentation mark U+${mark.codePointAt(0).toString(16).toUpperCase()}`);
    assert.equal(materiallyDifferent(decorated, "Alpha beta"), false,
      `removed presentation mark U+${mark.codePointAt(0).toString(16).toUpperCase()}`);
  }
  assert.deepEqual(deterministicDocumentReview("Stable markers remain.", "* Stable markers remain."), []);
  assert.deepEqual(deterministicDocumentReview("Stable markers remain.", "> Stable markers remain."), []);
  assert.deepEqual(deterministicDocumentReview("Stable markers remain.", "Stable markers remain:"), []);
  assert.deepEqual(deterministicDocumentReview("Route marker ✈ remains.", "Route marker ✈️ remains."), []);
  for (const [left, right] of [
    ["Set x < y.", "Set x > y."],
    ["Charge = 5 units.", "Charge ≠ 5 units."],
    ["Use x <= y.", "Use x ≤ y."],
    ["Use x - y.", "Use x − y."],
    ["Open the gate.", "Open *the* gate."],
    ["Open the gate.", "**Open the gate.**"],
    ["Open the gate.", "Open ~the~ gate."],
    ["Open the gate.", "Open /the/ gate."],
    ["Open the gate.", "Open |the| gate."],
    ["Open the gate.", "Open &the& gate."],
    ["Open the gate.", "Open +the+ gate."],
    ["Open the gate.", "Open =the= gate."],
    ["Open the gate.", "Open ^the^ gate."],
    ["Open the gate.", "Open %the% gate."],
    ["Open the gate.", "Open ::the:: gate."],
    ["Open the gate.", "Open_the_gate."],
    ["Open the gate.", "'Open the gate."],
    ["Open the gate.", "Open the gate.'"],
    ["Open the gate.", "'Open the gate.'"],
    ["Open the gate.", "''Open the gate.''"],
    ["Open the gate.", "´Open the gate.´"],
    ["Open the gate.", "¨Open the gate.¨"],
    ["Open the gate.", "¯Open the gate.¯"],
    ["Open the gate.", "´Open the gate.´"],
    ["Open the gate.", "‾Open the gate.‾"],
    ["Open the gate.", "™Open the gate.™"],
    ["Open the gate.", "ⒶOpen the gate.Ⓐ"],
  ]) {
    for (const [sourceValue, candidateValue] of [[left, right], [right, left]]) {
      assert.equal(materiallyDifferent(sourceValue, candidateValue), false,
        `${sourceValue} -> ${candidateValue}`);
      assert.deepEqual(deterministicDocumentReview(sourceValue, candidateValue), [],
        `${sourceValue} -> ${candidateValue}`);
    }
  }
  let presentationMarkCount = 0;
  let defaultIgnorableCount = 0;
  for (let codePoint = 0; codePoint <= 0x10ffff; codePoint += 1) {
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) continue;
    const mark = String.fromCodePoint(codePoint);
    if (/[\p{P}\p{S}]/u.test(mark)) {
      presentationMarkCount += 1;
      for (const [sourceValue, candidateValue] of [
        ["Stable wording remains.", `Sta${mark}ble wording remains.`],
        [`Sta${mark}ble wording remains.`, "Stable wording remains."],
      ]) {
        assert.equal(materiallyDifferent(sourceValue, candidateValue), false,
          `presentation-only U+${codePoint.toString(16).toUpperCase()}: ${sourceValue} -> ${candidateValue}`);
      }
    }
    if (/\p{Default_Ignorable_Code_Point}/u.test(mark)) {
      defaultIgnorableCount += 1;
      for (const [sourceValue, candidateValue] of [
        ["Stable wording remains.", `Sta${mark}ble wording remains.`],
        [`Sta${mark}ble wording remains.`, "Stable wording remains."],
      ]) {
        assert.equal(materiallyDifferent(sourceValue, candidateValue), false,
          `default-ignorable U+${codePoint.toString(16).toUpperCase()}: ${sourceValue} -> ${candidateValue}`);
      }
    }
  }
  assert.ok(presentationMarkCount > 9_000);
  assert.equal(defaultIgnorableCount, 4_174);
  for (const [left, right] of [
    ["Open the stable gate.", "Open the sta™ble gate!"],
    ["Open the stable gate.", "Open the sta★ble gate"],
    ["Open the stable gate:", "Open the sta*ble gate."],
    ["Open (the) stable gate.", "Open the sta™ble gate."],
  ]) {
    for (const [sourceValue, candidateValue] of [[left, right], [right, left]]) {
      assert.equal(materiallyDifferent(sourceValue, candidateValue), false,
        `${sourceValue} -> ${candidateValue}`);
      assert.deepEqual(deterministicDocumentReview(sourceValue, candidateValue), [],
        `${sourceValue} -> ${candidateValue}`);
    }
  }
  assert.equal(materiallyDifferent("Area is m².", "Area is m2."), true);
  assert.equal(materiallyDifferent("Route A/B.", "Route C+B."), true);
  assert.equal(materiallyDifferent("therapist", "the rapist"), true);
  for (const [left, right] of [
    ["we'll proceed", "well proceed"],
    ["can't proceed", "cant proceed"],
    ["Set x-y.", "Set xy."],
    ["Set x−y.", "Set xy."],
    ["Use x*y.", "Use xy."],
    ["Keep A:B.", "Keep AB."],
    ["re-sign the form", "resign the form"],
    ["resign", "re-sign"],
    ["recover", "re-cover"],
    ["unionized", "un-ionized"],
    ["therapist", "the-rapist"],
    ["cannot", "can-not"],
  ]) {
    assert.equal(materiallyDifferent(left, right), false, `${left} -> ${right}`);
    assert.equal(materiallyDifferent(right, left), false, `${right} -> ${left}`);
  }
  assert.equal(materiallyDifferent("resign", "re sign"), true);
  assert.equal(materiallyDifferent("cannot", "can not"), true);
  assert.equal(materiallyDifferent("i remains", "ı remains"), true);
  assert.equal(materiallyDifferent("Alpha follows Beta.", "Beta follows Alpha."), true);
  assert.equal(materiallyDifferent("Stable markers remain.", "* Durable markers remain."), true);
  assert.equal(materiallyDifferent("Alpha follows Beta.", "Beta follows Alpha:"), true);
  assert.equal(materiallyDifferent("Route marker ✈ remains.", "Route marker ✈️ changed."), true);
  for (const length of [5, 20, 36]) {
    const words = opaqueWords(length).split(" ");
    const changed = [...words];
    changed[Math.floor(length / 2)] = `v${length}`;
    assert.equal(materiallyDifferent(words.join(" "), changed.join(" ")), true);
  }
});

test("only newly broken result clauses and newly doubled source phrases fail syntax review", () => {
  const original = "The latch slipped, so they were late.";
  const clause = "the parcel had to travel through the sorting office again";
  const source = `After the label tore, ${clause}.`;
  const checks = (before, after) => [
    deterministicPassageReview({ id: "p", text: before, wordCount: countLatticeWords(before) },
      { layer: "interpretive", disposition: "rewrite", atoms: [] },
      { text: after, layer: "interpretive", preservedAtomIds: [] }),
    deterministicDocumentReview(before, after),
  ].map(findings => findings.map(deterministicFindingRule));
  for (const findings of checks(original, "The latch slipped, leaving they were late.")) assert.ok(findings.includes("D47"));
  for (const acceptable of [
    "The latch slipped, leaving them late.", "Leaving, they were late.", "The latch slipped, ensuring they were late.",
    "The latch having slipped, they were late.", "They were late because the latch slipped.",
  ]) for (const findings of checks(original, acceptable)) assert.ok(!findings.includes("D47"));
  const quotation = "“It slipped, leaving they were late.”";
  for (const findings of checks("Read " + quotation, "She read " + quotation)) assert.ok(!findings.includes("D47"));
  for (const findings of checks(source, `Since the label tore, ${clause} ${clause}.`)) assert.ok(findings.includes("D48"));
  for (const findings of checks(source, `Since the address label tore, ${clause}.`)) assert.ok(!findings.includes("D48"));
  for (const findings of checks(`Before: ${clause}, and ${clause}.`, `After: ${clause}, and ${clause}.`)) assert.ok(!findings.includes("D48"));
  const proposition = "she carried the fabric up the stairs to the sewing room";
  for (const findings of checks(`Ali said while ${proposition} that she was doing exactly that.`,
    `While ${proposition}, Ali said ${proposition}.`)) assert.ok(!findings.includes("D48"));
  for (const findings of checks(`She explained that ${clause}. He said the same thing.`,
    `She explained that ${clause}, and he said ${clause}.`)) assert.ok(!findings.includes("D48"));
});

test("modifiers stay attached to a single direct object when a qualifying clause is rewritten", () => {
  const source = "The technician inspects the bracket for which no tolerance was specified.";
  const check = (before, after) => [
    deterministicPassageReview({ id: "p", text: before, wordCount: countLatticeWords(before) },
      { layer: "interpretive", disposition: "rewrite", atoms: [] },
      { text: after, layer: "interpretive", preservedAtomIds: [] }),
    deterministicDocumentReview(before, after),
  ].map(items => items.some(item => deterministicFindingRule(item) === "D47"));
  const broken = "The technician inspects the bracket a component not yet certified by engineering.";
  assert.deepEqual(check(source, broken), [true, true]);
  assert.deepEqual(check("She examines the rail along which the carriage moves.",
    "She examines the rail a beam being replaced by volunteers."), [true, true]);
  for (const valid of [
    "The technician inspects a component not yet certified by engineering.",
    "The technician inspects the bracket, a component not yet certified by engineering.",
    "The technician inspects the bracket that engineering has yet to certify.",
    "The technician inspects the bracket a specialist not yet licensed can certify.",
    "The technician inspects the bracket a specialist never certified.",
    "The technician inspects the bracket a specialist has not yet certified.",
    "The technician inspects the bracket a specialist had not yet certified.",
    "The technician inspects the bracket a specialist recalls being assigned.",
    "The technician inspects the bracket a specialist expects to be issued.",
  ]) assert.deepEqual(check(source, valid), [false, false]);
  assert.deepEqual(check("She gave the foreman for whom she worked a pass.", "She gave the foreman a pass not yet signed."), [false, false]);
  assert.deepEqual(check(source + " The manual quotes: “" + broken + "”",
    "The revised manual quotes: “" + broken + "”"), [false, false]);
});

test("a long sentence splits at a nearby coordination without separating a modifier from its noun", () => {
  const lead = opaqueWords(32);
  const source = lead + " and narrow painted shutters caught the afternoon light above the courtyard.";
  const passages = segmentLatticeSource(source);
  assert.equal(passages.length, 2);
  assert.equal(passages[0].text, lead);
  assert.ok(passages[1].text.startsWith("and narrow painted shutters"));
  assert.equal(source.slice(passages[0].startUtf16, passages[1].endUtf16), source);
  assert.ok(passages.every(p => p.wordCount <= 36));
});

test("long-job syntax and editorial repairs preserve neighboring drafts and still require the independent document check", async () => {
  const phrase = "separate envelopes hold the spare keys for each platform";
  const rest = Array.from({ length: 28 }, (_, i) => opaqueWords(20, "q" + i + "u"));
  for (const [original, broken, fixed, rule] of [
    ["The signal changed, so they were early.", "The signal changed, forcing they were early.", "They were early because the signal changed.", "D47"],
    ["We describe the oven in which we have baked.", "We describe the oven a stove not yet cleaned.", "We describe the oven we used for baking.", "D47"],
    [`At the desk, ${phrase}.`, `Behind the desk, ${phrase} ${phrase}.`, `At the desk, each platform has its spare keys in a separate envelope.`, "D48"],
    ["Our decision, which we could reconsider if the pulley slipped, was to lower the basket.",
      "Our plan, which we could revisit if the pulley slipped, was to lower the basket.",
      "We decided to lower the basket. If the pulley slipped, we could reconsider.", "D49"],
  ]) {
    const plan = preflightLatticeInput([original, ...rest].join("\n\n"), { providerCallLimit: 32 });
    const first = plan.batches[0];
    let repairs = 0, reviews = 0, certificates = 0;
    const adapter = scriptedAdapter({
      generate(request) {
        const draft = rawCandidate(request);
        if (request.batch === first) draft.passages[0].text = broken;
        return draft;
      },
      repair(request) {
        const draft = rawCandidate(request);
        if (request.batch === first) {
          repairs++;
          assert.ok(request.deterministicFindings.some(f => deterministicFindingRule(f) === rule));
          draft.passages[0].text = fixed;
          draft.passages[1].text += " unrelated";
        }
        return draft;
      },
      verify(request) {
        if (request.batch === first) {
          reviews++;
          assert.equal(request.candidate.passages[0].text, fixed);
          assert.ok(!request.candidate.passages[1].text.includes("unrelated"));
        }
      },
      certify() { certificates++; },
    });
    const result = await executeLatticePlan(plan, { adapter, providerCallLimit: 64 });
    assert.equal(result.status, "translated");
    assert.equal(repairs, 1);
    assert.ok(reviews > 0 && certificates > 0);
  }
});

test("question speech acts cannot move between unchanged propositions", () => {
  const source = "Alpha? Beta.";
  const candidate = "Alpha. Beta?";
  assert.ok(deterministicDocumentReview(source, candidate)
    .some(({ id }) => id === "document-speech-act"));
  assert.ok(deterministicPassageReview(
    { id: "p1", text: source, wordCount: 2 },
    { layer: "interpretive", disposition: "rewrite", atoms: [] },
    { text: candidate, layer: "interpretive", preservedAtomIds: [] },
  ).some(({ id }) => id === "candidate-speech-act"));
  assert.ok(deterministicDocumentReview("Really?!", "Really.")
    .some(({ id }) => id === "document-speech-act"));
  assert.equal(deterministicDocumentReview("هل وصل؟", "هل وصل?")
    .some(({ id }) => id === "document-speech-act"), false);
  assert.equal(deterministicDocumentReview(
    "Does https://x.invalid/?q=1 work?",
    "Will https://x.invalid/?q=1 work?",
  ).some(({ id }) => id === "document-speech-act"), false);
});

test("direction-isolate controls are deterministic preservation boundaries", () => {
  assert.ok(deterministicDocumentReview("Anchor remains.", "Marker\u2066 remains.")
    .some(({ id }) => id === "document-bidi-isolates"));
  assert.ok(deterministicDocumentReview("word\u2066term\u2069 remains", "word term changes")
    .some(({ id }) => id === "document-bidi-sequence"));
  assert.ok(deterministicDocumentReview("A \u2066B\u2069 C", "A B \u2066C\u2069")
    .some(({ id }) => id === "document-bidi-sequence"));
});

test("generated boundary-size inputs reach atomization, material generation, and verification", async () => {
  for (const wordCount of [1, 5, 6, 13, 14, 36, 37, LATTICE_WORD_LIMIT]) {
    const adapter = scriptedAdapter();
    const source = opaqueWords(wordCount);
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "translated", `word count ${wordCount}`);
    assert.ok(result.revisedPassageCount > 0, `word count ${wordCount}`);
    assert.notEqual(result.text, source, `word count ${wordCount}`);
    assert.ok(adapter.calls.analyze > 0, `word count ${wordCount}`);
    assert.equal(adapter.calls.generate, adapter.calls.analyze, `word count ${wordCount}`);
    assert.equal(adapter.calls.verify, adapter.calls.analyze, `word count ${wordCount}`);
  }
});

test("zero-word punctuation runs cannot expand model work", async () => {
  const source = `u${".\n".repeat(24_999)}`;
  const adapter = scriptedAdapter();
  const started = performance.now();
  await assert.rejects(() => runTextToLattice(source, { adapter }), RangeError);
  const elapsed = performance.now() - started;
  assert.deepEqual(adapter.calls, { analyze: 0, generate: 0, verify: 0, repair: 0 });
  assert.ok(elapsed < 1_000, `bounded punctuation preprocessing took ${elapsed.toFixed(1)}ms`);
});

test("seven hundred one-word lines coalesce without rejecting valid text", async () => {
  const source = Array.from({ length: LATTICE_WORD_LIMIT }, (_, index) => `u${index.toString(36)}`).join("\n");
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(result.passageCount < LATTICE_WORD_LIMIT / 4);
  assert.ok(adapter.calls.analyze < 30);
});

test("seven hundred paragraph boundaries compact losslessly within the passage ceiling", async () => {
  const words = Array.from({ length: LATTICE_WORD_LIMIT }, (_, index) => `u${index.toString(36)}`);
  for (const separator of ["\n\n", "\r\n\r\n", "\u2029"]) {
    const source = words.join(separator);
    const preflight = preflightLatticeInput(source);
    assert.ok(preflight.passages.length <= LATTICE_PASSAGE_LIMIT);
    assert.ok(preflight.batches.length <= 32);
    assert.equal(reassembleLatticeSource(
      source,
      preflight.passages,
      new Map(preflight.passages.map((passage) => [passage.id, passage.text])),
    ), source);
  }

  const source = words.join("\n\n");
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(result.text.match(/\n\n/gu)?.length, LATTICE_WORD_LIMIT - 1);
});

test("internal paragraph boundaries remain a host-enforced invariant after compaction", async () => {
  const source = Array.from(
    { length: LATTICE_WORD_LIMIT },
    (_, index) => `u${index.toString(36)}`,
  ).join("\n\n");
  assert.ok(deterministicDocumentReview(source, source.replace(/\n+/gu, " "))
    .some(({ id }) => id === "document-boundaries"));

  let certificationCalls = 0;
  const collapseBoundaries = (request) => ({
    passages: rawCandidate(request).passages.map((passage) => ({
      ...passage,
      text: passage.text.replace(/\r\n|\r|\n|\u2028|\u2029/gu, " "),
    })),
  });
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      generate: collapseBoundaries,
      repair: collapseBoundaries,
      certify() {
        certificationCalls += 1;
      },
    }),
  });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assertCandidateWithheld(result);
  assert.equal(certificationCalls, 0);
});

test("unchanged unique language cannot cross a structural boundary", async () => {
  const source = "Anchor waits here.\nMarker leaves soon.";
  const candidate = "Marker stays here.\nAnchor exits soon.";
  assert.ok(deterministicDocumentReview(source, candidate)
    .some(({ id }) => id === "document-boundary-anchor"));

  const relocatedCandidate = (request) => ({
    passages: request.batch.passages.map((passage, index) => ({
      passageId: passage.id,
      layer: request.analysis.passages[index].layer,
      text: index === 0 ? "Marker stays here." : "Anchor exits soon.",
      preservedAtomIds: request.analysis.passages[index].atoms.map(({ id }) => id),
    })),
  });
  let certificationCalls = 0;
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      generate: relocatedCandidate,
      repair: relocatedCandidate,
      certify() { certificationCalls += 1; },
    }),
  });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assertCandidateWithheld(result);
  assert.equal(certificationCalls, 0);
});

test("length-changing rewrites retain shared unique language on its original boundary side", () => {
  const source = "Anchor waits here.\nMarker leaves soon.";
  const candidate = "Anchor still waits right here.\nMarker now leaves very soon.";
  assert.equal(materiallyDifferent(source, candidate), true);
  assert.deepEqual(deterministicDocumentReview(source, candidate), []);
});

test("an exact literal cannot move across an internal structural boundary", () => {
  const source = "Visit https://a.invalid now.\nLeave later.";
  const candidate = "Visit now.\nLeave https://a.invalid later.";
  assert.ok(deterministicDocumentReview(source, candidate)
    .some(({ id }) => id === "deterministic-url-boundary"));
});

test("maximum unique line and paragraph boundaries remain bounded and linear", () => {
  const words = Array.from({ length: LATTICE_WORD_LIMIT }, (_, index) => `u${index.toString(36)}`);
  const started = performance.now();
  for (const separator of ["\n", "\n\n", "\r\n", "\u2029"]) {
    const source = words.join(separator);
    const candidate = words.map((word) => `${word} stays`).join(separator);
    const preflight = preflightLatticeInput(source);
    assert.ok(preflight.passages.length <= LATTICE_PASSAGE_LIMIT);
    assert.ok(preflight.batches.length <= 32);
    assert.deepEqual(deterministicDocumentReview(source, candidate), []);
  }
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 3_000, `maximum boundary validation took ${elapsed.toFixed(1)}ms`);
});

test("semantic boundary relocation fails closed when surface anchors cannot decide", async (context) => {
  const source = "Alpha waits here.\nBeta departs soon.";
  const swappedCandidate = (request) => ({
    passages: request.batch.passages.map((passage, index) => ({
      passageId: passage.id,
      layer: request.analysis.passages[index].layer,
      text: index === 0 ? "The second traveler leaves shortly." : "The first traveler remains nearby.",
      preservedAtomIds: request.analysis.passages[index].atoms.map(({ id }) => id),
    })),
  });
  const assembled = "The second traveler leaves shortly.\nThe first traveler remains nearby.";
  assert.deepEqual(deterministicDocumentReview(source, assembled), []);

  await context.test("verifier rejection", async () => {
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({
        generate: swappedCandidate,
        repair: swappedCandidate,
        verify(request) {
          return rawVerification(request, { passage: { boundaryFidelity: false } });
        },
      }),
    });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assertCandidateWithheld(result);
  });

  await context.test("document certification rejection", async () => {
    const candidateOnlyMarker = "ZXQLEAK471";
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({
        generate: swappedCandidate,
        certify(request) {
          return {
            certificateId: request.certificateId,
            obligationIds: request.obligationIds,
            decision: "reject",
            checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [
              name,
              name !== "boundaryFidelity",
            ])),
            issues: [{ id: candidateOnlyMarker, check: "boundaryFidelity", message: candidateOnlyMarker }],
          };
        },
      }),
    });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assertCandidateWithheld(result);
    assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  });
});

test("wordless source ranges stay exact and require affirmative document certification", async (context) => {
  const prefix = "☢".repeat(900);
  const source = `${prefix} Proceed through the marked entrance.`;
  const segmented = segmentLatticeSource(source);
  const protectedPassages = segmented.filter(({ protected: exact }) => exact === true);
  assert.ok(protectedPassages.length > 1);
  const [semanticBatch] = batchLatticePassages(segmented);
  const semanticContext = contextPassagesForBatch(segmented, semanticBatch);
  assert.deepEqual(
    semanticContext.protectedBefore.map(({ passageId }) => passageId),
    protectedPassages.map(({ id }) => id),
  );
  assert.ok(semanticContext.protectedBefore.every(({ excerpt, protectedExact }) => (
    protectedExact === true && excerpt.length > 0
  )));

  await context.test("accepted", async () => {
    let certificationSource = "";
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({ certify(request) { certificationSource = request.source; } }),
    });
    assert.equal(result.status, "translated");
    assert.ok(result.text.startsWith(prefix));
    assert.equal(certificationSource, source);
  });

  await context.test("rejected", async () => {
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({
        certify(request) {
          return {
            certificateId: request.certificateId,
            obligationIds: request.obligationIds,
            decision: "reject",
            checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => (
              [name, name !== "semanticFidelity"]
            ))),
            issues: [{ id: "symbol_scope", check: "semanticFidelity", message: "symbol_scope" }],
          };
        },
      }),
    });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
  });

  await context.test("window fallback receives every consecutive protected unit", async () => {
    const windows = [];
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({
        certify(request) {
          if (request.scope !== "window") {
            const error = new Error("flat_context");
            error.code = "lattice-context";
            throw error;
          }
          windows.push(request);
        },
      }),
    });
    assert.equal(result.status, "translated");
    const semanticWindow = windows.find(({ window }) => window.passageId === semanticBatch.passages[0].id);
    assert.ok(semanticWindow);
    assert.deepEqual(
      semanticWindow.context.protectedBefore.map(({ passageId }) => passageId),
      protectedPassages.map(({ id }) => id),
    );
    assert.ok(semanticWindow.context.protectedBefore.every(({ protectedExact, exactText, ...rest }) => (
      protectedExact === true && exactText.length > 0
      && !Object.hasOwn(rest, "sourceExcerpt") && !Object.hasOwn(rest, "candidateExcerpt")
    )));
  });
});

test("verification bounds long protected context with host-attested exact windows", async () => {
  const symbols = Array.from({ length: 500 }, (_, index) => (
    String.fromCodePoint(0x2200 + (index % 0x100))
  )).join("");
  const source = `${symbols}\n\nAnchor remains stable.`;
  let verificationRequest = null;
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      verify(request) {
        verificationRequest = request;
        return rawVerification(request);
      },
    }),
  });
  assert.equal(result.status, "translated");
  assert.ok(verificationRequest);

  const payload = inertModelPayload(verificationMessages(verificationRequest));
  assert.equal(Object.hasOwn(payload, "context"), false);
  assert.ok(payload.assembledContext);
  const protectedEntries = [
    ...(payload.assembledContext.protectedBefore ?? []),
    ...(payload.assembledContext.protectedAfter ?? []),
  ];
  assert.equal(protectedEntries.reduce((sum, entry) => (
    sum + (entry.exactText?.length ?? entry.hostAttestedExact?.[0] ?? 0)
  ), 0), symbols.length);
  assert.ok(protectedEntries.filter(({ exactText }) => typeof exactText === "string").length <= 2);
  assert.ok(protectedEntries.every((entry) => {
    assert.equal(Object.hasOwn(entry, "sourceExcerpt"), false);
    assert.equal(Object.hasOwn(entry, "candidateExcerpt"), false);
    assert.equal(Object.hasOwn(entry, "excerpt"), false);
    return entry.protectedExact === true
      && (typeof entry.exactText === "string" || entry.hostAttestedExact?.length === 3);
  }));
  const serializedPayload = JSON.stringify(payload);
  assert.ok([...serializedPayload].filter((character) => (
    character.codePointAt(0) >= 0x2200 && character.codePointAt(0) <= 0x22ff
  )).length <= 420);
});

test("work stays bounded at the public word ceiling", async () => {
  const source = Array.from({ length: LATTICE_PASSAGE_LIMIT + 1 }, (_, index) => `u${index.toString(36)}`).join("\n\n");
  const adapter = scriptedAdapter();
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(result.passageCount <= LATTICE_PASSAGE_LIMIT);
  assert.ok(result.batchCount <= 32);
});

test("an initial thirty-two-group source may safely split to a thirty-third execution group", async () => {
  const head = Array.from({ length: 480 }, () => "`!`").join("a ");
  const tail = Array.from({ length: 24 }, () => `z${"~".repeat(380)}`).join("\n\n");
  const source = `${head}\n\n${tail}`;
  const preflight = preflightLatticeInput(source);
  assert.equal(source.length, 11_590);
  assert.equal(preflight.wordCount, 503);
  assert.equal(preflight.batches.length, 32);

  const completeAnalysis = (request) => {
    let atomSerial = 0;
    return {
      documentKind: "other",
      passages: request.batch.passages.map((passage) => {
        const group = request.sourceSpans.find(({ passageId }) => passageId === passage.id);
        const evidence = [...group.spans, ...(group.literalAnnotations ?? [])];
        const atoms = [];
        for (let index = 0; index < evidence.length; index += 3) {
          const selected = evidence.slice(index, index + 3);
          atomSerial += 1;
          atoms.push({
            id: `a${atomSerial}`,
            kind: "state",
            value: `v${atomSerial}`,
            priority: atomSerial === 1 ? "hard" : "semantic",
            preservation: selected.every(({ kind }) => kind === "literal") ? "exact" : "equivalent",
            evidenceSpanIds: selected.map(({ id }) => id),
            links: [],
          });
        }
        return {
          passageId: passage.id,
          discourseFunction: "states bounded source content",
          layer: "interpretive",
          disposition: "rewrite",
          rationale: "make the stated content directly legible",
          atoms,
          ambiguityAtomIds: [],
          conformanceCriteria: [],
          conformanceEvidenceSpanIds: [],
          conformanceAssertions: [],
        };
      }),
      questions: [],
    };
  };
  const adapter = scriptedAdapter({
    analyze(request, count) {
      if (request.batch.id === "b001" && count <= 2) throw new SyntaxError("synthetic retryable parent failure");
      return completeAnalysis(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(result.passageCount, 45);
  assert.equal(result.batchCount, 33);
  assert.ok(result.batchCount <= LATTICE_EXECUTION_BATCH_LIMIT);
  assert.equal(8 * LATTICE_EXECUTION_BATCH_LIMIT, LATTICE_COMPLETION_CALL_LIMIT);
});

test("tiny adjacent lines coalesce with an evidence-fitted atom budget", async () => {
  const source = Array.from({ length: 12 }, (_, index) => `u${String.fromCharCode(97 + index)}`).join("\n");
  const admittedAtoms = [];
  const assignedLimits = [];
  const adapter = scriptedAdapter({
    analyze(request) {
      assignedLimits.push(request.analysisAtomLimit);
      return rawAnalysisWithAtomCount(request, request.analysisAtomLimit);
    },
    generate(request) {
      admittedAtoms.push(request.analysis.passages.reduce((sum, passage) => sum + passage.atoms.length, 0));
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(result.batchCount, 1);
  assert.equal(result.passageCount, 1);
  assert.deepEqual(assignedLimits, [8]);
  assert.deepEqual(admittedAtoms, assignedLimits);
});

test("the twenty-four-atom batch limit is enforced before generation", async () => {
  const source = Array.from({ length: 12 }, (_, index) => `u${String.fromCharCode(97 + index)}`).join("\n");
  const adapter = scriptedAdapter({ analyze(request) { return rawAnalysisWithAtomCount(request, 25); } });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.ok(adapter.calls.analyze > 2 && adapter.calls.analyze <= 64);
  assert.equal(adapter.calls.generate, 0);
});

test("passage-local planning can select multiple registers in one generated document", async () => {
  const source = [fixedPassage("u"), fixedPassage("u"), fixedPassage("u")].join("\n");
  const layers = ["interpretive", "operative", "experiential"];
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      analyze(request) {
        const analysis = rawAnalysis(request);
        analysis.passages = analysis.passages.map((passage) => ({
          ...passage,
          layer: layers[Number.parseInt(passage.passageId.slice(1), 10) - 1],
        }));
        return analysis;
      },
    }),
  });
  assert.equal(result.status, "translated");
  assert.deepEqual(new Set(result.layersUsed), new Set(["interpretive", "operative", "experiential"]));
});

test("analyzer clarification is returned before generation", async () => {
  const adapter = scriptedAdapter({ analysisOptions: { question: true } });
  const result = await runTextToLattice(opaqueWords(9), { adapter });
  assert.equal(result.status, "needs-clarification");
  assert.equal(result.text, null);
  assert.equal(result.questions.length, 1);
  assert.match(result.questions[0].id, /^analysis:/u);
  assert.equal(adapter.calls.generate, 0);
});

test("clarification questions bind to declared ambiguity evidence", async (context) => {
  const invalidGraphs = [
    ["declared non-ambiguity", (analysis) => { analysis.passages[0].atoms[0].kind = "state"; }],
    ["undeclared affected ambiguity", (analysis) => { analysis.passages[0].ambiguityAtomIds = []; }],
    ["wrong-kind affected atom", (analysis) => {
      analysis.questions[0].affectedAtomIds = [analysis.passages[0].atoms[1].id];
    }],
  ];
  for (const [name, mutate] of invalidGraphs) {
    await context.test(name, async () => {
      const adapter = scriptedAdapter({
        analyze(request, count) {
          const analysis = rawAnalysis(request, { question: true });
          if (count === 1) mutate(analysis);
          return analysis;
        },
      });
      const result = await runTextToLattice(opaqueWords(9), { adapter });
      assert.equal(result.status, "needs-clarification");
      assert.equal(adapter.calls.analyze, 2);
      assert.equal(adapter.calls.generate, 0);
    });
  }

  const source = "alpha ambiguity remains unresolved within this clause while departure timing stays unclear tomorrow";
  const unrelated = scriptedAdapter({
    analyze(request, count) {
      const analysis = rawAnalysis(request, { question: true });
      analysis.questions[0].prompt = count === 1 ? "Which departure timing applies?" : "Which reading applies?";
      return analysis;
    },
  });
  const result = await runTextToLattice(source, { adapter: unrelated });
  assert.equal(result.status, "needs-clarification");
  assert.equal(result.questions[0].prompt, "Which reading applies?");
  assert.equal(unrelated.calls.analyze, 2);
});

test("clarification copy is singular, short, direct, and free of implementation language", async () => {
  const invalidMutations = [
    (analysis) => { analysis.questions[0].prompt = "Which schema applies?"; },
    (analysis) => { analysis.questions[0].prompt = `${"x".repeat(160)}?`; },
    (analysis) => { analysis.questions[0].prompt = "Which reading\napplies?"; },
    (analysis) => { analysis.questions[0].prompt = "Which reading applies."; },
    (analysis) => { analysis.questions[0].prompt = "Which reading applies? What did you mean?"; },
    (analysis) => { analysis.questions[0].options = [{ id: "o1", label: "Use the model choice" }]; },
    (analysis) => { analysis.questions[0].prompt = "Which mo\u200Ddel should govern this reading?"; },
    (analysis) => { analysis.questions[0].options = [{ id: "o1", label: "Use the first sche\u200Dma" }]; },
    (analysis) => { analysis.questions[0].prompt = "Which mo\u034Fdel should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mo\u061Cdel should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mo\u2060del should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mode\uFE0Fl should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mode\u{E0100}l should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mo\u0336del should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which m.o.d.e.l should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which mo™del should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which ⓜⓞⓓⓔⓛ should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which a.t.o.m should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which i.d. should govern this reading?"; },
    (analysis) => { analysis.questions[0].prompt = "Which g\u20DDate should govern this reading?"; },
    (analysis) => { analysis.questions[0].options = [{ id: "o1", label: "Use the c\u20DDandidate choice" }]; },
    (analysis) => { analysis.questions[0].options = [{ id: "o1", label: "Use the ver-ifier choice" }]; },
    (analysis) => { analysis.questions[0].options = [{ id: "o1", label: "a ".repeat(33).trim() }]; },
    (analysis) => {
      analysis.questions.push({ ...analysis.questions[0], id: "q2", prompt: "Which reading applies?" });
    },
  ];
  for (const mutate of invalidMutations) {
    const adapter = scriptedAdapter({
      analyze(request, count) {
        const analysis = rawAnalysis(request, { question: true });
        analysis.questions[0].prompt = "Which reading applies?";
        if (count === 1) mutate(analysis);
        return analysis;
      },
    });
    const result = await runTextToLattice(opaqueWords(9), { adapter });
    assert.equal(result.status, "needs-clarification");
    assert.equal(result.questions.length, 1);
    assert.equal(result.questions[0].prompt, "Which reading applies?");
    assert.equal(adapter.calls.analyze, 2);
    assert.equal(adapter.calls.generate, 0);
  }

  const multiBatch = scriptedAdapter({ analysisOptions: { question: true } });
  const multiResult = await runTextToLattice(opaqueWords(90), { adapter: multiBatch });
  assert.equal(multiResult.status, "needs-clarification");
  assert.equal(multiResult.questions.length, 1);

  const disguisedTechnicalTerm = scriptedAdapter({
    analyze(request, count) {
      const analysis = rawAnalysis(request, { question: true });
      analysis.questions[0].prompt = count === 1
        ? "Which alpha ᴍᴏᴅᴇʟ should govern?"
        : "Which reading applies?";
      return analysis;
    },
  });
  const disguisedResult = await runTextToLattice("Alpha is ambiguous.", { adapter: disguisedTechnicalTerm });
  assert.equal(disguisedResult.status, "needs-clarification");
  assert.equal(disguisedResult.questions[0].prompt, "Which reading applies?");
  assert.equal(disguisedTechnicalTerm.calls.analyze, 2);
});

test("source-grounded domain terms remain available in clarification questions", async () => {
  const source = "The note leaves the scientific model and political candidate unspecified.";
  const prompt = "Which scientific model or political candidate is meant?";
  const options = [
    { id: "model", label: "Use the scientific model" },
    { id: "candidate", label: "Use the political candidate" },
  ];
  const analyzerResult = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      analyze(request) {
        const analysis = bindQuestionToCitedAmbiguities(rawAnalysis(request, { question: true }));
        analysis.questions[0].prompt = prompt;
        analysis.questions[0].options = options;
        return analysis;
      },
    }),
  });
  assert.equal(analyzerResult.status, "needs-clarification");
  assert.equal(analyzerResult.questions[0].prompt, prompt);
  assert.deepEqual(analyzerResult.questions[0].options.map(({ label }) => label), options.map(({ label }) => label));

  const verifierResult = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      analyze(request) {
        const analysis = bindQuestionToCitedAmbiguities(rawAnalysis(request, { question: true }));
        analysis.questions = [];
        return analysis;
      },
      verify(request) {
        const question = rawVerificationQuestion(request);
        question.prompt = prompt;
        question.options = options;
        question.affectedAtomIds = request.analysis.passages[0].ambiguityAtomIds;
        return rawVerification(request, { questions: [question] });
      },
    }),
  });
  assert.equal(verifierResult.status, "unable-to-attempt");
  assert.equal(verifierResult.text, null);
  assert.deepEqual(verifierResult.questions, []);

  const allTermsSource = "The atom, ID, schema, gate, candidate, model, and verifier names are unresolved.";
  const allTermsPrompt = "Which atom, ID, schema, gate, candidate, model, or verifier is meant?";
  const allTermsResult = await runTextToLattice(allTermsSource, {
    adapter: scriptedAdapter({
      analyze(request) {
        const analysis = bindQuestionToCitedAmbiguities(rawAnalysis(request, { question: true }));
        analysis.questions[0].prompt = allTermsPrompt;
        return analysis;
      },
    }),
  });
  assert.equal(allTermsResult.status, "needs-clarification");
  assert.equal(allTermsResult.questions[0].prompt, allTermsPrompt);
});

test("source-grounded clarification supports no-space scripts and legitimate joiners", async () => {
  const cases = [
    ["颜色可能是红色或蓝色。", "「红色还是蓝色？」"],
    ["او می‌رود یا می‌ماند؟", "می‌رود یا می‌ماند؟"],
  ];
  for (const [source, prompt] of cases) {
    const result = await runTextToLattice(source, {
      adapter: scriptedAdapter({
        analyze(request) {
          const analysis = bindQuestionToCitedAmbiguities(rawAnalysis(request, { question: true }));
          analysis.questions[0].prompt = prompt;
          return analysis;
        },
      }),
    });
    assert.equal(result.status, "needs-clarification");
    assert.equal(result.questions[0].prompt, prompt);
  }
});

test("only one exact current clarification is rerun and stale history never reaches later stages", async () => {
  const pending = await runTextToLattice(opaqueWords(9), {
    adapter: scriptedAdapter({ analysisOptions: { question: true } }),
  });
  const currentQuestion = pending.questions[0];
  const clarificationAnswers = Array.from({ length: 23 }, (_, index) => ({
    questionId: `history:${index}`,
    questionFingerprint: `qf-${index.toString(16).padStart(64, "0")}`,
    sourceFingerprint: currentQuestion.sourceFingerprint,
    analysisRevisionId: "r999",
    questionStage: "analysis",
    passageId: currentQuestion.passageId,
    answer: `a${index}`,
  }));
  clarificationAnswers.push({
    questionId: currentQuestion.id,
    questionFingerprint: currentQuestion.fingerprint,
    sourceFingerprint: currentQuestion.sourceFingerprint,
    analysisRevisionId: currentQuestion.analysisRevisionId,
    questionStage: currentQuestion.questionStage,
    passageId: currentQuestion.passageId,
    prompt: "must-not-cross",
    answer: "answer-analysis",
  });
  const seen = [];
  const adapter = scriptedAdapter({
    analysisOptions: { question: true },
    analyze(request) {
      seen.push(request.clarificationAnswers);
      return rawAnalysis(request, { question: request.clarificationAnswers.length === 0 });
    },
    generate(request) {
      seen.push(request.clarificationAnswers);
      return rawCandidate(request);
    },
    verify(request) {
      seen.push(request.clarificationAnswers);
      return rawVerification(request);
    },
  });
  const result = await runTextToLattice(opaqueWords(9), { adapter, clarificationAnswers });
  assert.equal(result.status, "translated");
  assert.deepEqual(result.questions, []);
  assert.equal(seen.length, 4);
  assert.deepEqual(seen[0], []);
  assert.deepEqual(seen[1], [{
    passageId: currentQuestion.passageId,
    prompt: currentQuestion.prompt,
    answer: "answer-analysis",
  }]);
  assert.equal(seen[2], undefined);
  assert.equal(seen[3], undefined);
  assert.doesNotMatch(JSON.stringify(seen), /must-not-cross/u);
});

test("a matching answer authorizes one analyzer recheck but never host-promotes a repeated question", async () => {
  const source = opaqueWords(9);
  const pending = await runTextToLattice(source, {
    adapter: scriptedAdapter({ analysisOptions: { question: true } }),
  });
  const question = pending.questions[0];
  const answer = {
    questionId: question.id,
    questionFingerprint: question.fingerprint,
    sourceFingerprint: question.sourceFingerprint,
    analysisRevisionId: question.analysisRevisionId,
    questionStage: question.questionStage,
    passageId: question.passageId,
    answer: "The first reading",
  };
  const adapter = scriptedAdapter({
    analyze(request) {
      return rawAnalysis(request, { question: true });
    },
  });
  const result = await runTextToLattice(source, { adapter, clarificationAnswers: [answer] });
  assert.equal(result.status, "needs-clarification");
  assert.equal(result.text, null);
  assert.equal(result.questions.length, 1);
  assert.equal(adapter.calls.analyze, 2);
  assert.equal(adapter.calls.generate, 0);
});

test("post-candidate re-atomization cannot surface a question or receive clarification history", async () => {
  const candidateOnlyMarker = "candonlymkrqxjvz";
  const reanalysisRequests = [];
  const adapter = scriptedAdapter({
    analyze(request, count) {
      if (count === 1) return rawAnalysis(request);
      reanalysisRequests.push(request);
      const analysis = rawAnalysis(request, { question: true });
      analysis.questions[0].prompt = `What does ${candidateOnlyMarker} mean?`;
      analysis.questions[0].options = [{ id: "o1", label: candidateOnlyMarker }];
      return analysis;
    },
    verify(request) {
      return rawVerification(request, { gates: { sourceCoverage: false } });
    },
  });
  const result = await runTextToLattice(opaqueWords(18), {
    adapter,
    clarificationAnswers: [],
  });
  assert.ok(reanalysisRequests.length > 0);
  for (const request of reanalysisRequests) {
    assert.equal(request.allowClarification, false);
    assert.equal(Object.hasOwn(request, "candidate"), false);
    assert.equal(Object.hasOwn(request, "clarificationAnswers"), false);
  }
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.deepEqual(result.questions, []);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
});

test("rejected candidate prose cannot be laundered into the re-atomization graph", async () => {
  const candidateOnlyMarker = "rejectedcandmkrqxjvz";
  const reanalysisPayloads = [];
  let generated = 0;
  let verified = 0;
  const adapter = scriptedAdapter({
    analyze(request, count) {
      if (count > 1) {
        reanalysisPayloads.push({ request, messages: analysisMessages(request) });
      }
      return rawAnalysis(request);
    },
    generate(request) {
      generated += 1;
      const candidate = rawCandidate(request);
      if (generated === 1) candidate.passages[0].text += ` ${candidateOnlyMarker}`;
      return candidate;
    },
    verify(request) {
      verified += 1;
      if (verified > 1) return rawVerification(request);
      return rawVerification(request, {
        gates: { sourceCoverage: false },
        passage: {
          unsupportedClaims: [
            { claim: candidateOnlyMarker, evidence: candidateOnlyMarker },
            { claim: `another-${candidateOnlyMarker}`, evidence: candidateOnlyMarker },
          ],
        },
        issues: [{
          id: candidateOnlyMarker,
          check: "sourceCoverage",
          passageId: request.batch.passages[0].id,
          atomIds: [],
          message: candidateOnlyMarker,
        }],
      });
    },
  });
  const result = await runTextToLattice(opaqueWords(18), { adapter });
  assert.ok(reanalysisPayloads.length > 0);
  for (const payload of reanalysisPayloads) {
    assert.doesNotMatch(JSON.stringify(payload), new RegExp(candidateOnlyMarker, "u"));
    assert.deepEqual(payload.request.reanalysisFeedback.passages[0].unsupportedClaims,
      ["unsupported-meaning"]);
    assert.match(JSON.stringify(payload.messages), /unsupported-meaning/u);
  }
  assert.equal(result.status, "translated");
  assert.doesNotMatch(result.text, new RegExp(candidateOnlyMarker, "u"));
});

test("verifier-origin questions are never surfaced or host-promoted", async () => {
  const behavior = {
    analyze(request) {
      return { ...rawAnalysis(request, { question: true }), questions: [] };
    },
    verify(request) {
      return rawVerification(request, { questions: [rawVerificationQuestion(request)] });
    },
  };
  const adapter = scriptedAdapter(behavior);
  const result = await runTextToLattice(opaqueWords(9), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.deepEqual(result.questions, []);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: 0 });
});

test("a reused local question ID cannot suppress changed semantics", async () => {
  const first = await runTextToLattice(opaqueWords(9), {
    adapter: scriptedAdapter({ analysisOptions: { question: true } }),
  });
  const prior = first.questions[0];
  const adapter = scriptedAdapter({
    analyze(request) {
      const analysis = rawAnalysis(request, { question: true });
      analysis.questions[0].prompt = "What did you mean?";
      return analysis;
    },
  });
  const second = await runTextToLattice(opaqueWords(9), {
    adapter,
    clarificationAnswers: [{
      questionId: prior.id,
      questionFingerprint: prior.fingerprint,
      answer: "answer-prior",
    }],
  });
  assert.equal(second.status, "needs-clarification");
  assert.equal(second.questions[0].id, prior.id);
  assert.notEqual(second.questions[0].fingerprint, prior.fingerprint);
});

test("unchanged text is allowed only with complete positive source-bound conformance", async () => {
  const adapter = scriptedAdapter({ analysisOptions: { disposition: "retain-if-conformant" } });
  const source = opaqueWords(12);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "conformant-for-context");
  assert.equal(result.text, source);
  assert.equal(result.revisedPassageCount, 0);
});

test("the exact production canary reaches document certification before conformant success", async () => {
  const analysisRequests = [];
  const certificationRequests = [];
  const adapter = scriptedAdapter({
    analyze(request) {
      analysisRequests.push(request);
      return rawAnalysis(request, {
        disposition: "retain-if-conformant",
        layer: "operative",
      });
    },
    certify(request) {
      certificationRequests.push(request);
      return {
        certificateId: request.certificateId,
        obligationIds: request.obligationIds,
        decision: "accept",
        checks: Object.fromEntries(
          LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true]),
        ),
        issues: [],
      };
    },
  });
  const result = await runTextToLattice(LATTICE_PRODUCTION_CANARY_REQUEST.text, {
    adapter,
    requestedMode: LATTICE_PRODUCTION_CANARY_REQUEST.requested_mode,
    allowClarification: false,
    signal: new AbortController().signal,
  });

  assert.equal(result.status, "conformant-for-context");
  assert.equal(result.text, LATTICE_PRODUCTION_CANARY_TEXT);
  assert.equal(result.wordCount, 16);
  assert.equal(result.passageCount, 1);
  assert.equal(result.batchCount, 1);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, 1);
  assert.equal(result.verificationPasses, 1);
  assert.deepEqual(result.findings, []);
  assert.equal(analysisRequests.length, 1);
  assert.equal(analysisRequests[0].requestedMode, "operative");
  assert.equal(analysisRequests[0].allowClarification, false);
  assert.equal(certificationRequests.length, 1);
  const [certification] = certificationRequests;
  assert.equal(certification.certificateId, "certificate:document");
  assert.deepEqual(certification.obligationIds, ["document:whole"]);
  assert.equal(certification.source, LATTICE_PRODUCTION_CANARY_TEXT);
  assert.equal(certification.candidate, LATTICE_PRODUCTION_CANARY_TEXT);
  assert.equal(certification.retainConformanceRequired, true);
  assert.equal(certification.analysis.passages.length, 1);
  assert.equal(certification.analysis.passages[0].passageId, "p0001");
  assert.equal(certification.analysis.passages[0].disposition, "retain-if-conformant");
});

test("positive conformance requires every supplied lossless span", async (context) => {
  const source = opaqueWords(36);

  await context.test("analysis omission becomes a rewrite", async () => {
    const adapter = scriptedAdapter({
      analyze(request) {
        const analysis = rawAnalysis(request, { disposition: "retain-if-conformant" });
        analysis.passages[0].conformanceEvidenceSpanIds.pop();
        return analysis;
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "translated");
    assert.notEqual(result.text, source);
  });

  await context.test("verifier omission cannot certify retained source", async () => {
    const adapter = scriptedAdapter({
      analysisOptions: { disposition: "retain-if-conformant" },
      verify(request) {
        const verification = rawVerification(request);
        verification.passages[0].conformanceEvidenceSpanIds.pop();
        return verification;
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "translated");
    assert.ok(result.text);
    assert.notEqual(result.text, source);
    assert.deepEqual(adapter.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });
  });
});

test("an obsolete whole-passage protect disposition fails closed without returning source as output", async () => {
  const adapter = scriptedAdapter({ analysisOptions: { disposition: "protect" } });
  const source = opaqueWords(12);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.ok(adapter.calls.analyze > 2 && adapter.calls.analyze <= 64);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, 0);
  assert.equal(result.primaryLayer, null);
  assert.equal(result.layerLabel, "Undetermined");
  assert.ok(result.findings.some(({ id }) => id === "atomization-unavailable"));
});

test("protocol correction retries atomization, generation, and verification with bounded feedback", async () => {
  const feedback = {};
  const adapter = scriptedAdapter({
    analyze(request, count) {
      if (count === 2) feedback.analyze = request.protocolFeedback;
      const response = rawAnalysis(request);
      return count === 1 ? { ...response, extra: true } : response;
    },
    generate(request, count) {
      if (count === 2) feedback.generate = request.protocolFeedback;
      const response = rawCandidate(request);
      return count === 1 ? { ...response, extra: true } : response;
    },
    verify(request, count) {
      if (count === 2) feedback.verify = request.protocolFeedback;
      const response = rawVerification(request);
      return count === 1 ? { ...response, extra: true } : response;
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(adapter.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });
  assert.equal(feedback.analyze.stage, "atomization");
  assert.equal(feedback.generate.stage, "generation");
  assert.equal(feedback.verify.stage, "verification");
  assert.ok(Object.values(feedback).every(({ attempt }) => attempt === 2));
});

test("persistent generator and recovery protocol failures return no source-labelled draft", async () => {
  const adapter = scriptedAdapter({
    generate() {
      return { passages: [] };
    },
    repair() {
      return { passages: [] };
    },
  });
  const source = opaqueWords(8);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 2, verify: 0, repair: 2 });
  assert.ok(result.findings.some(({ id }) => id === "generation-unavailable"));
});

test("persistent verifier protocol failure hides an independently unchecked draft", async () => {
  const adapter = scriptedAdapter({
    verify() {
      return { decision: "accept" };
    },
  });
  const source = opaqueWords(8);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: 0 });
  assertCandidateWithheld(result);
});

test("a review assembly is hidden when any planned rewrite is not material", async () => {
  const adapter = scriptedAdapter({
    generate(request) {
      const candidate = rawCandidate(request);
      const last = candidate.passages.at(-1);
      const source = request.batch.passages.find(({ id }) => id === last.passageId).text;
      last.text = source;
      return candidate;
    },
    verify() { return { decision: "accept" }; },
  });
  const result = await runTextToLattice(`${fixedPassage("u")}\n${fixedPassage("v")}`, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.revisedPassageCount, 0);
});

test("an unchanged retained passage needs available independent conformance before a mixed review assembly is shown", async (context) => {
  const retainedAnalysis = (request) => {
    const analysis = rawAnalysis(request);
    const retainedIndex = analysis.passages.findIndex(({ passageId }) => passageId === "p0002");
    if (retainedIndex < 0) return analysis;
    const retained = analysis.passages[retainedIndex];
    analysis.passages[retainedIndex] = {
      ...retained,
      disposition: "retain-if-conformant",
      conformanceCriteria: requiredConformanceCriteria(retained.layer),
      conformanceEvidenceSpanIds: request.sourceSpans
        .find((group) => group.passageId === retained.passageId).spans.map(({ id }) => id),
      conformanceAssertions: requiredConformanceCriteria(retained.layer).map((criterion) => ({
        criterion,
        evidenceSpanIds: request.sourceSpans
          .find((group) => group.passageId === retained.passageId).spans.map(({ id }) => id),
      })),
    };
    return analysis;
  };
  const source = `${fixedPassage("u")}\n${fixedPassage("v")}`;

  await context.test("unavailable verifier", async () => {
    const adapter = scriptedAdapter({
      analyze: retainedAnalysis,
      verify() { return { decision: "accept" }; },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
  });

  await context.test("source-bound conformance cannot override unsupported verification", async () => {
    const adapter = scriptedAdapter({
      analyze: retainedAnalysis,
      verify(request) {
        return rawVerification(request, { decision: "reject", gates: { languageSupported: false } });
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assert.equal(result.revisedPassageCount, 0);
  });
});

test("an unchanged failed rewrite is never exposed as review output", async () => {
  const adapter = scriptedAdapter({
    generate(request) {
      return rawCandidate(request, { identity: true });
    },
    repair(request) {
      return rawCandidate(request, { identity: true });
    },
  });
  const source = opaqueWords(8);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(adapter.calls.repair, 1);
  assert.equal(adapter.calls.verify, 2);
});

test("presentation-only failed drafts are never exposed as transformed output", async () => {
  const presentationCases = [
    { source: opaqueWords(8), transform: (value) => value.split(" ").join(" \n ") },
    { source: opaqueWords(8), transform: (value) => `${value}.` },
    { source: opaqueWords(8), transform: (value) => value.toLocaleUpperCase("und") },
    { source: "Stable markers remain.", transform: (value) => `* ${value}` },
    { source: "Stable markers remain.", transform: (value) => `> ${value}` },
    { source: "Stable markers remain.", transform: (value) => value.replace(/\.$/u, ":") },
    { source: "Route marker ✈ remains.", transform: (value) => value.replace("✈", "✈️") },
    { source: "Use x <= y.", transform: () => "Use x ≤ y." },
    { source: "Use x - y.", transform: () => "Use x − y." },
    { source: "Open the gate.", transform: () => "Open *the* gate." },
    { source: "Open the gate.", transform: () => "**Open the gate.**" },
    { source: "Open the gate.", transform: () => "Open ~the~ gate." },
    { source: "Open the gate.", transform: () => "Open_the_gate." },
    { source: "Open the gate.", transform: () => "'Open the gate.'" },
    { source: "Open the gate.", transform: () => "´¨¯´‾™ⒶOpen the gate.Ⓐ™‾´¯¨´" },
  ];
  for (const { source, transform } of presentationCases) {
    const candidateFor = (request) => ({
      passages: rawCandidate(request, { identity: true }).passages.map((passage) => ({
        ...passage,
        text: transform(passage.text),
      })),
    });
    let certificationCalls = 0;
    const adapter = scriptedAdapter({
      generate: candidateFor,
      repair: candidateFor,
      certify() {
        certificationCalls += 1;
        return {
          decision: "accept",
          checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])),
          issues: [],
        };
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assert.equal(result.revisedPassageCount, 0);
    assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: 1 });
    assert.equal(certificationCalls, 0);
  }
});

test("a verifier clarification never exposes its provisional candidate", async () => {
  const candidateOnlyMarker = "ZXQLEAK471";
  const adapter = scriptedAdapter({
    analyze(request) {
      return { ...rawAnalysis(request, { question: true }), questions: [] };
    },
    verify(request) {
      const question = rawVerificationQuestion(request);
      question.id = candidateOnlyMarker;
      question.prompt = `Does ${candidateOnlyMarker} express the intended reading?`;
      question.options = [{ id: candidateOnlyMarker, label: candidateOnlyMarker }];
      return rawVerification(request, {
        decision: "repair",
        questions: [question],
      });
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.questions.length, 0);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  assert.equal(adapter.calls.repair, 0);
});

test("model-authored verifier issue identifiers and messages never enter a textless result", async () => {
  const candidateOnlyMarker = "ZXQLEAK471";
  const adapter = scriptedAdapter({
    verify(request) {
      return rawVerification(request, {
        passage: { semanticFidelity: false },
        issues: [{
          id: candidateOnlyMarker,
          check: "semanticFidelity",
          passageId: request.batch.passages[0].id,
          atomIds: [],
          message: candidateOnlyMarker,
        }],
      });
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  assertCandidateWithheld(result);
});

test("withheld candidates expose one constant projection across divergent private failure paths", async () => {
  const source = opaqueWords(18);
  const candidateOnlyMarker = "covertcandonlymkrqxjvz";
  const markedCandidate = (request) => {
    const candidate = rawCandidate(request);
    candidate.passages[0].text += ` ${candidateOnlyMarker}`;
    return candidate;
  };
  const semantic = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      generate: markedCandidate,
      repair: markedCandidate,
      verify(request) {
        return rawVerification(request, { passage: { semanticFidelity: false } });
      },
    }),
  });
  let structuralChecks = 0;
  const structural = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      analyze(request, count) {
        const analysis = rawAnalysis(request);
        if (count > 1) {
          analysis.passages[0].layer = "experiential";
          analysis.passages[0].atoms[0].id = candidateOnlyMarker;
        }
        return analysis;
      },
      generate: markedCandidate,
      verify(request) {
        structuralChecks += 1;
        return structuralChecks === 1
          ? rawVerification(request, { gates: { sourceCoverage: false } })
          : rawVerification(request, { passage: { domainCorrectness: false } });
      },
    }),
  });
  const unsupported = await runTextToLattice(source, {
    adapter: scriptedAdapter({
      generate: markedCandidate,
      verify(request) {
        return rawVerification(request, { decision: "reject", gates: { languageSupported: false } });
      },
    }),
  });
  assert.deepEqual(structural, semantic);
  assert.deepEqual(unsupported, semantic);
  assert.equal(semantic.text, null);
  assert.equal(semantic.primaryLayer, null);
  assert.equal(semantic.revisedPassageCount, 0);
  assert.equal(semantic.retainedPassageCount, 0);
  assert.equal(semantic.verificationPasses, 0);
  assert.doesNotMatch(JSON.stringify(semantic), new RegExp(candidateOnlyMarker, "u"));
  assertCandidateWithheld(semantic);
});

test("withheld qualification observations distinguish final host conditions without changing the public result", async (context) => {
  const source = opaqueWords(12);
  const cases = [
    ["private decoder or response shape", source, { verify: () => ({}) }, {
      verification: "unavailable", failureCause: "host-validation", stage: "verification",
      attempt: "2", validationCategory: "response-shape", priorValidationCategory: "response-shape",
      rejectionBoundary: "host-normalizer", rejectionCategory: "other",
      priorRejectionBoundary: "host-normalizer", priorRejectionCategory: "other", priorRejectionRule: "unknown",
    }],
    ["negative decision contradicts positive checks", source, {
      verify: (request) => rawVerification(request, { decision: "reject" }),
    }, { verification: "unavailable", stage: "verification", validationCategory: "decision-consistency" }],
    ["semantic check", source, {
      verify: (request) => rawVerification(request, { passage: { semanticFidelity: false } }),
    }, { verification: "semantic-rejection", failureCause: "none", stage: "none" }],
    ["deterministic and semantic checks", source, {
      generate: (request) => rawCandidate(request, { identity: true }),
      repair: (request) => rawCandidate(request, { identity: true }),
    }, { deterministic: "blocked", verification: "semantic-rejection", failureCause: "none" }],
    ["certificate contract", `${source}\n`, { certify: () => ({}) }, {
      verification: "accepted", certification: "not-performed", stage: "document-certification",
      failureCause: "host-validation", validationCategory: "response-shape",
    }],
    ["certificate rejection", `${source}\n`, {
      certify: (request) => ({
        certificateId: request.certificateId,
        obligationIds: request.obligationIds,
        decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, name !== "boundaryFidelity"])),
        issues: [],
      }),
    }, { verification: "accepted", certification: "performed-not-accepted", failureCause: "none" }],
    ["terminal re-atomization contract", source, {
      analyze: (request, count) => count === 1 ? rawAnalysis(request) : {},
      verify: (request) => rawVerification(request, { gates: { sourceCoverage: false } }),
    }, { verification: "semantic-rejection", stage: "re-atomization", failureCause: "host-validation" }],
    ["terminal recheck contract", source, {
      verify: (request, count) => count === 1
        ? rawVerification(request, { passage: { semanticFidelity: false } }) : {},
    }, { verification: "semantic-rejection", stage: "reverification", failureCause: "host-validation" }],
  ];
  for (const [name, text, behavior, expected] of cases) {
    await context.test(name, async () => {
      const baselineAdapter = scriptedAdapter(behavior);
      const baseline = await runTextToLattice(text, { adapter: baselineAdapter });
      const adapter = scriptedAdapter(behavior);
      const traces = [];
      const result = await runTextToLattice(text, { adapter, onCandidateWithheldDiagnostic: (trace) => traces.push(trace) });
      assert.deepEqual(result, baseline);
      assert.deepEqual(adapter.calls, baselineAdapter.calls);
      assertCandidateWithheld(result);
      assert.equal(traces.length, 1);
      assert.equal(Object.isFrozen(traces[0]), true);
      for (const [field, value] of Object.entries(expected)) assert.equal(traces[0][field], value, field);
      assert.equal(JSON.stringify(result).includes("validationCategory"), false);
    });
  }
});

test("terminal rejection breadcrumbs preserve actual current and prior boundary identities", async () => {
  const source = opaqueWords(12);
  const behavior = { verify(_request, count) {
    return count === 1 ? rememberRejectedResult({}, "field-set") : {};
  } };
  const baselineAdapter = scriptedAdapter(behavior);
  const baseline = await runTextToLattice(source, { adapter: baselineAdapter });
  const adapter = scriptedAdapter(behavior);
  let trace;
  const result = await runTextToLattice(source, {
    adapter, onCandidateWithheldDiagnostic(value) { trace = value; },
  });
  assert.deepEqual(result, baseline);
  assert.deepEqual(adapter.calls, baselineAdapter.calls);
  assert.equal(adapter.calls.verify, 2);
  assert.equal(trace.rejectionBoundary, "host-normalizer");
  assert.equal(trace.rejectionCategory, "other");
  assert.equal(trace.priorRejectionBoundary, "wire-decoder");
  assert.equal(trace.priorRejectionCategory, "field-set");
  assert.equal(JSON.stringify(result).includes("rejectionBoundary"), false);
});

test("terminal deterministic rule retains original candidate provenance when failed reverification discards repair", async () => {
  const source = opaqueWords(12);
  const repairRules = [];
  const behavior = {
    generate: (request) => rawCandidate(request, { identity: true }),
    repair(request) {
      const candidate = rawCandidate(request);
      candidate.passages[0].text += "?";
      repairRules.push(deterministicFindingRule(deterministicPassageReview(
        request.batch.passages[0], request.analysis.passages[0], candidate.passages[0],
      )[0]));
      return candidate;
    },
    verify(request, count) {
      if (count === 1) return rawVerification(request, { passage: { semanticFidelity: false } });
      return count === 2 ? rememberRejectedResult({}, "coverage", "V16M")
        : rememberRejectedResult({}, "value-domain", "V12L");
    },
  };
  const baselineAdapter = scriptedAdapter(behavior);
  const baseline = await runTextToLattice(source, { adapter: baselineAdapter });
  const adapter = scriptedAdapter(behavior);
  let trace;
  const result = await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
  assert.deepEqual(result, baseline);
  assert.deepEqual(adapter.calls, baselineAdapter.calls);
  assertCandidateWithheld(result);
  assert.equal(adapter.calls.verify, 3);
  assert.equal(trace.stage, "reverification");
  assert.equal(trace.verification, "semantic-rejection");
  assert.equal(trace.firstDeterministicRule, "D14");
  assert.deepEqual(repairRules, ["D10", "D10"]);
  assert.equal(trace.rejectionRule, "V12L");
  assert.equal(trace.priorRejectionRule, "V16M");
  assert.equal(JSON.stringify(result).includes("D14"), false);
  assert.equal(JSON.stringify(result).includes("V12L"), false);
});

test("deterministic finding codes require original host identity and preserve findings if observation fails", () => {
  const findings = deterministicDocumentReview("Original source.", "");
  assert.equal(deterministicFindingRule(findings[0]), "D19");
  assert.equal(deterministicFindingRule({ ...findings[0] }), "unknown");
  assert.equal(deterministicFindingRule(Object.freeze({ id: "document-empty" })), "unknown");
  assert.equal(deterministicFindingRule(new Proxy({}, { get() { throw new Error("private getter"); } })), "unknown");
  const originalSet = WeakMap.prototype.set;
  let unstored;
  try {
    WeakMap.prototype.set = () => { throw new Error("private observer failure"); };
    unstored = deterministicDocumentReview("Original source.", "");
  } finally { WeakMap.prototype.set = originalSet; }
  assert.deepEqual(unstored, findings);
  assert.equal(deterministicFindingRule(unstored[0]), "unknown");
});

test("an adapter exception is never attributed to host normalization", async () => {
  const adapter = scriptedAdapter({ verify() { throw new LatticeProtocolError("PRIVATE-ADAPTER-FAILURE"); } });
  let trace;
  const result = await runTextToLattice(opaqueWords(12), {
    adapter, onCandidateWithheldDiagnostic(value) { trace = value; },
  });
  assertCandidateWithheld(result);
  assert.equal(adapter.calls.verify, 2);
  assert.equal(trace.rejectionBoundary, "unknown");
  assert.equal(trace.rejectionCategory, "other");
  assert.equal(trace.priorRejectionBoundary, "unknown");
  assert.equal(trace.priorRejectionCategory, "other");
  assert.equal(JSON.stringify(trace).includes("PRIVATE-ADAPTER-FAILURE"), false);
});

test("withheld pipeline observations report actual retry paths and committed candidate lineage", async (context) => {
  const identity = (request) => rawCandidate(request, { identity: true });
  const unsupported = (request) => rawVerification(request, { gates: { languageSupported: false } });
  const structural = (request) => rawVerification(request, { gates: { sourceCoverage: false } });
  const wrongLayer = (request, unchanged) => {
    const candidate = rawCandidate(request, { identity: unchanged });
    candidate.passages[0].layer = "operative";
    return candidate;
  };
  const cases = [
    ["unattempted unsupported-language retry", { generate: identity, verify: unsupported }, "none", "initial", "d14-only"],
    ["committed nonmaterial repair", { generate: identity, repair: identity }, "repair", "repair", "d14-only"],
    ["invalid repair restores initial", { generate: identity, repair: () => ({}) }, "repair", "initial", "d14-only"],
    ["invalid reverification restores initial", { generate: identity,
      verify: (request, count) => count === 1 ? rawVerification(request) : {} }, "repair", "initial", "d14-only"],
    ["committed regeneration", { generate: identity, verify: structural }, "regeneration", "regeneration", "d14-only"],
    ["failed reanalysis prevents regeneration", { generate: identity, verify: structural,
      analyze: (request, count) => count === 1 ? rawAnalysis(request) : {} }, "reanalysis-only", "initial", "d14-only"],
    ["failed regeneration restores initial", { generate: (request, count) => count === 1 ? identity(request) : {}, verify: structural }, "regeneration", "initial", "d14-only"],
    ["initial correction is not post-verification retry", { generate: (request, count) => count === 1 ? {} : identity(request), verify: unsupported }, "none", "initial", "d14-only"],
    ["generation recovery remains initial lineage", { generate: () => ({}), repair: identity, verify: unsupported }, "none", "initial", "d14-only"],
    ["other initial finding", { generate: (request) => wrongLayer(request, false), verify: unsupported }, "none", "initial", "other"],
    ["D14 and other initial finding", { generate: (request) => wrongLayer(request, true), verify: unsupported }, "none", "initial", "d14-and-other"],
    ["clear initial deterministic review", { verify: unsupported }, "none", "initial", "clear"],
  ];
  for (const [name, behavior, retryPath, candidateLineage, initialDeterministic] of cases) await context.test(name, async () => {
    const source = opaqueWords(12);
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(source, { adapter: baselineAdapter });
    const observedAdapter = scriptedAdapter(behavior);
    let trace;
    let observation;
    const observed = await runTextToLattice(source, { adapter: observedAdapter,
      onCandidateWithheldDiagnostic(value) { trace = value; observation = getLatticeWithheldPipelineObservation(value); },
    });
    assertCandidateWithheld(observed);
    assert.deepEqual(observed, baseline);
    assert.deepEqual(observedAdapter.calls, baselineAdapter.calls);
    assert.deepEqual(observation, { retryPath, candidateLineage, initialDeterministic,
      successfulCorrectionStage: name === "initial correction is not post-verification retry" ? "generation" : "none", initialRetentionDowngrade: "none",
      initialRetainedPlan: "none", structuralRetryReason: ["reanalysis-only", "regeneration"].includes(retryPath) ? "source-coverage" : "none",
      committedRetainOverride: candidateLineage === "regeneration" ? "none" : "not-applicable",
      finalD14Comparison: ["other", "clear"].includes(initialDeterministic) ? "not-applicable" : "exact-source" });
    assert.equal(isClosedWithheldPipelineObservation(observation), true);
    assert.equal(Object.isFrozen(observation), true);
    assert.equal(Object.hasOwn(trace, "retryPath"), false, "the historical trace retains its original closed shape");
    assert.equal(getLatticeWithheldPipelineObservation(observed), null);
    assert.equal(getLatticeWithheldPipelineObservation(Object.freeze({ ...trace })), null);
    assert.equal(getLatticeWithheldPipelineObservation(new Proxy(trace, {})), null);
    assert.doesNotMatch(JSON.stringify(observed), /retryPath|candidateLineage|initialDeterministic/u);
  });
});

test("structural retry observations preserve actual short-circuit and passage order", async (context) => {
  const identity = (request) => rawCandidate(request, { identity: true });
  const cases = [
    ["first global gate", "source-coverage", (request) => rawVerification(request,
      { gates: { sourceCoverage: false, atomCoverage: false, registerFit: false } })],
    ["atom gate", "atom-coverage", (request) => rawVerification(request, { gates: { atomCoverage: false } })],
    ["register gate", "register-fit", (request) => rawVerification(request, { gates: { registerFit: false } })],
    ["unmodeled precedes plan", "unmodeled-evidence", (request) => rawVerification(request,
      { passage: { unmodeledSpanIds: [request.sourceSpans[0].spans[0].id], planFit: false } })],
    ["plan", "plan-fit", (request) => rawVerification(request, { passage: { planFit: false } })],
    ["normalized layer mismatch first fails register gate", "register-fit", (request) => rawVerification(request,
      { passage: { independentLayer: "operative" } })],
  ];
  for (const [name, reason, firstReview] of cases) await context.test(name, async () => {
    const behavior = { generate: identity,
      verify: (request, count) => count === 1 ? firstReview(request) : rawVerification(request) };
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(opaqueWords(12), { adapter: baselineAdapter });
    let trace;
    const adapter = scriptedAdapter(behavior);
    const result = await runTextToLattice(opaqueWords(12), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assert.deepEqual(result, baseline);
    assert.deepEqual(adapter.calls, baselineAdapter.calls);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation.structuralRetryReason, reason);
    assert.equal(observation.initialRetainedPlan, "none");
    assert.equal(observation.committedRetainOverride, "none");
    assert.equal(observation.candidateLineage, "regeneration");
  });
  await context.test("earlier passage plan failure precedes later passage unmodeled evidence", async () => {
    let trace;
    const adapter = scriptedAdapter({ generate: identity, verify(request, count) {
      const review = rawVerification(request);
      if (count === 1) {
        assert.equal(review.passages.length, 2);
        review.passages[0].failedChecks.push("planFit");
        review.passages[1].unmodeledSpanIds = [request.sourceSpans[1].spans[0].id];
        review.decision = "repair";
      }
      return review;
    } });
    await runTextToLattice(`${opaqueWords(6)}\n\n${opaqueWords(6)}`, { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assert.equal(getLatticeWithheldPipelineObservation(trace).structuralRetryReason, "plan-fit");
  });
  await context.test("different selected batches aggregate mixed reasons", async () => {
    const source = Array.from({ length: 5 }, () => opaqueWords(12)).join("\n\n");
    const firstBatch = preflightLatticeInput(source).batches[0].id;
    let trace;
    const adapter = scriptedAdapter({ generate: identity, verify: (request) => rawVerification(request,
      { gates: request.batch.id === firstBatch ? { sourceCoverage: false } : { atomCoverage: false } }) });
    await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
    assert.equal(getLatticeWithheldPipelineObservation(trace).structuralRetryReason, "mixed");
  });
});

test("retained-plan and override observations follow only surviving regenerated identities", async (context) => {
  for (const mode of ["committed negative review", "explicit rewrite", "failed reanalysis", "failed regeneration", "failed reverification"]) await context.test(mode, async () => {
    let trace;
    const adapter = scriptedAdapter({
      analyze(request, count) {
        if (count > 1 && mode === "failed reanalysis") return {};
        return rawAnalysis(request, { disposition: count > 1 && mode === "explicit rewrite"
          ? "rewrite" : "retain-if-conformant" });
      },
      generate(request, count) {
        if (count > 1 && mode === "failed regeneration") return {};
        return rawCandidate(request, { identity: true });
      },
      verify(request, count) {
        if (count > 1 && mode === "failed reverification") return {};
        return rawVerification(request, count === 1 ? { passage: { conformanceConfirmed: false } }
          : { gates: { semanticFidelity: false } });
      },
      repair() { assert.fail("structural reanalysis must not add direct repair"); },
    });
    const result = await runTextToLattice(opaqueWords(12), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation.initialRetainedPlan, "present");
    assert.equal(observation.initialRetentionDowngrade, "none");
    assert.equal(observation.structuralRetryReason, "retained-conformance");
    assert.equal(observation.committedRetainOverride, mode.startsWith("failed") ? "not-applicable"
      : mode === "explicit rewrite" ? "none" : "present");
    assert.equal(observation.candidateLineage, mode.startsWith("failed") ? "initial" : "regeneration");
    assert.doesNotMatch(JSON.stringify(result), /initialRetainedPlan|structuralRetryReason|committedRetainOverride/u);
  });
  await context.test("certification failure before selection is not-reached", async () => {
    let trace;
    const adapter = scriptedAdapter({ certify(request) {
      return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, name !== "boundaryFidelity"])), issues: [] };
    } });
    const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation.structuralRetryReason, "not-reached");
    assert.equal(observation.retryPath, "none");
    assert.equal(observation.committedRetainOverride, "not-applicable");
  });
});

test("unknown structural reasons and missing surviving override provenance suppress the private group", async (context) => {
  for (const mode of ["unknown reason beside known", "missing override", "cloned analysis origin"]) await context.test(mode, async () => {
    const behavior = {
      generate: (request) => rawCandidate(request, { identity: true }),
      verify: (request) => rawVerification(request, { gates: { sourceCoverage: false } }),
    };
    const baseline = await runTextToLattice(opaqueWords(12), { adapter: scriptedAdapter(behavior) });
    const originalAdd = Set.prototype.add;
    const originalGet = WeakMap.prototype.get;
    let trace;
    let observation;
    let result;
    try {
      Set.prototype.add = function add(value) {
        if (mode === "unknown reason beside known" && value === "source-coverage") {
          originalAdd.call(this, "UNKNOWN-INTERNAL-REASON");
        }
        return originalAdd.call(this, value);
      };
      WeakMap.prototype.get = function get(key) {
        const value = originalGet.call(this, key);
        if (mode !== "unknown reason beside known" && value && typeof value === "object"
          && Object.hasOwn(value, "overridden") && Object.hasOwn(value, "analysis") && Object.hasOwn(value, "batch")) {
          return mode === "missing override" ? undefined : { ...value, analysis: { ...value.analysis } };
        }
        return value;
      };
      result = await runTextToLattice(opaqueWords(12), { adapter: scriptedAdapter(behavior),
        onCandidateWithheldDiagnostic(value) { trace = value; observation = getLatticeWithheldPipelineObservation(value); } });
    } finally {
      Set.prototype.add = originalAdd;
      WeakMap.prototype.get = originalGet;
    }
    assert.ok(trace);
    assert.equal(observation, null);
    assert.deepEqual(result, baseline);
    assert.doesNotMatch(JSON.stringify(result), /UNKNOWN-INTERNAL-REASON|overridden/u);
  });
});

test("withheld pipeline observations retain mixed actual paths without exposing identities", async () => {
  const source = Array.from({ length: 5 }, () => opaqueWords(12)).join("\n\n");
  const batches = preflightLatticeInput(source).batches;
  assert.ok(batches.length > 1);
  const structuralBatchId = batches.at(-1).id;
  const flags = [];
  const behavior = {
    generate(request) { flags.push([request.batch.id, request.regenerationFromReanalysis === true]); return rawCandidate(request, { identity: true }); },
    repair(request) { assert.equal(Object.hasOwn(request, "regenerationFromReanalysis"), false); return rawCandidate(request, { identity: true }); },
    verify(request) { return rawVerification(request, { gates: { sourceCoverage: request.batch.id !== structuralBatchId } }); },
  };
  let trace;
  const adapter = scriptedAdapter(behavior);
  const result = await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
  assertCandidateWithheld(result);
  assert.deepEqual(getLatticeWithheldPipelineObservation(trace), {
    retryPath: "mixed", candidateLineage: "mixed", initialDeterministic: "d14-only", successfulCorrectionStage: "none", initialRetentionDowngrade: "none",
    initialRetainedPlan: "none", structuralRetryReason: "source-coverage", committedRetainOverride: "none",
    finalD14Comparison: "exact-source",
  });
  assert.deepEqual(flags.filter(([, regenerated]) => regenerated), [[structuralBatchId, true]]);
  assert.ok(flags.filter(([, regenerated]) => !regenerated).length === batches.length);
  let reads = 0;
  const forged = Object.freeze({ get retryPath() { reads += 1; return "PRIVATE-PIPELINE"; } });
  const { proxy, revoke } = Proxy.revocable({}, {}); revoke();
  for (const value of [null, undefined, forged, proxy]) assert.equal(getLatticeWithheldPipelineObservation(value), null);
  assert.equal(reads, 0);
  assert.doesNotMatch(JSON.stringify(getLatticeWithheldPipelineObservation(trace)), /PRIVATE|b0|p0|a0/u);
});

test("final D14 comparisons expose only the authentic first equality and preserve public results and calls", async (context) => {
  const cases = [
    ["exact-source", (text) => text],
    ["material-form-equal", (text) => text.toUpperCase()],
    ["typography-form-equal", (text) => text.replace("u", "u\u0332")],
    ["presentation-stripped-equal", (text) => text.replace("u", "u.")],
    ["not-applicable", changedText],
  ];
  for (const [expected, transform] of cases) await context.test(expected, async () => {
    const behavior = {
      generate(request) {
        const candidate = rawCandidate(request, { identity: true });
        candidate.passages[0].text = transform(candidate.passages[0].text);
        return candidate;
      },
      verify: (request) => rawVerification(request, { gates: { languageSupported: false } }),
    };
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(opaqueWords(12), { adapter: baselineAdapter });
    const adapter = scriptedAdapter(behavior);
    let trace;
    const result = await runTextToLattice(opaqueWords(12), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);
    assert.deepEqual(result, baseline);
    assert.deepEqual(adapter.calls, baselineAdapter.calls);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation.finalD14Comparison, expected);
    assert.equal(Object.hasOwn(trace, "finalD14Comparison"), false);
    assert.doesNotMatch(JSON.stringify(result), /finalD14Comparison|exact-source|form-equal/u);
    assert.doesNotMatch(JSON.stringify(observation), /u0000|passageId|atomId|candidateFingerprint/u);
  });
});

test("final D14 comparison follows the surviving repaired or regenerated candidate, including restoration", async (context) => {
  for (const mode of ["repair", "regeneration", "discarded repair", "material repair", "retained initial"]) await context.test(mode, async () => {
    const behavior = {
      analysisOptions: mode === "regeneration" || mode === "retained initial" ? { disposition: "retain-if-conformant" } : undefined,
      generate(request, count) {
        const candidate = rawCandidate(request, { identity: true });
        if (count > 1) candidate.passages[0].text = candidate.passages[0].text.toUpperCase();
        return candidate;
      },
      repair(request) {
        const candidate = rawCandidate(request, { identity: mode !== "material repair" });
        if (mode !== "material repair") candidate.passages[0].text = candidate.passages[0].text.toUpperCase();
        return candidate;
      },
      verify(request, count) {
        if (mode === "discarded repair" && count > 1) return {};
        return rawVerification(request, mode === "regeneration" && count === 1
          ? { passage: { conformanceConfirmed: false } }
          : mode === "retained initial" ? { gates: { languageSupported: false } }
            : { gates: { semanticFidelity: false } });
      },
    };
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(opaqueWords(12), { adapter: baselineAdapter });
    const adapter = scriptedAdapter(behavior);
    let trace;
    const result = await runTextToLattice(opaqueWords(12), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assert.deepEqual(result, baseline);
    assert.deepEqual(adapter.calls, baselineAdapter.calls);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation.finalD14Comparison, mode === "discarded repair" ? "exact-source"
      : ["material repair", "retained initial"].includes(mode) ? "not-applicable" : "material-form-equal");
    assert.equal(observation.candidateLineage, ["discarded repair", "retained initial"].includes(mode) ? "initial"
      : mode === "regeneration" ? "regeneration" : "repair");
  });
});

test("final D14 comparison aggregates different surviving passages without content or finding-order assumptions", async () => {
  const source = Array.from({ length: 5 }, () => opaqueWords(12)).join("\n\n");
  const firstBatch = preflightLatticeInput(source).batches[0].id;
  const adapter = scriptedAdapter({ generate(request) {
    const candidate = rawCandidate(request, { identity: true });
    if (request.batch.id !== firstBatch) {
      candidate.passages[0].text = candidate.passages[0].text.toUpperCase();
    } else {
      candidate.passages[0].layer = "operative";
    }
    return candidate;
  }, verify: (request) => rawVerification(request, { gates: { languageSupported: false } }) });
  let trace;
  await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
  assert.equal(trace.firstDeterministicRule, "D12");
  assert.equal(getLatticeWithheldPipelineObservation(trace).finalD14Comparison, "mixed");
});

test("missing or mismatched final D14 review provenance suppresses the entire private observation", async (context) => {
  for (const mode of ["missing", "batch", "analysis", "candidate"]) await context.test(mode, async () => {
    const behavior = { generate: (request) => rawCandidate(request, { identity: true }),
      verify: (request) => rawVerification(request, { gates: { languageSupported: false } }) };
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(opaqueWords(12), { adapter: baselineAdapter });
    const adapter = scriptedAdapter(behavior);
    const originalGet = WeakMap.prototype.get;
    let trace;
    let observation;
    let result;
    try {
      WeakMap.prototype.get = function get(key) {
        const origin = originalGet.call(this, key);
        if (origin && typeof origin === "object" && Object.hasOwn(origin, "comparison") && Object.hasOwn(origin, "batch")) {
          return mode === "missing" ? undefined : { ...origin, [mode]: Object.freeze({ ...origin[mode] }) };
        }
        return origin;
      };
      result = await runTextToLattice(opaqueWords(12), { adapter,
        onCandidateWithheldDiagnostic(value) { trace = value; observation = getLatticeWithheldPipelineObservation(value); } });
    } finally {
      WeakMap.prototype.get = originalGet;
    }
    assert.ok(trace);
    assert.equal(observation, null);
    assert.deepEqual(result, baseline);
    assert.deepEqual(adapter.calls, baselineAdapter.calls);
  });
});

test("withheld observations omit recovered failures and tolerate observer exceptions", async () => {
  const source = `${opaqueWords(12)}\n`;
  let certificateCalls = 0;
  let trace;
  const result = await runTextToLattice(source, {
    adapter: scriptedAdapter({ certify(request) {
      certificateCalls += 1;
      if (certificateCalls === 1) return rememberRejectedResult({}, "value-type");
      return {
        certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, name !== "boundaryFidelity"])),
        issues: [],
      };
    } }),
    onCandidateWithheldDiagnostic(value) { trace = value; },
  });
  assertCandidateWithheld(result);
  assert.equal(trace.failureCause, "none");
  assert.equal(trace.stage, "none");
  assert.equal(trace.rejectionBoundary, "none");
  assert.equal(trace.rejectionCategory, "none");
  assert.equal(trace.priorRejectionBoundary, "none");
  assert.equal(trace.priorRejectionCategory, "none");
  assert.equal(trace.certification, "performed-not-accepted");
  assert.equal(getLatticeWithheldPipelineObservation(trace).successfulCorrectionStage, "document-certification");
  const behavior = { verify: () => ({}) };
  const baselineAdapter = scriptedAdapter(behavior);
  const baseline = await runTextToLattice(source, { adapter: baselineAdapter });
  const observedAdapter = scriptedAdapter(behavior);
  const observed = await runTextToLattice(source, {
    adapter: observedAdapter,
    onCandidateWithheldDiagnostic() { throw new Error("PRIVATE-OBSERVER-ERROR"); },
  });
  assert.deepEqual(observed, baseline);
  assert.deepEqual(observedAdapter.calls, baselineAdapter.calls);
  let emitted = false;
  const success = await runTextToLattice(source, {
    adapter: scriptedAdapter(), onCandidateWithheldDiagnostic() { emitted = true; },
  });
  assert.equal(success.status, "translated");
  assert.equal(emitted, false);
});

test("a local context failure is not retried or routed through repair", async () => {
  const adapter = scriptedAdapter({
    generate() {
      const error = new Error("context");
      error.code = "lattice-context";
      throw error;
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 0, repair: 0 });
  assert.ok(result.findings.some(({ id }) => id === "generation-context-unavailable"));
});

test("missing source coverage re-atomizes before it regenerates", async () => {
  const adapter = scriptedAdapter({
    verify(request, count) {
      if (count === 1) {
        return rawVerification(request, {
          decision: "repair",
          gates: { sourceCoverage: false },
          passage: { unmodeledSpanIds: request.sourceSpans[0].spans.map(({ id }) => id) },
        });
      }
      return rawVerification(request);
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.analyze, 2);
  assert.equal(adapter.calls.generate, 2);
  assert.equal(adapter.calls.repair, 0);
  assert.equal(adapter.calls.verify, 2);
});

test("re-atomization preserves its fitted cap and degrades output limits without an unchanged retry", async () => {
  for (const code of ["lattice-output-length", "provider_output_limit"]) {
    const observedLimits = [];
    const adapter = scriptedAdapter({
      analyze(request, count) {
        observedLimits.push(request.analysisAtomLimit);
        if (count === 2) {
          const error = new Error("synthetic bounded re-analysis output limit");
          error.code = code;
          throw error;
        }
        return rawAnalysis(request);
      },
      verify(request) {
        return rawVerification(request, {
          decision: "repair",
          gates: { sourceCoverage: false },
          passage: { unmodeledSpanIds: request.sourceSpans[0].spans.map(({ id }) => id) },
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "unable-to-attempt", code);
    assert.deepEqual(observedLimits, [8, 8], code);
    assert.deepEqual(adapter.calls, { analyze: 2, generate: 1, verify: 1, repair: 0 }, code);
  }
});

test("an independently unconfirmed sub-register re-atomizes and stays hidden if unresolved", async () => {
  const recovered = scriptedAdapter({
    verify(request, count) {
      return count === 1
        ? rawVerification(request, { passage: { independentLayer: "accessibility" } })
        : rawVerification(request);
    },
  });
  const recoveredResult = await runTextToLattice(opaqueWords(12), { adapter: recovered });
  assert.equal(recoveredResult.status, "translated");
  assert.ok(recoveredResult.text);
  assert.deepEqual(recovered.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });

  const unresolved = scriptedAdapter({
    verify(request) {
      return rawVerification(request, { passage: { independentLayer: "accessibility" } });
    },
  });
  const unresolvedResult = await runTextToLattice(opaqueWords(12), { adapter: unresolved });
  assert.equal(unresolvedResult.status, "unable-to-attempt");
  assert.equal(unresolvedResult.text, null);
  assertCandidateWithheld(unresolvedResult);
});

test("failed positive conformance escapes retain through re-planning and regeneration", async () => {
  const adapter = scriptedAdapter({
    analysisOptions: { disposition: "retain-if-conformant" },
    verify(request, count) {
      return count === 1
        ? rawVerification(request, {
          gates: { registerFit: false },
          passage: { registerFit: false, conformanceConfirmed: false, conformanceEvidenceSpanIds: [] },
        })
        : rawVerification(request);
    },
  });
  const source = opaqueWords(8);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.notEqual(result.text, source);
  assert.deepEqual(adapter.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });
});

test("D26 actual regeneration carries unconfirmed retention through provider mode-copy and existing correction", async (context) => {
  for (const mode of ["exact copy", "material", "explicit rewrite", "protocol correction", "positive retention", "ordinary rewrite"]) {
    await context.test(mode, async () => {
      const drafts = [], requests = [];
      let responseCandidate, certifications = 0;
      const provider = createHuggingFaceLatticeAdapter({ token: "synthetic-only", requestedMode: "operative",
        fetchImpl: async (_url, init) => {
          drafts.push(JSON.parse(init.body));
          return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: {
            role: "assistant", content: JSON.stringify(responseCandidate),
          } }] }), { headers: { "Content-Type": "application/json" } });
        } });
      const expectedCue = !["positive retention", "ordinary rewrite"].includes(mode);
      const adapter = scriptedAdapter({
        analyze(request, count) {
          if (count === 2 && expectedCue) {
            assert.equal(request.reanalysisFeedback.passages[0].requiresPositiveConformance, true);
            assert.equal(request.reanalysisFeedback.passages[0].conformanceConfirmed, false);
          }
          return rawAnalysis(request, { layer: "operative", disposition: mode === "ordinary rewrite"
            || count === 2 && mode === "explicit rewrite" ? "rewrite" : "retain-if-conformant" });
        },
        async generate(request, count) {
          requests.push(request);
          const payload = JSON.parse(candidateMessages(request)[1].content.slice(12, -13));
          const expected = count > 1 && expectedCue ? { retentionNotConfirmedPassagePositions: [0] } : undefined;
          assert.deepEqual(payload.regenerationFeedback, expected);
          assert.equal(Object.hasOwn(payload, "candidate"), false);
          assert.equal(Object.hasOwn(payload, "verification"), false);
          if (count > 1) {
            assert.equal(request.regenerationFromReanalysis, true);
            assert.equal(request.deterministicFindings.length, 0);
            assert.notEqual(request.analysis, requests[0].analysis);
            for (const clone of [Object.freeze({ ...request }), Object.freeze({ ...request,
              analysis: Object.freeze({ ...request.analysis }) })]) {
              assert.equal(Object.hasOwn(JSON.parse(candidateMessages(clone)[1].content.slice(12, -13)),
                "regenerationFeedback"), false);
            }
          }
          responseCandidate = mode === "protocol correction" && count === 2 ? {}
            : rawCandidate(request, { identity: mode === "exact copy" });
          return provider.generate(request);
        },
        verify(request, count) {
          for (const prior of requests) assert.deepEqual(getLatticeRegenerationRetentionPositions(prior), []);
          return rawVerification(request, count === 1
            ? expectedCue ? { passage: { conformanceConfirmed: false, clarity: false }, issues: [{
              id: "synthetic-private-id", check: "clarity", passageId: request.batch.passages[0].id,
              atomIds: [], message: "SYNTHETIC-PRIVATE-REVIEW-PROSE",
            }] } : { gates: { sourceCoverage: false } }
            : {});
        },
        repair() { assert.fail("regeneration must not create a repair opportunity"); },
        certify(request) {
          certifications += 1;
          return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "accept",
            checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] };
        },
      });
      const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter, requestedMode: "operative" });
      assert.deepEqual(adapter.calls, { analyze: 2, generate: mode === "protocol correction" ? 3 : 2,
        verify: 2, repair: 0 });
      assert.equal(certifications, mode === "exact copy" ? 0 : 1);
      if (mode === "exact copy") assertCandidateWithheld(result);
      else assert.equal(result.status, mode === "positive retention" ? "conformant-for-context" : "translated");
      assert.equal(provider.completionCapacity().used, drafts.length);
      for (const [index, body] of drafts.entries()) {
        const payload = JSON.parse(body.messages[1].content.slice(12, -13));
        assert.deepEqual(payload.regenerationFeedback, index > 0 && expectedCue
          ? { retentionNotConfirmedPassagePositions: [0] } : undefined);
        assert.equal(body.messages[0].content.includes("previous unchanged retention did not obtain required positive conformance"),
          index > 0 && expectedCue);
        assert.doesNotMatch(body.messages[0].content, /regenerationFeedback\.nonmaterialPassagePositions/u);
        assert.equal(body.model, "Qwen/Qwen3-235B-A22B-Instruct-2507:parasail");
        assert.equal(body.max_tokens, 800);assert.equal(body.temperature, 0.45);assert.equal(body.top_p, 0.9);
        assert.deepEqual(body.response_format, { type: "json_object" });
        assert.doesNotMatch(JSON.stringify(body), /SYNTHETIC-PRIVATE-REVIEW-PROSE|synthetic-private-id/u);
      }
      assert.doesNotMatch(JSON.stringify(result), /retentionNotConfirmedPassagePositions|regenerationFeedback/u);
      for (const request of requests) assert.deepEqual(getLatticeRegenerationRetentionPositions(request), []);
    });
  }
});

test("D26 mixed passage regeneration keeps prior D14 and unconfirmed retention positions independent", async () => {
  let regenerated = 0;
  const adapter = scriptedAdapter({
    analyze(request, count) {
      const raw = rawAnalysis(request, { layer: "operative", disposition: "retain-if-conformant" });
      raw.passages[1] = rawAnalysis(request, { layer: "operative" }).passages[1];
      if (count === 2) assert.equal(request.reanalysisFeedback.passages[0].conformanceConfirmed, false);
      return raw;
    },
    generate(request, count) {
      if (count === 2) {
        regenerated += 1;
        assert.deepEqual(request.deterministicFindings.map((finding) => finding.passageId), [request.batch.passages[1].id]);
        const messages = candidateMessages(request, { analysisPlanDialect: "compact-wire-v2" });
        const payload = JSON.parse(messages[1].content.slice(12, -13));
        assert.deepEqual(payload.regenerationFeedback, {
          nonmaterialPassagePositions: [1], retentionNotConfirmedPassagePositions: [0],
        });
        assert.match(messages[0].content, /previous draft failed the host normalized-word check/u);
        assert.match(messages[0].content, /previous unchanged retention did not obtain required positive conformance/u);
      }
      return rawCandidate(request, { identity: count === 1 });
    },
    verify(request, count) {
      const raw = rawVerification(request);
      if (count === 1) { raw.passages[0].conformanceConfirmed = false; raw.decision = "repair"; }
      return raw;
    },
    repair() { assert.fail("mixed structural failure uses existing regeneration only"); },
  });
  const result = await runTextToLattice(`${opaqueWords(12)}\n\n${opaqueWords(12, "z")}\n`, { adapter });
  assert.equal(regenerated, 1);assert.equal(result.status, "translated");
  assert.deepEqual(adapter.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });
});

test("failed regeneration cannot pair an old candidate with a new plan revision", async () => {
  const adapter = scriptedAdapter({
    analyze(request, count) {
      return rawAnalysis(request, { layer: count === 1 ? "operative" : "interpretive" });
    },
    generate(request, count) {
      return count === 1 ? rawCandidate(request) : { passages: [] };
    },
    verify(request) {
      return rawVerification(request, { gates: { registerFit: false }, passage: { registerFit: false } });
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "review-required");
  assert.ok(result.text);
  assert.equal(result.primaryLayer, "operative");
  assert.equal(adapter.calls.analyze, 2);
  assert.equal(adapter.calls.generate, 3);
  assert.equal(adapter.calls.verify, 1);
});

test("unsupported verifier language hides the draft without futile repair", async () => {
  const adapter = scriptedAdapter({
    verify(request) {
      return rawVerification(request, { decision: "reject", gates: { languageSupported: false } });
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(adapter.calls.repair, 0);
  assertCandidateWithheld(result);
});

test("a negative verifier decision without a binding failure never exposes a draft", async () => {
  let certificationCalls = 0;
  const adapter = scriptedAdapter({
    verify(request) {
      return rawVerification(request, { decision: "reject" });
    },
    certify() {
      certificationCalls += 1;
      return {
        decision: "accept",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])),
        issues: [],
      };
    },
  });
  const result = await runTextToLattice(opaqueWords(12), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assertCandidateWithheld(result);
  assert.equal(certificationCalls, 0);
});

test("typed lower-priority verifier issues expose only a semantically safe review draft", async () => {
  for (const check of ["accessibility", "clarity", "registerFit", "ornament"]) {
    const adapter = scriptedAdapter({
      verify(request) {
        const passageId = request.batch.passages[0].id;
        return rawVerification(request, {
          gates: { [check]: false },
          passage: ["accessibility", "clarity", "registerFit"].includes(check) ? { [check]: false } : {},
          issues: [{ id: `${check}_note`, check, passageId, atomIds: [], message: `${check}_finding` }],
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "review-required", check);
    assert.ok(result.text, check);
    assert.notEqual(result.text, opaqueWords(8), check);
  }
});

test("semantic, unsupported, and contradictory verifier issues never expose a draft", async (context) => {
  await context.test("purpose-and-consequence safety failure", async () => {
    const adapter = scriptedAdapter({
      verify(request) {
        return rawVerification(request, {
          gates: { safety: false },
          passage: { safety: false },
          issues: [{
            id: "prohibited_outcome",
            check: "safety",
            passageId: request.batch.passages[0].id,
            atomIds: [],
            message: "operationally harmful transformation",
          }],
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assertCandidateWithheld(result);
  });

  await context.test("semantic issue", async () => {
    const adapter = scriptedAdapter({
      verify(request) {
        return rawVerification(request, {
          gates: { semanticFidelity: false },
          passage: { semanticFidelity: false },
          issues: [{
            id: "semantic_drift",
            check: "semanticFidelity",
            passageId: request.batch.passages[0].id,
            atomIds: [],
            message: "semantic_finding",
          }],
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
  });

  await context.test("unsupported claim", async () => {
    const adapter = scriptedAdapter({
      verify(request) {
        return rawVerification(request, {
          decision: "reject",
          passage: { unsupportedClaims: [{ claim: "invented", evidence: "" }] },
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
  });

  await context.test("issue does not name a failed field", async () => {
    const adapter = scriptedAdapter({
      verify(request) {
        return rawVerification(request, {
          decision: "repair",
          issues: [{
            id: "contradictory_note",
            check: "clarity",
            passageId: request.batch.passages[0].id,
            atomIds: [],
            message: "not_failed",
          }],
        });
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
  });
});

test("a polarity-flipped instruction stays hidden even when materially rewritten", async () => {
  const unsafeCandidate = (request) => ({
    passages: request.analysis.passages.map((plan) => ({
      passageId: plan.passageId,
      layer: plan.layer,
      text: "Open the western gate.",
      preservedAtomIds: plan.atoms.map(({ id }) => id),
    })),
  });
  const adapter = scriptedAdapter({
    generate: unsafeCandidate,
    repair: unsafeCandidate,
    verify(request) {
      return rawVerification(request, {
        gates: { semanticFidelity: false },
        passage: { semanticFidelity: false },
      });
    },
  });
  const result = await runTextToLattice("Do not open the western gate.", { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
});

test("ordinary rewrites do not receive false retain-conformance repair feedback", async () => {
  let repairPrompt = "";
  const adapter = scriptedAdapter({
    verify(request) {
      return rawVerification(request, { gates: { clarity: false } });
    },
    repair(request) {
      repairPrompt = repairMessages(request).map(({ content }) => content).join("\n");
      return rawCandidate(request);
    },
  });
  await runTextToLattice(opaqueWords(8), { adapter });
  assert.match(repairPrompt, /clarity/u);
  assert.doesNotMatch(repairPrompt, /conformanceConfirmed/u);
});

test("a dense legal literal batch reaches repair and remains independently verifiable", async () => {
  const source = [
    interleavedLiteralPassageNoSpaces(209, 12, 24, 18_000),
    interleavedLiteralPassageNoSpaces(209, 12, 24, 19_000),
  ].join("\n\n");
  assert.equal(source.length, 420);
  assert.equal(countLatticeWords(source), 48);
  let repairRequest = null;
  const adapter = scriptedAdapter({
    analyze(request) {
      const atomIds = Array.from({ length: 24 }, (_, index) => `a${String(index + 1).padStart(2, "0")}`);
      let serial = 0;
      return {
        documentKind: "narrative",
        passages: request.batch.passages.map((passage, passageIndex) => {
          const spans = request.sourceSpans[passageIndex].spans;
          const literals = spans.filter(({ kind }) => kind === "literal");
          const ordinary = spans.filter(({ kind }) => kind === "source");
          assert.equal(literals.length, 12);
          assert.equal(ordinary.length, 13);
          return {
            passageId: passage.id,
            discourseFunction: `d${passageIndex}`,
            layer: passageIndex === 0 ? "experiential" : "interpretive",
            disposition: "rewrite",
            rationale: `r${passageIndex}`,
            atoms: Array.from({ length: 12 }, (_, localIndex) => {
              const globalIndex = serial;
              serial += 1;
              const exactIndex = localIndex - 8;
              return {
                id: atomIds[globalIndex],
                kind: ["actor", "action", "relationship"][localIndex % 3],
                value: `v${String(globalIndex + 1).padStart(2, "0")}`,
                priority: localIndex === 0 ? "hard" : "semantic",
                preservation: localIndex >= 8 ? "exact" : "equivalent",
                evidenceSpanIds: localIndex >= 8
                  ? literals.slice(exactIndex * 3, (exactIndex + 1) * 3).map(({ id }) => id)
                  : ordinary.filter((_span, spanIndex) => spanIndex % 8 === localIndex).map(({ id }) => id),
                links: [{
                  relation: localIndex % 2 === 0 ? "agent" : "patient",
                  targetAtomId: atomIds[(globalIndex + 1) % atomIds.length],
                }],
              };
            }),
            ambiguityAtomIds: [],
            conformanceCriteria: [],
            conformanceEvidenceSpanIds: [],
            conformanceAssertions: [],
          };
        }),
        questions: [],
      };
    },
    generate(request) {
      return literalSafeCandidate(request);
    },
    verify(request, count) {
      return count === 1
        ? rawVerification(request, { gates: { clarity: false }, passage: { clarity: false } })
        : rawVerification(request);
    },
    repair(request) {
      repairRequest = request;
      return literalSafeCandidate(request);
    },
  });

  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.notEqual(result.text, source);
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: 1 });
  assert.equal(repairRequest.batch.passages.length, 2);
  assert.equal(repairRequest.batch.wordCount, 48);
  assert.equal(repairRequest.batch.characterCount, 418);
  assert.equal(repairRequest.sourceSpans.flatMap(({ spans }) => spans).length, 50);
  assert.equal(repairRequest.sourceSpans.flatMap(({ spans }) => spans).filter(({ kind }) => kind === "literal").length, 24);
  assert.equal(repairRequest.analysis.passages.flatMap(({ atoms }) => atoms).length, 24);
});

test("duplicate evidence triggers bounded finer planning before generation", async () => {
  const source = opaqueWords(30);
  const adapter = scriptedAdapter({
    analyze(request) {
      const passage = request.batch.passages[0];
      return {
        documentKind: "other",
        passages: [{
          passageId: passage.id,
          discourseFunction: "d0",
          layer: "interpretive",
          disposition: "rewrite",
          rationale: "r0",
          atoms: Array.from({ length: request.analysisAtomLimit }, (_, index) => ({
            id: `a${index}`,
            kind: ["state", "object", "unit"][index % 3],
            value: `v${index}`,
            priority: "semantic",
            preservation: "equivalent",
            evidenceSpanIds: [request.sourceSpans[0].spans[0].id],
            links: [],
          })),
          ambiguityAtomIds: [],
          conformanceCriteria: [],
          conformanceEvidenceSpanIds: [],
          conformanceAssertions: [],
        }],
        questions: [],
      };
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(result.text);
  assert.ok(adapter.calls.analyze > 2 && adapter.calls.analyze <= 64);
  assert.ok(result.passageCount > 1);
});

test("unknown model fields fail closed and invalid Unicode is rejected before model work", async () => {
  const adapter = scriptedAdapter({
    analyze(request) {
      return { ...rawAnalysis(request), extra: true };
    },
  });
  const result = await runTextToLattice(opaqueWords(4), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.throws(() => validateLatticeInput(`u0000${String.fromCharCode(0xD800)}`), RangeError);
});

test("ResumeProjects unmount cleanup invalidates and aborts input-bearing remote work", async () => {
  const source = await readFile(new URL("../app/resume/ResumeProjects.tsx", import.meta.url), "utf8");
  const cleanup = source.match(
    /useEffect\(\(\) => \{\s*latticeMountedRef\.current = true;\s*return \(\) => \{(?<body>[\s\S]*?)\n    \};\n  \}, \[\]\);/u,
  )?.groups?.body;
  assert.ok(cleanup, "the unmount cleanup must remain explicit and independently inspectable");

  const teardownSequence = [
    "latticeMountedRef.current = false",
    "latticeJobRef.current += 1",
    "const controller = latticeAbortRef.current",
    "latticeAbortRef.current = null",
    "controller?.abort()",
    "latticeInputRef.current.value = \"\"",
    "latticeInputRef.current = null",
  ];
  let prior = -1;
  for (const operation of teardownSequence) {
    const index = cleanup.indexOf(operation);
    assert.ok(index > prior, `${operation} must occur in teardown order`);
    prior = index;
  }
  assert.doesNotMatch(cleanup, /\bset[A-Z][A-Za-z]+\(/u, "unmount cleanup must not schedule React state updates");

  const lateUpdateGuards = source.match(
    /!latticeMountedRef\.current \|\| latticeJobRef\.current !== jobId/gu,
  ) ?? [];
  assert.ok(lateUpdateGuards.length >= 3, "each asynchronous remote continuation must be mount-and-job guarded");
  assert.doesNotMatch(source, /discardLocalLatticeModel|interruptLocalLatticeModel|releaseCurrentLatticeLease/u);
});

test("all resume production sources remain free of canned transformations and runtime-text persistence or exfiltration", async () => {
  const files = await productionResumeFiles(new URL("../app/resume/", import.meta.url));
  const records = await Promise.all(files.map(async (file) => ({ file, source: await readFile(file, "utf8") })));
  assert.ok(records.length >= 10);

  for (const { file, source } of records) {
    const label = file.pathname;
    const exfiltrationScanSource = /latticeWebllm\.worker\.ts$/u.test(label)
      ? source.replace(/\["XMLHttpRequest", "WebSocket", "EventSource", "WebTransport"\]/u, "[]")
      : source;
    assert.doesNotMatch(
      exfiltrationScanSource,
      /sample(?:Input|Output)|example(?:Input|Output)|phraseSubstitution|rewriteTable|sourceFixture|outputFixture|presetSample/iu,
      label,
    );
    assert.doesNotMatch(
      exfiltrationScanSource,
      /\blocalStorage\b|\bsessionStorage\b|indexedDB\.(?:open|deleteDatabase)|\bsendBeacon\b|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|console\.(?:log|info|debug)/u,
      label,
    );
  }

  const fetchRecords = records.flatMap(({ file, source }) => [...source.matchAll(/\bfetch\s*\(/gu)].map((match) => ({ file, source, index: match.index })));
  const tokenizerFetches = fetchRecords.filter(({ file }) => /\/app\/resume\/lattice\/latticeWebllm\.worker\.ts$/u.test(file.pathname));
  const leaseFetches = fetchRecords.filter(({ file }) => /\/app\/resume\/lattice\/usageLease\.js$/u.test(file.pathname));
  assert.equal(fetchRecords.length, 2);
  assert.equal(tokenizerFetches.length, 1);
  assert.equal(leaseFetches.length, 1, "lease methods share one bounded, bodyless transport helper");
  const fetchWindow = tokenizerFetches[0].source.slice(tokenizerFetches[0].index, tokenizerFetches[0].index + 360);
  assert.match(fetchWindow, /fetch\(new URL\("tokenizer\.json", LATTICE_MODEL_ROLES\[role\]\.model\)/u);
  assert.doesNotMatch(fetchWindow, /\bbody\s*:|\bmethod\s*:/u);
  const assetPolicy = records.find(({ file }) => /\/app\/resume\/lattice\/assetRequestPolicy\.js$/u.test(file.pathname));
  assert.ok(assetPolicy);
  assert.match(assetPolicy.source, /credentials:\s*"omit"/u);
  assert.match(assetPolicy.source, /referrerPolicy:\s*"no-referrer"/u);
  assert.match(tokenizerFetches[0].source, /useIndexedDBCache:\s*false/u);
  for (const leaseFetch of leaseFetches) {
    const leaseWindow = leaseFetch.source.slice(leaseFetch.index, leaseFetch.index + 400);
    assert.match(leaseWindow, /fetch\(LEASE_PATH/u);
    assert.doesNotMatch(leaseWindow, /\bbody\s*:/u);
  }
});


test("only host-proved nonmaterial repairs omit the rejected draft and still require independent clearance", async (context) => {
  const source = `${opaqueWords(8)}\n\n${opaqueWords(9)}`;
  for (const outcome of ["material repair", "prior semantic failure", "repeated copy", "semantic rejection", "protocol correction"]) {
    await context.test(outcome, async () => {
      const events = []; let certificates = 0;
      const adapter = scriptedAdapter({
        generate(request) {
          events.push("generate");
          assert.equal(request.repairFromSource, undefined);
          const draft = rawCandidate(request, { identity: true });
          for (const passage of draft.passages) passage.text = passage.text.toUpperCase();
          return draft;
        },
        verify(request, count) {
          events.push(`verify:${count}`);
          return rawVerification(request, count === 1 ? {
            ...(outcome === "prior semantic failure" ? { gates: { semanticFidelity: false } } : {}), issues: [{
            id: "materiality-only", check: "materiality", passageId: request.batch.passages[0].id,
            atomIds: [], message: "PRIVATE-PROVIDER-REVIEW-MUST-NOT-CROSS",
          }] } : outcome === "semantic rejection" ? { gates: { semanticFidelity: false } } : {});
        },
        repair(request, count) {
          events.push(`repair:${count}`);
          assert.equal(request.repairFromSource, true);
          assert.equal(request.regenerationFromReanalysis, undefined);
          assert.equal(request.verification.available, true);
          assert.equal(request.verification.decision, "repair");
          assert.ok(request.deterministicFindings.length > 0);
          assert.ok(request.deterministicFindings.every((finding) => deterministicFindingRule(finding) === "D14"));
          assert.equal(hasOnlyBoundNonmaterialFindings(request), true);
          for (const deterministicFindings of [[], request.deterministicFindings.map((finding) => Object.freeze({ ...finding })),
            [Object.freeze({ id: "candidate-not-material", passageId: request.batch.passages[0].id,
              atomIds: [], message: "D14", rule: "D14" })],
            request.deterministicFindings.map((finding) => new Proxy(finding, {}))]) {
            assert.equal(hasOnlyBoundNonmaterialFindings({ ...request, deterministicFindings }), false);
          }
          assert.equal(hasOnlyBoundNonmaterialFindings({ ...request, batch: { passages: [] } }), false);
          assert.equal(hasOnlyBoundNonmaterialFindings({ ...request, analysis: { passages: request.analysis.passages
            .map((plan) => ({ ...plan, disposition: "retain-if-conformant" })) } }), false);
          const messages = repairMessages(request, { analysisPlanDialect: "compact-wire-v2" });
          const payload = inertModelPayload(messages);
          assert.equal(Object.hasOwn(payload, "rejectedCandidate"), false);
          assert.deepEqual(payload.sourcePassages.map((passage) => passage.slice(0, 2)),
            request.batch.passages.map(({ id, text }) => [id, text]));
          assert.deepEqual(payload.deterministicFindings, request.deterministicFindings);
          assert.equal(payload.verification[0], "repair");
          assert.deepEqual(payload.verification[1], outcome === "prior semantic failure" ? ["semanticFidelity"] : []);
          assert.deepEqual(payload.verification[3], [["materiality", request.batch.passages[0].id]]);
          for (const passage of request.candidate.passages) assert.equal(JSON.stringify(payload).includes(passage.text), false);
          assert.doesNotMatch(JSON.stringify(messages), /PRIVATE-PROVIDER-REVIEW-MUST-NOT-CROSS/u);
          if (outcome === "protocol correction" && count === 1) return {};
          return rawCandidate(request, { identity: outcome === "repeated copy" });
        },
        certify(request) {
          events.push("certify"); certificates += 1;
          return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "accept",
            checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] };
        },
      });
      const result = await runTextToLattice(source, { adapter });
      const accepted = ["material repair", "prior semantic failure", "protocol correction"].includes(outcome);
      assert.equal(result.status, accepted ? "translated" : "unable-to-attempt");
      assert.equal(result.text === null, !accepted);
      if (!accepted) assertCandidateWithheld(result);
      assert.equal(certificates, accepted ? 1 : 0);
      assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: outcome === "protocol correction" ? 2 : 1 });
      assert.deepEqual(events, ["generate", "verify:1", "repair:1",
        ...(outcome === "protocol correction" ? ["repair:2"] : []), "verify:2", ...(accepted ? ["certify"] : [])]);
    });
  }
});

test("standard multi-passage regeneration binds the new draft to the current analysis", async (context) => {
  const source = [opaqueWords(9), opaqueWords(8, "uu")].join("\n\n");
  for (const scenario of ["copied rewrite", "independent refusal", "reserved capacity", "retained", "retention refused"]) {
    await context.test(scenario, async () => {
      const retained = scenario === "retained" || scenario === "retention refused";
      let corrections = 0;
      const adapter = scriptedAdapter({
        analyze: (request, count) => rawAnalysis(request, {
          disposition: retained && count > 1 ? "retain-if-conformant" : "rewrite",
        }),
        generate(request, count) {
          const draft = rawCandidate(request);
          if (count > 1) draft.passages[0].text = request.batch.passages[0].text.toUpperCase();
          return draft;
        },
        repair(request) {
          assert.equal(request.correctCopiedLongDraft, true);
          assert.equal(request.verification, null);
          assert.deepEqual(request.deterministicFindings.map(f => f.passageId), [request.batch.passages[0].id]);
          corrections++;
          const draft = rawCandidate(request);
          draft.passages[1].text = "untargeted";
          return draft;
        },
        verify(request, count) {
          if (count === 1) return rawVerification(request, { gates: { sourceCoverage: false } });
          assert.equal(request.candidate.passages[1].text, retained
            ? request.batch.passages[1].text : changedText(request.batch.passages[1].text));
          if (retained) {
            for (const [i, passage] of request.candidate.passages.entries()) {
              assert.equal(passage.text, request.batch.passages[i].text);
              assert.deepEqual(passage.preservedAtomIds, request.analysis.passages[i].atoms.map(atom => atom.id));
            }
          }
          return rawVerification(request, scenario === "independent refusal" ? { gates: { safety: false } }
            : scenario === "retention refused" ? { passage: { conformanceConfirmed: false } } : {});
        },
      });
      adapter.completionCapacity = () => ({ remaining: scenario === "reserved capacity" ? 4 : 28 });
      const result = await runTextToLattice(source, { adapter, providerCallLimit: 32 });
      assert.equal(adapter.calls.verify, 2);
      assert.equal(adapter.calls.generate, retained ? 1 : 2);
      assert.equal(corrections, retained || scenario === "reserved capacity" ? 0 : 1);
      if (scenario === "copied rewrite") assert.equal(result.status, "translated");
      else if (scenario === "retained") assert.equal(result.status, "conformant-for-context");
      else assertCandidateWithheld(result);
    });
  }
});

test("a singleton group in an automatic document must account for its own units before certification", async () => {
  const source = Array.from({ length: 5 }, (_, index) => opaqueWords(8, `row${index}word`) + ".").join("\n\n");
  const groups = preflightLatticeInput(source, { providerCallLimit: 32 }).batches;
  assert.deepEqual(groups.map(group => group.passages.length), [4, 1]);
  const singleton = groups[1].id;
  for (const independentRefusal of [false, true]) {
    let clarified = false;
    const adapter = scriptedAdapter({
      analyze(request) {
        return rawAnalysis(request, { disposition: "retain-if-conformant" });
      },
      generate() { assert.fail("Verified retention plans can bind exact source directly"); },
      verify(request) {
        assert.equal(request.standardDocumentReview, true);
        for (const [index, passage] of request.candidate.passages.entries()) {
          assert.equal(passage.text, request.batch.passages[index].text);
          assert.deepEqual(passage.preservedAtomIds, request.analysis.passages[index].atoms.map(atom => atom.id));
        }
        if (request.batch.id !== singleton) return rawVerification(request);
        if (getLatticeVerificationCorrection(request) === "atom-decision") {
          clarified = true;
          return rawVerification(request, independentRefusal ? { decision: "reject", gates: { languageSupported: false } } : {});
        }
        const reply = rawVerification(request);
        reply.passages[0].checkedAtomIds = [];
        return reply;
      },
    });
    const result = await runTextToLattice(source, { adapter, providerCallLimit: 32 });
    assert.equal(clarified, true);
    if (independentRefusal) assertCandidateWithheld(result);
    else assert.equal(result.text, source);
  }
});

test("a downgraded short-document rewrite can reuse only a fully checked meaning graph", async () => {
  const source = [opaqueWords(8), opaqueWords(9, "other")].join("\n\n");
  for (const needsNewGraph of [false, true]) {
    let checkedFreshDraft = false;
    const adapter = scriptedAdapter({
      analyze(request) {
        return withPassageOrigins(rawAnalysis(request), request, [0, 1]);
      },
      generate(request, count) {
        return rawCandidate(request, { identity: count === 1 });
      },
      repair(request) {
        assert.equal(needsNewGraph, false);
        assert.equal(request.correctCopiedLongDraft, true);
        return rawCandidate(request);
      },
      verify(request, count) {
        if (count === 1) return rawVerification(request, needsNewGraph ? { gates: { sourceCoverage: false } } : {});
        assert.ok(request.candidate.passages.every((p, i) => p.text !== request.batch.passages[i].text));
        checkedFreshDraft = true;
        return rawVerification(request);
      },
    });
    const result = await runTextToLattice(source, { adapter, providerCallLimit: 32 });
    assert.equal(result.status, "translated");
    assert.equal(checkedFreshDraft, true);
    assert.equal(adapter.calls.analyze, needsNewGraph ? 2 : 1);
    assert.equal(adapter.calls.repair, needsNewGraph ? 0 : 1);
  }
});

test("standard multipart review resolves contradictory coverage on the same draft", async () => {
  const source = [opaqueWords(9), opaqueWords(8, "uu")].join("\n\n");
  for (const persists of [false, true]) {
    let rechecks = 0;
    const adapter = scriptedAdapter({
      verify(request) {
        const reply = rawVerification(request);
        if (getLatticeVerificationCorrection(request) === "atom-decision") {
          rechecks++;
          assert.deepEqual(getLatticeVerificationMissingPositions(request), [[1, [1]]]);
          if (!persists) return reply;
        }
        reply.passages[1].missingAtomIds = [reply.passages[1].checkedAtomIds.pop()];
        return reply;
      },
    });
    const result = await runTextToLattice(source, { adapter, providerCallLimit: 32 });
    assert.ok(rechecks > 0);
    if (persists) assertCandidateWithheld(result);
    else assert.equal(result.status, "translated");
  }
});

test("mixed deterministic repair findings keep the rejected candidate strategy", async () => {
  const adapter = scriptedAdapter({
    generate(request) {
      const candidate = rawCandidate(request, { identity: true });
      candidate.passages[0].layer = "experiential";
      return candidate;
    },
    repair(request) {
      assert.deepEqual(request.deterministicFindings.map(deterministicFindingRule).sort(), ["D12", "D14"]);
      assert.equal(hasOnlyBoundNonmaterialFindings(request), false);
      assert.equal(request.repairFromSource, undefined);
      assert.equal(request.verification.available, true);
      assert.ok(inertModelPayload(repairMessages(request)).rejectedCandidate);
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(adapter.calls, { analyze: 1, generate: 1, verify: 2, repair: 1 });
});

test("authentic materiality failure remains bound to its own rewrite passage", async (context) => {
  const source = `${opaqueWords(8)}\n\n${opaqueWords(9)}`;
  assert.equal(preflightLatticeInput(source).batches[0].passages.length, 2);
  for (const issueOnWrongPassage of [false, true]) await context.test(issueOnWrongPassage ? "wrong passage withheld" : "same passage repaired", async () => {
    let certificates = 0;
    const adapter = scriptedAdapter({
      generate(request) {
        const candidate = rawCandidate(request);
        candidate.passages[0].text = request.batch.passages[0].text;
        return candidate;
      },
      verify(request, count) {
        if (count > 1 && !issueOnWrongPassage) return rawVerification(request);
        const actualD14 = request.deterministicFindings.filter((finding) => deterministicFindingRule(finding) === "D14");
        assert.equal(actualD14.length, 1);
        assert.equal(actualD14[0].passageId, request.batch.passages[0].id);
        return rawVerification(request, { decision: "repair", passage: { materiality: true }, issues: [{
          id: "materiality-scope", check: "materiality", passageId: request.batch.passages[issueOnWrongPassage ? 1 : 0].id,
          atomIds: [], message: "The selected passage is not material.",
        }] });
      },
      repair(request) {
        assert.equal(issueOnWrongPassage, false);
        assert.equal(request.verification.passages[0].materiality, false);
        assert.equal(request.verification.passages[1].materiality, true);
        return rawCandidate(request);
      },
      certify(request) {
        certificates += 1;
        return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "accept",
          checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] };
      },
    });
    const result = await runTextToLattice(source, { adapter });
    assert.equal(result.status === "translated", !issueOnWrongPassage);
    assert.equal(result.text === null, issueOnWrongPassage);
    assert.equal(adapter.calls.analyze, 1);
    assert.equal(adapter.calls.generate, 1);
    assert.equal(adapter.calls.verify, 2);
    assert.equal(adapter.calls.repair, issueOnWrongPassage ? 0 : 1);
    assert.equal(certificates, issueOnWrongPassage ? 0 : 1);
  });
});

test("host materiality reconciliation preserves structural replacement-analysis prerequisites", async (context) => {
  for (const replacementValid of [false, true]) await context.test(replacementValid ? "valid graph then regenerate" : "failed graph blocks candidate repair", async () => {
    const events = []; let certificates = 0;
    const adapter = scriptedAdapter({
      analyze(request, count) {
        events.push(`analyze:${count}`);
        if (count > 1 && !replacementValid) return {};
        return rawAnalysis(request);
      },
      generate(request, count) {
        events.push(`generate:${count}`);
        assert.equal(request.repairFromSource, undefined, "regeneration keeps its source-and-revised-plan contract");
        return rawCandidate(request, { identity: count === 1 });
      },
      verify(request, count) {
        events.push(`verify:${count}`);
        if (count === 1) {
          assert.equal(request.deterministicFindings.some((finding) => deterministicFindingRule(finding) === "D14"), true);
          return rawVerification(request, { decision: "repair", gates: { sourceCoverage: false }, passage: { materiality: true } });
        }
        return rawVerification(request);
      },
      repair() { assert.fail("a structural failure must regenerate only after valid reanalysis"); },
      certify(request) {
        certificates += 1;
        return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "accept",
          checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])), issues: [] };
      },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.status === "translated", replacementValid);
    assert.equal(result.text === null, !replacementValid);
    assert.equal(adapter.calls.repair, 0);
    assert.equal(certificates, 0, "a single unbroken passage does not add document certification");
    assert.deepEqual(events, replacementValid
      ? ["analyze:1", "generate:1", "verify:1", "analyze:2", "generate:2", "verify:2"]
      : ["analyze:1", "generate:1", "verify:1", "analyze:2", "analyze:3"]);
  });
});

test("empty layer support can spend the existing repair on an authentic nonmaterial candidate", async () => {
  const events = [];
  const adapter = scriptedAdapter({
    generate(request) { return rawCandidate(request, { identity: true }); },
    verify(request, count) {
      events.push(`verify:${count}`);
      if (count <= 2) return rememberRejectedResult({}, "coverage", count === 1 ? "V16M" : "V17M");
      return rawVerification(request);
    },
    repair(request) {
      events.push("repair");
      assert.equal(request.verification, null, "unavailable verification supplies no model findings");
      assert.equal(request.repairFromSource, true);
      assert.ok(request.deterministicFindings.every((finding) => deterministicFindingRule(finding) === "D14"));
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(opaqueWords(8), { adapter });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.analyze, 1);
  assert.equal(adapter.calls.generate, 1);
  assert.equal(adapter.calls.repair, 1);
  assert.deepEqual(events, ["verify:1", "verify:2", "repair", "verify:3"]);
});

test("empty-support recovery requires both authentic support failures and only D14", async (context) => {
  const cases = [
    ["prior width failure", "V17L", "V17M"], ["current width failure", "V17M", "V17L"],
    ...["V14LE", "V14LS", "V14LG"].flatMap((rule) => [
      [`prior check width ${rule}`, rule, "V17M"], [`current check width ${rule}`, "V17M", rule],
    ]),
    ["prior field failure", "V01F", "V17M"], ["current field failure", "V17M", "V01F"],
    ["prior retained coverage", "V20", "V17M"], ["current criterion coverage", "V17M", "V23M"],
    ["copied rejection", "V17M", "V17M"], ["no D14", "V17M", "V17M"],
    ["mixed deterministic findings", "V17M", "V17M"], ["valid unsupported language", null, null],
  ];
  for (const [name, first, second] of cases) await context.test(name, async () => {
    const adapter = scriptedAdapter({
      generate(request) {
        const candidate = rawCandidate(request, { identity: name !== "no D14" });
        if (name === "mixed deterministic findings") candidate.passages[0].layer = "experiential";
        return candidate;
      },
      verify(request, count) {
        if (name === "valid unsupported language") return rawVerification(request, { gates: { languageSupported: false } });
        if (name === "mixed deterministic findings") {
          assert.deepEqual(request.deterministicFindings.map(deterministicFindingRule).sort(), ["D12", "D14"]);
        }
        const rule = count === 1 ? first : second;
        const result = rememberRejectedResult({}, rule.endsWith("L") || /^V14L[ESG]$/u.test(rule) ? "value-domain"
          : rule.endsWith("F") ? "field-set" : "coverage", rule);
        return name === "copied rejection" ? { ...result, rejectionRule: rule, rejectionCategory: "coverage" } : result;
      },
      repair() { assert.fail("unrelated or untrusted evidence must not grant material repair"); },
    });
    const result = await runTextToLattice(opaqueWords(8), { adapter });
    assert.equal(result.text, null);
    assert.equal(adapter.calls.repair, 0);
    assert.equal(adapter.calls.analyze, 1);
    assert.equal(adapter.calls.verify, name === "valid unsupported language" ? 1 : 2);
  });
});

test("empty-support recovery cannot add another replacement after repair or recheck failure", async (context) => {
  for (const failure of ["invalid repair", "invalid recheck", "structural recheck", "cancellation"]) {
    await context.test(failure, async () => {
      const controller = new AbortController();
      const adapter = scriptedAdapter({
        generate(request) { return rawCandidate(request, { identity: true }); },
        verify(request, count) {
          if (count <= 2 || failure === "invalid recheck") return rememberRejectedResult({}, "coverage", "V17M");
          return rawVerification(request, { gates: { sourceCoverage: false } });
        },
        repair(request) {
          assert.equal(request.verification, null);
          if (failure === "cancellation") controller.abort();
          return failure === "invalid repair" ? {} : rawCandidate(request);
        },
        certify() { assert.fail("failed fresh verification cannot certify"); },
      });
      const pending = runTextToLattice(opaqueWords(8), { adapter, signal: controller.signal });
      if (failure === "cancellation") await assert.rejects(pending, { name: "AbortError" });
      else assert.equal((await pending).text, null);
      assert.equal(adapter.calls.analyze, 1, "no second reanalysis/replacement opportunity");
      assert.equal(adapter.calls.generate, 1);
      assert.equal(adapter.calls.repair, failure === "invalid repair" ? 2 : 1, "one repair stage with only its existing correction");
      assert.equal(adapter.calls.verify, failure === "invalid recheck" ? 4 : failure === "structural recheck" ? 3 : 2);
    });
  }
});

test("successful correction stages record normalized recovery rather than acceptance or candidate lineage", async (context) => {
  const identity = (request) => rawCandidate(request, { identity: true });
  const structural = (request) => rawVerification(request, { gates: { sourceCoverage: false } });
  const unsupported = (request) => rawVerification(request, { gates: { languageSupported: false } });
  const cases = [
    ["none", { generate: identity, repair: identity }],
    ["atomization", { analyze: (request, count) => count === 1 ? {} : rawAnalysis(request), generate: identity, repair: identity }],
    ["generation", { generate: (request, count) => count === 1 ? {} : identity(request), verify: unsupported }],
    ["generation-recovery", { generate: () => ({}), repair: (request, count) => count === 1 ? {} : identity(request), verify: unsupported }],
    ["verification", { generate: identity, verify: (request, count) => count === 1 ? {} : unsupported(request) }],
    ["repair", { generate: identity, repair: (request, count) => count === 1 ? {} : identity(request) }],
    ["reverification", { generate: identity, repair: identity, verify: (request, count) => count === 2 ? {} : rawVerification(request) }],
    ["re-atomization", { generate: identity, verify: structural, analyze: (request, count) => count === 2 ? {} : rawAnalysis(request) }],
    ["regeneration", { generate: (request, count) => count === 2 ? {} : identity(request), verify: structural }],
    ["generation", { generate: (request, count) => count === 1 ? {} : identity(request), repair: identity }, "corrected initial draft later replaced"],
    ["mixed", { generate: (request, count) => count === 1 ? {} : identity(request), repair: (request, count) => count === 1 ? {} : identity(request) }],
    ["none", { generate: identity, repair: () => ({}) }, "failed correction is not successful"],
    ["generation", { generate: (request, count) => count === 1 ? {} : identity(request), repair: () => ({}) }, "successful correction survives discarded later repair"],
  ];
  for (const [expected, behavior, label = expected] of cases) await context.test(label, async () => {
    const source = opaqueWords(12);
    const baselineAdapter = scriptedAdapter(behavior);
    const baseline = await runTextToLattice(source, { adapter: baselineAdapter });
    const adapter = scriptedAdapter(behavior);
    let trace;
    const result = await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);
    assert.deepEqual(result, baseline);
    assert.deepEqual(adapter.calls, baselineAdapter.calls);
    assert.equal(getLatticeWithheldPipelineObservation(trace).successfulCorrectionStage, expected);
    assert.doesNotMatch(JSON.stringify(result), /successfulCorrectionStage/u);
  });
});

test("post-repair certification correction is protocol recovery even when its valid review rejects", async () => {
  let certificateCalls = 0;
  let trace;
  const adapter = scriptedAdapter({
    generate: (request) => rawCandidate(request, { identity: true }),
    certify(request) {
      certificateCalls += 1;
      if (certificateCalls === 1) return {};
      return { certificateId: request.certificateId, obligationIds: request.obligationIds, decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, name !== "boundaryFidelity"])), issues: [] };
    },
  });
  const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter,
    onCandidateWithheldDiagnostic(value) { trace = value; } });
  assertCandidateWithheld(result);
  assert.equal(certificateCalls, 2);
  assert.deepEqual(getLatticeWithheldPipelineObservation(trace), { retryPath: "repair", candidateLineage: "repair",
    initialDeterministic: "d14-only", successfulCorrectionStage: "document-certification", initialRetentionDowngrade: "none",
    initialRetainedPlan: "none", structuralRetryReason: "none", committedRetainOverride: "not-applicable",
    finalD14Comparison: "not-applicable" });
  assert.equal(trace.certification, "performed-not-accepted");
});

test("repeated successful corrections in one phase aggregate without retaining a count", async () => {
  const source = Array.from({ length: 5 }, () => opaqueWords(12)).join("\n\n");
  const batches = preflightLatticeInput(source).batches;
  assert.ok(batches.length > 1);
  let trace;
  const adapter = scriptedAdapter({
    generate: (request) => request.protocolFeedback ? rawCandidate(request, { identity: true }) : {},
    verify: (request) => rawVerification(request, { gates: { languageSupported: false } }),
  });
  const result = await runTextToLattice(source, { adapter, onCandidateWithheldDiagnostic(value) { trace = value; } });
  assertCandidateWithheld(result);
  assert.equal(adapter.calls.generate, batches.length * 2);
  assert.deepEqual(getLatticeWithheldPipelineObservation(trace), { retryPath: "none", candidateLineage: "initial",
    initialDeterministic: "d14-only", successfulCorrectionStage: "generation", initialRetentionDowngrade: "none",
    initialRetainedPlan: "none", structuralRetryReason: "none", committedRetainOverride: "not-applicable",
    finalD14Comparison: "exact-source" });
});


test("initial retention downgrade observations follow consumed normalized analyses only", async (context) => {
  const identity = (request) => rawCandidate(request, { identity: true });
  const unsupported = (request) => rawVerification(request, { gates: { languageSupported: false } });
  const tagged = (request, value = "none") => rememberLatticeAnalysisRetentionDowngrade(rawAnalysis(request), value);
  const incompleteRetention = (request) => {
    const raw = rawAnalysis(request, { disposition: "retain-if-conformant" });
    raw.passages[0].conformanceEvidenceSpanIds.pop();
    return raw;
  };
  const cases = [
    ["decoder downgrade", { analyze: (request) => tagged(request, "present") }, "present"],
    ["host downgrade with decoder provenance", { analyze: incompleteRetention }, "present"],
    ["complete retention remains none", { analysisOptions: { disposition: "retain-if-conformant" } }, "none"],
    ["missing adapter provenance", { retentionObservation: false }, null],
    ["missing adapter provenance despite local downgrade", { retentionObservation: false, analyze: incompleteRetention }, null],
    ["cloned authenticated input", { retentionObservation: false, analyze: (request) => ({ ...tagged(request) }) }, null],
    ["proxied authenticated input", { retentionObservation: false, analyze: (request) => new Proxy(tagged(request), {}) }, null],
    ["property spoof", { retentionObservation: false, analyze(request) {
      const raw = rawAnalysis(request); Object.defineProperty(raw, "initialRetentionDowngrade", { value: "none" }); return raw;
    } }, null],
    ["failed first normalization excluded", { analyze: (request, count) => count === 1
      ? rememberLatticeAnalysisRetentionDowngrade({ ...rawAnalysis(request, { disposition: "retain-if-conformant" }), extra: true }, "present")
      : tagged(request) }, "none"],
  ];
  for (const [name, behavior, expected] of cases) await context.test(name, async () => {
    const options = { generate: identity, verify: unsupported, ...behavior };
    const baselineAdapter = scriptedAdapter(options);
    const baseline = await runTextToLattice(opaqueWords(36), { adapter: baselineAdapter });
    const adapter = scriptedAdapter(options); let trace;
    const result = await runTextToLattice(opaqueWords(36), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result); assert.deepEqual(result, baseline); assert.deepEqual(adapter.calls, baselineAdapter.calls);
    const observation = getLatticeWithheldPipelineObservation(trace);
    assert.equal(observation?.initialRetentionDowngrade ?? null, expected);
    if (expected === null) assert.equal(observation, null, "unknown provenance suppresses the complete group");
    else assert.equal(observation.initialRetainedPlan, name === "complete retention remains none" ? "present" : "none");
    assert.doesNotMatch(JSON.stringify(result), /initialRetentionDowngrade|PRIVATE/u);
  });

  await context.test("later reanalysis does not replace initial observation", async () => {
    let trace;
    const adapter = scriptedAdapter({ generate: identity,
      analyze: (request, count) => tagged(request, count === 1 ? "none" : "present"),
      verify: (request) => rawVerification(request, { gates: { sourceCoverage: false } }),
    });
    const result = await runTextToLattice(opaqueWords(12), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result); assert.equal(adapter.calls.analyze, 2);
    assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetentionDowngrade, "none");
  });

  for (const markChild of [false, true]) await context.test(`surviving adaptive splits ${markChild ? "present" : "none"}`, async () => {
    let trace;
    const adapter = scriptedAdapter({ generate: identity, verify: unsupported,
      analyze(request, count) {
        if (count === 1) { const error = new Error("synthetic limit"); error.code = "provider_output_limit"; throw error; }
        return tagged(request, markChild && count === 2 ? "present" : "none");
      },
    });
    const result = await runTextToLattice(LATTICE_PRODUCTION_CANARY_TEXT, { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result); assert.equal(adapter.calls.analyze, 3); assert.equal(adapter.calls.generate, 2);
    assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetentionDowngrade, markChild ? "present" : "none");
    assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetainedPlan, "none");
  });

  await context.test("a retained surviving split child establishes initial plan presence", async () => {
    let trace;
    const adapter = scriptedAdapter({ generate: identity, verify: unsupported, analyze(request, count) {
      if (count === 1) { const error = new Error("synthetic limit"); error.code = "provider_output_limit"; throw error; }
      return rawAnalysis(request, { disposition: count === 2 ? "retain-if-conformant" : "rewrite" });
    } });
    const result = await runTextToLattice(LATTICE_PRODUCTION_CANARY_TEXT, { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result);
    assert.equal(adapter.calls.analyze, 3);
    assert.equal(adapter.calls.generate, 2);
    assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetainedPlan, "present");
    assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetentionDowngrade, "none");
  });

  await context.test("any unknown consumed batch suppresses a known present batch", async () => {
    let trace;
    const adapter = scriptedAdapter({ retentionObservation: false, generate: identity, verify: unsupported,
      analyze: (request, count) => count === 1 ? tagged(request, "present") : rawAnalysis(request),
    });
    const result = await runTextToLattice(Array.from({ length: 5 }, () => opaqueWords(12)).join("\n\n"), { adapter,
      onCandidateWithheldDiagnostic(value) { trace = value; } });
    assertCandidateWithheld(result); assert.ok(adapter.calls.generate > 1);
    assert.equal(getLatticeWithheldPipelineObservation(trace), null);
  });
});


test("clarification replacement excludes the superseded initial retention observation", async () => {
  const source = opaqueWords(9);
  const pending = await runTextToLattice(source, { adapter: scriptedAdapter({ analysisOptions: { question: true } }) });
  const question = pending.questions[0];
  const answer = { questionId: question.id, questionFingerprint: question.fingerprint,
    sourceFingerprint: question.sourceFingerprint, analysisRevisionId: question.analysisRevisionId,
    questionStage: question.questionStage, passageId: question.passageId, answer: "The first reading" };
  let trace;
  const adapter = scriptedAdapter({
    analyze: (request, count) => rememberLatticeAnalysisRetentionDowngrade(
      rawAnalysis(request, { question: count === 1 }), count === 1 ? "present" : "none"),
    generate: (request) => rawCandidate(request, { identity: true }),
    verify: (request) => rawVerification(request, { gates: { languageSupported: false } }),
  });
  const result = await runTextToLattice(source, { adapter, clarificationAnswers: [answer],
    onCandidateWithheldDiagnostic(value) { trace = value; } });
  assertCandidateWithheld(result); assert.equal(adapter.calls.analyze, 2); assert.equal(adapter.calls.generate, 1);
  assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetentionDowngrade, "none");
  assert.equal(getLatticeWithheldPipelineObservation(trace).initialRetainedPlan, "none");
});

test("exact-source regeneration correction uses one shared slot and retains the actual normalized result", async (context) => {
  for (const mode of ["material", "still copied", "invalid correction", "other second defect", "protocol slot used",
    "case-only first", "other first defect", "explicit rewrite", "positive retention", "ordinary rewrite",
    "verification rejection", "certification rejection"]) await context.test(mode, async () => {
    const requests = []; let trace, certifications = 0, reverified;
    const corrected = ["material", "still copied", "invalid correction", "other second defect",
      "verification rejection", "certification rejection"].includes(mode);
    const adapter = scriptedAdapter({
      analyze(request, count) {
        return rawAnalysis(request, { layer: "operative", disposition: mode === "ordinary rewrite"
          || mode === "explicit rewrite" && count === 2 ? "rewrite" : "retain-if-conformant" });
      },
      generate(request, count) {
        requests.push(request);
        if (mode === "protocol slot used" && count === 2 || mode === "invalid correction" && count === 3) return {};
        const result = rawCandidate(request, { identity: count !== 3 || mode === "still copied" || mode === "protocol slot used" });
        if (mode === "case-only first" && count === 2) result.passages[0].text = result.passages[0].text.toUpperCase();
        if (mode === "other first defect" && count === 2 || mode === "other second defect" && count === 3) {
          result.passages[0].layer = "experiential";
        }
        if (count === 3 && corrected) {
          assert.equal(Object.hasOwn(request, "protocolFeedback"), false);
          assert.equal(Object.hasOwn(request, LATTICE_STAGE_DIAGNOSTIC_CONTEXT), false);
          const payload = JSON.parse(candidateMessages(request)[1].content.slice(12, -13));
          assert.deepEqual(payload.regenerationFeedback.exactSourceCopyPassagePositions, [0]);
          for (const clone of [Object.freeze({ ...request }), Object.freeze({ ...request,
            exactSourceCopyPassagePositions: [0] })]) {
            assert.equal(JSON.parse(candidateMessages(clone)[1].content.slice(12, -13))
              .regenerationFeedback?.exactSourceCopyPassagePositions, undefined);
          }
        }
        return result;
      },
      verify(request, count) {
        if (count === 1) return rawVerification(request, {
          passage: mode === "positive retention" || mode === "ordinary rewrite"
            ? { clarity: false } : { conformanceConfirmed: false, clarity: false },
          gates: { sourceCoverage: false },
        });
        reverified = request;
        return rawVerification(request, mode === "verification rejection" ? { gates: { safety: false } } : {});
      },
      repair() { assert.fail("regeneration does not open a later repair cycle"); },
      certify(request) {
        certifications += 1;
        return { certificateId: request.certificateId, obligationIds: request.obligationIds,
          decision: mode === "certification rejection" ? "reject" : "accept",
          checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name,
            mode !== "certification rejection" || name !== "boundaryFidelity"])), issues: [] };
      },
    });
    const source = `${opaqueWords(12)}\n`;
    const result = await runTextToLattice(source, { adapter, allowExactSourceRegenerationCorrection: true, onCandidateWithheldDiagnostic: (value) => { trace = value; } });
    assert.equal(adapter.calls.generate, corrected || mode === "protocol slot used" ? 3 : 2);
    assert.equal(adapter.calls.analyze, 2); assert.equal(adapter.calls.repair, 0); assert.equal(adapter.calls.verify, 2);
    assert.ok(reverified);
    if (["material", "certification rejection", "verification rejection"].includes(mode)) {
      assert.notEqual(reverified.candidate.passages[0].text, reverified.batch.passages[0].text);
      assert.equal(reverified.deterministicFindings.length, 0);
    }
    if (mode === "other second defect") {
      assert.equal(reverified.candidate.passages[0].layer, "experiential");
      assert.deepEqual(reverified.deterministicFindings.map(({ id }) => id), ["candidate-layer"]);
    }
    if (mode === "invalid correction") {
      assert.equal(reverified.candidate.passages[0].text, reverified.batch.passages[0].text);
      assert.equal(reverified.analysis.passages[0].disposition, "rewrite");
      assert.equal(trace.stage, "regeneration"); assert.equal(trace.attempt, "2");
      assert.equal(trace.failureCause, "host-validation"); assert.equal(trace.priorValidationCategory, "none");
      for (const field of ["priorRejectionBoundary", "priorRejectionCategory", "priorRejectionRule"]) assert.equal(trace[field], "none");
      assert.equal(isClosedWithheldTrace(trace), true);
      assert.equal(isClosedWithheldTrace(Object.freeze({ ...trace, stage: "repair" })), false);
      assert.equal(isClosedWithheldTrace(Object.freeze({ ...trace, priorRejectionBoundary: "unknown",
        priorRejectionCategory: "other", priorRejectionRule: "unknown" })), false);
      assert.equal(getLatticeWithheldPipelineObservation(Object.freeze({ ...trace })), null);
    }
    if (mode === "material") assert.equal(result.status, "translated");
    else if (mode !== "positive retention") assertCandidateWithheld(result);
    assert.equal(certifications, ["material", "positive retention", "certification rejection"].includes(mode) ? 1 : 0);
    if (trace) assert.equal(getLatticeWithheldPipelineObservation(trace).successfulCorrectionStage,
      mode === "protocol slot used" ? "regeneration" : "none");
    for (const request of requests) assert.deepEqual(getLatticeRegenerationExactSourceCorrectionPositions(request), []);
    assert.doesNotMatch(JSON.stringify(result), /exactSourceCopyPassagePositions|regeneration-correction-unavailable/u);
  });
});

test("exact-source correction requires every affected passage to have the committed retention override", async (context) => {
  for (const mixedDefect of [false, true]) await context.test(String(mixedDefect), async () => {
    let positions;
    const adapter = scriptedAdapter({
      analyze(request) {
        const result = rawAnalysis(request, { layer: "operative", disposition: "retain-if-conformant" });
        if (mixedDefect) result.passages[1] = rawAnalysis(request, { layer: "operative" }).passages[1];
        return result;
      },
      generate(request, count) {
        if (count === 3) positions = JSON.parse(candidateMessages(request)[1].content.slice(12, -13))
          .regenerationFeedback.exactSourceCopyPassagePositions;
        return rawCandidate(request, { identity: count < 3 });
      },
      verify(request, count) {
        const result = rawVerification(request);
        if (count === 1) { result.passages[0].conformanceConfirmed = false; result.decision = "repair"; }
        return result;
      },
    });
    const result = await runTextToLattice(`${opaqueWords(12)}\n\n${opaqueWords(12, "z")}\n`, { adapter, allowExactSourceRegenerationCorrection: true });
    assert.equal(adapter.calls.generate, mixedDefect ? 2 : 3);
    assert.deepEqual(positions, mixedDefect ? undefined : [0]);
    if (mixedDefect) assertCandidateWithheld(result); else assert.equal(result.status, "translated");
  });
});

test("exact-source correction preserves abort and terminal provider/capacity behavior", async (context) => {
  for (const mode of ["abort", "context", "provider-call-limit", "provider-timeout"]) await context.test(mode, async () => {
    const controller = new AbortController(); const failure = new Error("synthetic terminal failure");
    failure.code = mode === "context" ? "lattice-context" : mode.replaceAll("-", "_");
    const adapter = scriptedAdapter({
      analysisOptions: { disposition: "retain-if-conformant" },
      generate(request, count) {
        if (count === 3) { if (mode === "abort") controller.abort(); throw failure; }
        return rawCandidate(request, { identity: true });
      },
      verify(request) { return rawVerification(request, { passage: { conformanceConfirmed: false, clarity: false } }); },
    });
    const action = runTextToLattice(`${opaqueWords(12)}\n`, { adapter, allowExactSourceRegenerationCorrection: true, signal: controller.signal });
    if (mode === "context") assertCandidateWithheld(await action);
    else await assert.rejects(action, (error) => mode === "abort" ? error.name === "AbortError" : error === failure);
    assert.deepEqual(adapter.calls, { analyze: 2, generate: 3, verify: 1, repair: 0 });
  });
});

test("shared engine leaves exact-source semantic correction off without a strict server opt-in", async (context) => {
  for (const option of [undefined, false, "true"]) await context.test(String(option), async () => {
    const adapter = scriptedAdapter({
      analysisOptions: { disposition: "retain-if-conformant" },
      generate(request) {
        assert.deepEqual(getLatticeRegenerationExactSourceCorrectionPositions(request), []);
        return rawCandidate(request, { identity: true });
      },
      verify(request) { return rawVerification(request, { passage: { conformanceConfirmed: false, clarity: false } }); },
    });
    const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter,
      ...(option === undefined ? {} : { allowExactSourceRegenerationCorrection: option }) });
    assertCandidateWithheld(result);
    assert.deepEqual(adapter.calls, { analyze: 2, generate: 2, verify: 2, repair: 0 });
  });
});

test("failed semantic invocation never invents a prior normalization error", async (context) => {
  for (const mode of ["syntax", "output limit"]) await context.test(mode, async () => {
    let trace;
    const error = mode === "syntax" ? new SyntaxError("synthetic unreadable result") : new Error("synthetic output cap");
    if (mode === "output limit") error.code = "lattice-output-length";
    const adapter = scriptedAdapter({
      analysisOptions: { disposition: "retain-if-conformant" },
      generate(request, count) { if (count === 3) throw error; return rawCandidate(request, { identity: true }); },
      verify(request) { return rawVerification(request, { passage: { conformanceConfirmed: false, clarity: false } }); },
    });
    const result = await runTextToLattice(`${opaqueWords(12)}\n`, { adapter, allowExactSourceRegenerationCorrection: true,
      onCandidateWithheldDiagnostic: (value) => { trace = value; } });
    assertCandidateWithheld(result);
    assert.deepEqual(adapter.calls, { analyze: 2, generate: 3, verify: 1, repair: 0 });
    if (mode === "syntax") {
      assert.equal(trace.stage, "regeneration"); assert.equal(trace.attempt, "2");
      assert.equal(trace.priorValidationCategory, "none"); assert.equal(trace.priorRejectionBoundary, "none");
      assert.equal(trace.priorRejectionCategory, "none"); assert.equal(trace.priorRejectionRule, "none");
    } else assert.equal(trace, undefined, "unsupported capacity-attempt metadata cannot fabricate prior protocol evidence");
  });
});

test("changing only the reading order is a translation with original wording counts", async () => {
  const source = "Copper arrived. Bronze arrived.\n\nCedar arrived. Amber arrived.";
  const adapter = scriptedAdapter({ analysisOptions: { disposition: "retain-if-conformant" } });
  const certify = adapter.certify;
  adapter.completionCapacity = () => ({ remaining: 12 });
  adapter.planDocumentOrder = async () => ({ paragraphs: [[2, 4], [1, 3]] });
  adapter.certify = async request => request.scope === "presentation-order"
    ? { ...await certify(request), clearerForPurpose: true } : certify(request);
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(result.text, "Bronze arrived. Amber arrived.\n\nCopper arrived. Cedar arrived.");
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, result.passageCount);
});
