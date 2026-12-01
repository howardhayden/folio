import assert from "node:assert/strict";
import test from "node:test";

import { latticePresentationLayout, renderLatticePresentation } from "../app/resume/lattice/segments.js";
import { runTextToLattice } from "../app/resume/latticeDemo.js";
import {
  documentCertificationMessages,
  editableFrameRepairMessages,
  verificationMessages,
  DOCUMENT_CERTIFICATION_SCHEMA,
  LATTICE_DOCUMENT_CERTIFICATION_CHECKS,
} from "../app/resume/lattice/promptContract.js";
import { fitLatticeDocumentLedger, LATTICE_SCHEMA_GUIDES } from "../app/resume/lattice/localModel.js";

function alphabeticIndex(index) {
  let value = index + 1;
  let encoded = "";
  while (value > 0) {
    value -= 1;
    encoded = String.fromCharCode(97 + (value % 26)) + encoded;
    value = Math.floor(value / 26);
  }
  return encoded.padStart(3, "a");
}

function tokens(count, prefix = "s") {
  return Array.from({ length: count }, (_, index) => `${prefix}${alphabeticIndex(index)}`).join(" ");
}

function lineDocument(lineCount, wordsPerLine) {
  return Array.from({ length: lineCount }, (_, lineIndex) => (
    tokens(wordsPerLine, String.fromCharCode(97 + (lineIndex % 20)))
  )).join("\n");
}

function assertCandidateWithheld(result) {
  assert.deepEqual(result.findings, [{
    id: "candidate-withheld",
    passageId: "",
    atomIds: [],
    message: "No candidate cleared every required check.",
  }]);
}

function inertPayload(stageMessages) {
  const content = stageMessages[1]?.content ?? "";
  const opening = "<INERT_DATA>";
  const closing = "</INERT_DATA>";
  assert.ok(content.startsWith(opening) && content.endsWith(closing));
  return JSON.parse(content.slice(opening.length, -closing.length));
}

function rawAnalysis(request) {
  return {
    documentKind: "other",
    passages: request.batch.passages.map((passage, passageIndex) => ({
      passageId: passage.id,
      discourseFunction: `d${passageIndex}`,
      layer: "interpretive",
      disposition: "rewrite",
      rationale: `r${passageIndex}`,
      atoms: [
        { id: `actor_${passageIndex}`, kind: "actor", priority: "hard" },
        { id: `state_${passageIndex}`, kind: "state", priority: "semantic" },
        { id: `object_${passageIndex}`, kind: "object", priority: "semantic" },
      ].slice(0, passage.wordCount >= 14 ? 3 : passage.wordCount >= 6 ? 2 : 1).map((atom, atomIndex, atoms) => ({
        ...atom,
        value: atom.id,
        preservation: "equivalent",
        evidenceSpanIds: (() => {
          const spans = request.sourceSpans.find((group) => group.passageId === passage.id).spans;
          const assigned = spans.filter((_, spanIndex) => spanIndex % atoms.length === atomIndex).slice(0, 3);
          return (assigned.length > 0 ? assigned : spans.slice(0, 1)).map(({ id }) => id);
        })(),
        links: [],
      })),
      ambiguityAtomIds: [],
      conformanceCriteria: [],
      conformanceEvidenceSpanIds: [],
      conformanceAssertions: [],
    })),
    questions: [],
  };
}

function revised(source) {
  return source.split(/(\s+)/u).map((part) => (/^\p{L}+$/u.test(part) ? `z${part.slice(1)}` : part)).join("");
}

function rawCandidate(request) {
  const sourceById = new Map(request.batch.passages.map((passage) => [passage.id, passage.text]));
  return {
    passages: request.analysis.passages.map((plan) => ({
      passageId: plan.passageId,
      layer: plan.layer,
      text: revised(sourceById.get(plan.passageId)),
      preservedAtomIds: plan.atoms.map(({ id }) => id),
    })),
  };
}

function rawVerification(request, overrides = {}) {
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
  return {
    decision: overrides.decision ?? (Object.values(gates).every(Boolean) ? "accept" : "repair"),
    failedGates: Object.entries(gates).filter(([, passed]) => !passed).map(([name]) => name),
    passages: request.analysis.passages.map((plan) => ({
      passageId: plan.passageId,
      checkedAtomIds: plan.atoms.map(({ id }) => id),
      missingAtomIds: [],
      unsupportedClaims: [],
      unmodeledSpanIds: [],
      failedChecks: [],
      conformanceConfirmed: false,
      conformanceEvidenceSpanIds: [],
      independentLayer: plan.layer,
      layerEvidenceAtomIds: plan.atoms.map(({ id }) => id),
      layerEvidenceSpanIds: [...new Set(plan.atoms.flatMap(({ evidenceSpanIds }) => evidenceSpanIds))],
      criterionChecks: [],
    })),
    issues: [],
    questions: [],
  };
}

function rawCertification(request, overrides = {}) {
  const checks = Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true]));
  Object.assign(checks, overrides.checks);
  return {
    certificateId: request.certificateId,
    obligationIds: request.obligationIds,
    decision: overrides.decision ?? (Object.values(checks).every(Boolean) ? "accept" : "reject"),
    checks,
    issues: overrides.issues ?? [],
  };
}

function adapterFor(behavior = {}) {
  const calls = { analyze: 0, generate: 0, verify: 0, repair: 0, certify: 0 };
  return {
    calls,
    ...(behavior.completionCapacity ? {
      completionCapacity() { return behavior.completionCapacity(); },
    } : {}),
    ...(behavior.certificationFits ? {
      certificationFits(request) { return behavior.certificationFits(request); },
    } : {}),
    async analyze(request) {
      calls.analyze += 1;
      return behavior.analyze?.(request, calls.analyze) ?? rawAnalysis(request);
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
      calls.certify += 1;
      return behavior.certify?.(request, calls.certify) ?? rawCertification(request);
    },
  };
}

test("the document-certification contract is strict and model-visible", () => {
  assert.equal(DOCUMENT_CERTIFICATION_SCHEMA.additionalProperties, false);
  assert.deepEqual(DOCUMENT_CERTIFICATION_SCHEMA.required, [
    "certificateId", "obligationIds", "decision", "checks", "issues",
  ]);
  const guide = LATTICE_SCHEMA_GUIDES.get(DOCUMENT_CERTIFICATION_SCHEMA);
  assert.equal(typeof guide, "string");
  for (const name of LATTICE_DOCUMENT_CERTIFICATION_CHECKS) assert.match(guide, new RegExp(name, "u"));
});

test("compact whole-document certification explains the supplied analysis claims", async () => {
  let request;
  const adapter = adapterFor({
    certify(value) {
      request = value;
      return rawCertification(value);
    },
  });
  await runTextToLattice(tokens(80), { adapter });
  const compact = { responseDialect: "compact-wire-v2" };
  const messages = documentCertificationMessages(request, compact);
  const payload = inertPayload(messages);
  const passage = request.analysis.passages[0];
  const atom = passage.atoms[0];
  assert.deepEqual(payload.analysisClaims[1][0][5][0], [
    atom.id, atom.kind, atom.value, atom.priority, atom.preservation,
    atom.evidenceSpanIds, atom.links.map(({ relation, targetAtomId }) => [relation, targetAtomId]),
  ]);
  const instruction = messages[0].content;
  assert.match(instruction, /analysisClaims is \[document kind, passages\]/u);
  assert.match(instruction, /different typed atoms can share a source excerpt/u);
  assert.match(instruction, /absent from both documents/u);
  assert.match(instruction, /introduces, removes, or changes/u);
  assert.match(instruction, /every obligation and check is true/u);
  assert.equal(messages[1].content, documentCertificationMessages(request)[1].content);
  const otherMessages = [
    documentCertificationMessages(request),
    documentCertificationMessages({ ...request, analysis: null }, compact),
    documentCertificationMessages({ ...request, scope: "window" }, compact),
    documentCertificationMessages({ ...request, scope: "relations" }, compact),
  ];
  for (const [system] of otherMessages) {
    assert.doesNotMatch(system.content, /analysisClaims is \[document kind, passages\]/u);
  }
});

test("a passing multi-batch candidate receives one whole-document certification", async () => {
  const source = tokens(90);
  const reports = [];
  let supplied;
  const adapter = adapterFor({
    certify(request) {
      supplied = request;
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, {
    adapter,
    onProgress(report) { reports.push(report); },
  });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.certify, 1);
  assert.equal(supplied.source, source);
  assert.equal(supplied.candidate, result.text);
  assert.equal(reports.filter(({ phase }) => phase === "certifying-document").length, 1);
});

test("whole-document certification runs after a repaired batch passes re-verification", async () => {
  const adapter = adapterFor({
    verify(request, count) {
      return count === 1
        ? rawVerification(request, { gates: { semanticFidelity: false } })
        : rawVerification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.repair, 1);
  assert.equal(adapter.calls.certify, 1);
  assert.equal(result.verificationPasses, 2);
});

test("document rejection hides a material candidate", async () => {
  const candidateOnlyMarker = "documentcandonlymkrqxjvz";
  const adapter = adapterFor({
    certify(request) {
      return rawCertification(request, {
        decision: "reject",
        checks: { identityRolesAttribution: false },
        issues: [{ id: candidateOnlyMarker, check: "identityRolesAttribution", message: candidateOnlyMarker }],
      });
    },
  });
  const result = await runTextToLattice(tokens(80), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, 0);
  assert.equal(result.verificationPasses, 0);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  assertCandidateWithheld(result);
});

test("invalid and context-unfit document checks fail closed", async (context) => {
  await context.test("invalid bounded output", async () => {
    const adapter = adapterFor({ certify() { return {}; } });
    const result = await runTextToLattice(tokens(80), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assert.equal(adapter.calls.certify, 2);
    assertCandidateWithheld(result);
  });

  await context.test("context envelope failure", async () => {
    const adapter = adapterFor({
      certify() {
        const error = new Error("context_token");
        error.code = "lattice-context";
        throw error;
      },
    });
    const result = await runTextToLattice(tokens(80), { adapter });
    assert.equal(result.status, "unable-to-attempt");
    assert.equal(result.text, null);
    assert.ok(adapter.calls.certify > 1);
    assertCandidateWithheld(result);
  });
});

test("a maximum document remains hidden when flat and window certification cannot fit", async () => {
  const source = tokens(700);
  const adapter = adapterFor({
    certify() {
      const error = new Error("bounded_context");
      error.code = "lattice-context";
      throw error;
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, 0);
  assert.ok(adapter.calls.certify > 1);
  assertCandidateWithheld(result);
});

test("an exact seven-hundred-word document falls back to lossless verified windows", async () => {
  const source = tokens(700);
  const windows = [];
  const adapter = adapterFor({
    certify(request) {
      if (request.scope !== "window") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      windows.push(request);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.wordCount, 700);
  assert.equal(result.status, "translated");
  assert.ok(result.text);
  assert.equal(windows.length, result.passageCount);
  assert.ok(windows.every((request) => request.source.length > 0 && request.candidate.length > 0));
  assert.ok(windows.every((request) => (
    request.certificateId === `certificate:passage:${request.window.passageId}`
    && request.obligationIds.length === 1 + request.window.boundaryIds.length
    && request.obligationIds[0] === `passage:${request.window.passageId}`
    && request.window.boundaryIds.every((boundaryId) => request.obligationIds.includes(boundaryId))
    && request.analysis.passages.length === 1
      && request.analysis.passages[0].passageId === request.window.passageId
  )));
  const expectedBoundaryIds = windows.slice(0, -1).map((request, index) => (
    `boundary:${request.window.passageId}:${windows[index + 1].window.passageId}`
  ));
  assert.equal(new Set(windows.flatMap(({ window }) => window.boundaryIds)).size, expectedBoundaryIds.length);
  for (const boundaryId of expectedBoundaryIds) {
    assert.equal(windows.filter(({ window }) => window.boundaryIds.includes(boundaryId)).length, 2);
  }
  for (const request of windows) {
    const payload = inertPayload(documentCertificationMessages(request));
    assert.deepEqual(payload.obligationIds, request.obligationIds);
    assert.deepEqual(payload.window.boundaryIds, request.window.boundaryIds);
  }
});

test("window certification carries lifted direction frames into the model payload", async () => {
  const source = `\u2067${tokens(90)}\u2069`;
  const windows = [];
  const adapter = adapterFor({
    certify(request) {
      if (request.scope !== "window") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      windows.push(request);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(windows.length > 1);
  const middle = windows[Math.floor(windows.length / 2)];
  assert.deepEqual(middle.window.directionFrames, ["RLI"]);
  const payload = inertPayload(documentCertificationMessages(middle));
  assert.deepEqual(payload.window.directionFrames, ["RLI"]);
});

test("a boundary is not covered when either adjacent window rejects it", async () => {
  const source = tokens(700);
  const candidateOnlyMarker = "windowcandonlymkrqxjvz";
  const windows = [];
  const adapter = adapterFor({
    certify(request) {
      if (request.scope !== "window") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      windows.push(request);
      if (request.window.index === 2) {
        return rawCertification(request, {
          decision: "reject",
          checks: { boundaryFidelity: false },
          issues: [{ id: candidateOnlyMarker, check: "boundaryFidelity", message: candidateOnlyMarker }],
        });
      }
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.ok(windows.length > 2);
  assert.ok(windows[1].window.boundaryIds.length > 0);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  assertCandidateWithheld(result);
});

test("capacity fallback reports a distinct monotonic active-window sequence", async () => {
  const reports = [];
  const adapter = adapterFor({
    certify(request) {
      if (request.scope !== "window") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), {
    adapter,
    onProgress(report) { reports.push(report); },
  });
  assert.equal(result.status, "translated");
  const flat = reports.filter(({ phase }) => phase === "certifying-document");
  const planning = reports.filter(({ phase }) => phase === "planning-certification");
  const windows = reports.filter(({ phase }) => phase === "certifying-windows");
  assert.deepEqual(flat.map(({ current, total }) => [current, total]), [[0, 1]]);
  assert.ok(planning.length > 0);
  assert.ok(planning.every(({ progress }) => progress === null));
  assert.deepEqual(windows.map(({ current }) => current), [0, 1, 1, 2, 2, 3]);
  assert.ok(windows.every(({ total }) => total === 3));
  assert.deepEqual(windows.map(({ progress }) => progress), [0, 1 / 3, 1 / 3, 2 / 3, 2 / 3, 1]);
});

test("an exactly reservable production-shaped budget skips flat certification", async () => {
  const scopes = [];
  const adapter = adapterFor({
    completionCapacity() { return { used: 506, limit: 512, remaining: 6 }; },
    certify(request) {
      scopes.push(request.scope ?? "document");
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "translated");
  assert.deepEqual(scopes, ["window", "window", "window"]);
});

test("flat certification output exhaustion retries on grounded windows", async () => {
  const adapter = adapterFor({
    certify(request, count) {
      if (request.scope !== "window" && count <= 2) {
        const error = new Error("output_limit");
        error.code = "lattice-output-length";
        throw error;
      }
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "translated");
  assert.ok(result.text);
  assert.ok(adapter.calls.certify > 2);
});

test("a contradictory flat rejection cannot be replaced by accepting windows", async () => {
  const adapter = adapterFor({
    certify(request) {
      if (request.scope === "window") return rawCertification(request);
      return {
        certificateId: request.certificateId,
        obligationIds: request.obligationIds,
        decision: "reject",
        checks: Object.fromEntries(LATTICE_DOCUMENT_CERTIFICATION_CHECKS.map((name) => [name, true])),
        issues: [],
      };
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(adapter.calls.certify, 2);
  assertCandidateWithheld(result);
});

test("window fallback rejects a far-distance actor resolution that contradicts verified source evidence", async () => {
  const source = `Noor entered before Imani. ${tokens(100, "m")} The former signed the waiver.`;
  const candidateOnlyMarker = "relationcandonlymkrqxjvz";
  let observedProof = false;
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      const sourceById = new Map(request.batch.passages.map((passage) => [passage.id, passage.text]));
      const formerPlan = analysis.passages.find(({ passageId }) => /\bformer\b/iu.test(sourceById.get(passageId)));
      const antecedent = request.documentLedger.find((atom) => atom.value.startsWith("actor_"));
      if (formerPlan && antecedent) {
        formerPlan.atoms[0].links = [{ relation: "coreference", targetAtomId: antecedent.id }];
      }
      return analysis;
    },
    generate(request) {
      const sourceById = new Map(request.batch.passages.map((passage) => [passage.id, passage.text]));
      return {
        passages: request.analysis.passages.map((plan) => ({
          passageId: plan.passageId,
          layer: plan.layer,
          text: sourceById.get(plan.passageId).replace(/\p{L}+/gu, (word) => (
            word.toLocaleLowerCase("und") === "former" ? "Imani" : `z${word.slice(1)}`
          )),
          preservedAtomIds: plan.atoms.map(({ id }) => id),
        })),
      };
    },
    certify(request) {
      if (request.scope !== "window" && request.scope !== "relations") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      if (request.scope === "relations") {
        observedProof = request.relations.some(({ sourceAtom, targetAtom }) => (
          [...sourceAtom.evidence, ...targetAtom.evidence].some(({ text }) => text.includes("Noor entered before Imani"))
        )) && request.endpointPassages.some(({ source: endpointSource }) => endpointSource.includes("Noor entered before Imani"));
        return rawCertification(request, {
          decision: "reject",
          checks: { identityRolesAttribution: false },
          issues: [{ id: candidateOnlyMarker, check: "identityRolesAttribution", message: candidateOnlyMarker }],
        });
      }
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(observedProof, true);
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(result.revisedPassageCount, 0);
  assert.equal(result.retainedPassageCount, 0);
  assert.equal(result.verificationPasses, 0);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(candidateOnlyMarker, "u"));
  assertCandidateWithheld(result);
});

test("window fallback carries nonadjacent relations from other passages in the same batch", async () => {
  const source = [tokens(16, "a"), tokens(16, "b"), tokens(16, "c")]
    .map((passage) => `${passage}.`)
    .join("\n");
  const windows = [];
  const relations = [];
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (analysis.passages.length >= 3) {
        analysis.passages[0].atoms[0].links = [{
          relation: "related-to",
          targetAtomId: analysis.passages[2].atoms[0].id,
        }];
      }
      return analysis;
    },
    certify(request) {
      if (request.scope !== "window" && request.scope !== "relations") {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      if (request.scope === "window") windows.push(request);
      else relations.push(request);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.equal(result.batchCount, 1);
  assert.equal(windows.length, 3);
  assert.equal(relations.length, 1);
  assert.deepEqual(new Set(relations[0].endpointPassages.map(({ passageId }) => passageId)), new Set(["p0001", "p0003"]));
  assert.equal(relations[0].relations.length, 1);
  assert.equal(relations[0].relations[0].relation, "related-to");
  assert.equal(relations[0].obligationIds[0], relations[0].relations[0].id);
  assert.ok(relations[0].relations.every(({ sourceAtom, targetAtom }) => (
    sourceAtom.evidence.length > 0 && targetAtom.evidence.length > 0
  )));
});

test("relation fallback binary-splits capacity failures and certifies every edge once", async () => {
  const source = [tokens(16, "a"), tokens(16, "b"), tokens(16, "c")]
    .map((passage) => `${passage}.`)
    .join("\n");
  const acceptedEdgeIds = [];
  let splitCount = 0;
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (analysis.passages.length >= 3) {
        const targetAtoms = analysis.passages[2].atoms;
        for (const plan of analysis.passages.slice(0, 2)) {
          plan.atoms.forEach((atom, index) => {
            atom.links = [{ relation: "related-to", targetAtomId: targetAtoms[index % targetAtoms.length].id }];
          });
        }
      }
      return analysis;
    },
    certify(request) {
      if (!request.scope) {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      if (request.scope === "relations" && request.obligationIds.length > 1) {
        splitCount += 1;
        const error = new Error("relation_context");
        error.code = "lattice-context";
        throw error;
      }
      if (request.scope === "relations") acceptedEdgeIds.push(...request.obligationIds);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(splitCount > 0);
  assert.equal(acceptedEdgeIds.length, 6);
  assert.equal(new Set(acceptedEdgeIds).size, 6);
});

test("production-shaped context preflight splits relation roots before reserving completions", async () => {
  const source = [tokens(16, "a"), tokens(16, "b"), tokens(16, "c")]
    .map((passage) => `${passage}.`)
    .join("\n");
  const certifiedEdgeIds = [];
  let preflightSplits = 0;
  const adapter = adapterFor({
    completionCapacity() { return { used: 494, limit: 512, remaining: 18 }; },
    certificationFits(request) {
      const fits = request.scope !== "relations" || request.obligationIds.length === 1;
      if (!fits) preflightSplits += 1;
      return fits;
    },
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (analysis.passages.length >= 3) {
        const targetAtoms = analysis.passages[2].atoms;
        for (const plan of analysis.passages.slice(0, 2)) {
          plan.atoms.forEach((atom, index) => {
            atom.links = [{ relation: "related-to", targetAtomId: targetAtoms[index % targetAtoms.length].id }];
          });
        }
      }
      return analysis;
    },
    certify(request) {
      assert.ok(request.scope === "window" || request.obligationIds.length === 1);
      if (request.scope === "relations") certifiedEdgeIds.push(...request.obligationIds);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(source, { adapter });
  assert.equal(result.status, "translated");
  assert.ok(preflightSplits > 0);
  assert.equal(certifiedEdgeIds.length, 6);
  assert.equal(new Set(certifiedEdgeIds).size, 6);
  assert.equal(adapter.calls.certify, 9);
});

test("dense valid relation graphs use packed proofs without dropping any directed edge", async () => {
  const certifiedEdgeIds = [];
  let used = 60;
  const adapter = adapterFor({
    completionCapacity() { return { used, limit: 512, remaining: 512 - used }; },
    analyze(request) {
      const analysis = rawAnalysis(request);
      const targets = request.documentLedger.slice(0, 8);
      for (const passage of analysis.passages) {
        for (const atom of passage.atoms) {
          atom.links = targets.map(({ id }) => ({ relation: "related-to", targetAtomId: id }));
        }
      }
      return analysis;
    },
    certify(request) {
      used += 1;
      if (!request.scope) {
        const error = new Error("flat_context");
        error.code = "lattice-context";
        throw error;
      }
      if (request.scope === "relations") certifiedEdgeIds.push(...request.obligationIds);
      return rawCertification(request);
    },
  });
  const result = await runTextToLattice(tokens(700), { adapter });
  assert.equal(result.status, "translated");
  assert.ok(certifiedEdgeIds.length > 256);
  assert.equal(new Set(certifiedEdgeIds).size, certifiedEdgeIds.length);
  assert.ok(adapter.calls.certify < 512 - 60);
});

test("a single batch relies on its existing verifier", async () => {
  const adapter = adapterFor();
  const result = await runTextToLattice(tokens(20), { adapter });
  assert.equal(result.status, "translated");
  assert.equal(adapter.calls.verify, 1);
  assert.equal(adapter.calls.certify, 0);
});

test("ledger prefixes cover other batches and passages before remaining atoms", async () => {
  const batchByPassage = new Map();
  const observed = [];
  const adapter = adapterFor({
    analyze(request) {
      for (const passage of request.batch.passages) batchByPassage.set(passage.id, request.batch.id);
      return rawAnalysis(request);
    },
    generate(request) {
      observed.push(request.documentLedger);
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(lineDocument(45, 4), { adapter });
  assert.equal(result.status, "translated");
  assert.ok(observed.length >= 3);
  for (const ledger of observed) {
    const ledgerPassages = new Set(ledger.map(({ passageId }) => passageId));
    const representedBatches = new Set([...ledgerPassages].map((passageId) => batchByPassage.get(passageId)));
    const firstByBatch = ledger.slice(0, representedBatches.size);
    assert.equal(new Set(firstByBatch.map(({ passageId }) => batchByPassage.get(passageId))).size, representedBatches.size);
    const representatives = ledger.slice(0, ledgerPassages.size);
    assert.equal(new Set(representatives.map(({ passageId }) => passageId)).size, ledgerPassages.size);
    assert.ok(representatives.every(({ kind, priority }) => kind === "actor" && priority === "hard"));
  }
});

test("every downstream stage keeps externally linked ledger atoms model-visible", async () => {
  const observed = { generate: [], verify: [], repair: [] };
  let forcedRepair = false;
  const assertAndRecord = (stage, request) => {
    if (request.requiredDocumentLedgerAtomIds.length === 0) return;
    observed[stage].push(request.requiredDocumentLedgerAtomIds);
    const visible = new Set(request.documentLedger.map(({ id }) => id));
    assert.ok(request.requiredDocumentLedgerAtomIds.every((id) => visible.has(id)));
  };
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (request.documentLedger.length > 0) {
        analysis.passages[0].atoms[0].links = [{
          relation: "related-to",
          targetAtomId: request.documentLedger[0].id,
        }];
      }
      return analysis;
    },
    generate(request) {
      assertAndRecord("generate", request);
      return rawCandidate(request);
    },
    verify(request) {
      assertAndRecord("verify", request);
      if (!forcedRepair && request.requiredDocumentLedgerAtomIds.length > 0) {
        forcedRepair = true;
        return rawVerification(request, { gates: { clarity: false } });
      }
      return rawVerification(request);
    },
    repair(request) {
      assertAndRecord("repair", request);
      return rawCandidate(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "translated");
  assert.ok(observed.generate.length > 0);
  assert.ok(observed.verify.length > 1);
  assert.equal(observed.repair.length, 1);
});

test("a later condition or exception stays visible to the earlier group it qualifies", async () => {
  let anchor, qualifierGroup, target, draft, review;
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      anchor ??= request.batch.id;
      if (request.batch.id !== anchor && !qualifierGroup) {
        qualifierGroup = request.batch.id;
        target = request.documentLedger[0].id;
        const atoms = analysis.passages[0].atoms;
        atoms[0].links = ["related-to", "source", "contrast", "condition", "exception"]
          .map(relation => ({ relation, targetAtomId: target }));
        atoms[1].links = [{ relation: "related-to", targetAtomId: target }];
      }
      return analysis;
    },
    generate(request) {
      if (request.batch.id === anchor) draft = request;
      return rawCandidate(request);
    },
    verify(request) {
      if (request.batch.id === anchor) review = request;
      return rawVerification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "translated");
  for (const request of [draft, review]) {
    const fitted = await fitLatticeDocumentLedger(request, item => item.documentLedger.length <= 1);
    const [qualifier] = fitted.documentLedger;
    assert.deepEqual(request.requiredDocumentLedgerAtomIds, [qualifier.id]);
    assert.deepEqual(qualifier.links.filter(link => ["condition", "exception"].includes(link.relation)), [
      { relation: "condition", targetAtomId: target }, { relation: "exception", targetAtomId: target },
    ]);
    assert.equal(await fitLatticeDocumentLedger(request, item => item.documentLedger.length === 0), null);
  }
  const plan = draft.analysis.passages.find(passage => passage.atoms.some(atom => atom.id === target));
  const position = plan.atoms.findIndex(atom => atom.id === target);
  const source = draft.batch.passages.find(passage => passage.id === plan.passageId);
  const frame = { id: source.id, source, plan, choiceCount: 1 };
  const bindings = [[target, source.id, position]];
  assert.deepEqual(inertPayload(editableFrameRepairMessages([frame], draft)).scopeTargets, bindings);
  assert.deepEqual(inertPayload(verificationMessages(review)).scopeTargets, bindings);
  assert.equal(inertPayload(editableFrameRepairMessages([frame], { ...draft, documentLedger: [] })).scopeTargets, undefined);
  const unlinked = { ...review, batch: { ...review.batch, id: "unlinked" }, documentLedger: [] };
  const joined = { ...review, sentenceContinuations: [{ left: "prior", right: source.id, before: "x", gap: " ", after: "y" }] };
  const paired = verificationMessages(unlinked, { responseDialect: "compact-wire-v2", secondGroup: { request: joined } });
  const both = inertPayload(paired);
  assert.equal(both.unlinked.scopeTargets, undefined);
  assert.deepEqual(both[joined.batch.id].scopeTargets, bindings);
  assert.equal(both[joined.batch.id].sentenceJoins.length, 1);
  assert.match(paired[0].content, /Each scopeTargets row/u);
  assert.match(paired[0].content, /Each sentenceJoins entry/u);
});

test("a stale incoming link after committed re-atomization blocks flat certification", async () => {
  let forcedReanalysis = false;
  const adapter = adapterFor({
    analyze(request) {
      const analysis = rawAnalysis(request);
      if (request.reanalysisFeedback) {
        const qualifier = request.documentLedger.find(atom => atom.links.some(link => link.relation === "exception"));
        assert.ok(qualifier && request.requiredDocumentLedgerAtomIds.includes(qualifier.id));
        for (const passage of analysis.passages) {
          for (const atom of passage.atoms) atom.id = `new_${atom.id}`;
        }
      } else if (request.documentLedger.length > 0) {
        analysis.passages[0].atoms[0].links = [{
          relation: "related-to",
          targetAtomId: request.documentLedger[0].id,
        }, {
          relation: "exception",
          targetAtomId: request.documentLedger[0].id,
        }];
      }
      return analysis;
    },
    verify(request) {
      if (!forcedReanalysis && request.batch.id === "b001") {
        forcedReanalysis = true;
        return rawVerification(request, { gates: { sourceCoverage: false } });
      }
      return rawVerification(request);
    },
  });
  const result = await runTextToLattice(tokens(90), { adapter });
  assert.equal(result.status, "unable-to-attempt");
  assert.equal(result.text, null);
  assert.equal(adapter.calls.certify, 0);
  assertCandidateWithheld(result);
});

test("complete ideas can move across source paragraphs only on a better independently certified reading order", async () => {
  const source = "Readers check amber. Readers check bronze.\n\nReaders check cedar. Readers check denim.";
  const baseline = source.replaceAll("check", "inspect");
  const organized = "Readers inspect bronze. Readers inspect denim.\n\nReaders inspect amber. Readers inspect cedar.";
  const order = [[2, 4], [1, 3]];
  async function run({ plan = { paragraphs: order }, better = true, fails = {}, remaining = 6, remainingTime = 40000, cancel = false } = {}) {
    const controller = new AbortController();
    const events = [];
    const adapter = adapterFor({
      completionCapacity: () => ({ remaining, used: 8, limit: remaining + 8 }),
      generate(request) {
        const result = rawCandidate(request);
        result.passages.forEach((p, i) => { p.text = request.batch.passages[i].text.replace("check", "inspect"); });
        return result;
      },
      certify(request) {
        if (request.scope !== "presentation-order") return rawCertification(request);
        events.push("review");
        assert.equal(request.source, source);
        assert.equal(request.sourceOrderDraft, baseline);
        assert.equal(request.candidate, organized);
        assert.equal(request.optionalTimeoutMs, remainingTime - 2000);
        return { ...rawCertification(request, { checks: fails }), clearerForPurpose: better };
      },
    });
    adapter.planDocumentOrder = async request => {
      events.push("plan");
      assert.deepEqual(request.groups, [[1, 2], [3, 4]]);
      if (cancel) controller.abort(new Error("reader cancelled"));
      if (plan instanceof Error) throw plan;
      return plan;
    };
    const result = await runTextToLattice(source, { adapter, signal: controller.signal, remainingRequestMs: () => remainingTime });
    return [result.text, events];
  }
  assert.deepEqual(await run(), [organized, ["plan", "review"]]);
  for (const options of [{ better: false }, { fails: { boundaryFidelity: false } }, { fails: { chronology: false } }]) {
    assert.deepEqual(await run(options), [baseline, ["plan", "review"]]);
  }
  for (const plan of [{ paragraphs: [] }, { paragraphs: [[1, 2], [3, 4]] }, { paragraphs: [[1, 1, 3, 4]] },
    { paragraphs: [[1, 2]] }, { paragraphs: [[2, 1, 3, 9]] }, { paragraphs: order, text: "unexpected" }, Error("provider unavailable")]) {
    assert.deepEqual(await run({ plan }), [baseline, ["plan"]]);
  }
  assert.deepEqual(await run({ remainingTime: 1400 }), [baseline, []]);
  await assert.rejects(run({ cancel: true }), { name: "AbortError" });
});

test("order planning preserves complete sentences and the exact spacing of eligible prose", () => {
  const text = "A long clause " + "continues ".repeat(49) + "here. Another sentence follows.\r\n\r\nThis sentence closes.";
  const layout = latticePresentationLayout(text);
  assert.equal(layout.sentences.length, 3);
  assert.equal(renderLatticePresentation(layout, layout.groups), text);
  assert.ok(renderLatticePresentation(layout, [[2], [1, 3]]).includes(layout.sentences[0]));
  for (const groups of [[[1], []], [[1, "2", 3]], [[0, 2, 3]], [[1, 2], [3, 3]], [[1, 2, 3, 4]]]) {
    assert.equal(renderLatticePresentation(layout, groups), null);
  }
  const quoted = 'At the desk, “See you later!” Dr. Silva said. They left.';
  const quotedLayout = latticePresentationLayout(quoted + "\n\nA new morning began.");
  assert.deepEqual(quotedLayout.sentences, [quoted, "A new morning began."]);
  for (const fixed of ["Notes\nCheck the form.", "1. Read it.\n2. File it.", "## Open.\n\nShut.", "– Open.\n– Shut.", "▪ Open.\n▪ Shut.",
    "Read \u2066this\u2069. File it.", "Read \x60name.x\x60. File it.", "A stanza\nends here."]) {
    assert.equal(latticePresentationLayout(fixed), null);
  }
});
