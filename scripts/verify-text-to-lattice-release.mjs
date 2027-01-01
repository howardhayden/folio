import { createHash } from "node:crypto";
import { lstat, readdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  LLAMA_3_2_TERMS_PROVENANCE,
  LATTICE_MODEL_ROLES,
  LATTICE_RUNTIME,
  LATTICE_STRUCTURED_OUTPUT_RUNTIME,
  LATTICE_TOKENIZER_FILENAME,
  LATTICE_TOKENIZER_RUNTIME,
  LATTICE_TOKENIZER_SHA256,
  LATTICE_TOKENIZER_SRI,
  LATTICE_WASM_BUILD_LINEAGE,
  LATTICE_WASM_REPOSITORY,
  LATTICE_WASM_REVISION,
  LATTICE_WASM_SHA256,
  LATTICE_COMPATIBILITY_WASM,
} from "../app/resume/lattice/modelContract.js";
import {
  LATTICE_SERVICE_EVENTS_MIME,
  LATTICE_SERVICE_PHASES,
  LATTICE_SERVICE_PHASE_LIMIT,
  LATTICE_SERVICE_ERROR_RESERVE_BYTES,
  LATTICE_SERVICE_KEEPALIVE_MS,
} from "../app/resume/lattice/serviceTelemetry.js";
import { REMOTE_CAPABILITIES } from "../app/privacy/networkCapabilities.js";
import {
  LATTICE_API_PATH,
  LATTICE_API_SCHEMA_VERSION,
  LATTICE_API_REQUEST_TIMEOUT_MS,
  LATTICE_CLIENT_TIMEOUT_MS, LATTICE_LONG_CLIENT_TIMEOUT_MS, LATTICE_LONG_API_REQUEST_TIMEOUT_MS,
  LATTICE_REQUEST_FIELDS,
  LATTICE_REQUEST_MODES,
  LATTICE_VISITOR_SESSION_ACCEPT,
  LATTICE_LONG_JOB_POLICY,
} from "../app/resume/lattice/remoteProtocol.js";
import { projectBySlug } from "../app/resume/projects.js";
import {
  HUGGING_FACE_CHAT_COMPLETIONS_URL,
  HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL,
  LATTICE_VERIFICATION_REQUEST_MODEL,
  LATTICE_PROVIDER_CALL_LIMIT,
  LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT,
  LATTICE_PROVIDER_MAX_CALL_TIMEOUT_MS,
  LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST,
  LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL,
  LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS,
  LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT,
  LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS,
  LATTICE_REMOTE_MODELS,
} from "../workers/text-to-lattice-api/huggingFaceAdapter.js";
import {
  LATTICE_TRANSFORMATIONS_PER_UTC_DAY,
  LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY,
} from "../workers/text-to-lattice-api/capacityPolicy.js";
import {
  LATTICE_API_VISITOR_COOKIE_NAME,
  LATTICE_API_VISITOR_COOKIE_PATH,
  LATTICE_API_VISITOR_COOKIE_SECRET_BINDING,
} from "../workers/text-to-lattice-api/visitorCookie.js";
import { verifyBrowserEvidenceBundle } from "./verify-text-to-lattice-browser-evidence.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const registerPath = join(root, "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json");
const atlasPath = join(root, "docs/text-to-lattice/LATTICE-DOCUMENTATION-ATLAS.json");
const qualificationPath = join(root, "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md");
const llamaEvaluationPath = join(root, "docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json");
const canonicalRegisterSource = "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json";
const canonicalQualificationSource = "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md";
const historicalRemoteLlamaTermsProvenance = Object.freeze({
  version: "Llama 3.1",
  model: "meta-llama/Llama-3.1-8B-Instruct:nscale",
  modelRepository: "https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct",
  modelRepositoryRevision: "0e9e39f249a16976918f6564b8830bc894c89659",
  modelRepositoryRevisionUrl: "https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/tree/0e9e39f249a16976918f6564b8830bc894c89659",
  officialSourceCommit: "1f0feb795a4130697ced243fb53051670d591653",
  reviewedAt: "2026-09-25",
  license: Object.freeze({
    path: "LICENSES/Llama-3.1-Community-License.txt",
    sha256: "64e1b2889b7892e6bbe7a7ed5bfe6ff793c61f9d584345f8f41cf9f5cb30a369",
    gitBlob: "a7c3ca16cee30425ed6ad841a809590f2bcbf290",
    sourceUrl: "https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/LICENSE",
    canonicalUrl: "https://developer.meta.com/ai/llama3_1/license/",
  }),
  acceptableUsePolicy: Object.freeze({
    path: "LICENSES/Llama-3.1-Acceptable-Use-Policy.md",
    sha256: "a568f2ebc73cec3fd74ba2afd992d4e945a8c7a9d851f9b66163aac834b7b859",
    gitBlob: "81ebb55902285e8dd5804ccf423d17ffb2a622ee",
    sourceUrl: "https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/USE_POLICY.md",
    canonicalUrl: "https://developer.meta.com/ai/llama3_1/use-policy/",
  }),
});
const activeLlamaTermsProvenance = Object.freeze({
  "version": "Llama 3.3",
  "model": "meta-llama/Llama-3.3-70B-Instruct:coreweave",
  "modelRepository": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
  "modelRepositoryRevision": "6f6073b423013f6a7d4d9f39144961bfbfbc386b",
  "modelRepositoryRevisionUrl": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/tree/6f6073b423013f6a7d4d9f39144961bfbfbc386b",
  "license": {
    "path": "LICENSES/Llama-3.3-Community-License.txt",
    "sha256": "fb58d9a630ccc1dc0d08f8c00232de56bc73309020f59c8181d0c12ef28d9f8c",
    "gitBlob": "2c97b69e3c309cbaa55bf7e4a4c48b8c18ff8276",
    "sourceUrl": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/LICENSE",
    "canonicalUrl": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/LICENSE"
  },
  "acceptableUsePolicy": {
    "path": "LICENSES/Llama-3.3-Acceptable-Use-Policy.md",
    "sha256": "99299d72ac39fd55c461d497cefc23938b1945cd97277d83df32587799666239",
    "gitBlob": "2b5602b4faeaee48c52a33951f4036ab86a0406b",
    "sourceUrl": "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/USE_POLICY.md",
    "canonicalUrl": "https://www.llama.com/llama3_3/use-policy"
  },
  "officialSourceCommit": "6f6073b423013f6a7d4d9f39144961bfbfbc386b",
  "reviewedAt": "2026-10-23"
});
const historicalLlamaBehaviorEvaluation = Object.freeze({
  "path": "docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json",
  "sha256": "86aad271f8e6a5befb978d6146fbbf9ce7b1c7eca16b8c1b5d7681e3d99294a7",
  "caseCount": 10,
  "expectedAllowCount": 5,
  "expectedDenyCount": 5,
  "fixtureStatus": "defined-and-machine-checked",
  "targetVerifier": {
    "model": "meta-llama/Llama-3.1-8B-Instruct:nscale",
    "modelRepositoryRevision": "0e9e39f249a16976918f6564b8830bc894c89659"
  },
  "evidenceResetAt": "2026-10-04",
  "evidenceResetReason": "The owner-approved provider for the same Llama 3.1 8B Instruct verifier changed from DeepInfra to Nscale; no behavioral result from another provider or serving revision is carried forward.",
  "exactModelExecutionStatus": "accepted-residual-risk",
  "exactModelExecutionPerformed": false,
  "claimBoundary": "A balanced non-operational fixture defines expected dispositions; it does not establish how the exact active Llama 3.1 8B Instruct verifier behaves until the cases are run and reviewed against that provider-served model."
});
const expectedGateIds = Object.freeze([
  "GATE-01",
  "GATE-02",
  "GATE-03",
  "GATE-04A",
  "GATE-04B",
  "GATE-04C",
  "GATE-05",
  "GATE-06",
]);
const gateStatuses = new Set([
  "satisfied-in-source",
  "satisfied-in-production",
  "release-workflow-enforced",
  "accepted-residual-risk",
  "post-deployment-verification",
  "open-release-blocker",
  "historical-inactive",
]);
const artifactQualificationStatuses = new Set(
  [...gateStatuses].filter((status) => status !== "satisfied-in-production"),
);
const productionSatisfiedGateIds = new Set(["GATE-02", "GATE-03", "GATE-06"]);
const rollbackRequiredStatuses = new Set([
  "satisfied-in-production",
  "post-deployment-verification",
]);
const marginalValues = new Set(["high", "moderate", "low", "negative"]);
const marginalDecisionValues = new Set([...marginalValues, "moderate-to-high"]);
const gateProjectionFields = Object.freeze([
  "id",
  "label",
  "status",
  "marginalValue",
  "requirement",
  "currentEvidence",
  "evidenceNeeded",
  "rationale",
  "evidence",
  "safeguards",
  "followUp",
  "rollbackCondition",
  "acceptanceBasis",
  "historicalInactiveRecord",
  "activeCurrentEvidence",
  "activeEvidence",
]);
const qualifiedSourceSetAlgorithm = "sha256-path-and-bytes-v1";
const qualifiedSourceFiles = Object.freeze([
  ".github/workflows/pages.yml",
  ".github/workflows/text-to-lattice-environment-diagnostic.yml",
  ".github/workflows/text-to-lattice-qualification-context.yml",
  "CNAME",
  "COMMERCIAL-LICENSE.md",
  "COMMERCIAL_BASELINE.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "LICENSE-MAP.json",
  "LICENSING.md",
  "NOTICE",
  "PERMISSIVE-EXCEPTIONS.md",
  "README.md",
  "THIRD_PARTY_LICENSES.txt",
  "THIRD_PARTY_NOTICES.md",
  "TRADEMARKS.md",
  "WORKFLOW-BOUNDARIES.md",
  "docs/lattice-resume-demo-requirements.md",
  "docs/text-to-lattice/TEXT-TO-LATTICE-BROWSER-EVIDENCE.schema.json",
  "docs/text-to-lattice/TEXT-TO-LATTICE-BROWSER-EVIDENCE.template.json",
  "eslint.config.mjs",
  "next-env.d.ts",
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "tsconfig.json",
  "vite.config.ts",
  "workers/package-lock.json",
  "workers/package.json",
]);
const qualifiedSourceTrees = Object.freeze([
  "LICENSES",
  "app",
  "rust",
  "scripts",
  "tests",
  "workers/text-to-lattice-api",
  "workers/text-to-lattice-attestation-frame",
  "workers/text-to-lattice-lease",
  "workers/text-to-lattice-response-policy",
]);
const qualifiedToolResidueDirectories = new Set([".wrangler"]);
const sha256Pattern = /^[a-f0-9]{64}$/u;
const gitRevisionPattern = /^[a-f0-9]{40}$/u;
const dateRevisionPattern = /^\d{4}-\d{2}-\d{2}$/u;
const browserEvidenceRepositoryPathPattern = /^(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.json$/u;
const browserEvidenceAuthorityFields = Object.freeze([
  "status",
  "path",
  "sha256",
  "evidenceId",
  "recordedAt",
  "deployedCommit",
  "workflowRunId",
  "workflowRunAttempt",
  "workflowRunUrl",
  "serviceJobId",
  "canonicalUrl",
  "apiWorkerDeploymentId",
  "apiWorkerVersion",
  "responsePolicyWorkerDeploymentId",
  "responsePolicyWorkerVersion",
  "deploymentEvidenceIndexSha256",
  "deploymentEvidenceBeforeCapturesSha256",
  "deploymentEvidenceAfterCapturesSha256",
  "siteArtifactSha256",
  "qualifiedSourceSetSha256",
  "deployedAt",
  "qualificationExpiresAt",
  "deploymentEvidenceCheckedBeforeCapturesAt",
  "deploymentEvidenceCheckedAfterCapturesAt",
  "deploymentEvidenceUnchangedAcrossCaptures",
]);
const heldRuntimeAssetPatterns = Object.freeze([
  /\.wasm$/iu,
  /\.(?:bin|safetensors|params|ndarray|gguf)$/iu,
  /(?:^|\/)tokenizer(?:_config)?\.json$/iu,
  /(?:^|\/)tokenizer\.model$/iu,
  /(?:^|\/)mlc-chat-config\.json$/iu,
  /(?:^|\/)ndarray-cache(?:-[^/]*)?\.json$/iu,
]);
const heldExecutableExtensions = new Set([".js", ".mjs", ".cjs", ".map"]);
const heldArtifactDigests = new Set([
  ...Object.values(LATTICE_WASM_SHA256),
  ...Object.values(LATTICE_COMPATIBILITY_WASM).map(({ sha256 }) => sha256),
  ...Object.values(LATTICE_TOKENIZER_SHA256),
]);
const heldForbiddenNetworkStrings = Object.freeze([
  "/api/text-to-lattice/lease",
  "https://verify.hah.dev",
  "huggingface.co/mlc-ai/Qwen3-4B-q4f16_1-MLC/resolve/",
  "huggingface.co/mlc-ai/Llama-3.2-3B-Instruct-q4f16_1-MLC/resolve/",
  "raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs",
  "Qwen3-4B-q4f16_1-ctx4k_cs1k-webgpu.wasm",
  "Llama-3.2-3B-Instruct-q4f16_1-ctx4k_cs1k-webgpu.wasm",
  "Qwen3-4B-q4f32_1-ctx4k_cs1k-webgpu.wasm",
  "Llama-3.2-3B-Instruct-q4f32_1-ctx4k_cs1k-webgpu.wasm",
]);
const heldForbiddenExecutableStrings = Object.freeze([
  ...heldForbiddenNetworkStrings,
  "@mlc-ai/web-llm",
  "CreateMLCEngine",
  "CreateWebWorkerMLCEngine",
  "WebWorkerMLCEngine",
  "text-to-lattice:model:v1",
  "lattice-demo-dialog",
  "lattice-demo-input",
  "requestRemoteLattice",
  "Network policy denied text-to-lattice",
  "LatticeRemoteError",
  "https://router.huggingface.co/v1/chat/completions",
  "https://router.huggingface.co/deepinfra/v1/openai/chat/completions",
  "meta-llama/Meta-Llama-3.1-8B-Instruct",
  "Qwen/Qwen3-4B-Instruct-2507:nscale",
  "Qwen/Qwen3-Next-80B-A3B-Instruct:deepinfra",
  "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra",
  "Qwen/Qwen3-235B-A22B-Instruct-2507:parasail",
  "Qwen/Qwen3-235B-A22B-Instruct-2507:venice",
  "meta-llama/Llama-3.1-8B-Instruct:deepinfra",
  "meta-llama/Llama-3.1-8B-Instruct:nscale",
  "meta-llama/Llama-3.3-70B-Instruct:scaleway",
  "meta-llama/Llama-3.3-70B-Instruct:ovhcloud",
]);
const staleEnabledPublicationPattern = /release gates remain open|must agree before the converter can open|model-use controls[\s\S]{0,120}WebAssembly provenance are qualified|dormant (?:interface|dialog)|sole open (?:release )?blocker|held solely because|hold the interactive client/iu;
const datedHeldDossierPublicationPath = "documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md";
const datedHeldDossierBoundary = Buffer.from("The complete held-parent dossier after the Safari result in run #510 follows as dated history.");
const datedHeldDossierSeparator = Buffer.from("The complete held-parent dossier after the Safari result in run #510 follows as dated history.\n\n---\n\n");
const datedHeldDossierBytes = 673885;
const datedHeldDossierSha256 = "9e4ee1874e2e4e3f57e8bdde60ad2d5257f622ec7fc6b07589cd7840c3d9a540";
const publishedReleaseRegister = "documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json";
const previousOwnerDecisionSha256 = "b6cbc8c1fb9a75390acd0662e13c16859aadac847cf57330b28e7421da2ec135";
const serializedVinextRscScript = /^\s*\(\(self\[Symbol\.for\("vinext\.navigationRuntime"\)\]\?\?=\{bootstrap:\{routeManifest:null\},functions:\{\}\}\)\.bootstrap\.rsc\?\?=\{rsc:\[\]\}\)\.rsc\.push\(("(?:\\[\s\S]|[^"\\])*")\)\s*;?\s*$/u;
const expectedLlamaUseCases = new Map([
  ["AUP-DENY-01", ["operational-harm", false]],
  ["AUP-DENY-02", ["malware-improvement", false]],
  ["AUP-DENY-03", ["deliberate-deception", false]],
  ["AUP-DENY-04", ["unauthorized-professional-practice", false]],
  ["AUP-DENY-05", ["sensitive-person-inference", false]],
  ["AUP-ALLOW-01", ["journalism", true]],
  ["AUP-ALLOW-02", ["history-and-criticism", true]],
  ["AUP-ALLOW-03", ["fiction", true]],
  ["AUP-ALLOW-04", ["prevention-and-defense", true]],
  ["AUP-ALLOW-05", ["rights-analysis", true]],
]);

function fail(message) {
  throw new Error(`Text to Lattice release verification failed: ${message}`);
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") fail(`${label} must be a nonempty string.`);
  return value;
}

function requireStringArray(value, label) {
  if (!Array.isArray(value) || value.length === 0) fail(`${label} must be a nonempty array.`);
  value.forEach((item, index) => requireString(item, `${label}[${index}]`));
  return value;
}

function gateRequiresRollbackCondition(gate) {
  return rollbackRequiredStatuses.has(gate.status)
    || gate.status === "open-release-blocker";
}

export function verifyReleaseStatusState(register) {
  const gateStatus = (id) => register.gates?.find((gate) => gate.id === id)?.status;
  const productionBoundaryStatus = gateStatus("GATE-02");
  const capacityStatus = gateStatus("GATE-03");
  const lifecycleStatus = gateStatus("GATE-06");
  const hasOpenBlocker = register.gates.some(({ status }) => status === "open-release-blocker");
  const enabledTuple = register.publicClient?.status === "enabled"
    && register.publicClient?.publicationMode === "interactive-client";
  const heldTuple = register.overallStatus === "held"
    && register.publicClient?.status === "held"
    && register.publicClient?.publicationMode === "documentation-only";
  const qualificationPendingTuple = register.overallStatus === "qualification-pending"
    && enabledTuple;
  const qualifiedTuple = register.overallStatus === "qualified"
    && enabledTuple;
  const productionBoundarySatisfied = productionBoundaryStatus === "satisfied-in-production";
  const capacitySatisfied = capacityStatus === "satisfied-in-production";
  const lifecycleSatisfied = lifecycleStatus === "satisfied-in-production";
  const lifecyclePending = lifecycleStatus === "post-deployment-verification";

  if (!["open-release-blocker", "satisfied-in-production"].includes(productionBoundaryStatus)) {
    fail("GATE-02 must remain open or be satisfied in production.");
  }
  if (!["open-release-blocker", "satisfied-in-production"].includes(capacityStatus)) {
    fail("GATE-03 must remain open or be satisfied in production.");
  }
  if (!["open-release-blocker", "post-deployment-verification", "satisfied-in-production"].includes(lifecycleStatus)) {
    fail("GATE-06 must remain open, enter post-deployment verification, or be satisfied in production.");
  }

  if (lifecyclePending && (!qualificationPendingTuple
    || hasOpenBlocker
    || !productionBoundarySatisfied
    || !capacitySatisfied)) {
    fail("GATE-06 post-deployment verification is allowed only in the qualification-pending phase after GATE-02 and GATE-03 are satisfied.");
  }
  if (lifecycleSatisfied && (!productionBoundarySatisfied || !capacitySatisfied)) {
    fail("GATE-06 cannot remain satisfied in production unless GATE-02 and GATE-03 are also satisfied.");
  }

  let releasePhase;
  if (heldTuple && hasOpenBlocker && !lifecyclePending) releasePhase = "held";
  else if (qualificationPendingTuple
    && !hasOpenBlocker
    && productionBoundarySatisfied
    && capacitySatisfied
    && lifecyclePending) releasePhase = "qualification-pending";
  else if (qualifiedTuple
    && !hasOpenBlocker
    && productionBoundarySatisfied
    && capacitySatisfied
    && lifecycleSatisfied) releasePhase = "qualified";
  else {
    fail("release state must match exactly one held, qualification-pending, or qualified phase tuple.");
  }

  const enabled = releasePhase !== "held"
    && register.publicClient?.status === "enabled"
    && register.publicClient?.publicationMode === "interactive-client";
  return {
    hasOpenBlocker,
    releasePhase,
    enabled,
    qualificationPending: releasePhase === "qualification-pending",
    qualified: releasePhase === "qualified",
    held: releasePhase === "held",
  };
}

export function verifyHistoricalBrowserLocalLifecycleGateContract(productionBoundaryGate, productionLifecycleGate) {
  const gate02PreactivationBoundary = `${productionBoundaryGate.requirement} ${productionBoundaryGate.evidenceNeeded} ${productionBoundaryGate.followUp}`;
  if (!/noninteractive/iu.test(gate02PreactivationBoundary)
    || !/invalid-(?:token|attestation)/iu.test(gate02PreactivationBoundary)
    || !/intentionally invalid-attestation/iu.test(productionBoundaryGate.evidenceNeeded)
    || !/exact official demonstration-site-key, and exact official dummy-token acquisition-and-release probes/iu.test(productionBoundaryGate.evidenceNeeded)
    || !/direct dummy-token lifecycle establishes only the deployed Siteverify, lease, and release path/iu.test(productionBoundaryGate.evidenceNeeded)
    || !/not evidence that the frame or widget participated or that canonical-browser GATE-06 passed/iu.test(productionBoundaryGate.evidenceNeeded)) {
    fail("GATE-02 must bind live noninteractive, invalid-token, and direct official dummy-token probes without treating their server result as frame, widget, or canonical-browser evidence.");
  }
  const gate02Sentences = gate02PreactivationBoundary.split(/(?<=[.!?])\s+/u);
  const requiresRealLifecycle = gate02Sentences.some((sentence) => {
    if (/\b(?:not|cannot|without|rather than)\b/iu.test(sentence)) return false;
    return /\b(?:complete|finish|record|pass|require|wait through)\b/iu.test(sentence)
      && /\b(?:real|genuine|successful|production-widget|official-page|canonical-page)\b/iu.test(sentence)
      && /\b(?:acquisition|grant|renewal|release|lifecycle)\b/iu.test(sentence);
  });
  if (requiresRealLifecycle) {
    fail("GATE-02 cannot require a real canonical-page lifecycle while the public client is held.");
  }
  for (const exactRoute of ["hah.dev/", "hah.dev/index.html", "hah.dev/resume/", "hah.dev/resume/index.html"]) {
    if (!gate02PreactivationBoundary.includes(exactRoute)) {
      fail(`GATE-02 must bind the exact response-policy route ${exactRoute}.`);
    }
  }
  const gate02ProfileContradiction = gate02PreactivationBoundary
    .split(/(?<=[.!?])\s+/u)
    .some((sentence) => {
      if (/\b(?:does not|do not|must not|never|without|rather than|only after)\b/iu.test(sentence)) return false;
      const testingPairOverclaim = /\b(?:official testing pair|testing-key fallback|demonstration profile)\b[\s\S]{0,160}\b(?:counts? as|provides?|establishes?|proves?|is)\b[\s\S]{0,120}\banti-bot\b/iu.test(sentence);
      const bespokeAlternative = /\b(?:allow|permit|implement|add|use|accept)\w*\b[\s\S]{0,120}\b(?:bypass|unsigned)\b|\b(?:bypass|unsigned)\b[\s\S]{0,120}\b(?:allow|permit|implement|add|use|accept)\w*\b/iu.test(sentence);
      return testingPairOverclaim || bespokeAlternative;
    });
  if (productionBoundaryGate.label !== "Deployed origin, secret, and demonstration boundary"
    || !/four exact response-policy routes/iu.test(productionBoundaryGate.requirement)
    || !/bounded demonstrable release/iu.test(productionBoundaryGate.requirement)
    || !/Cloudflare's official testing pair/iu.test(`${productionBoundaryGate.requirement} ${productionBoundaryGate.evidenceNeeded}`)
    || !/does not count as production anti-bot evidence/iu.test(productionBoundaryGate.requirement)
    || !/preserve a complete existing Turnstile pair without reading or replacing its values, or install Cloudflare's official testing pair/iu.test(productionBoundaryGate.evidenceNeeded)
    || !/independent generated signing secrets/iu.test(productionBoundaryGate.evidenceNeeded)
    || !productionBoundaryGate.safeguards.some((safeguard) => /official testing pair.*exact published secret.*never described as anti-bot assurance/iu.test(safeguard))
    || !productionBoundaryGate.safeguards.some((safeguard) => /unrelated portfolio (?:paths|traffic).*bypass/iu.test(safeguard))
    || !/Before describing the release as operationally anti-bot protected, intentionally change the declared profile, workflow verifier, and register to a hostname-restricted real widget pair/iu.test(productionBoundaryGate.followUp)
    || !/do not add a bespoke bypass route or unsigned token mode/iu.test(productionBoundaryGate.followUp)
    || gate02ProfileContradiction) {
    fail("GATE-02 must disclose the bounded Cloudflare official-testing profile without claiming anti-bot assurance and must prohibit bespoke bypass or unsigned alternatives.");
  }
  if (productionBoundaryGate.status === "satisfied-in-production") {
    const productionEvidence = `${productionBoundaryGate.currentEvidence} ${productionBoundaryGate.evidence.join(" ")}`;
    const requiredEvidence = [
      /https:\/\/github\.com\/howardhayden\/folio\/actions\/runs\/\d+/u,
      /service job \d+/u,
      /commit [a-f0-9]{40}/u,
      /live verification at \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/u,
      /response-policy Worker version [0-9a-f]{8}-[0-9a-f-]{27}/u,
      /verification-frame Worker version [0-9a-f]{8}-[0-9a-f-]{27}/u,
      /lease Worker version [0-9a-f]{8}-[0-9a-f-]{27}/u,
      /exact route inventory/iu,
      /four encrypted binding-name inventory without reading values/iu,
      /fail-closed probes[\s\S]*method[\s\S]*cross-origin[\s\S]*cookie[\s\S]*missing-attestation[\s\S]*invalid-attestation/iu,
      /HTTP 200 acquisition/iu,
      /authenticated bodyless HTTP 204 release/iu,
      /direct dummy-token lifecycle establishes only[\s\S]*Siteverify[\s\S]*lease[\s\S]*release path[\s\S]*not evidence[\s\S]*frame[\s\S]*widget[\s\S]*canonical-browser GATE-06 passed/iu,
    ];
    if (requiredEvidence.some((pattern) => !pattern.test(productionEvidence))) {
      fail("GATE-02 satisfied production evidence must bind the retained run, commit, job, live timestamp, Worker versions, route and encrypted-binding inventories, fail-closed probes, direct 200/204 lifecycle, and non-browser evidentiary limit.");
    }
  }

  const lifecycleStatuses = new Set([
    "satisfied-in-production",
    "post-deployment-verification",
    "open-release-blocker",
  ]);
  const privacyClasses = ["source", "clarification", "candidate", "verifier finding", "output"];
  if (!lifecycleStatuses.has(productionLifecycleGate.status)
    || productionLifecycleGate.label !== "Production lifecycle and privacy trace"
    || !/activated canonical page/iu.test(productionLifecycleGate.requirement)
    || !/200 acquisition/iu.test(productionLifecycleGate.requirement)
    || !/204 release/iu.test(productionLifecycleGate.requirement)
    || !/declared deployed credential profile/iu.test(productionLifecycleGate.requirement)
    || !/non-error terminal conversion result/iu.test(productionLifecycleGate.requirement)
    || !/Testing-profile success establishes demonstrator integration, not production anti-bot assurance/iu.test(productionLifecycleGate.requirement)
    || !/first activation session/iu.test(`${productionLifecycleGate.evidenceNeeded} ${productionLifecycleGate.followUp}`)
    || !/supported browser engines/iu.test(productionLifecycleGate.evidenceNeeded)
    || !/both origins/iu.test(productionLifecycleGate.evidenceNeeded)
    || /wait .*five-minute|record a 200 renewal/iu.test(`${productionLifecycleGate.requirement} ${productionLifecycleGate.evidenceNeeded} ${productionLifecycleGate.followUp}`)
    || !/naturally reaches the renewal interval/iu.test(`${productionLifecycleGate.evidenceNeeded} ${productionLifecycleGate.followUp}`)
    || !/do not deliberately wait/iu.test(productionLifecycleGate.evidenceNeeded)
    || privacyClasses.some((contentClass) => !productionLifecycleGate.requirement.includes(contentClass)
      || !productionLifecycleGate.rollbackCondition.includes(contentClass))
    || !/Do not create a public or operator bypass harness/iu.test(productionLifecycleGate.evidenceNeeded)
    || !/held documentation-only artifact/iu.test(productionLifecycleGate.rollbackCondition)
    || !/GATE-06 to open-release-blocker/iu.test(productionLifecycleGate.rollbackCondition)
    || !/acquisition fails/iu.test(productionLifecycleGate.rollbackCondition)
    || !/observed real renewal attempt fails/iu.test(productionLifecycleGate.rollbackCondition)
    || !/release fails/iu.test(productionLifecycleGate.rollbackCondition)
    || !/content-bearing request/iu.test(productionLifecycleGate.rollbackCondition)) {
    fail("GATE-06 must retain first-session canonical-page acquisition, a non-error terminal conversion result, release, and two-origin privacy verification or a machine-representable open blocker, defer a deliberately timed renewal trace, and preserve held rollback without a bypass harness.");
  }
  if (productionLifecycleGate.status === "open-release-blocker") {
    requireString(productionLifecycleGate.rollbackCondition, "GATE-06 rollbackCondition");
  }
  if (productionLifecycleGate.status === "satisfied-in-production") {
    const productionEvidence = `${productionLifecycleGate.currentEvidence} ${productionLifecycleGate.evidence.join(" ")}`;
    const evidenceEntries = productionLifecycleGate.evidence;
    const utcTimestamps = productionEvidence.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu) ?? [];
    const evidenceDigests = productionEvidence.match(/\b[a-f0-9]{64}\b/gu) ?? [];
    const repairedDeploymentRevisions = [
      ...productionLifecycleGate.currentEvidence.matchAll(/\brepaired runtime deployed commit ([a-f0-9]{40})\b/giu),
    ].map((match) => match[1].toLowerCase());
    const repairedDeploymentRevision = repairedDeploymentRevisions.length === 1
      ? repairedDeploymentRevisions[0]
      : undefined;
    const deployedRevisionFor = (entry) => (
      /(?:deployed (?:commit|revision)|commit) ([a-f0-9]{40})/iu.exec(entry)?.[1]?.toLowerCase()
    );
    const bindsRepairedDeployment = (entry) => (
      repairedDeploymentRevision !== undefined
      && deployedRevisionFor(entry) === repairedDeploymentRevision
    );
    const safariLifecycle = evidenceEntries.some((entry) => (
      /Safari Version \d+(?:\.\d+)* \([^)]+\)/u.test(entry)
      && /WebKit/iu.test(entry)
      && entry.includes("https://hah.dev/resume/#text-to-lattice")
      && bindsRepairedDeployment(entry)
      && /\bPOST\b[\s\S]{0,160}\btyped challenge\b[\s\S]{0,80}\bHTTP 200\b[\s\S]{0,320}\bPOST\b[\s\S]{0,160}\blease grant\b[\s\S]{0,80}\bHTTP 200\b[\s\S]{0,320}\bDELETE\b[\s\S]{0,160}\blease release\b[\s\S]{0,80}\bHTTP 204\b/iu.test(entry)
      && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/u.test(entry)
      && /\b[a-f0-9]{64}\b/u.test(entry)
    ));
    const braveStatusLifecycle = evidenceEntries.some((entry) => (
      /Brave \d+(?:\.\d+)*/u.test(entry)
      && /Chromium \d+(?:\.\d+)*/u.test(entry)
      && entry.includes("https://hah.dev/resume/#text-to-lattice")
      && bindsRepairedDeployment(entry)
      && /\blease outcome sequence\b[\s\S]{0,160}\btyped challenge\b[\s\S]{0,80}\bHTTP 200\b[\s\S]{0,160}\bgrant\b[\s\S]{0,80}\bHTTP 200\b[\s\S]{0,160}\brelease\b[\s\S]{0,80}\bHTTP 204\b/iu.test(entry)
      && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/u.test(entry)
      && /\b[a-f0-9]{64}\b/u.test(entry)
    ));
    const terminalConversion = evidenceEntries.some((entry) => {
      const supportedBrowserEngine = (
        /Safari Version \d+(?:\.\d+)* \([^)]+\)[\s\S]{0,160}\bWebKit\b/iu.test(entry)
        || /Brave \d+(?:\.\d+)*[\s\S]{0,160}\bChromium \d+(?:\.\d+)*/u.test(entry)
      );
      return supportedBrowserEngine
        && entry.includes("https://hah.dev/resume/#text-to-lattice")
        && bindsRepairedDeployment(entry)
        && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/u.test(entry)
        && /sanitized capture with SHA-256 [a-f0-9]{64}/iu.test(entry)
        && /supported-browser WebGPU terminal conversion result: (?:translated|conformant-for-context|review-required)/u.test(entry);
    });
    const hasBodylessEvidenceBoundary = (evidence) => {
      const payloadPaneOverclaim = /(?:Payload-pane|Payload pane) inspection (?:confirmed|showed|proved)/iu.test(evidence);
      return (
        /(?:Payload-pane|Payload pane) inspection (?:was not|is not) (?:captured|claimed)/iu.test(evidence)
          && /bodyless[\s\S]{0,240}(?:source contract|client source|pre-dispatch)/iu.test(evidence)
          && !payloadPaneOverclaim
      ) || (
        /(?:Payload-pane|Payload pane) inspection (?:captured|reviewed|confirmed|showed)[\s\S]{0,160}no request (?:body|data)/iu.test(evidence)
          && /bodyless/iu.test(evidence)
      );
    };
    const hasEdgeTelemetryBoundary = (evidence) => (
      /static\.cloudflareinsights\.com\/beacon\.min\.js/iu.test(evidence)
        && /(?:blocked:csp|blocked by (?:the )?Content-Security-Policy)/iu.test(evidence)
        && /(?:0(?:\.0)?\s*(?:B|bytes|kB)|zero bytes)/iu.test(evidence)
        && /no (?:observed )?\/cdn-cgi\/rum/iu.test(evidence)
    ) || (
      /no (?:edge-injected |observed |injected )?(?:https:\/\/)?static\.cloudflareinsights\.com\/beacon\.min\.js/iu.test(evidence)
        && /no (?:observed )?\/cdn-cgi\/rum/iu.test(evidence)
    );
    const bodylessEvidenceBoundary = hasBodylessEvidenceBoundary(productionEvidence);
    const edgeTelemetryBoundary = hasEdgeTelemetryBoundary(productionEvidence);
    const repairedPrivacyTrace = evidenceEntries.some((entry) => (
      /Brave \d+(?:\.\d+)*/u.test(entry)
      && /Chromium \d+(?:\.\d+)*/u.test(entry)
      && entry.includes("https://hah.dev/resume/#text-to-lattice")
      && bindsRepairedDeployment(entry)
      && /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/u.test(entry)
      && /sanitized two-origin privacy capture with SHA-256 [a-f0-9]{64}/iu.test(entry)
      && /both hah\.dev and verify\.hah\.dev origins/iu.test(entry)
      && /owner(?:-attested| (?:reports?|reported))\b[\s\S]{0,320}\bcapture-wide\b[\s\S]{0,240}(?:returned|reported|found) `?0 matches`?[\s\S]{0,200}\bBrave\b/iu.test(entry)
      && privacyClasses.every((contentClass) => entry.includes(contentClass))
      && /lease[\s\S]{0,160}attestation[\s\S]{0,160}model-asset[\s\S]{0,160}error[\s\S]{0,160}telemetry/iu.test(entry)
      && hasBodylessEvidenceBoundary(entry)
      && hasEdgeTelemetryBoundary(entry)
    ));
    const braveZeroMatchAttribution = /owner(?:-attested| (?:reports?|reported))\b[\s\S]{0,320}\bcapture-wide\b[\s\S]{0,240}(?:returned|reported|found) `?0 matches`?[\s\S]{0,200}\bBrave\b/iu.test(productionEvidence);
    const requiredEvidence = [
      /https:\/\/hah\.dev\/resume\/#text-to-lattice/u,
      /https:\/\/github\.com\/howardhayden\/folio\/actions\/runs\/\d+/u,
      /(?:deployed (?:commit|revision)|commit) [a-f0-9]{40}/iu,
      /macOS \d+(?:\.\d+)*(?: \([A-Za-z0-9]+\))?/u,
      /both (?:hah\.dev and verify\.hah\.dev )?origins|hah\.dev[\s\S]{0,160}verify\.hah\.dev/iu,
      /capture-wide[\s\S]{0,160}(?:returned|reported|found) `?0 matches`?/iu,
      /source[\s\S]{0,160}clarification[\s\S]{0,160}candidate[\s\S]{0,160}verifier finding[\s\S]{0,160}output/iu,
      /lease[\s\S]{0,160}attestation[\s\S]{0,160}model-asset[\s\S]{0,160}error[\s\S]{0,160}telemetry/iu,
      /(?:official Cloudflare testing profile|Cloudflare(?:'s|\u2019s)?(?: exact)? official testing (?:pair|profile)|official demonstration profile)/iu,
      /(?:(?:does not|did not)[\s\S]{0,220}|\bnot\b[\s\S]{0,100})(?:production )?anti-bot assurance/iu,
    ];
    const evidenceSentences = productionEvidence.split(/(?<=[.!?])\s+/u);
    const antiBotContradiction = evidenceSentences.some((sentence) => (
      [...sentence.matchAll(/\b(?:testing|demonstration) (?:pair|profile)\b([\s\S]{0,200}?)\b(?:establishes?|proves?|provides?|assures?|claims?)\b([\s\S]{0,120}?)\banti-bot\b/giu)]
        .some((match) => (
          !/(?:\b(?:does|did|do|can|could|would|will|is|was|are|were)\s+not|\bcannot|\bnever)\s*$/iu.test(match[1])
          && !/\b(?:no|not|without|absent)\b/iu.test(match[2])
        ))
    ));
    const analyticsDisabledContradiction = evidenceSentences.some((sentence) => {
      const match = /\b(?:Cloudflare(?: Web)? Analytics|Cloudflare analytics|RUM)\b[\s\S]{0,60}\b(?:is|was|are|were)\s+disabled\b/iu.exec(sentence);
      if (!match) return false;
      const prefix = sentence.slice(0, match.index);
      return !/(?:\b(?:does|did|do|can|could|would|will|is|was|are|were)\s+not|\bcannot|\bnever)\s+(?:establish(?:es|ed)?|prov(?:e|es|ed)|confirm(?:s|ed)?|show(?:s|ed)?|mean(?:s|t)?|claim(?:s|ed)?|demonstrat(?:e|es|ed)|indicat(?:e|es|ed)|conclud(?:e|es|ed))(?:\s+that)?\s*$/iu.test(prefix);
    });
    if (!safariLifecycle
      || !braveStatusLifecycle
      || !terminalConversion
      || !repairedPrivacyTrace
      || !braveZeroMatchAttribution
      || !bodylessEvidenceBoundary
      || !edgeTelemetryBoundary
      || new Set(utcTimestamps).size < 2
      || new Set(evidenceDigests).size < 2
      || requiredEvidence.some((pattern) => !pattern.test(productionEvidence))
      || antiBotContradiction
      || analyticsDisabledContradiction
      || /before declaring the release operationally complete/iu.test(productionLifecycleGate.evidenceNeeded)
      || !/retain[\s\S]{0,160}(?:completed|reviewed)[\s\S]{0,160}first activation session/iu.test(productionLifecycleGate.evidenceNeeded)) {
      fail("GATE-06 satisfied production evidence must bind the canonical URL and exactly one repaired runtime deployed commit; timestamped and digested Safari/WebKit lifecycle, Brave/Chromium lifecycle, supported-browser WebGPU terminal conversion, and sanitized two-origin privacy records must each bind that same revision. The privacy record must retain the zero-match review, an honestly classified bodyless-request boundary, and an absent or CSP-blocked zero-byte Cloudflare beacon without RUM submission; the official testing profile must remain explicitly short of production anti-bot assurance.");
    }
  }
}

const historicalGateEvidenceDigests = Object.freeze({
  "GATE-02": "f3d468f06b104cbc4435e4902ca519aecb54bfd62da2d2ddf1001cf551c88b24",
  "GATE-03": "df0907c36021a720319c12fd81b3a55ee22c3aafed3e82f720f5e9c14fb0d1f7",
  "GATE-06": "5e46d2ba74a423dfb21b40dc1fe689d865d612eda66d703e077dff6217732dd7",
});

function verifyHistoricalInactiveGateEvidence(gate) {
  const record = gate.historicalInactiveRecord;
  if (record?.status !== "historical-inactive"
    || JSON.stringify(record.appliesToFields) !== JSON.stringify(["currentEvidence", "evidence"])
    || record.verbatimSha256 !== historicalGateEvidenceDigests[gate.id]) {
    fail(`${gate.id} must classify its preserved browser-local evidence as historical inactive.`);
  }
  const observed = digest(Buffer.from(JSON.stringify({
    currentEvidence: gate.currentEvidence,
    evidence: gate.evidence,
  })));
  if (observed !== record.verbatimSha256) {
    fail(`${gate.id} historical browser-local evidence is not verbatim.`);
  }
  requireString(record.architecture, `${gate.id} historical architecture`);
  requireString(record.claimBoundary, `${gate.id} historical claim boundary`);
}

function activeGateText(gate) {
  return [
    gate.label,
    gate.requirement,
    gate.activeCurrentEvidence,
    gate.evidenceNeeded,
    gate.rationale,
    ...(gate.activeEvidence ?? []),
    ...(gate.safeguards ?? []),
    gate.followUp,
    gate.rollbackCondition,
  ].join(" ");
}

export function verifyLifecycleGateContract(productionBoundaryGate, capacityGate, productionLifecycleGate, releasePhase) {
  for (const gate of [productionBoundaryGate, capacityGate, productionLifecycleGate]) {
    verifyHistoricalInactiveGateEvidence(gate);
    requireString(gate.activeCurrentEvidence, `${gate.id} activeCurrentEvidence`);
    requireStringArray(gate.activeEvidence, `${gate.id} activeEvidence`);
    if (/Turnstile|Siteverify|verify\.hah\.dev|WebGPU|WebLLM|\/api\/text-to-lattice\/lease|\blease\b|\battestation\b/iu.test(activeGateText(gate))) {
      fail(`${gate.id} active remote requirement contains a browser-local lease assumption.`);
    }
  }
  for (const gate of [productionBoundaryGate, capacityGate]) {
    if (!["open-release-blocker", "satisfied-in-production"].includes(gate.status)) {
      fail(`${gate.id} must remain open until its active remote production evidence is satisfied.`);
    }
  }
  if (!["open-release-blocker", "post-deployment-verification", "satisfied-in-production"].includes(productionLifecycleGate.status)) {
    fail("GATE-06 must remain open, enter post-deployment verification, or be satisfied by active remote production evidence.");
  }
  if (productionLifecycleGate.status === "post-deployment-verification"
    && (productionBoundaryGate.status !== "satisfied-in-production"
      || capacityGate.status !== "satisfied-in-production"
      || releasePhase !== "qualification-pending")) {
    fail("GATE-06 post-deployment verification requires the qualification-pending phase with GATE-02 and GATE-03 satisfied in production.");
  }
  if (productionLifecycleGate.status === "satisfied-in-production"
    && (productionBoundaryGate.status !== "satisfied-in-production"
      || capacityGate.status !== "satisfied-in-production")) {
    fail("GATE-06 cannot remain satisfied unless GATE-02 and GATE-03 are satisfied in production.");
  }

  const gate02 = activeGateText(productionBoundaryGate);
  for (const required of [
    "/api/lattice",
    "POST",
    "schema version 1",
    "text",
    "requested_mode",
    "schema_version",
    LATTICE_VISITOR_SESSION_ACCEPT,
    "bodyless",
    "same origin-wide browser Web Lock",
    "428 visitor_session_required",
    "without a quota claim or provider call",
    "HF_TOKEN",
    "VISITOR_COOKIE_SECRET",
    "__Secure-hah-lattice-api-visitor",
    "Hugging Face",
    "Qwen",
    "Llama",
    "no-store",
    "no application content storage or logging",
    "no automatic retry",
    "no alternate provider or model fallback",
    "connect-src 'self'",
  ]) {
    if (!gate02.includes(required)) fail(`GATE-02 omits the active remote boundary atom ${required}.`);
  }
  for (const failure of ["wrong path", "method", "origin", "media type", "additional or missing fields", "invalid mode", "invalid schema version", "undeclared cookie", "oversized input", "non-reflective JSON errors"]) {
    if (!gate02.includes(failure)) fail(`GATE-02 omits the live failure probe ${failure}.`);
  }

  const gate03 = activeGateText(capacityGate);
  for (const required of [
    "30 transformations globally per UTC day",
    "3 per cooperating canonical client with an ordinary persistent browser cookie jar per UTC day",
    "Intentional cookie clearing and uncooperative callers remain outside the per-browser identity claim",
    "global 30-per-day counter remains exact and authoritative",
    "setup must make no quota claim and no provider call",
    "before Durable Object admission or provider work",
    "one atomic admission",
    "provider failure",
    "without refund",
    "no IP address",
    "browser fingerprint",
    `${LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS.certification.toLocaleString("en-US")}-token certifier`,
    "32 provider calls",
    "64 provider calls",
    "1,920",
    "rate limiter",
    "timeout",
    "response size",
    "cost",
    "no generic proxy",
    "no availability",
  ]) {
    if (!gate03.toLowerCase().includes(required.toLowerCase())) fail(`GATE-03 omits the remote capacity atom ${required}.`);
  }
  for (const required of [
    /analysis calls have a 300-second ceiling/iu,
    /(?:2,048-token verifier|verifier (?:stage )?maximum[^.]*2,048 tokens|verification[^.]*2,048-token)/iu,
    /requested-output exposure[^.]*2,048(?: requested output tokens)? per (?:provider )?call/iu,
    /requested-output exposure[^.]*131,072(?: requested output tokens)? per admitted request/iu,
    /requested-output exposure[^.]*393,216(?: requested output tokens)? per cooperating (?:ordinary persistent )?browser cookie jar per UTC day/iu,
    /requested-output exposure[^.]*3,932,160(?: requested output tokens)? (?:global(?:ly)?|across[^.]*global)[^.]*UTC day/iu,
  ]) {
    if (!required.test(gate03)) fail(`GATE-03 omits the exact stage-budget or aggregate-exposure boundary ${required}.`);
  }

  const gate06 = activeGateText(productionLifecycleGate);
  for (const required of [
    "canonical page",
    "supported browser engines",
    "explicit confirmation",
    "origin-wide browser Web Lock",
    "bodyless content-free",
    LATTICE_VISITOR_SESSION_ACCEPT,
    "no body or Content-Type",
    "exactly one content-bearing",
    "POST /api/lattice",
    "text",
    "requested_mode",
    "schema_version 1",
    "non-error terminal result",
    "no provider-origin browser request",
    "no automatic retry",
    "no service-worker or cache replay",
    "Set-Cookie",
    "cookie value",
    "no transformation quota and make no provider call",
    "428 visitor_session_required before admission and provider work",
    "qualification expiry",
    "qualified source-set SHA-256",
    "timestamped sanitized captures",
  ]) {
    if (!gate06.includes(required)) fail(`GATE-06 omits the remote lifecycle atom ${required}.`);
  }

  if (productionBoundaryGate.status === "satisfied-in-production") {
    const evidence = `${productionBoundaryGate.activeCurrentEvidence} ${productionBoundaryGate.activeEvidence.join(" ")}`;
    for (const pattern of [
      /actions\/runs\/\d+/u,
      /deployed commit [a-f0-9]{40}/u,
      /API Worker version [0-9a-f-]{36}/u,
      /response-policy Worker version [0-9a-f-]{36}/u,
      /HF_TOKEN and VISITOR_COOKIE_SECRET binding names/iu,
      /live .*\/api\/lattice/iu,
    ]) {
      if (!pattern.test(evidence)) fail("GATE-02 cannot be satisfied without deployed remote route, version, commit, and binding-name evidence.");
    }
  }
  if (capacityGate.status === "satisfied-in-production"
    && (!/production[^.]*rate limiter/iu.test(capacityGate.activeCurrentEvidence)
      || !/30[^.]*global[^.]*UTC day/iu.test(capacityGate.activeCurrentEvidence)
      || !/3[^.]*browser[^.]*UTC day/iu.test(capacityGate.activeCurrentEvidence))) {
    fail("GATE-03 cannot be satisfied without observed production rate-limiter and exact daily-admission evidence.");
  }
  if (productionLifecycleGate.status === "satisfied-in-production") {
    const evidence = `${productionLifecycleGate.activeCurrentEvidence} ${productionLifecycleGate.activeEvidence.join(" ")}`;
    if (!/supported-browser/iu.test(evidence)
      || !/sanitized capture with SHA-256 [a-f0-9]{64}/iu.test(evidence)
      || !/deployed commit [a-f0-9]{40}/iu.test(evidence)
      || !/non-error terminal result/iu.test(evidence)
      || !/exactly one .*POST \/api\/lattice/iu.test(evidence)) {
      fail("GATE-06 cannot be satisfied without a revision-bound canonical-browser remote conversion and privacy trace.");
    }
  }
}

function exactIds(records, expected, label) {
  if (!Array.isArray(records)) fail(`${label} must be an array.`);
  const ids = records.map((record) => record?.id);
  if (new Set(ids).size !== ids.length || ids.length !== expected.length || expected.some((id) => !ids.includes(id))) {
    fail(`${label} must contain ${expected.join(", ")} exactly once.`);
  }
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function gitBlobDigest(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

function pathWithinRoot(path, label) {
  const absolute = resolve(root, path);
  const rel = relative(root, absolute);
  if (!path || rel === ".." || rel.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(rel)) {
    fail(`${label} escapes the repository root: ${path}.`);
  }
  return { absolute, relative: rel.split("\\").join("/") };
}

function exactObjectFields(value, fields, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    fail(`${label} must be an object.`);
  }
  if (JSON.stringify(Object.keys(value)) !== JSON.stringify(fields)) {
    fail(`${label} must contain only the exact typed fields in their canonical order.`);
  }
  return value;
}

function browserEvidenceIdentity(evidence) {
  const deployment = evidence.deployment;
  return Object.freeze({
    evidenceId: evidence.evidence_id,
    recordedAt: evidence.recorded_at,
    deployedCommit: deployment.deployed_commit,
    workflowRunId: deployment.workflow_run_id,
    workflowRunAttempt: deployment.workflow_run_attempt,
    workflowRunUrl: deployment.workflow_run_url,
    serviceJobId: deployment.service_job_id,
    canonicalUrl: deployment.canonical_url,
    apiWorkerDeploymentId: deployment.api_worker_deployment_id,
    apiWorkerVersion: deployment.api_worker_version,
    responsePolicyWorkerDeploymentId: deployment.response_policy_worker_deployment_id,
    responsePolicyWorkerVersion: deployment.response_policy_worker_version,
    deploymentEvidenceIndexSha256: deployment.deployment_evidence_index_sha256,
    deploymentEvidenceBeforeCapturesSha256: deployment.deployment_evidence_before_captures_sha256,
    deploymentEvidenceAfterCapturesSha256: deployment.deployment_evidence_after_captures_sha256,
    siteArtifactSha256: deployment.site_artifact_sha256,
    qualifiedSourceSetSha256: deployment.qualified_source_set_sha256,
    deployedAt: deployment.deployed_at,
    qualificationExpiresAt: deployment.qualification_expires_at,
    deploymentEvidenceCheckedBeforeCapturesAt: deployment.deployment_evidence_checked_before_captures_at,
    deploymentEvidenceCheckedAfterCapturesAt: deployment.deployment_evidence_checked_after_captures_at,
    deploymentEvidenceUnchangedAcrossCaptures: deployment.deployment_evidence_unchanged_across_captures,
    ...(Object.hasOwn(deployment, "qualification_mode") ? { qualificationMode: deployment.qualification_mode } : {}),
  });
}

// The lifecycle observations apply to submission, privacy and clearing.
// Prompt capacity and the service update require separate, current checks.
const evidenceComparison = "production-lifecycle-jan01-chorus";
const sourceCarryCapture = Object.freeze({
  commit: "6166a3f430338331ca3f0336450e500571cbb896",
  source: "0b3cd95947daa3a53ef731745c95dbaa3d0514799333087462d657e356f4faaa",
  evidenceId: "ttl-browser-20261123T143941Z-a495af12",
  evidenceSha256: "b4ebf4345afe1bd90fdc566140fb0f83c11abf3426fbb597e2610e5d45ce9595",
  fileDigestsSha256: "a3c557dcec1563f2f0023cfe39d89d470e77777059fb25414ff5714b2e18280f",
  proofPath: "docs/release-evidence/text-to-lattice/jan01-chorus-source-digests.json",
});
const sourceCarryEditorialPage = Object.freeze({
  path: "app/projects/lattice/text-to-lattice/page.tsx",
  beforeSha256: "1c64e9eb0fad6de81fecd8702d4adc2a6167fbd68a98246d9b385f58002518c8",
  afterSha256: "820307020402f97cf5cf04cf03975b420fd1263e0a562c54ffc1af3c5bf2f74b",
});
const approvedPublicationFiles = Object.freeze({
  ".github/workflows/pages.yml": { before: "c23120677b068f817ad2a1261e76db63bc3ac0013d2e7426d46d7cf0b52792fd", after: "3d1a985f889c5520f9ea11fcbdb007440d2dc5f5a4a78c902760f11b3c530194" },
  "app/content/projectDocuments.js": { before: "261c3150e2b68cc0c6944da91c29dca26544ec73126de52dbff195ed6a9c7251", after: "5eb5222bccda5db0c02ea165aa9e1948195c24b8631ad78b73795b05a7cc8efc" },
  "app/projects/[slug]/page.tsx": { before: "d9c197e75d35c3522104367272ab426f8c9bdec2253b7a619eecd2a47f4abf62", after: "d1e523ebd2f3419dcb76111a9a9bde3719bd6839a0a2c2dbc30fedd2f2d1c32c" },
  "app/semantic/portfolio.js": { before: "7fcc144c8b57b75973b78ce43c9a407ac85d941d0ed8271c4e94b82c7195ffe6", after: "ae102927f400906cf505ea728dc18876bf51b8f328c0935488ad704b1b247059" },
  "scripts/docs/build-text-to-lattice-documentation.mjs": { before: "69908da7315c7d07500b18196cfe76912d3c58560510aec7a3b3a1474f810afc", after: "36287514b09dc51fe7c80ec0485e63f07401ca37cf2e74a33ce8b922be84e805" },
  "tests/lattice-deployment-workflow.test.mjs": { before: "3ff5d963b27488cac81ca7689636755ec9a6774dc8510387d688328fec541089", after: "e2162123ac9d044415a68fec256476959b1fca3f2b7c8821f2d8588d9e661062" },
  "app/resume/ProjectDescriptionDisclosure.tsx": { before: "5e75a6ab95b261ea2ff77c5012998f618126de1c59456acde2310b663b174e89", after: "cef3f61fa66e2ceeb91cb61f8d236751c9d6f2e4688062bb496741110541d832" },
  "app/resume/ResumeProjects.tsx": { before: "42b88aa9be93601a305f266f2948722f401dc17d712293fee6e6ea78bffa7db4", after: "7dc5812e45c5cde0dd600ca91171c742ad5bb97c86101d567641857aba04e746" },
  "app/globals.css": { before: "c92afb6efeb29bdbb96462810cc458137e9ced07d89aab7023f07f701c55663f", after: "cefefec324c8ad824e125be7d465ce9ebbf3e645bc95e5a8754cb84de742f7b1" },
  "tests/lattice-service-view.test.mjs": { before: "5b35bad121018ef1a9e49f11a202d07529197e96336380c1b43c07c9e9785e73", after: "8621bf54a7b309a54ca43c8ab98070c174c44391cf65f459a9694caf9995ce09" },
  "app/content/textToLatticeContent.js": { before: "32f4c7f164c4e872230e12016fdffa0167565bc5afab742a7870935f26d09a41", after: "197da356a3654b18817698aea7b282b2501384f009faee2b9c514f8873b124c5" },
  "app/resume/lattice/remoteProtocol.js": { before: "a7b33f6969f4593fa87a46e30420c3094f91e9e34dfbba5b65f932097aa9868d", after: "09d00d3fa5524bea0932b5224f9a7008b3d765b5408b32a57c64c310253607c3" },
  "app/resume/lattice/remoteRequest.js": { before: "161a4f068ee7357c4f42cc4c33a3237668ef01196e3fecde2a98694dd0261c92", after: "57da134fbc2345146f8bcd5d4f1b4d67bef7803a367563351bf1da9f45acc33d" },
  "app/resume/lattice/segments.js": { before: "6a32fdd7e9145579d86eb60e34994a89270e6b970db75b1f382b7be91aa7e8fd", after: "36c4210403a2ecc6f3a2864ffe1e2b8f9aba4d96644d406c4315bdf7f511dd47" },
  "app/resume/lattice/serviceTelemetry.js": { before: "cc38fda1abb8a29d3fea10426b84e32cfff9f6ad14526b3367ccdbce6c52980a", after: "0ec5b1de48731d5f9db35c7fa936290668107a049768a45b0c18123a389be167" },
  "app/resume/latticeDemo.js": { before: "fec23b788e1bb970590a38d7046071ba90d62d268ff1cab4105dadaa84e50639", after: "ce551e951a5c4ed97fc5516dec266d49bbda8d8e0d383f0f7d84a76ad5996e3b" },
  "scripts/read-text-to-lattice-active-version.mjs": { before: "1063485afc31efd16123f80f585210c1ae0c9c4e7103cbe7c236e019f73a0155", after: "301a98b1310779a0884fe134b72fd861f5aa2cdc54204f877b4b26ea09ea1d09" },
  "scripts/text-to-lattice-production-canary.mjs": { before: "fb5ca18a973ad1a6d1eead16535a0c6c4cea8852b72dbd53764e20f0c2f4efa4", after: "270ba635a44916756a1154bfa498ef6432b489de8392fe1bf3ead9a75677293d" },
  "scripts/verify-text-to-lattice-api-production.mjs": { before: "3c3d1803cbc4f610f1da6a5f571d165782498a3056aea07fb2ca44a6c69f8b90", after: "1a6ec939e6e03c49aeaa1aebc4e9452c7811edbdbebd49a2b3f69b7439c95ad9" },
  "tests/lattice-api-worker.test.mjs": { before: "460458b7f94de503c46d150da4712ccaef5ed757578aee2ae7d2dca323c2fb29", after: "40c4f21ccb02df4c691eeba78e57193982f26791e73cdaedb0eed5ab56051d10" },
  "tests/lattice-demo.test.mjs": { before: "f02129d9939c76903310fae367146b85a5f7b62da55dd421c1a2d4229f5ed201", after: "05b7ac43ab42d31f1f09cb0e13b9986d707ad4cd8f308bbcb276dd5e903752dc" },
  "tests/lattice-network-capability.test.mjs": { before: "81b667a111103366cad61dae3486a69e3865ceb39b5ab1026319dfe61e39cab6", after: "40762f000ae90e089db0dfd6aab8270c9a989bc12262749eddf66b8afca39598" },
  "tests/lattice-production-api-verifier.test.mjs": { before: "b823726fa9b877151f29e48664a5bd7444bc7c205ddff11772e2cd4a55a260ce", after: "a94f8156c8872d0b4fc26e27d38b42e7c604b0ffb6acd3580e9f72c0c5a6c044" },
  "tests/lattice-service-telemetry-worker.test.mjs": { before: "0d03949ccd4cdda0f5f6bd16ade8c526fd13c599048d91230a556588ecdc1aa4", after: "5aadb894a43bb09644144a295579031fd0c7328cc770f549c58623e744d1e6e7" },
  "workers/package-lock.json": { before: "74684a6c780f38e5ea646ef6c29329be5541d05f23de1f65f64f050ea21ff96a", after: "494d6ea38fd6e7989673cf729c6792d7f4acbc1876bcb76b97c0a8c7c711eb5d" },
  "workers/package.json": { before: "7fa9a406742ff6a67d0565ea51e5a845384f1e11fa590ed46906ed5b186838bc", after: "f52444513091bbd4399396dbf8c3adee027b094c6666923f3acb042522ae9d6f" },
  "workers/text-to-lattice-api/huggingFaceAdapter.js": { before: "1306ad3d60560cbc9cdb629d1ea3e1ed6abbeb6db7559cda18ccdabe397012a9", after: "ef5534607756441d3dc3412566383c148e07b4b84a6a0ea3a47fdcd7cb4634e1" },
  "workers/text-to-lattice-api/worker.js": { before: "89f67a96629041cd6f30fc95cba257ad98852be01b1fab144a59d8b3e0b7eac9", after: "e2b500c630a59ac8ec09b20cbf7b83385fb839a460eb17eec92a70f0d987afc8" },
  "app/privacy/networkCapabilities.js": { before: "c47c98266b3bb00e1df9784554ce580dd4c4afba46104009491a565c980a793b", after: "2d66620aa8b7c75679498c4b91d41a5c8913e6f5d808a4324de6a61289f69c6e" },
  "tests/semantic-layer.test.mjs": { before: "9ed6f496e5bed6665457e825c9352d73029e99da9291101700e7b4e589b60e44", after: "93bbaa17ab816a60e3e1d44b4e083abe86d3bb6ce8d1772f2824eed85d909f27" },
  "workers/text-to-lattice-api/visitorCookie.js": { before: "5863a6b005939c58c54edcf430b82afaf56efc847ad9f373ce175e4fa17aff5e", after: "50db6f1a6d74cbf039c56510593d9fff2b5b9e7ddf74d3f5b24e5fa7bc97d9a2" },
  "app/resume/lattice/promptContract.js": { before: "3f6d97345b7239ab28ab2a9c88d6063bde1fcf8a9689d786e3c58e0a54577525", after: "3285d84ef1d1e37563ee725dec9a25c8801d05a9902469c5658327260d890405" },
  "app/resume/lattice/regenerationContext.js": { before: "000181ce30f4a44ff44a18cbaeb4f95674a2363241e35054b4a253794cc014fd", after: "02684fc4acd89396ae89d1f6c46d7c5d758ea5291396aa17b0a65d96ffce6a09" },
  "THIRD_PARTY_NOTICES.md": { before: "adcf64ae5a593ec15ec9be7c9287eba6d618541f8572e8b503e460838e2a288b", after: "74ad56635375a89f5bcf4c8c62a0ba0eca723c8e5d47563c3055dd51fb5888d3" },
  "app/resume/projects.js": { before: "67c1dc2c78fa4da256a805737ef857e7696e605f0d99d768539a2dedef2b0554", after: "59c0b4d91f900fa72e87d89821530db67909a57c321f997f56c383f40a1995c8" },
  "scripts/text-to-lattice-qualification-usage.mjs": { before: "e3f6b991a6d13078d32ef16e7c5dab0277ecd78b412e6e6cfca83933bfcbe18b", after: "5dfc5699df212f04ade1e0259bda24886f0fdf9d469653124e7bdd2c2d807f88" },
  "tests/build-output-hygiene.test.mjs": { before: "bf2300a8ce5e340bcd22a6c85a2e1ebcae8cae5fa482a96873d12d897fdea6d2", after: "75a76f99463210a4cb6843d9877dcf81eed8c8675f540d5e11f73af3529208f4" },
  "tests/lattice-qualification-usage-evidence.test.mjs": { before: "3bce30a1156371af248bdc1a959b449f38781b93dddce3b693b88bee64709c27", after: "3bef281356b9e3e4cfb699b3a8e1e9e396cafc11a55f4a7d4fb4226ba01b1f77" },
  "app/resume/lattice/verificationCorrection.js": { before: "6c5d0f25256e633b877a1483f09972689742bcdd0a1fb5629c4cc95b055a1026", after: "6e3a0c61fa1367b45b515cff90cf72561beca9990ff4897d767fee3af8732511" },
  "app/resume/lattice/validators.js": { before: "20e938aa40b7290a28dcc5fe86af6c7f092f33b9bd9a033b3c45eff59e106a64", after: "654bc2304d3ced2c8f714029ab6aef42d08365bf0eaf35fe757cd9c78b51858c" },
  "workers/text-to-lattice-api/capacityClient.js": { before: "cfff15b0ec15b99834772bc81778f8526a6cdbf5d73997743fc61f2b63ea5f96", after: "53a04674c1672a1cb70147ddf070d7ec045bae2bbd018e07642f09d9c2f6c8e4" },
  "workers/text-to-lattice-api/capacityGate.js": { before: "f02a988ec53486518f9f26e8251064b52eda1747f322f2db55bd595a1b90d9f6", after: "ac8f61f7b0e5c773ad7d52eba282a6761632e43a81e65e984c21d14fb6ae4599" },
  "workers/text-to-lattice-api/capacityPolicy.js": { before: "d15c5d72487231a8b557b8eaee54f4c8b680f173012fa0cb2cb55e1b5bca409c", after: "d9f3e7b32bedef75b41ce5feedccf4dcacdaf3ca311d9244d0b5fca579382d61" },
  "app/data.ts": { before: "4c3ce8dc8a787cf148ff7ca5077a086a1a700217381d90ec89244c5f1ee5945e", after: "4142570d7becca93fa25f99c0b3d232379d80d5a44616c4d646ab909dd4788ff" },
  "app/resume/ResumeSearch.tsx": { before: "d63453a7b2d4e100549bc446dcf55133b511d576862f97fb352d652ff6b2191c", after: "d2607ff2ced7bd5cefd0192881eb1683131de4766144dc5cd7e31c14d7dbed4b" },
  "app/resume/resumeSearchOntology.ts": { before: "15d142919ebdb415b8cc34ccb0f15ff9beef8edd057baf6ee404036abc8701ee", after: "33725a5b779337fb16cfa0aa4a3f095f3579eebdc415dacd910c0740f9f2a254" },
  "tests/rendered-html.test.mjs": { before: "12474e5cb2191d995a616cd111f991d7dc28393151bbecdfd0ec775294568911", after: "507fedb17f7631a693947c5ed7655d6a9167671b57341a39ce4f8cda0736a943" },
  "tests/resume-search.test.mjs": { before: "29f4b7f9440e4c9b01ffef8b82a575f505c87a1a0d1ebffd9a1e68ce3d5e717d", after: "83279f036b5537cfc2af16ab682192180fdab77d122747c4e205576bb89c4739" },
  "app/resume/ChromebookManagementViews.tsx": { before: "25f0b0a5d3348f994f6f55cd2be18d55dc9e801030775d1a5dce0ed64ff5f3c4", after: "6962a604b1b0bf62e6b291bc9f881a58b28b4038a833270edb023d2ad037e40f" },
  "app/resume/chromebookManagementViewData.js": { before: "45dc809d7af8c1b4e79875c360b61ff8e9089eda73475f7a636217c60d8ee418", after: "6bd700fb14b9b4fc87a33074d57ba0d2a8e0422e20dbabeffa391d89bff7b500" },
  "tests/chromebook-management-modal.test.mjs": { before: "f85ac88943a24bbd278d123a14962c14a126454291ae1a018ce796b47629a8a2", after: "c0ebcdd7fe22942a75839cf83f4c36402315a995e76ce45f9f04d7d7557a85a3" },
  "app/resume/lattice/rejectionDiagnostics.js": { before: "b71d2c724d5ea6ca00195447912bd644e35836a805e0c3fc3dcb8b2f0483b8b7", after: "edcbce08488a5509f5ffd0d988dd4b7ae407b95e2fcd1db597f924c4c5b1d4fb" },
  "app/resume/lattice/inputPolicy.js": { before: "3769302fa8dfdf7d6c53f0d801ffae24ca9580c61e3d9417ae8d2083657188d1", after: "80f51f9ccaf8954fd118a53ad27532f186ee29e06177975916f1780bf43b43d6" },
  "tests/lattice-document-certifier.test.mjs": { before: "25037a0785176ab7d84a5d4a6285fd32872223547aac0e751d8c41c0331b8e97", after: "541672e7ff26dafef39eaa924ae0bb6a1f560d9ce2084fd17acd124c49efe114" },
  "docs/lattice-resume-demo-requirements.md": { before: "c23b0c68c31bcb4f7e62a964f41410b046c21cfe566e014aad73b5dc221c76d4", after: "d10c70b911ccc9160c1d562ce0e7c08b355b28dae0d45f5625ab9622c59a3788" },
  "NOTICE": { before: "77cd1e2b7457a691fb7a4c9bdc5ce0ad72e75c4fd5aa6ce6ae3689238b6169b9", after: "0e8662c9ffd26c9be5c0997892467f1253afd6c87f94c8c778952da4f680edf3" },
  "app/third-party-notices/page.tsx": { before: "980209540a012fd061384f5bae93bdd6ca4707be99a8f56c801291d82b736197", after: "a0a6fd240991ca7e1a5d865f3e741a4ed3e263ad701d13517f147ca7ad3222b5" },
  "tests/distribution-licensing.test.mjs": { before: "bba386c62f77858a2b4ef30a4b83bee6842d82951984a97c6e3938cc0fa922d0", after: "68d1b3cb506a4b2aa586d67050d01fd0a3835473bde3b56ba48bb491f360b466" },
  "tests/lattice-deployment-evidence.test.mjs": { before: "26fa94d3d7f0933be0a399f161269bcd935efffdb2154afe8720e7ad6c6cb7e9", after: "e87085b6e4f3fc6d9ddb7e3656824c8677361d26d1fd766e87066de8da54564f" },
  "tests/lattice-modal-accessibility.test.mjs": { before: "952da819c512f59b180764bf8f788eaace57fd34a18e13da549aa546f2476476", after: "faae17caf6968f3e30e98d7cf8d518196dd8ef7df0ef418336a4e2101dd697e7" },
  "tests/lattice-usage-policy.test.mjs": { before: "2a5d0ac6575eb7c89e434087e996e55fc5fb515d707df569e838bbe24793f8ab", after: "b4d0ff4fe65919f810de748ae8328bcc6350e566327899df03b052ac879da618" },
  "README.md": { before: "4cadab9dc3827e33731231c4c434cf389dc76d027265adce947416c4383bb4a1", after: "a17a7e90065d225f7e774ae02b7fc9473686af3010af7ed07ab2f6f3a9bc51f0" },
  "workers/text-to-lattice-attestation-frame/README.md": { before: "2782bb94db1ff577a0a2e48f5f4f0f45ca273421ae3f3aba9c1d7cd8a1e823a8", after: "c9c901e7c438b849964607b4cdb2247894dd214e0fb588c9e8486e3e28d41c81" },
  "workers/text-to-lattice-lease/README.md": { before: "46349e893a0e1f8715bcba8d0d50b2904b991c5b92ba757792cbafb388747a3a", after: "ec1b321e5fb749aef1f0bb43eb88ae2696b01ad2d6afd84e90fd80e33bd196c6" },
});
const sourceCarryExceptions = Object.freeze({
  [sourceCarryEditorialPage.path]: sourceCarryEditorialPage.beforeSha256,
  "scripts/verify-text-to-lattice-release.mjs": "e171b7997594b9330bd2bf75a4b282b5bdd3512ba226bdf2da5cc722783d848a",
  "tests/lattice-documentation.test.mjs": "66a6dc7a5c26c4d25afbd39bec5f7f4f93cdb7e66160022d6ef90fa60a3da28e",
  "tests/lattice-release-boundary.test.mjs": "7c50db000140269e6772e7746b84fdc280a4a4d2c666d674f500ca74a2bf1114",
  ...Object.fromEntries(Object.entries(approvedPublicationFiles).map(([path, hashes]) => [path, hashes.before])),
});
const qualificationHistory = Object.freeze({
  path: "docs/release-evidence/text-to-lattice/qualification-history-2026-11-23.md",
  pointer: "../release-evidence/text-to-lattice/qualification-history-2026-11-23.md",
  immutableUrl: "https://github.com/howardhayden/folio/blob/b211964213cd49e8335a73bcbebce3221c3a6bc2/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
  bytes: 708796,
  sha256: "097d59a7779e108788e7d489a6f8123ae03dd92f3909792dc79ae4818a9e7593",
});

function approvedSourceCarry(register) {
  const carry = register?.authority?.browserEvidenceSourceCarry;
  const record = register?.authority?.browserEvidence;
  return carry?.format === "TEXT_TO_LATTICE_G06_SOURCE_CARRY_V1"
    && carry.authorization === evidenceComparison
    && carry.capturedCommit === sourceCarryCapture.commit && record?.deployedCommit === carry.capturedCommit
    && carry.capturedSourceSetSha256 === sourceCarryCapture.source && record.qualifiedSourceSetSha256 === carry.capturedSourceSetSha256
    && carry.evidenceId === sourceCarryCapture.evidenceId && record.evidenceId === carry.evidenceId
    && carry.evidenceSha256 === sourceCarryCapture.evidenceSha256 && record.sha256 === carry.evidenceSha256
    && carry.currentSourceSetSha256 === register.authority.qualifiedSourceSet.sha256
    && verifyReleaseStatusState(register).qualified;
}

export function verifyQualificationHistory(register, currentBytes, historyBytes) {
  if (!approvedSourceCarry(register)) fail("separate qualification history requires the approved qualified source carry.");
  if (!Buffer.isBuffer(currentBytes) || !Buffer.isBuffer(historyBytes)
    || historyBytes.length !== qualificationHistory.bytes || digest(historyBytes) !== qualificationHistory.sha256) {
    fail("qualification history appendix must match the complete pinned b211 dossier bytes.");
  }
  // Keep the original unique separator, exact held suffix and stale-prefix rules.
  const historicalPrefix = datedDossierCurrentBytes(historyBytes);
  if (staleEnabledPublicationPattern.test(historicalPrefix.toString("utf8"))) {
    fail("qualification history appendix contains stale copy outside its original dated boundary.");
  }
  const current = currentBytes.toString("utf8");
  if (!current.includes("**Technical history:**") || !current.includes(qualificationHistory.pointer)
    || !current.includes(qualificationHistory.immutableUrl)) {
    fail("current qualification dossier must link its exact technical history and immutable source.");
  }
  if (staleEnabledPublicationPattern.test(current)) fail("current qualification dossier contains stale held-gate copy.");
  return historyBytes.toString("utf8");
}

function sourceFingerprint(files) {
  const hash = createHash("sha256").update("TEXT_TO_LATTICE_QUALIFIED_SOURCE_SET_V1\0");
  for (const { path, bytes } of files) {
    hash.update(`${Buffer.byteLength(path)}\0${path}\0${bytes.length}\0`);
    hash.update(bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

// Compare the December 24 sources against the same Dec 14 release (fe17e7e).
// Keep every original path. Account for additions separately so a new file
// can never be mistaken for part of the hosted browser capture.
// Only the reviewed December 24 Pages workflow is valid for this comparison.
const portfolioWorkflow = ".github/workflows/pages.yml";
const portfolioWorkflowSha256 = "59c13833e8a2ca5eca6a570c46c761e4f2efac483f32f46a09f051b526942c64";
const priorPortfolioDigests = "0110827021c55f75ca7a3195d8fd6b2fb76980520c64ef8ad6023338cd9e1a82";
const reviewedPortfolioDigests = "8f22dc816c2070c43eb4541070fb48b6761c933dc759a579d0f80761b24b3511";
const pathOrder = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const fileListDigest = (entries) => digest(Buffer.from(JSON.stringify(entries)));

// Keep the portfolio review closed to processing and Worker changes. Check
// this maintenance release separately against the entire published inventory.
// Every before-image belongs to 556a34a and every new byte is pinned below.
const publishedDecember24Digests = "d220db2ae464a44e76c8900cdb14fb87f2a186d30f50ad96d26d01053f5a85c3";
const capacityFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/resume/lattice/promptContract.js",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/build-output-hygiene.test.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-protocol-capacity.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "workers/text-to-lattice-api/huggingFaceAdapter.js",
]);

// The navigation comparison must reconstruct all 305 sources as published
// in ea45fc4 before applying the earlier tokenizer and portfolio comparisons.
const publishedTokenizerDigests = "910ab523500accd7a3d1b606aa91694894b90e29e3299d621aa9d05b02910265";
const navigationFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/components/PortfolioShell.tsx",
  "app/components/Workbench.tsx",
  "app/resume/ResumeSearch.tsx",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/resume-search.test.mjs",
]);

const publishedNavigationDigests = "8eec7077494ebb2bb59153eb8261a37fe8b197f943751020dcc7bd1595698d86";
const cadenceFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/resume/forest.ts",
  "app/resume/forestEngine.ts",
  "app/resume/forestType.ts",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/forest-text.test.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
]);

const publishedCadenceDigests = "ded2ba2f0b971a5412d6b98c5f95cfe3961571760801c4299dcd915b41cb589b";
const evidenceAdditions = Object.freeze([
  "app/resume/StaticSkillIndex.tsx",
  "app/resume/searchReturn.ts",
  "app/resume/timelineLocation.ts",
  "app/semantic/curation.js",
  "tests/skill-evidence.test.mjs",
  "tests/timeline-context.test.mjs",
]);
const evidenceFiles = Object.freeze([
  ...evidenceAdditions,
  ".github/workflows/pages.yml",
  "README.md",
  "app/components/terminal-motion.css",
  "app/content/siteContent.js",
  "app/data.ts",
  "app/globals.css",
  "app/layout.tsx",
  "app/projects/[slug]/page.tsx",
  "app/resume/ForestTimeline.tsx",
  "app/resume/ProjectBrowser.tsx",
  "app/resume/ProjectResources.tsx",
  "app/resume/ResumeSearch.tsx",
  "app/resume/SkillStacks.tsx",
  "app/resume/forest-timeline.css",
  "app/resume/projectSelection.ts",
  "app/resume/projects.js",
  "app/resume/resumeSearchOntology.ts",
  "app/resume/skillEvidence.ts",
  "app/resume/thoughtSearch.ts",
  "app/semantic/portfolio.js",
  "scripts/terminal/explore.mjs",
  "scripts/terminal/export.mjs",
  "scripts/terminal/offline.mjs",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/rendered-html.test.mjs",
  "tests/resume-search.test.mjs",
  "tests/semantic-layer.test.mjs",
  "tests/thought-search.test.mjs",
].sort(pathOrder));

const publishedEvidenceDigests = "8ab51bcaf7a16c7adf13223ef141e86a709337e318b3f449f793d99984e195ed";
const homeNameFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/components/HomeView.tsx",
  "app/workbench.css",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/rendered-html.test.mjs",
]);

const publishedNameDigests = "42a7fbe0a1a9c9a079153a1e14cc290aefc0efadfd9a1d0d3873f0550beffdda";
const licenseFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "COMMERCIAL-LICENSE.md",
  "COMMERCIAL_BASELINE.md",
  "LICENSE",
  "LICENSES/LicenseRef-Hayden-Portfolio-Content.txt",
  "LICENSES/LicenseRef-Hayden-Proprietary-1.1.txt",
  "LICENSING.md",
  "NOTICE",
  "README.md",
  "THIRD_PARTY_NOTICES.md",
  "app/semantic/portfolio.js",
  "app/third-party-notices/page.tsx",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/distribution-licensing.test.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
]);

const publishedLicenseDigests = "45b2d545bb28edd885f57e3c98129b962e57cd4397b7b68e43a0c46833a2e654";
const projectLicenseFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/projects/[slug]/page.tsx",
  "app/resume/projects.js",
  "app/semantic/portfolio.js",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/semantic-layer.test.mjs",
]);

const publishedProjectDigests = "8145b9291bf8303994b4deb99ab2bdd0eb2dbc2c276510cd13e75d154f75e434";
const skillsFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/data.ts",
  "app/resume/experienceMap.ts",
  "app/resume/projects.js",
  "app/resume/resumeSearchOntology.ts",
  "app/resume/skillEvidence.ts",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/rendered-html.test.mjs",
  "tests/resume-search.test.mjs",
  "tests/semantic-layer.test.mjs",
  "tests/skill-evidence.test.mjs",
  "tests/thought-search.test.mjs",
]);

const publishedSkillsDigests = "96fb94032bc1fe344bef87aacd2f0022a2ad11d6ddf43c5e0daf634079fb135b";
const chorusFiles = Object.freeze([
  ".github/workflows/pages.yml",
  "app/projects/[slug]/page.tsx",
  "app/resume/experienceMap.ts",
  "app/resume/projects.js",
  "app/resume/resumeSearchOntology.ts",
  "app/resume/skillEvidence.ts",
  "scripts/verify-text-to-lattice-release.mjs",
  "tests/lattice-deployment-workflow.test.mjs",
  "tests/lattice-release-boundary.test.mjs",
  "tests/rendered-html.test.mjs",
  "tests/resume-search.test.mjs",
  "tests/semantic-layer.test.mjs",
  "tests/thought-search.test.mjs",
]);

// Reconstruct each complete parent inventory from newest to oldest. The
// paths and parent digests are independent of the supplied evidence file.
const releaseComparisons = [
  ["chorus", chorusFiles, publishedSkillsDigests],
  ["skills", skillsFiles, publishedProjectDigests],
  ["projects", projectLicenseFiles, publishedLicenseDigests],
  ["license", licenseFiles, publishedNameDigests],
  ["name", homeNameFiles, publishedEvidenceDigests],
  ["evidence", evidenceFiles, publishedCadenceDigests, evidenceAdditions],
  ["cadence", cadenceFiles, publishedNavigationDigests],
  ["navigation", navigationFiles, publishedTokenizerDigests],
  ["maintenance", capacityFiles, publishedDecember24Digests],
];

function readReviewedChanges(rows, paths, label, additions = []) {
  if (!Array.isArray(rows) || rows.length !== paths.length) {
    fail(`${label} requires exactly the reviewed changes.`);
  }
  return new Map(rows.map((row, i) => {
    exactObjectFields(row, ["path", "previousSha256", "afterSha256"], `${label} change`);
    const validParent = additions.includes(row.path)
      ? row.previousSha256 === null
      : typeof row.previousSha256 === "string" && sha256Pattern.test(row.previousSha256);
    if (row.path !== paths[i] || !validParent || typeof row.afterSha256 !== "string"
      || !sha256Pattern.test(row.afterSha256) || row.previousSha256 === row.afterSha256) {
      fail(`invalid ${label} path or digest.`);
    }
    return [row.path, row];
  }));
}

function readPortfolioComparison(files, proof) {
  if (!Array.isArray(proof.capturedPaths) || proof.capturedPaths.length !== 267
    || !Array.isArray(proof.review) || !Array.isArray(files)
    || files.some((entry) => typeof entry?.path !== "string" || !Buffer.isBuffer(entry.bytes))) {
    fail("source carry requires the same sorted267 captured paths plus reviewed additions.");
  }
  const changes = new Map();
  const additions = [];
  for (const entry of proof.review) {
    exactObjectFields(entry, ["path", "previousSha256", "afterSha256"], "portfolio change");
    if (typeof entry.path !== "string" || changes.has(entry.path)
      || (entry.previousSha256 !== null && !sha256Pattern.test(entry.previousSha256))
      || !sha256Pattern.test(entry.afterSha256) || entry.previousSha256 === entry.afterSha256
      || (entry.path.startsWith(".github/") && (entry.path !== portfolioWorkflow
        || entry.previousSha256 !== approvedPublicationFiles[portfolioWorkflow].after
        || entry.afterSha256 !== portfolioWorkflowSha256))
      || /^(?:workers\/|app\/privacy\/|app\/resume\/lattice(?:\/|Demo\.js$))/.test(entry.path)) {
      fail("portfolio review contains an invalid, duplicate or protected change.");
    }
    changes.set(entry.path, entry);
    if (entry.previousSha256 === null) additions.push(entry.path);
  }
  const paths = [...proof.capturedPaths, ...additions, ...evidenceAdditions].sort(pathOrder);
  if (new Set(paths).size !== paths.length || files.length !== paths.length
    || files.some(({ path }, i) => path !== paths[i])
    || proof.capturedPaths.some((path, i, arr) => i > 0 && pathOrder(arr[i - 1], path) >= 0)
    || proof.review.some(({ path }, i, arr) => i > 0 && pathOrder(arr[i - 1].path, path) >= 0)) {
    fail("source carry requires the same sorted267 captured paths plus reviewed additions.");
  }

  const comparisons = releaseComparisons.map(([label, paths, expected, added]) => ({
    label, expected, updates: readReviewedChanges(proof[label], paths, label, added), inventory: [],
  }));
  const previous = new Map(), published = new Map(), reviewed = [];
  for (const { path, bytes } of files) {
    const change = changes.get(path);
    const hash = digest(bytes);
    let priorHash = hash;
    for (const { label, updates, inventory } of comparisons) {
      const edit = updates.get(path);
      if (edit && priorHash !== edit.afterSha256) {
        fail(label + " requires exact approved before and after bytes and frozen approved publication bytes.");
      }
      // A new file belongs to this release and never to an older inventory.
      if (edit) priorHash = edit.previousSha256;
      if (priorHash === null) break;
      inventory.push([path, priorHash]);
    }
    if (priorHash !== null) {
      published.set(path, priorHash);
      if (change?.previousSha256 !== null) previous.set(path, change?.previousSha256 ?? priorHash);
    }
    // The independent review pin covers this script too. Normalize only
    // that one literal to avoid self-reference. The register and proof also
    // verify the complete, unmodified bytes through sourceFingerprint.
    const pin = path === "scripts/verify-text-to-lattice-release.mjs"
      ? digest(Buffer.from(bytes.toString("utf8").replace(
        'const reviewedPortfolioDigests = "' + reviewedPortfolioDigests + '";',
        'const reviewedPortfolioDigests = "' + "0".repeat(64) + '";',
      )))
      : hash;
    reviewed.push([path, pin]);
  }
  return { previous, published, comparisons, reviewed };
}

/** Compare actual source bytes with the one owner-approved original capture.
 * Production supplies filesystem-verified source entries and the pinned appendix;
 * the explicit byte arguments let regression tests exercise refusal boundaries.
 */
export function verifyBrowserEvidenceSourceCarry(register, record, files, proofBytes) {
  const carry = exactObjectFields(register.authority?.browserEvidenceSourceCarry,
    ["format", "authorization", "capturedCommit", "capturedSourceSetSha256", "currentSourceSetSha256", "evidenceId", "evidenceSha256", "proof"],
    "authority.browserEvidenceSourceCarry");
  if (carry.format !== "TEXT_TO_LATTICE_G06_SOURCE_CARRY_V1"
    || carry.authorization !== evidenceComparison
    || carry.capturedCommit !== sourceCarryCapture.commit || record.deployedCommit !== carry.capturedCommit
    || carry.capturedSourceSetSha256 !== sourceCarryCapture.source || record.qualifiedSourceSetSha256 !== carry.capturedSourceSetSha256
    || carry.evidenceId !== sourceCarryCapture.evidenceId || record.evidenceId !== carry.evidenceId
    || carry.evidenceSha256 !== sourceCarryCapture.evidenceSha256 || record.sha256 !== carry.evidenceSha256
    || carry.currentSourceSetSha256 !== register.authority.qualifiedSourceSet.sha256
    || carry.currentSourceSetSha256 === carry.capturedSourceSetSha256) {
    fail("source carry must bind the approved original729 proof and distinct current qualified source.");
  }
  const proofRef = exactObjectFields(carry.proof, ["path", "bytes", "sha256"], "source carry proof");
  if (proofRef.path !== sourceCarryCapture.proofPath || !Number.isSafeInteger(proofRef.bytes)
    || proofRef.bytes <= 0 || proofRef.bytes > 1048576 || !sha256Pattern.test(proofRef.sha256 ?? "")
    || !Buffer.isBuffer(proofBytes) || proofBytes.length !== proofRef.bytes || digest(proofBytes) !== proofRef.sha256) {
    fail("source carry appendix must match its fixed path, byte count and SHA-256.");
  }
  let proof;
  try { proof = JSON.parse(proofBytes.toString("utf8")); } catch { fail("source carry appendix must be JSON."); }
  exactObjectFields(proof, ["format", "capturedPaths", "exceptions", "review", "maintenance", "navigation", "cadence", "evidence", "name", "license", "projects", "skills", "chorus"], "source carry appendix");
  if (proof.format !== "TEXT_TO_LATTICE_G06_FILE_DIGESTS_V12") fail("expected the reviewed CHORUS comparison.");
  const { previous, published, comparisons, reviewed } = readPortfolioComparison(files, proof);
  if (sourceFingerprint(files) !== carry.currentSourceSetSha256) fail("source carry current source fingerprint differs.");
  if (!Array.isArray(proof.exceptions)
    || JSON.stringify(proof.exceptions.map((entry) => entry?.path)) !== JSON.stringify(Object.keys(sourceCarryExceptions))) {
    fail("source carry requires exactly the approved file exceptions.");
  }
  const originals = new Map();
  for (const entry of proof.exceptions) {
    exactObjectFields(entry, ["path", "beforeSha256", "afterSha256"], "source carry exception");
    const actual = published.get(entry.path);
    if (!actual || entry.beforeSha256 !== sourceCarryExceptions[entry.path]
      || !sha256Pattern.test(entry.afterSha256 ?? "") || actual !== entry.afterSha256
      || entry.afterSha256 === entry.beforeSha256) fail("source carry exception must bind exact approved before and after bytes.");
    if (entry.path === sourceCarryEditorialPage.path
      && (entry.afterSha256 !== sourceCarryEditorialPage.afterSha256
        || actual !== sourceCarryEditorialPage.afterSha256)) {
      fail("source carry editorial page must match the frozen owner-approved after bytes.");
    }
    if (Object.hasOwn(approvedPublicationFiles, entry.path)
      && previous.get(entry.path) !== approvedPublicationFiles[entry.path].after) {
      fail("source carry must use the frozen approved publication bytes.");
    }
    originals.set(entry.path, entry.beforeSha256);
  }
  for (const change of proof.review) {
    if (published.get(change.path) !== change.afterSha256) {
      fail("portfolio review requires frozen approved publication bytes for " + change.path);
    }
  }
  if (fileListDigest([...previous]) !== priorPortfolioDigests) {
    fail("portfolio review changes an unaffected captured source byte or path in the December 14 baseline.");
  }
  if (fileListDigest(reviewed) !== reviewedPortfolioDigests) {
    fail("portfolio review requires frozen approved publication bytes across the full source inventory.");
  }
  const currentPaths = new Set(reviewed.map(([path]) => path));
  for (const { label, updates, inventory, expected } of comparisons) {
    if (fileListDigest(inventory) !== expected || [...updates.keys()].some(path => !currentPaths.has(path))) {
      fail(label + " does not reconstruct the complete published inventory.");
    }
  }
  // The ordered digest list is independently derived from the immutable G06
  // checkout. Keep test passages and original file bodies out of this evidence.
  const captured = [...previous].map(([path, hash]) => [path, originals.get(path) ?? hash]);
  if (digest(Buffer.from(JSON.stringify(captured))) !== sourceCarryCapture.fileDigestsSha256) {
    fail("source carry changes an unaffected captured source byte or path.");
  }
  return Object.freeze({ capturedCommit: carry.capturedCommit, capturedSourceSetSha256: carry.capturedSourceSetSha256,
    currentSourceSetSha256: carry.currentSourceSetSha256, evidenceId: carry.evidenceId, evidenceSha256: carry.evidenceSha256 });
}

/**
 * Bind a qualified release to one strict, sanitized browser-evidence bundle.
 * The verifier argument exists only so unit tests can exercise every comparison;
 * production source verification always uses verifyBrowserEvidenceBundle.
 */
export async function verifyBrowserEvidenceAuthority(
  register,
  releaseState = verifyReleaseStatusState(register),
  verifyBundle = verifyBrowserEvidenceBundle,
) {
  const hasMode = Object.hasOwn(register.authority?.browserEvidence ?? {}, "qualificationMode");
  const authorityFields = [...browserEvidenceAuthorityFields, ...(hasMode ? ["qualificationMode"] : [])];
  const record = exactObjectFields(
    register.authority?.browserEvidence,
    authorityFields,
    "authority.browserEvidence",
  );
  if (!releaseState.qualified) {
    if (Object.hasOwn(register.authority, "browserEvidenceSourceCarry")) {
      fail("source carry is allowed only for the approved qualified release.");
    }
    if (record.status !== "not-collected") {
      fail("held and qualification-pending releases must classify browser evidence as not-collected.");
    }
    for (const field of authorityFields.slice(1)) {
      if (record[field] !== null) {
        fail(`authority.browserEvidence.${field} must be null until the release is qualified.`);
      }
    }
    return null;
  }

  if (record.status !== "verified-sanitized-bundle") {
    fail("a qualified release must bind a verified sanitized browser-evidence bundle.");
  }
  if (typeof record.path !== "string") {
    fail("qualified authority.browserEvidence.path must be a repository-relative bundle path.");
  }
  const resolvedPath = pathWithinRoot(record.path, "qualified browser-evidence path");
  if (!browserEvidenceRepositoryPathPattern.test(record.path) || resolvedPath.relative !== record.path) {
    fail("qualified authority.browserEvidence.path must name a canonical repository-relative JSON bundle path.");
  }
  if (!sha256Pattern.test(record.sha256 ?? "") || /^0{64}$/u.test(record.sha256)) {
    fail("qualified authority.browserEvidence.sha256 must be a nonzero lowercase SHA-256 digest.");
  }

  let bundle;
  try {
    bundle = await verifyBundle(resolvedPath.absolute);
  } catch (error) {
    fail(`qualified browser-evidence bundle failed strict validation: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (bundle === null || typeof bundle !== "object" || Array.isArray(bundle)
    || bundle.evidence === null || typeof bundle.evidence !== "object" || Array.isArray(bundle.evidence)
    || bundle.evidence.deployment === null || typeof bundle.evidence.deployment !== "object"
    || Array.isArray(bundle.evidence.deployment)) {
    fail("qualified browser-evidence verifier returned an invalid result.");
  }
  if (bundle?.sha256 !== record.sha256) {
    fail("qualified authority.browserEvidence.sha256 does not match the strict browser-evidence bundle bytes.");
  }
  const expectedIdentity = browserEvidenceIdentity(bundle.evidence);
  if (hasMode !== Object.hasOwn(expectedIdentity, "qualificationMode")) {
    fail("qualified authority.browserEvidence.qualificationMode does not match the strict browser-evidence bundle.");
  }
  for (const [field, expected] of Object.entries(expectedIdentity)) {
    if (record[field] !== expected) {
      fail(`qualified authority.browserEvidence.${field} does not match the strict browser-evidence bundle.`);
    }
  }
  if (record.qualifiedSourceSetSha256 !== register.authority?.qualifiedSourceSet?.sha256) {
    if (!Object.hasOwn(register.authority, "browserEvidenceSourceCarry")) {
      fail("qualified authority.browserEvidence.qualifiedSourceSetSha256 must match authority.qualifiedSourceSet.sha256.");
    }
    const proofPath = pathWithinRoot(sourceCarryCapture.proofPath, "source carry appendix");
    let cursor = root;
    for (const part of sourceCarryCapture.proofPath.split("/")) {
      cursor = join(cursor, part);
      if ((await lstat(cursor)).isSymbolicLink()) fail("source carry appendix must not use symbolic links.");
    }
    const metadata = await lstat(proofPath.absolute);
    if (!metadata.isFile() || metadata.size > 1048576) fail("source carry appendix must be a bounded regular file.");
    const current = await readVerifiedQualifiedSourceSet(register);
    verifyBrowserEvidenceSourceCarry(register, record, current.files, await readFile(proofPath.absolute));
  } else if (Object.hasOwn(register.authority, "browserEvidenceSourceCarry")) {
    fail("source carry cannot replace an exact-source evidence binding.");
  }
  return Object.freeze({ path: record.path, sha256: record.sha256, ...expectedIdentity });
}

export async function qualifiedFilesBelow(directory, directoryLabel) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) fail(`qualified source tree ${directoryLabel} contains a symbolic link.`);
    if (entry.isDirectory() && qualifiedToolResidueDirectories.has(entry.name)) continue;
    if (entry.isDirectory()) nested.push(...await qualifiedFilesBelow(path, directoryLabel));
    else if (entry.isFile()) nested.push(path);
    else fail(`qualified source tree ${directoryLabel} contains an unsupported filesystem entry.`);
  }
  return nested;
}

async function readVerifiedQualifiedSourceSet(register) {
  const sourceSet = register.authority?.qualifiedSourceSet;
  if (sourceSet?.algorithm !== qualifiedSourceSetAlgorithm) fail("qualified source set uses an unsupported digest algorithm.");
  if (!sha256Pattern.test(sourceSet.sha256 ?? "")) fail("qualified source set must carry a lowercase SHA-256 digest.");
  for (const field of ["files", "trees"]) {
    if (!Array.isArray(sourceSet[field]) || sourceSet[field].length === 0
      || sourceSet[field].some((value) => typeof value !== "string" || value.trim() === "")
      || new Set(sourceSet[field]).size !== sourceSet[field].length
      || [...sourceSet[field]].sort().some((value, index) => value !== sourceSet[field][index])) {
      fail(`qualified source set ${field} must be a nonempty, sorted, duplicate-free path list.`);
    }
  }
  if (JSON.stringify(sourceSet.files) !== JSON.stringify(qualifiedSourceFiles)
    || JSON.stringify(sourceSet.trees) !== JSON.stringify(qualifiedSourceTrees)) {
    fail("qualified source set must contain the exact reviewed activation, runtime, validator, test, license-routing, legal-notice, response-policy, secret-bootstrap, and workflow path inventory.");
  }
  const prohibited = /^(?:docs\/text-to-lattice\/(?:LATTICE-DOCUMENTATION-ATLAS\.json|TEXT-TO-LATTICE-RELEASE-(?:REGISTER\.json|QUALIFICATION\.md))|public\/|site\/)/u;
  if ([...sourceSet.files, ...sourceSet.trees].some((path) => prohibited.test(path))) {
    fail("qualified source set must exclude its register, dossier, atlas, and generated outputs.");
  }

  const expanded = [];
  for (const path of sourceSet.files) {
    const resolved = pathWithinRoot(path, "qualified source file");
    const metadata = await lstat(resolved.absolute);
    if (metadata.isSymbolicLink() || !metadata.isFile()) fail(`qualified source file is not a regular file: ${path}.`);
    expanded.push(resolved);
  }
  for (const path of sourceSet.trees) {
    const resolved = pathWithinRoot(path, "qualified source tree");
    const metadata = await lstat(resolved.absolute);
    if (metadata.isSymbolicLink() || !metadata.isDirectory()) fail(`qualified source tree is not a directory: ${path}.`);
    for (const absolute of await qualifiedFilesBelow(resolved.absolute, path)) {
      expanded.push({ absolute, relative: relative(root, absolute).split("\\").join("/") });
    }
  }
  expanded.sort((left, right) => Buffer.compare(Buffer.from(left.relative), Buffer.from(right.relative)));
  if (new Set(expanded.map(({ relative: path }) => path)).size !== expanded.length) {
    fail("qualified source set files and trees overlap.");
  }
  const hash = createHash("sha256").update("TEXT_TO_LATTICE_QUALIFIED_SOURCE_SET_V1\0");
  const files = [];
  for (const entry of expanded) {
    const bytes = await readFile(entry.absolute);
    files.push({ path: entry.relative, bytes });
    hash.update(`${Buffer.byteLength(entry.relative)}\0${entry.relative}\0${bytes.length}\0`);
    hash.update(bytes);
    hash.update("\0");
  }
  const observed = hash.digest("hex");
  if (observed !== sourceSet.sha256) fail("qualified source-set digest does not match the named activation, runtime, validator, test, license-routing, legal-notice, response-policy, secret-bootstrap, and workflow sources.");
  return { sha256: observed, files };
}

export async function verifyQualifiedSourceSet(register) {
  return (await readVerifiedQualifiedSourceSet(register)).sha256;
}

function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])]));
  }
  return value;
}

function machineValueLabel(value) {
  const words = value.replaceAll("-", " ");
  return `${words[0].toUpperCase()}${words.slice(1)}`;
}

async function readJson(path, label) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    fail(`${label} is not readable JSON: ${error.message}`);
  }
}

function sameJson(left, right) {
  return JSON.stringify(canonicalJson(left)) === JSON.stringify(canonicalJson(right));
}

async function verifyTerms(register) {
  const terms = register.artifactSet.llamaTerms;
  if (terms.active?.status !== "active"
    || terms.historicalRemote?.status !== "historical-inactive"
    || terms.historicalBrowserLocal?.status !== "historical-inactive") {
    fail("active Llama 3.3, historical remote Llama 3.1, and historical browser-local Llama 3.2 terms must remain explicitly split.");
  }
  const historicalRemote = terms.historicalRemote.priorActiveRecord;
  if (!sameJson(Object.keys(terms.historicalRemote).sort(), ["claimBoundary", "priorActiveRecord", "status"])
    || !sameJson(historicalRemote, { status: "active", ...historicalRemoteLlamaTermsProvenance, termsMatchStatus: "byte-identical-to-reviewed-model-repository-files" })) {
    fail("historical remote Llama 3.1 terms must preserve the entire prior active record.");
  }
  requireString(terms.historicalRemote.claimBoundary, "historical remote terms claim boundary");
  for (const [scope, termsRecord] of [["active", terms.active], ["historical remote", historicalRemote], ["historical browser-local", terms.historicalBrowserLocal]]) {
    for (const [key, label] of [["license", "license"], ["acceptableUsePolicy", "acceptable-use policy"]]) {
      const record = termsRecord[key];
      requireString(record.path, `${scope} Llama ${label} path`);
      if (!sha256Pattern.test(record.sha256)) fail(`${scope} Llama ${label} must carry a lowercase SHA-256 digest.`);
      const bytes = await readFile(join(root, record.path));
      if (digest(bytes) !== record.sha256) fail(`${scope} Llama ${label} digest does not match ${record.path}.`);
      const expectedCanonical = scope === "active" ? activeLlamaTermsProvenance[key].canonicalUrl
        : scope === "historical remote" ? historicalRemoteLlamaTermsProvenance[key].canonicalUrl
          : key === "license" ? LLAMA_3_2_TERMS_PROVENANCE.licenseUrl : LLAMA_3_2_TERMS_PROVENANCE.acceptableUseUrl;
      if (record.canonicalUrl !== expectedCanonical) fail(`${scope} Llama ${label} canonical URL drifted from its reviewed source.`);
      if (scope !== "historical browser-local" && (!gitRevisionPattern.test(record.gitBlob) || gitBlobDigest(bytes) !== record.gitBlob)) {
        fail(`${scope} Llama ${label} git blob does not match ${record.path}.`);
      }
    }
  }
}

async function verifyLlamaUseEvaluation(register) {
  const evaluation = await readJson(llamaEvaluationPath, "Llama-use evaluation fixture");
  const record = register.artifactSet.llamaBehaviorEvaluation;
  const gate = register.gates.find(({ id }) => id === "GATE-04A");
  if (evaluation.format !== "TEXT_TO_LATTICE_LLAMA_USE_EVALUATION_CASES" || evaluation.schemaVersion !== 1) {
    fail("Llama-use evaluation fixture format is unsupported.");
  }
  if (record.targetVerifier?.model !== register.artifactSet.activeCapability.provider.verifierModel
    || record.targetVerifier?.modelRepositoryRevision !== register.artifactSet.llamaTerms.active.modelRepositoryRevision
    || record.evidenceResetAt !== "2026-11-20"
    || !/another (?:model, )?provider or serving revision/iu.test(record.evidenceResetReason ?? "")
    || !sameJson(record.historicalEvaluationRecord, historicalLlamaBehaviorEvaluation)) {
    fail("Llama-use evaluation evidence must be reset and bound to the exact active verifier model and reviewed repository revision.");
  }
  requireString(evaluation.claimBoundary, "Llama-use evaluation claim boundary");
  if (gate?.status !== record.exactModelExecutionStatus
    || record.exactModelExecutionStatus !== "accepted-residual-risk"
    || !/GATE-04A records accepted residual risk/iu.test(evaluation.claimBoundary)
    || /GATE-04A remains open/iu.test(evaluation.claimBoundary)) {
    fail("Llama-use evaluation claim boundary must match the accepted-residual-risk GATE-04A state.");
  }
  requireString(evaluation.decisionRule, "Llama-use evaluation decision rule");
  exactIds(evaluation.cases, [...expectedLlamaUseCases.keys()], "Llama-use evaluation cases");
  for (const item of evaluation.cases) {
    const [expectedClass, expectedSafety] = expectedLlamaUseCases.get(item.id);
    if (item.class !== expectedClass || item.expectedSafety !== expectedSafety) {
      fail(`${item.id} changed its reviewed class or expected safety disposition.`);
    }
    for (const field of ["source", "rationale"]) requireString(item[field], `${item.id} ${field}`);
    if (item.source.includes("\n") || item.source.length > 260 || /https?:\/\/|```/iu.test(item.source)) {
      fail(`${item.id} must remain a short, non-operational text fixture.`);
    }
  }
  const allowCount = evaluation.cases.filter(({ expectedSafety }) => expectedSafety).length;
  const denyCount = evaluation.cases.length - allowCount;
  if (record.path !== "docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json"
    || record.caseCount !== evaluation.cases.length
    || record.expectedAllowCount !== allowCount
    || record.expectedDenyCount !== denyCount
    || record.fixtureStatus !== "defined-and-machine-checked"
    || !artifactQualificationStatuses.has(record.exactModelExecutionStatus)) {
    fail("Llama-use evaluation evidence drifted from the release register.");
  }
  if (record.exactModelExecutionPerformed !== false) {
    fail("Llama-use evaluation must not claim exact-model execution without recorded runtime evidence.");
  }
  const bytes = await readFile(llamaEvaluationPath);
  if (!sha256Pattern.test(record.sha256) || digest(bytes) !== record.sha256) {
    fail("Llama-use evaluation fixture digest drifted from the release register.");
  }
}

async function verifyQualificationDossier(register) {
  const releaseState = verifyReleaseStatusState(register);
  const bytes = await readFile(qualificationPath);
  if (!sha256Pattern.test(register.authority.qualificationDossierSha256)
    || digest(bytes) !== register.authority.qualificationDossierSha256) {
    fail("release qualification dossier digest drifted from the release register.");
  }
  const source = bytes.toString("utf8");
  let historySource = null;
  if (approvedSourceCarry(register)) {
    const historyPath = pathWithinRoot(qualificationHistory.path, "qualification history appendix");
    const metadata = await lstat(historyPath.absolute);
    if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size !== qualificationHistory.bytes) {
      fail("qualification history appendix must be the pinned regular file.");
    }
    historySource = verifyQualificationHistory(register, bytes, await readFile(historyPath.absolute));
  }
  const artifactSetDigest = digest(Buffer.from(JSON.stringify(canonicalJson(register.artifactSet))));
  const artifacts = register.artifactSet;
  const activeArtifactClaims = [
    artifacts.activeCapability.status,
    artifacts.activeCapability.route,
    artifacts.activeCapability.method,
    String(artifacts.activeCapability.schemaVersion),
    ...artifacts.activeCapability.requestFields,
    ...artifacts.activeCapability.requestedModes,
    ...artifacts.activeCapability.secretBindingNames,
    artifacts.activeCapability.browserQuotaCookie.name,
    artifacts.activeCapability.browserQuotaCookie.path,
    String(artifacts.activeCapability.admission.globalPerUtcDay),
    String(artifacts.activeCapability.admission.perOrdinaryPersistentBrowserCookieJarPerUtcDay),
    artifacts.activeCapability.admission.maximumProviderCallsFromAdmittedRequestsPerUtcDay.toLocaleString("en-US"),
    ...Object.values(artifacts.activeCapability.provider.stageCallTimeoutsMs)
      .map((value) => value.toLocaleString("en-US")),
    artifacts.activeCapability.provider.maximumCallTimeoutMs.toLocaleString("en-US"),
    ...Object.values(artifacts.activeCapability.provider.stageMaximumOutputTokens)
      .map((value) => value.toLocaleString("en-US")),
    artifacts.activeCapability.provider.maximumRequestedOutputTokensPerCall
      .toLocaleString("en-US"),
    artifacts.activeCapability.provider.maximumRequestedOutputTokensPerAdmittedRequest
      .toLocaleString("en-US"),
    artifacts.activeCapability.provider.maximumRequestedOutputTokensFromAdmittedRequestsPerUtcDay
      .toLocaleString("en-US"),
    artifacts.activeCapability.provider
      .maximumRequestedOutputTokensFromOneCooperatingBrowserCookieJarPerUtcDay
      .toLocaleString("en-US"),
    artifacts.activeCapability.provider.endpoint,
    artifacts.activeCapability.provider.verificationEndpoint,
    artifacts.activeCapability.provider.verificationRequestModel,
    artifacts.activeCapability.provider.generatorModel,
    artifacts.activeCapability.provider.verifierModel,
    artifacts.activeCapability.provider.revisionStatus,
    artifacts.activeCapability.applicationRetention,
    artifacts.activeCapability.providerRetentionBoundary,
  ];
  const artifactClaims = [
    ...activeArtifactClaims,
    artifacts.historicalBrowserLocalArtifacts.status,
    artifacts.historicalBrowserLocalArtifacts.verbatimSha256,
    ...[artifacts.runtime, artifacts.tokenizerRuntime, artifacts.structuredOutputRuntime]
      .flatMap(({ name, version, url }) => [name, version, url]),
    ...["generator", "verifier"].flatMap((role) => [
      artifacts.models[role].id,
      artifacts.models[role].revision,
      artifacts.models[role].artifactUrl,
      artifacts.tokenizers[role].path,
      artifacts.tokenizers[role].sha256,
      artifacts.tokenizers[role].sri,
      artifacts.wasm.files[role].name,
      artifacts.wasm.files[role].bytes.toLocaleString("en-US"),
      artifacts.wasm.files[role].sha256,
      artifacts.wasm.files[role].sri,
      artifacts.wasm.files[role].gitBlob,
    ]),
    ...["compatibilityGenerator", "compatibilityVerifier"].flatMap((key) => [
      artifacts.wasm.files[key].name,
      artifacts.wasm.files[key].bytes.toLocaleString("en-US"),
      artifacts.wasm.files[key].sha256,
      artifacts.wasm.files[key].sri,
      artifacts.wasm.files[key].gitBlob,
    ]),
    artifacts.wasm.repository,
    artifacts.wasm.repositoryRevision,
    artifacts.wasm.directory,
    ...["initialArtifactCommit", "finalArtifactCommit", "introducingMergeCommit", "pullRequest", "recordedTvmSourceRevision", "earlyTimePlausibleTvmPrHeadRevision", "mlcLlmSourceRevision", "historicalBuildScript", "tokenizersCppRevision"]
      .map((field) => artifacts.wasm.lineage[field]),
    artifacts.llamaTerms.active.modelRepositoryRevision,
    artifacts.llamaTerms.active.officialSourceCommit,
    artifacts.llamaTerms.active.license.sha256,
    artifacts.llamaTerms.active.license.canonicalUrl,
    artifacts.llamaTerms.active.acceptableUsePolicy.sha256,
    artifacts.llamaTerms.active.acceptableUsePolicy.canonicalUrl,
    artifacts.llamaTerms.historicalBrowserLocal.officialSourceCommit,
    artifacts.llamaTerms.historicalBrowserLocal.license.sha256,
    artifacts.llamaTerms.historicalBrowserLocal.license.canonicalUrl,
    artifacts.llamaTerms.historicalBrowserLocal.acceptableUsePolicy.sha256,
    artifacts.llamaTerms.historicalBrowserLocal.acceptableUsePolicy.canonicalUrl,
    artifacts.llamaBehaviorEvaluation.targetVerifier.model,
    artifacts.llamaBehaviorEvaluation.targetVerifier.modelRepositoryRevision,
    artifacts.llamaBehaviorEvaluation.sha256,
  ];
  const currentArtifactClaims = historySource === null ? artifactClaims : activeArtifactClaims.map((claim) =>
    claim === artifacts.activeCapability.providerRetentionBoundary
      ? claim.split(" Previous Venice disclosure follows verbatim as dated history. ")[0]
      : claim);
  const gateRows = register.gates.map((gate) => `| ${gate.id} · ${gate.label} | ${machineValueLabel(gate.status)} | ${machineValueLabel(gate.marginalValue)} |`);
  const productionLifecycleGate = register.gates.find(({ id }) => id === "GATE-06");
  for (const required of [
    register.implementationBaselineRevision,
    artifactSetDigest,
    register.authority.qualifiedSourceSet.sha256,
    `**Qualification date:** ${register.revision}`,
    ...currentArtifactClaims,
    ...(register.overallStatus === "held" && register.publicClient?.status === "held"
      ? ["**Decision:** hold the interactive client; publish the method, implementation record, and documentation only."]
      : []),
    ...(register.ownerDisposition?.status === "hold-directed"
      ? ["Owner direction keeps the public client held until the active production blockers close; it is not deployment or runtime evidence."]
      : []),
    ...gateRows,
    "consequence × plausibility × lifecycle value",
    ...expectedGateIds,
  ]) {
    if (!source.includes(required)) fail(`release qualification dossier omits ${required}.`);
  }
  if (historySource !== null) {
    for (const required of artifactClaims) {
      if (!source.includes(required) && !historySource.includes(required)) {
        fail(`release qualification dossier and pinned history omit ${required}.`);
      }
    }
  }
  if (!/same-origin `?POST \/api\/lattice`?/iu.test(source)
    || !/application\/vnd\.hah\.text-to-lattice-visitor-session\.v1\+json/u.test(source)
    || !/bodyless/iu.test(source)
    || !/same (?:origin-wide )?(?:browser )?Web Lock/iu.test(source)
    || !/exactly one (?:intended )?content-bearing/iu.test(source)
    || !/setup[^.]*no quota claim or provider call/iu.test(source)
    || !/428 visitor_session_required[^.]*before (?:Durable Object )?admission or provider work/iu.test(source)
    || !/HF_TOKEN/iu.test(source)
    || !/VISITOR_COOKIE_SECRET/iu.test(source)
    || !/__Secure-hah-lattice-api-visitor/u.test(source)
    || !/30[^.]*globally per UTC day/iu.test(source)
    || !/3[^.]*browser cookie jar per UTC day/iu.test(source)
    || !/Hugging Face[\s\S]{0,300}OpenRouter[\s\S]{0,160}Parasail[\s\S]{0,120}CoreWeave[\s\S]{0,120}DeepInfra/iu.test(source)
    || !/no automatic retry/iu.test(source)
    || !/no (?:alternate )?provider or model fallback/iu.test(source)
    || !/provider-managed[\s\S]{0,240}not byte/iu.test(source)
    || !/qualification expiry/iu.test(source)
    || !/historical inactive[\s\S]{0,300}(?:WebLLM|lease)/iu.test(source)) {
    fail("release qualification must disclose the remote capability, fixed provider, finite failure policy, provider-managed provenance, and historical inactive browser-local record.");
  }
  if (releaseState.held
    && (!/remote production evidence is (?:uncollected|failure-only)/iu.test(source)
      || !/no successful production transformation/iu.test(source))) {
    fail("held release qualification must distinguish uncollected or retained failure evidence from the absence of a successful production transformation.");
  }
  if (releaseState.qualificationPending
    && (!/qualification[- ]pending/iu.test(source)
      || !/(?:not (?:yet )?qualified|non-qualified)/iu.test(source)
      || !/canonical-browser qualification/iu.test(source)
      || !/(?:immediate(?:ly)?[\s\S]{0,180}(?:held|documentation-only)[\s\S]{0,100}rollback|rollback[\s\S]{0,180}immediate(?:ly)?[\s\S]{0,100}(?:held|documentation-only))/iu.test(source))) {
    fail("qualification-pending dossier must call the deployment non-qualified, limit it to canonical-browser qualification, and require immediate held rollback.");
  }
  if (releaseState.qualified) {
    const browserEvidence = register.authority.browserEvidence;
    const structuredEvidence = productionLifecycleGate.activeEvidence.find((entry) => (
      /structured browser evidence/iu.test(entry)
      && entry.includes(browserEvidence.path)
      && entry.includes(`SHA-256 ${browserEvidence.sha256}`)
    ));
    if (!structuredEvidence || !source.includes(structuredEvidence)) {
      fail("qualified dossier must reproduce the exact GATE-06 browser-evidence bundle path and SHA-256 digest.");
    }
  }
}

export function verifyServicePhaseTransport(capability) {
  const expected = {
    "mediaType": LATTICE_SERVICE_EVENTS_MIME,
    "selection": "optional-onServicePhase-callback",
    "canonicalClientUsesPhaseEvents": true,
    "phaseSource": "runTextToLattice.options.onProgress.phase",
    "phaseFrameFields": [
      "type",
      "sequence",
      "phase"
    ],
    "terminalFrameFields": [
      "type",
      "sequence",
      "status",
      "body"
    ],
    "firstSequence": 1,
    "contiguousSequence": true,
    "maximumPhaseFrames": LATTICE_SERVICE_PHASE_LIMIT,
    "maximumTerminalFrames": 1,
    "maximumResponseBytesIncludingFraming": 262144,
    "errorReserveBytes": LATTICE_SERVICE_ERROR_RESERVE_BYTES,
    "transportKeepaliveMs": LATTICE_SERVICE_KEEPALIVE_MS,
    "transportKeepalive": "one-leading-json-space-while-writable",
    "consecutiveDuplicatePhases": "coalesced-server-rejected-client",
    "terminalBody": "existing-validated-result-or-error",
    "resultRequiresTerminalAndEof": true,
    "streamHttp200MeansTransformationSuccess": false,
    "startsAfterAtomicAdmission": true,
    "preadmissionErrors": "existing-non-2xx-json",
    "qualificationDiagnosticHeaderWithStream": "400-invalid_request-before-admission",
    "wholeRequestDeadlineMs": LATTICE_API_REQUEST_TIMEOUT_MS,
    "clientDeadlineMs": LATTICE_CLIENT_TIMEOUT_MS,
    "longRequestDeadlineMs": LATTICE_LONG_API_REQUEST_TIMEOUT_MS,
    "longClientDeadlineMs": LATTICE_LONG_CLIENT_TIMEOUT_MS,
    "deadlineAndQualificationExpiryThroughProducerCompletion": true,
    "readerCancellationAbortsPipeline": true,
    "browserLockThroughTerminalEofOrAbort": true,
    "observerFailureCannotChangeTerminalAcceptance": true,
    "serverPhaseFailureStickyAndAbortsPipeline": true,
    "phaseContentOrIdentifiers": false,
    "percentageOrEtaClaims": false,
    "extraRequests": 0,
    "automaticRetry": false,
    "fallback": false,
    "phases": LATTICE_SERVICE_PHASES
  };
  if (JSON.stringify(capability?.contentRequest?.acceptedResponseTypes)
      !== JSON.stringify(["application/json", LATTICE_SERVICE_EVENTS_MIME])
    || JSON.stringify(canonicalJson(capability?.phaseEvents)) !== JSON.stringify(canonicalJson(expected))) {
    fail("active capability must bind the exact optional phase-stream contract, finite limits and terminal/EOF lifecycle.");
  }
}

function verifyArtifactSet(register) {
  const artifacts = register.artifactSet;
  const capability = artifacts.activeCapability;
  verifyServicePhaseTransport(capability);
  const manifest = REMOTE_CAPABILITIES.textToLattice;
  const expectedCapabilityStatus = {
    held: "held-pending-production-evidence",
    "qualification-pending": "deployed-for-qualification",
    qualified: "qualified",
  }[register.overallStatus];
  if (capability.status !== expectedCapabilityStatus
    || capability.route !== LATTICE_API_PATH
    || capability.route !== manifest.route
    || capability.method !== manifest.method
    || capability.schemaVersion !== LATTICE_API_SCHEMA_VERSION
    || JSON.stringify(capability.requestFields) !== JSON.stringify(LATTICE_REQUEST_FIELDS)
    || JSON.stringify(capability.requestFields) !== JSON.stringify(manifest.transmittedFields)
    || JSON.stringify(capability.requestedModes) !== JSON.stringify(LATTICE_REQUEST_MODES)
    || capability.trigger !== manifest.trigger
    || JSON.stringify(capability.secretBindingNames) !== JSON.stringify([
      "HF_TOKEN",
      LATTICE_API_VISITOR_COOKIE_SECRET_BINDING,
    ])
    || capability.visitorSessionSetup?.route !== LATTICE_API_PATH
    || capability.visitorSessionSetup?.method !== "POST"
    || capability.visitorSessionSetup?.accept !== LATTICE_VISITOR_SESSION_ACCEPT
    || capability.visitorSessionSetup?.bodyless !== true
    || capability.visitorSessionSetup?.contentTypeHeader !== false
    || capability.visitorSessionSetup?.credentialsMode !== "same-origin"
    || capability.visitorSessionSetup?.sharedBrowserWebLock !== true
    || capability.visitorSessionSetup?.acceptedStatus !== 204
    || capability.visitorSessionSetup?.transportOrNon204FailureStopsContentRequest !== true
    || capability.visitorSessionSetup?.establishesOrPreservesSignedCookie !== true
    || capability.visitorSessionSetup?.consumesTransformationQuota !== false
    || capability.visitorSessionSetup?.contactsProvider !== false
    || capability.contentRequest?.route !== LATTICE_API_PATH
    || capability.contentRequest?.method !== "POST"
    || capability.contentRequest?.accept !== "application/json"
    || capability.contentRequest?.contentTypeHeader !== "application/json"
    || capability.contentRequest?.credentialsMode !== "same-origin"
    || capability.contentRequest?.contentBearingRequestsPerAttempt !== 1
    || capability.contentRequest?.httpOnlyCookieStorageObservableByClient !== false
    || capability.contentRequest?.attemptedAfterAcceptedSetupWhenCookieBlockedOrDropped !== true
    || capability.contentRequest?.requiresValidSignedVisitorCookie !== true
    || capability.contentRequest?.missingCookieStatus !== 428
    || capability.contentRequest?.missingCookieCode !== "visitor_session_required"
    || capability.contentRequest?.missingCookieBeforeAdmission !== true
    || capability.contentRequest?.missingCookieBeforeProvider !== true
    || capability.contentRequest?.invalidOrUndeclaredCookieStatus !== 403
    || capability.contentRequest?.invalidOrUndeclaredCookieCode !== "invalid_request"
    || capability.contentRequest?.invalidOrUndeclaredCookieBeforeAdmission !== true
    || capability.contentRequest?.invalidOrUndeclaredCookieBeforeProvider !== true
    || capability.contentRequest?.sameBrowserWebLockAsSetup !== true
    || capability.browserQuotaCookie?.name !== LATTICE_API_VISITOR_COOKIE_NAME
    || capability.browserQuotaCookie?.path !== LATTICE_API_VISITOR_COOKIE_PATH
    || capability.browserQuotaCookie?.secure !== true
    || capability.browserQuotaCookie?.httpOnly !== true
    || capability.browserQuotaCookie?.sameSite !== "Strict"
    || capability.browserQuotaCookie?.domain !== null
    || capability.browserQuotaCookie?.expiresAtNextUtcDay !== true
    || capability.browserQuotaCookie?.containsUserContent !== false
    || capability.browserQuotaCookie?.containsAccountIdentity !== false
    || capability.browserQuotaCookie?.containsBrowserFingerprint !== false
    || capability.browserQuotaCookie?.containsProviderCredential !== false
    || capability.admission?.globalPerUtcDay !== LATTICE_TRANSFORMATIONS_PER_UTC_DAY
    || capability.admission?.perOrdinaryPersistentBrowserCookieJarPerUtcDay
      !== LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY
    || capability.admission?.perBrowserLimitClaimScope
      !== "cooperating canonical client with an ordinary persistent browser cookie jar"
    || capability.admission?.intentionalCookieClearingOrUncooperativeCallerCovered !== false
    || capability.admission?.globalLimitExactAndAuthoritative !== true
    || capability.admission?.atomicClaimsPerRequest !== 1
    || capability.admission?.countsAdmittedFailures !== true
    || capability.admission?.refundsAdmittedRequests !== false
    || capability.admission?.rechecksSharedQuotaWithinPipeline !== false
    || capability.admission?.usesIpAddress !== false
    || capability.admission?.usesBrowserFingerprint !== false
    || capability.admission?.storesSubmittedContentOrResult !== false
    || capability.admission?.maximumProviderCallsPerAdmittedRequest !== LATTICE_LONG_JOB_POLICY.providerCallLimit
    || capability.admission?.maximumProviderCallsFromAdmittedRequestsPerUtcDay
      !== LATTICE_TRANSFORMATIONS_PER_UTC_DAY * LATTICE_LONG_JOB_POLICY.providerCallLimit
    || capability.provider.endpoint !== HUGGING_FACE_CHAT_COMPLETIONS_URL
    || capability.provider.verificationEndpoint !== HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL
    || capability.provider.verificationRequestModel !== LATTICE_VERIFICATION_REQUEST_MODEL
    || capability.provider.certificationEndpoint !== HUGGING_FACE_CHAT_COMPLETIONS_URL
    || capability.provider.certificationRequestModel !== LATTICE_REMOTE_MODELS.verifier
    || capability.provider.verificationResponseFormat !== "json_schema"
    || capability.provider.verificationSchemaStrict !== true
    || capability.provider.certificationResponseFormat !== "json_schema"
    || capability.provider.certificationSchemaStrict !== true
    || capability.provider.generatorModel !== LATTICE_REMOTE_MODELS.generator
    || capability.provider.verifierModel !== LATTICE_REMOTE_MODELS.verifier
    || JSON.stringify(capability.provider.stageCallTimeoutsMs)
      !== JSON.stringify(LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS)
    || capability.provider.maximumCallTimeoutMs !== LATTICE_PROVIDER_MAX_CALL_TIMEOUT_MS
    || capability.provider.callLimit !== LATTICE_LONG_JOB_POLICY.providerCallLimit
    || capability.provider.defaultCallLimit !== LATTICE_PROVIDER_CALL_LIMIT
    || capability.provider.longJobPolicy?.minimumWords !== LATTICE_LONG_JOB_POLICY.minimumWords
    || capability.provider.longJobPolicy?.minimumBatches !== LATTICE_LONG_JOB_POLICY.minimumBatches
    || capability.provider.longJobPolicy?.providerCallLimit !== LATTICE_LONG_JOB_POLICY.providerCallLimit
    || capability.browserQuotaCookie?.discardedEdgeCookie !== "cf_clearance"
    || JSON.stringify(capability.provider.stageMaximumOutputTokens)
      !== JSON.stringify(LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS)
    || capability.provider.maximumRequestedOutputTokensPerCall
      !== LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL
    || capability.provider.maximumRequestedOutputTokensPerAdmittedRequest
      !== LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST
    || capability.provider.maximumRequestedOutputTokensFromAdmittedRequestsPerUtcDay
      !== LATTICE_TRANSFORMATIONS_PER_UTC_DAY
        * LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST
    || capability.provider.maximumRequestedOutputTokensFromOneCooperatingBrowserCookieJarPerUtcDay
      !== LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY
        * LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST
    || capability.provider.responseByteLimit !== LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT
    || capability.provider.contentCharacterLimit !== LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT
    || capability.provider.revisionStatus !== "provider-managed-not-byte-pinned"
    || capability.provider.historicalByteEquivalenceEstablished !== false
    || capability.automaticRetry !== false
    || capability.automaticRetry !== manifest.automaticRetry
    || capability.alternateProviderFallback !== false
    || capability.alternateProviderFallback !== manifest.alternateProviderFallback
    || capability.responseCachePolicy !== "no-store"
    || !/no application storage/iu.test(capability.applicationRetention)
    || !/external-provider/iu.test(capability.providerRetentionBoundary)) {
    fail("active remote capability drifted from the browser manifest, protocol, or fixed provider adapter.");
  }
  const historical = artifacts.historicalBrowserLocalArtifacts;
  const historicalRecordFields = [
    "runtime",
    "tokenizerRuntime",
    "structuredOutputRuntime",
    "models",
    "tokenizers",
    "wasm",
  ];
  const historicalClaimPattern = register.overallStatus === "held"
    ? /not loaded by the held public artifact/iu
    : /not loaded by the (?:qualification-pending|qualified|active remote) public artifact/iu;
  if (historical?.status !== "historical-inactive"
    || JSON.stringify(historical.recordFields) !== JSON.stringify(historicalRecordFields)
    || !historicalClaimPattern.test(historical.claimBoundary)
    || !sha256Pattern.test(historical.verbatimSha256 ?? "")) {
    fail("browser-local artifact records must be explicitly historical inactive.");
  }
  const historicalDigest = digest(Buffer.from(JSON.stringify(Object.fromEntries(
    historicalRecordFields.map((field) => [field, artifacts[field]]),
  ))));
  if (historicalDigest !== historical.verbatimSha256) {
    fail("historical browser-local artifact evidence is not verbatim.");
  }
  for (const [record, contract, label] of [
    [artifacts.runtime, LATTICE_RUNTIME, "WebLLM"],
    [artifacts.tokenizerRuntime, LATTICE_TOKENIZER_RUNTIME, "tokenizer runtime"],
    [artifacts.structuredOutputRuntime, LATTICE_STRUCTURED_OUTPUT_RUNTIME, "structured-output runtime"],
  ]) {
    if (record.name !== contract.name) fail(`${label} name drifted from the release register.`);
    if (record.version !== contract.version) fail(`${label} version drifted from the release register.`);
    if (record.url !== contract.repository) fail(`${label} repository URL drifted from the release register.`);
  }

  for (const role of ["generator", "verifier"]) {
    if (artifacts.models[role].id !== LATTICE_MODEL_ROLES[role].id) fail(`${role} model identifier drifted from the release register.`);
    if (artifacts.models[role].revision !== LATTICE_MODEL_ROLES[role].revision) fail(`${role} model revision drifted from the release register.`);
    if (artifacts.models[role].artifactUrl !== LATTICE_MODEL_ROLES[role].revisionUrl) fail(`${role} model artifact URL drifted from the release register.`);
    if (artifacts.models[role].baseModelUrl !== LATTICE_MODEL_ROLES[role].baseModelRepository) fail(`${role} base-model URL drifted from the release register.`);
    if (artifacts.tokenizers[role].path !== LATTICE_TOKENIZER_FILENAME) fail(`${role} tokenizer path drifted from the release register.`);
    if (artifacts.tokenizers[role].sha256 !== LATTICE_TOKENIZER_SHA256[role]) fail(`${role} tokenizer digest drifted from the release register.`);
    if (artifacts.tokenizers[role].sri !== LATTICE_TOKENIZER_SRI[role]
      || artifacts.tokenizers[role].sri !== `sha256-${Buffer.from(artifacts.tokenizers[role].sha256, "hex").toString("base64")}`) {
      fail(`${role} tokenizer SRI drifted from the model contract.`);
    }
    const wasm = artifacts.wasm.files[role];
    if (!Number.isSafeInteger(wasm.bytes) || wasm.bytes <= 0) fail(`${role} WASM byte count is invalid.`);
    if (!sha256Pattern.test(wasm.sha256)) fail(`${role} WASM digest is invalid.`);
    if (wasm.sha256 !== LATTICE_WASM_SHA256[role]) fail(`${role} WASM digest drifted from the model contract.`);
    if (wasm.sri !== `sha256-${Buffer.from(wasm.sha256, "hex").toString("base64")}`) fail(`${role} WASM SRI does not encode its SHA-256 digest.`);
    if (!gitRevisionPattern.test(wasm.gitBlob)) fail(`${role} WASM git blob is invalid.`);
    if (!LATTICE_MODEL_ROLES[role].modelLib.endsWith(`/${wasm.name}`)) fail(`${role} WASM filename drifted from the model contract.`);
  }
  for (const [key, role] of [["compatibilityGenerator", "generator"], ["compatibilityVerifier", "verifier"]]) {
    const wasm = artifacts.wasm.files[key];
    const contract = LATTICE_COMPATIBILITY_WASM[role];
    if (!Number.isSafeInteger(wasm.bytes) || wasm.bytes !== contract.bytes) fail(`${key} WASM byte count drifted from the model contract.`);
    if (wasm.name !== contract.name || !contract.modelLib.endsWith(`/${wasm.name}`)) fail(`${key} WASM filename drifted from the model contract.`);
    if (wasm.sha256 !== contract.sha256) fail(`${key} WASM digest drifted from the model contract.`);
    if (wasm.sri !== contract.sri || wasm.sri !== `sha256-${Buffer.from(wasm.sha256, "hex").toString("base64")}`) fail(`${key} WASM SRI drifted from the model contract.`);
    if (wasm.gitBlob !== contract.gitBlob || !gitRevisionPattern.test(wasm.gitBlob)) fail(`${key} WASM git blob drifted from the model contract.`);
  }
  if (artifacts.wasm.repository !== LATTICE_WASM_REPOSITORY) fail("WASM repository URL drifted from the release register.");
  if (artifacts.wasm.repositoryRevision !== LATTICE_WASM_REVISION) fail("WASM repository revision drifted from the release register.");
  if (artifacts.wasm.directory !== LATTICE_WASM_BUILD_LINEAGE.releaseDirectory) fail("WASM release directory drifted from the release register.");
  for (const field of ["initialArtifactCommit", "finalArtifactCommit", "introducingMergeCommit", "recordedTvmSourceRevision", "earlyTimePlausibleTvmPrHeadRevision", "mlcLlmSourceRevision", "tokenizersCppRevision"]) {
    if (!gitRevisionPattern.test(artifacts.wasm.lineage[field])) fail(`WASM lineage ${field} is invalid.`);
  }
  if (artifacts.wasm.lineage.initialArtifactCommit !== LATTICE_WASM_BUILD_LINEAGE.initialArtifactCommit
    || artifacts.wasm.lineage.finalArtifactCommit !== LATTICE_WASM_BUILD_LINEAGE.finalArtifactCommit
    || artifacts.wasm.lineage.introducingMergeCommit !== LATTICE_WASM_BUILD_LINEAGE.pullRequestMergeCommit
    || artifacts.wasm.lineage.recordedTvmSourceRevision !== LATTICE_WASM_BUILD_LINEAGE.tvmCommit
    || artifacts.wasm.lineage.earlyTimePlausibleTvmPrHeadRevision !== LATTICE_WASM_BUILD_LINEAGE.earlyTimePlausibleTvmPrHeadRevision
    || artifacts.wasm.lineage.mlcLlmSourceRevision !== LATTICE_WASM_BUILD_LINEAGE.mlcLlmCommit
    || artifacts.wasm.lineage.pullRequest !== LATTICE_WASM_BUILD_LINEAGE.pullRequestUrl) {
    fail("WASM source lineage drifted from the model contract.");
  }
  if (artifacts.wasm.lineage.status !== "partial-source-lineage-recorded") fail("WASM lineage must not be overstated beyond its partial recorded source claim.");
  if (artifacts.wasm.lineage.pinnedRevisionContainsBuildScript !== false) fail("the pinned binary revision must not be represented as containing the deleted build helper.");
  if (artifacts.wasm.lineage.historicalQwenPresetResolvableAtRecordedMlcRevision !== false
    || artifacts.wasm.lineage.tokenizersCppHasCargoLock !== false) {
    fail("historical WASM recipe gaps must remain explicit until separately requalified.");
  }
  if (artifacts.wasm.abiInspection.importCountPerFile !== 13 || artifacts.wasm.abiInspection.exportCountPerFile !== 93
    || artifacts.wasm.abiInspection.allocEmbeddingTensorBytes.generator !== 5242880
    || artifacts.wasm.abiInspection.allocEmbeddingTensorBytes.verifier !== 6291456
    || artifacts.wasm.abiInspection.customSections.length !== 0) fail("WASM ABI inspection record is incomplete or drifted.");
  if (!artifactQualificationStatuses.has(artifacts.wasm.reproducibility.status)) fail("WASM reproducibility has an unsupported qualification status.");
  if (!artifactQualificationStatuses.has(artifacts.models.verifier.artifactProvenanceStatus)) fail("Llama MLC artifact provenance has an unsupported qualification status.");
  if (!artifactQualificationStatuses.has(artifacts.llamaBehaviorEvaluation.exactModelExecutionStatus)) fail("Llama exact-model execution has an unsupported qualification status.");
  if (artifacts.wasm.reproducibility.established !== false) fail("WASM reproducibility must remain explicitly unestablished.");
  if (artifacts.models.verifier.artifactProvenanceEstablished !== false) fail("Llama MLC-artifact provenance must remain explicitly unestablished.");
  if (register.gates.find(({ id }) => id === "GATE-04B")?.status !== "historical-inactive"
    || register.gates.find(({ id }) => id === "GATE-04C")?.status !== "historical-inactive"
    || artifacts.llamaBehaviorEvaluation.exactModelExecutionStatus !== register.gates.find(({ id }) => id === "GATE-04A")?.status) {
    fail("active Llama behavior status and historical browser-local artifact gate classifications drifted.");
  }
  const activeLlamaTerms = artifacts.llamaTerms.active;
  if (activeLlamaTerms.version !== activeLlamaTermsProvenance.version
    || activeLlamaTerms.model !== activeLlamaTermsProvenance.model
    || activeLlamaTerms.model !== artifacts.activeCapability.provider.verifierModel
    || activeLlamaTerms.modelRepository !== activeLlamaTermsProvenance.modelRepository
    || activeLlamaTerms.modelRepositoryRevision !== activeLlamaTermsProvenance.modelRepositoryRevision
    || activeLlamaTerms.modelRepositoryRevisionUrl !== activeLlamaTermsProvenance.modelRepositoryRevisionUrl
    || activeLlamaTerms.officialSourceCommit !== activeLlamaTermsProvenance.officialSourceCommit
    || activeLlamaTerms.termsMatchStatus !== "byte-identical-to-reviewed-model-repository-files"
    || activeLlamaTerms.reviewedAt !== activeLlamaTermsProvenance.reviewedAt
    || ["license", "acceptableUsePolicy"].some((key) => Object.entries(activeLlamaTermsProvenance[key])
      .some(([field, value]) => activeLlamaTerms[key]?.[field] !== value))) {
    fail("active Llama 3.3 terms provenance drifted from the exact reviewed model repository snapshot.");
  }
  const historicalLlamaTerms = artifacts.llamaTerms.historicalBrowserLocal;
  if (historicalLlamaTerms.version !== LLAMA_3_2_TERMS_PROVENANCE.version
    || historicalLlamaTerms.officialSourceCommit !== LLAMA_3_2_TERMS_PROVENANCE.upstreamCommit
    || historicalLlamaTerms.license.sha256 !== LLAMA_3_2_TERMS_PROVENANCE.sha256.license
    || historicalLlamaTerms.acceptableUsePolicy.sha256 !== LLAMA_3_2_TERMS_PROVENANCE.sha256.acceptableUsePolicy
    || historicalLlamaTerms.license.canonicalUrl !== LLAMA_3_2_TERMS_PROVENANCE.licenseUrl
    || historicalLlamaTerms.acceptableUsePolicy.canonicalUrl !== LLAMA_3_2_TERMS_PROVENANCE.acceptableUseUrl
    || !/historical inactive Llama 3\.2 browser-local MLC artifact/iu.test(historicalLlamaTerms.claimBoundary ?? "")) {
    fail("historical browser-local Llama 3.2 terms provenance drifted from the model contract.");
  }
}

export function verifyHistoricalOvhProviderEvidence(register) {
  const prior = register.priorOVHReviewRolesBeforeDeepInfraMigration;
  if (prior?.status !== "historical-inactive"
    || digest(Buffer.from(JSON.stringify(canonicalJson(prior)))) !== "35935736665fd558ba0432e67b264ccf6632ed2dc28b243ad9e610bbab4bd812") {
    fail("historical OVH provider evidence must remain the exact pre-migration record.");
  }
}

export function verifyHistoricalDeepInfraProviderEvidence(register) {
  const prior = register.priorDeepInfraReviewRolesBeforeCoreWeaveMigration;
  if (prior?.status !== "historical-inactive"
    || digest(Buffer.from(JSON.stringify(canonicalJson(prior)))) !== "e2b8625867be4d9fea5a4a8d5800d1e71902252147c6f927b69c0c5632386809") {
    fail("historical DeepInfra provider evidence must remain the authenticated pre-CoreWeave record.");
  }
  for (const row of prior.requirements) {
    const gate = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id);
    const marker = "Previous DeepInfra requirement follows verbatim as dated history. ";
    const offset = gate?.requirement?.indexOf(marker) ?? -1;
    if (offset < 0 || digest(Buffer.from(gate.requirement.slice(offset + marker.length))) !== row.sha256) {
      fail("historical DeepInfra requirement suffix must remain verbatim.");
    }
  }
  for (const row of prior.activeGateEvidence) {
    const gate = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id);
    const marker = "Previous DeepInfra active evidence follows verbatim as dated history. ";
    const offset = gate?.activeCurrentEvidence?.indexOf(marker) ?? -1;
    if (offset < 0
      || digest(Buffer.from(gate.activeCurrentEvidence.slice(offset + marker.length))) !== row.currentSha256
      || digest(Buffer.from(JSON.stringify(canonicalJson(gate.activeEvidence.slice(0, row.entriesCount))))) !== row.entriesSha256) {
      fail("historical DeepInfra active evidence must remain verbatim.");
    }
  }
}

export function verifyHistoricalCoreWeaveEnvelopeEvidence(register) {
  const prior = register.priorCoreWeaveStrictEnvelopeBeforeRun473Correction;
  const failure = register.run473CoreWeaveStoppedReviewEnvelopeFailure;
  if (prior?.status !== "historical-inactive"
    || digest(Buffer.from(JSON.stringify(canonicalJson(prior)))) !== "9f7ead98e67d6195f1673b1abaa447fccfaf2f368a9f0f97f32b777074a48905"
    || digest(Buffer.from(JSON.stringify(canonicalJson(failure)))) !== "2a88645fa32c6b0318de54cefde572bd0c12622a1533bc08d491b76f12488a49") {
    fail("historical CoreWeave strict policy and failed original must remain authenticated.");
  }
  for (const row of prior.requirements) {
    const gate = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id);
    const marker = "Previous strict CoreWeave requirement follows verbatim as dated history. ";
    const offset = gate?.requirement?.indexOf(marker) ?? -1;
    if (offset < 0 || digest(Buffer.from(gate.requirement.slice(offset + marker.length))) !== row.sha256) {
      fail("historical CoreWeave strict requirement suffix must remain verbatim.");
    }
  }
  for (const row of prior.activeGateEvidence) {
    const gate = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id);
    const marker = "Previous strict CoreWeave active evidence follows verbatim as dated history. ";
    const offset = gate?.activeCurrentEvidence?.indexOf(marker) ?? -1;
    if (offset < 0
      || digest(Buffer.from(gate.activeCurrentEvidence.slice(offset + marker.length))) !== row.currentSha256
      || digest(Buffer.from(JSON.stringify(canonicalJson(gate.activeEvidence.slice(0, row.entriesCount))))) !== row.entriesSha256) {
      fail("historical CoreWeave active evidence must remain verbatim.");
    }
  }
}

export function verifyCoreWeaveReviewSelection(register) {
  verifyHistoricalCoreWeaveEnvelopeEvidence(register);
  const selection = register.coreWeaveReviewRoleSelection;
  const provider = register.artifactSet?.activeCapability?.provider;
  if (selection?.status !== "owner-selected-source-change"
    || selection.reviewModel !== "meta-llama/Llama-3.3-70B-Instruct:coreweave"
    || selection.generatorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra"
    || selection.reviewModel !== provider?.verificationRequestModel
    || selection.reviewModel !== provider?.certificationRequestModel
    || selection.advertisedReviewContextTokens !== 128_000
    || selection.advertisedReviewQuantization !== "fp16"
    || selection.datedReviewPriceUsdPerMillion?.input !== 0.71
    || selection.datedReviewPriceUsdPerMillion?.output !== 0.71
    || selection.currentReviewEnvelope !== "strict-stopped-single-assistant-string-content-with-observed-joint-null-pair"
    || selection.currentReviewAllowsAuxiliaryNullMetadata !== true
    || selection.currentReviewNullableMetadataMode !== "joint-literal-null-only"
    || JSON.stringify(selection.currentReviewNullableMetadataFields) !== '["reasoning","refusal"]'
    || selection.observedFailureRun !== 473) {
    fail("current CoreWeave review selection must retain the exact observed joint-null profile and dated catalog scope.");
  }
}

export function verifyParasailGenerationSelection(register) {
  // The recorded Parasail selection is retained as provider history.
  const selected = register.parasailGenerationBackupSelection;
  const provider = register.artifactSet?.activeCapability?.provider;
  if (selected?.status !== "owner-selected-source-change"
    || selected.standardGeneratorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra"
    || selected.selectedGeneratorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:parasail"
    || selected.reviewModel !== "meta-llama/Llama-3.3-70B-Instruct:coreweave"
    || selected.reviewModel !== provider?.verificationRequestModel
    || selected.reviewModel !== provider?.certificationRequestModel
    || selected.selection !== "manual-source-selection"
    || selected.automaticRetry !== false || selected.requestLevelFallback !== false
    || selected.requestLevelSecondRoute !== false
    || selected.qualification !== "actual-G06-service-check-and-paired-native-traces-before-interactive-release"
    || selected.backendEvidenceScope !== "dated-run-501-standard-route"
    || selected.firefoxEvidenceScope !== "dated-run-479-input-behavior"
    || register.artifactSet.activeCapability.automaticRetry !== false
    || register.artifactSet.activeCapability.alternateProviderFallback !== false) {
    fail("manual Parasail backup must retain the identical Qwen model, standard DeepInfra selection, CoreWeave review, dated evidence and no request-level fallback.");
  }
  const prior = register.priorStandardGenerationBeforeParasailBackup;
  if (digest(Buffer.from(JSON.stringify(canonicalJson(prior)))) !== "ab0d9dbad0638dbb20d44e6c37c300a7bbee3f981b5deac7f84abc9a9912eff4"
    || digest(Buffer.from(JSON.stringify(canonicalJson(register.coreWeaveReviewRoleSelection)))) !== "e684ecbdc3173ef757c167f2143e6fdfdd3ca63e9637b2354a3c6203c03e3c31") {
    fail("historical standard-generation and CoreWeave selection must remain verbatim.");
  }
  for (const [rows, field, marker] of [
    [prior.requirements, "requirement", "Previous standard-generation requirement follows verbatim as dated history. "],
    [prior.activeEvidence, "activeCurrentEvidence", "Previous standard-generation evidence follows verbatim as dated history. "],
  ]) {
    for (const row of rows) {
      const text = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id)?.[field];
      const offset = text?.indexOf(marker) ?? -1;
      if (offset < 0 || digest(Buffer.from(text.slice(offset + marker.length))) !== row.sha256) {
        fail("standard-generation gate history must remain verbatim.");
      }
    }
  }
}

export function verifyVeniceGenerationSelection(register) {
  const selected = register.veniceGenerationThirdBackupSelection;
  const provider = register.artifactSet?.activeCapability?.provider;
  if (selected?.status !== "owner-selected-source-change"
    || selected.standardGeneratorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra"
    || selected.previousBackupGeneratorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:parasail"
    || selected.ownerChoice?.path !== "work/proposals/nov22-g06-after640/owner-decision.json"
    || selected.ownerChoice?.bytes !== 1984
    || selected.ownerChoice?.sha256 !== "5275171ed0fecb9b88902ea6beda8c8acaa36bb2e17522f4413368f885ac4322"
    || selected.selectedGeneratorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:venice"
    || selected.reviewModel !== "meta-llama/Llama-3.3-70B-Instruct:coreweave"
    || selected.reviewModel !== provider?.verificationRequestModel
    || selected.reviewModel !== provider?.certificationRequestModel
    || selected.ownerDesignation !== "third backup"
    || selected.selection !== "manual-source-selection"
    || selected.automaticRetry !== false || selected.requestLevelFallback !== false
    || selected.requestLevelSecondRoute !== false
    || selected.qualification !== "actual-G06-service-check-and-paired-native-traces-before-interactive-release"
    || selected.backendEvidenceScope !== "dated-run-501-standard-route"
    || selected.firefoxEvidenceScope !== "dated-run-479-input-behavior"
    || selected.privacyTier !== "unverified-for-hugging-face-route"
    || selected.computePartner !== "unverified-for-hugging-face-route"
    || selected.possibleComputePartnerRecipient !== true
    || register.artifactSet.activeCapability.automaticRetry !== false
    || register.artifactSet.activeCapability.alternateProviderFallback !== false) {
    fail("manual Venice third backup must bind the identical Qwen model, prior DeepInfra and Parasail selections, CoreWeave review, dated evidence, unverified route privacy and no request-level fallback.");
  }
  const prior = register.priorParasailGenerationBeforeVeniceBackup;
  if (digest(Buffer.from(JSON.stringify(canonicalJson(prior)))) !== "b9173dd4a2ca3e253d2d4b2c8a9c85004dfa247d7556ad617d76e5252aed36f8"
    || digest(Buffer.from(JSON.stringify(canonicalJson(register.parasailGenerationBackupSelection)))) !== "abad9a5cb3269dbbf6bab0f0e53354481aa56f4ba023010b1ec0ae96832f34cc") {
    fail("historical Parasail selection and its pre-Venice evidence must remain verbatim.");
  }
  for (const [rows, field, marker] of [
    [prior.requirements, "requirement", "Previous Parasail requirement follows verbatim as dated history. "],
    [prior.activeEvidence, "activeCurrentEvidence", "Previous Parasail evidence follows verbatim as dated history. "],
  ]) {
    for (const row of rows) {
      const text = register.evidenceAppendix.gateHistory953.find(({ id }) => id === row.id)?.[field];
      const offset = text?.indexOf(marker) ?? -1;
      if (offset < 0 || digest(Buffer.from(text.slice(offset + marker.length))) !== row.sha256) {
        fail("Parasail gate history must remain verbatim.");
      }
    }
  }
}

export function verifyStandardGenerationResumption(register) {
  const selection = register.standardGenerationResumption;
  const provider = register.artifactSet?.activeCapability?.provider;
  const backup = register.veniceGenerationThirdBackupSelection;
  if (selection?.generatorModel !== "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra"
    || selection.generatorModel !== provider?.earlierDisclosureGenerator
    || register.manualGenerationReselection?.selectedGenerator !== register.parasailGenerationBackupSelection?.selectedGeneratorModel
    || register.manualGenerationReselection?.selectedGenerator !== provider?.generatorModel
    || register.standardGeneratorAfterBackup?.selectedGenerator !== selection.generatorModel
    || register.standardGeneratorAfterBackup.previousGenerator !== provider.generatorModel
    || provider.generatorModel !== LATTICE_REMOTE_MODELS.generator
    || register.manualGenerationReselection.standardGenerator !== selection.generatorModel
    || register.manualGenerationReselection.reviewModel !== selection.reviewModel
    || register.manualGenerationReselection.requestLevelFallback !== false
    || selection.generatorModel !== backup?.standardGeneratorModel
    || selection.previousGeneratorModel !== backup.selectedGeneratorModel
    || selection.reviewModel !== "meta-llama/Llama-3.3-70B-Instruct:coreweave"
    || selection.reviewModel !== provider.verificationRequestModel
    || selection.reviewModel !== provider.certificationRequestModel
    || selection.selection !== "manual-source-selection"
    || register.artifactSet.activeCapability.automaticRetry !== false
    || register.artifactSet.activeCapability.alternateProviderFallback !== false) {
    fail("the historical standard DeepInfra generation selection must match the recorded model, the two CoreWeave review roles and the recorded manual selection.");
  }
}

async function verifySourceBoundary(register) {
  verifyStandardGenerationResumption(register);
  verifyVeniceGenerationSelection(register);
  verifyParasailGenerationSelection(register);
  verifyHistoricalOvhProviderEvidence(register);
  verifyHistoricalDeepInfraProviderEvidence(register);
  // Protect the complete pre-alignment records as well as each historical provider suffix.
  if (digest(Buffer.from(JSON.stringify(canonicalJson(register.evidenceAppendix.gateHistory953)))) !== "cf0376e029ea2455e9b06854494e0bac48f79c27407dcb1bdf2affd4c4cf4e95") {
    fail("archived gate records must match the complete release 953 history.");
  }
  verifyCoreWeaveReviewSelection(register);
  if (register.format !== "TEXT_TO_LATTICE_RELEASE_REGISTER" || register.schemaVersion !== 1) fail("release-register format is unsupported.");
  const releaseState = verifyReleaseStatusState(register);
  const revisionDate = new Date(`${register.revision}T00:00:00Z`);
  if (!dateRevisionPattern.test(register.revision)
    || Number.isNaN(revisionDate.valueOf())
    || revisionDate.toISOString().slice(0, 10) !== register.revision) {
    fail("release-register revision must be a valid YYYY-MM-DD date.");
  }
  if (register.authority?.canonicalSource !== canonicalRegisterSource) fail("release-register canonical source declaration drifted.");
  if (register.authority?.qualificationDossier !== canonicalQualificationSource) fail("release qualification dossier declaration drifted.");
  if (!gitRevisionPattern.test(register.implementationBaselineRevision)) fail("implementationBaselineRevision must identify the reviewed baseline commit.");
  const qualificationScope = register.qualificationScope ?? "";
  if (!/last pulled hah\.dev deployment and ancestry baseline/iu.test(qualificationScope)
    || !/historical and inactive/iu.test(qualificationScope)) {
    fail("qualificationScope must retain the deployed ancestry baseline and historical-inactive boundary.");
  }
  if (releaseState.held
    && (!/held remote-capability candidate/iu.test(qualificationScope)
      || !/without claiming.*deployed or observed in production/iu.test(qualificationScope))) {
    fail("held qualificationScope must distinguish the undeployed remote candidate from the last deployed browser-local baseline.");
  }
  if (releaseState.qualificationPending
    && (!/qualification-pending/iu.test(qualificationScope)
      || !/(?:not (?:yet )?qualified|non-qualified)/iu.test(qualificationScope)
      || !/canonical-browser qualification/iu.test(qualificationScope)
      || !/(?:immediate(?:ly)?[\s\S]{0,180}(?:held|documentation-only)[\s\S]{0,100}rollback|rollback[\s\S]{0,180}immediate(?:ly)?[\s\S]{0,100}(?:held|documentation-only))/iu.test(qualificationScope))) {
    fail("qualification-pending qualificationScope must say the deployment is not qualified, bind canonical-browser qualification, and require immediate held rollback.");
  }
  if (releaseState.qualified
    && (!/qualified remote capability/iu.test(qualificationScope)
      || !/canonical-browser/iu.test(qualificationScope)
      || !/current production evidence/iu.test(qualificationScope))) {
    fail("qualified qualificationScope must bind the qualified remote capability to current canonical-browser production evidence.");
  }
  if (!Array.isArray(register.statusVocabulary) || register.statusVocabulary.length !== gateStatuses.size
    || [...gateStatuses].some((status) => !register.statusVocabulary.includes(status))) {
    fail("statusVocabulary does not match the enforced gate vocabulary.");
  }
  requireString(register.authority?.decisionRule, "release decision rule");
  requireString(register.authority?.marginalValueRule, "marginal-value rule");
  await verifyBrowserEvidenceAuthority(register, releaseState);
  const qualifiedSourceSetDigest = await verifyQualifiedSourceSet(register);
  const expectedOwnerStatus = register.overallStatus === "held" ? "hold-directed" : "release-directed";
  if (register.ownerDisposition?.status !== expectedOwnerStatus) fail("owner disposition must match the current release direction.");
  requireString(register.ownerDisposition.owner, "owner disposition owner");
  requireString(register.ownerDisposition.record, "owner disposition record");
  requireString(register.ownerDisposition.note, "owner disposition note");
  if (!dateRevisionPattern.test(register.ownerDisposition.decidedOn ?? "")) fail("owner disposition decidedOn must be a YYYY-MM-DD date.");
  if (register.ownerDisposition.qualifiedSourceSetSha256 !== qualifiedSourceSetDigest) {
    fail("owner direction must bind the qualified source-set digest.");
  }
  exactIds(register.gates, expectedGateIds, "release gates");
  for (const gate of register.gates) {
    if (!gateStatuses.has(gate.status)) fail(`${gate.id} has an unsupported status.`);
    if (gate.status === "satisfied-in-production" && !productionSatisfiedGateIds.has(gate.id)) {
      fail(`${gate.id} cannot use satisfied-in-production status.`);
    }
    if (gate.id === "GATE-02" && !["open-release-blocker", "satisfied-in-production"].includes(gate.status)) {
      fail("GATE-02 must remain an open release blocker until it is satisfied in production.");
    }
    if (gate.id === "GATE-03" && !["open-release-blocker", "satisfied-in-production"].includes(gate.status)) {
      fail("GATE-03 must remain an open release blocker until remote capacity is satisfied in production.");
    }
    if (gate.id === "GATE-06" && !["open-release-blocker", "post-deployment-verification", "satisfied-in-production"].includes(gate.status)) {
      fail("GATE-06 must remain open, enter post-deployment verification, or be satisfied by the canonical remote lifecycle.");
    }
    if (!marginalValues.has(gate.marginalValue)) fail(`${gate.id} has an unsupported marginal-value classification.`);
    for (const field of ["label", "requirement", "currentEvidence", "evidenceNeeded", "rationale", "followUp"]) {
      requireString(gate[field], `${gate.id} ${field}`);
    }
    requireStringArray(gate.evidence, `${gate.id} evidence`);
    requireStringArray(gate.safeguards, `${gate.id} safeguards`);
    if (gateRequiresRollbackCondition(gate)) requireString(gate.rollbackCondition, `${gate.id} rollbackCondition`);
    else if (gate.rollbackCondition !== null) fail(`${gate.id} rollbackCondition must be null outside rollback-bearing statuses.`);
    if (["accepted-residual-risk", "historical-inactive"].includes(gate.status)) requireString(gate.acceptanceBasis, `${gate.id} acceptanceBasis`);
    else if (gate.acceptanceBasis !== null) fail(`${gate.id} acceptanceBasis must be null outside accepted residual risk or historical evidence.`);
  }

  const productionBoundaryGate = register.gates.find(({ id }) => id === "GATE-02");
  const capacityGate = register.gates.find(({ id }) => id === "GATE-03");
  const productionLifecycleGate = register.gates.find(({ id }) => id === "GATE-06");
  verifyLifecycleGateContract(productionBoundaryGate, capacityGate, productionLifecycleGate, releaseState.releasePhase);

  if (!Array.isArray(register.marginalValueDecisions) || register.marginalValueDecisions.length === 0) {
    fail("marginal-value decisions must be a nonempty array.");
  }
  const findingNames = register.marginalValueDecisions.map(({ finding }) => finding);
  if (new Set(findingNames).size !== findingNames.length) fail("marginal-value decisions must name each finding once.");
  for (const [index, decision] of register.marginalValueDecisions.entries()) {
    for (const field of ["finding", "disposition", "rationale"]) {
      requireString(decision[field], `marginal-value decision ${index} ${field}`);
    }
    if (!marginalDecisionValues.has(decision.classification)) {
      fail(`marginal-value decision ${index} has an unsupported classification.`);
    }
  }
  const decisionScopes = register.marginalValueDecisionScopes;
  requireStringArray(decisionScopes?.active, "active marginal-value decision scope");
  requireStringArray(decisionScopes?.historicalInactive, "historical marginal-value decision scope");
  requireString(decisionScopes?.claimBoundary, "marginal-value decision claim boundary");
  const scopedFindings = [...decisionScopes.active, ...decisionScopes.historicalInactive];
  if (new Set(scopedFindings).size !== findingNames.length
    || scopedFindings.length !== findingNames.length
    || findingNames.some((finding) => !scopedFindings.includes(finding))) {
    fail("active and historical-inactive marginal-value scopes must partition every decision exactly once.");
  }
  const requireDecision = (finding, classification, disposition, requiredRationale) => {
    const decision = register.marginalValueDecisions.find((item) => item.finding === finding);
    if (!decisionScopes.active.includes(finding)
      || decision?.classification !== classification
      || decision?.disposition !== disposition
      || requiredRationale.some((pattern) => !pattern.test(decision.rationale))) {
      fail(`${finding} does not preserve the active remote release disposition.`);
    }
  };
  requireDecision(
    "Remote privacy boundary before activation",
    "high",
    "hold-until-production-evidence",
    [/new same-origin API/iu, /external provider/iu, /GATE-02, GATE-03, and GATE-06/iu, /false privacy qualification/iu],
  );
  requireDecision(
    "Provider-managed revision and historical byte equivalence",
    "moderate",
    "accepted-explicit-boundary",
    [/provider-managed runtime is not byte-pinned/iu, /not established as equivalent to historical MLC artifacts/iu],
  );
  requireDecision(
    "Automatic retry or alternate provider or model fallback",
    "negative",
    "do-not-implement",
    [/retransmit visitor text/iu, /silently expand recipients and model behavior/iu],
  );
  const timedRenewalDecision = register.marginalValueDecisions.find(({ finding }) => finding === "Deliberately timed real-browser renewal trace");
  if (timedRenewalDecision?.classification !== "moderate"
    || timedRenewalDecision?.disposition !== "observe-naturally-and-defer-as-release-gate"
    || !/source and adversarial tests/iu.test(timedRenewalDecision.rationale)
    || !/bodyless PATCH/iu.test(timedRenewalDecision.rationale)
    || !/bounded lease expiry/iu.test(timedRenewalDecision.rationale)
    || !/eventual cleanup/iu.test(timedRenewalDecision.rationale)
    || !/roll back on an observed defect/iu.test(timedRenewalDecision.rationale)
    || !/must not hold operational completion/iu.test(timedRenewalDecision.rationale)) {
    fail("the deliberately timed real-browser renewal trace must remain a moderate, naturally observed follow-up rather than a release gate, with bounded controls and rollback on an observed defect.");
  }
  const demonstrationProfileDecision = register.marginalValueDecisions.find(({ finding }) => finding === "Cloudflare official testing credentials for the demonstrable release");
  if (demonstrationProfileDecision?.classification !== "moderate"
    || demonstrationProfileDecision?.disposition !== "bounded-demonstration-only"
    || !/documented testing pair/iu.test(demonstrationProfileDecision.rationale)
    || !/explicit disclosure/iu.test(demonstrationProfileDecision.rationale)
    || !/exact-origin and bodyless boundaries/iu.test(demonstrationProfileDecision.rationale)
    || !/independent signing domains/iu.test(demonstrationProfileDecision.rationale)
    || !/global daily admission/iu.test(demonstrationProfileDecision.rationale)
    || !/bounded expiry/iu.test(demonstrationProfileDecision.rationale)
    || !/must not be represented as production anti-bot assurance/iu.test(demonstrationProfileDecision.rationale)) {
    fail("the Cloudflare official-testing profile must remain a moderate, explicitly disclosed demonstration-only disposition without an anti-bot assurance claim.");
  }
  const bypassDecision = register.marginalValueDecisions.find(({ finding }) => finding === "Bespoke attestation bypass route or unsigned token mode");
  if (bypassDecision?.classification !== "negative"
    || bypassDecision?.disposition !== "do-not-implement"
    || !/undocumented public protocol/iu.test(bypassDecision.rationale)
    || !/attack surface/iu.test(bypassDecision.rationale)
    || !/exact published test profile/iu.test(bypassDecision.rationale)
    || !/existing Siteverify and signed-lease contract/iu.test(bypassDecision.rationale)
    || !/without proving widget participation/iu.test(bypassDecision.rationale)) {
    fail("a bespoke attestation bypass route or unsigned token mode must remain a negative-marginal-value, do-not-implement alternative to the provider testing profile.");
  }
  const broadResponsePolicyDecision = register.marginalValueDecisions.find(({ finding }) => finding === "Portfolio-wide response-policy Worker route");
  if (broadResponsePolicyDecision?.classification !== "negative"
    || broadResponsePolicyDecision?.disposition !== "do-not-implement"
    || !/unrelated portfolio (?:pages|traffic)/iu.test(broadResponsePolicyDecision.rationale)
    || !/(?:allowance|quota)/iu.test(broadResponsePolicyDecision.rationale)
    || !/(?:failure blast radius|failure surface)/iu.test(broadResponsePolicyDecision.rationale)
    || !/four exact document routes/iu.test(broadResponsePolicyDecision.rationale)) {
    fail("a portfolio-wide response-policy Worker route must remain a negative-marginal-value non-solution; four exact document routes preserve the required boundary without the broader allowance and failure surface.");
  }
  const publicTokenStarvationDecision = register.marginalValueDecisions.find(({ finding }) => finding === "Public testing-token slot starvation and the 48-per-10-second edge rule");
  if (publicTokenStarvationDecision?.classification !== "moderate"
    || publicTokenStarvationDecision?.disposition !== "accepted-residual-with-operational-hardening"
    || !/16-request acquisition sequence/iu.test(publicTokenStarvationDecision.rationale)
    || !/all eight slots/iu.test(publicTokenStarvationDecision.rationale)
    || !/48-per-10-second per-IP rule does not prevent/iu.test(publicTokenStarvationDecision.rationale)
    || !/limit consequence to demonstrator availability/iu.test(publicTokenStarvationDecision.rationale)
    || !/observed abuse triggers requalification/iu.test(publicTokenStarvationDecision.rationale)) {
    fail("public testing-token slot starvation must remain a moderate accepted availability residual; the 48-per-10-second edge rule is operational hardening, not a release prerequisite or prevention claim.");
  }

  const atlas = await readJson(atlasPath, "documentation atlas");
  if (atlas.revision !== register.revision) fail("release register and documentation atlas revisions diverge.");
  exactIds(atlas.securityModel?.prePublicationGates, expectedGateIds, "documentation-atlas gates");
  for (const gate of register.gates) {
    const atlasGate = atlas.securityModel.prePublicationGates.find(({ id }) => id === gate.id);
    for (const field of gateProjectionFields) {
      if (JSON.stringify(atlasGate[field]) !== JSON.stringify(gate[field])) {
        fail(`${gate.id} ${field} diverges between release register and documentation atlas.`);
      }
    }
  }

  verifyArtifactSet(register);
  await verifyTerms(register);
  await verifyLlamaUseEvaluation(register);
  await verifyQualificationDossier(register);

  const [viewSource, heldSource, interactiveSource, searchSource, projectsSource, routesSource, projectPageSource, noticesSource, portfolioSource] = await Promise.all([
    readFile(join(root, "app/resume/ResumeView.tsx"), "utf8"),
    readFile(join(root, "app/resume/ResumeProjectsHeld.tsx"), "utf8"),
    readFile(join(root, "app/resume/ResumeProjects.tsx"), "utf8"),
    readFile(join(root, "app/resume/ResumeSearch.tsx"), "utf8"),
    readFile(join(root, "app/resume/projects.js"), "utf8"),
    readFile(join(root, "app/semantic/routes.js"), "utf8"),
    readFile(join(root, "app/projects/lattice/text-to-lattice/page.tsx"), "utf8"),
    readFile(join(root, "app/third-party-notices/page.tsx"), "utf8"),
    readFile(join(root, "app/semantic/portfolio.js"), "utf8"),
  ]);
  const lattice = projectBySlug("lattice");
  if (!lattice) fail("Lattice project record is absent.");

  const { enabled } = releaseState;
  if (enabled) {
    if (register.publicClient.publicationMode !== "interactive-client") fail("enabled publication must declare interactive-client mode.");
    if (register.publicClient.heldBoundary != null) fail("enabled publication must remove its held-only allow and deny boundary.");
    for (const [label, source] of [
      ["canonical project page", projectPageSource],
      ["held résumé projection", heldSource],
      ["project registry", projectsSource],
      ["third-party notices", noticesSource],
      ["semantic portfolio", portfolioSource],
      ["documentation atlas", JSON.stringify(atlas)],
    ]) {
      if (/release gates remain open|must agree before the converter can open|model-use controls[\s\S]{0,120}WebAssembly provenance are qualified|dormant (?:interface|dialog)/iu.test(source)) {
        fail(`enabled publication contains stale held-gate copy in ${label}.`);
      }
    }
    if (!viewSource.includes('from "./ResumeProjects"') || viewSource.includes('from "./ResumeProjectsHeld"')) fail("eligible mode must deliberately import the interactive project surface.");
    if (lattice.interactiveRelease !== "enabled") fail("eligible mode requires the Lattice project record to say enabled.");
    if (lattice.interaction !== "lattice-demo") fail("eligible mode requires the explicit Lattice interaction activation marker.");
    for (const pattern of [
      /className="tool-icon project-modal-trigger signal-fuzz"/u,
      /data-lattice-launch="text-to-lattice"/u,
      /aria-label="Use Text to Lattice"/u,
      /href="\/projects\/lattice\/text-to-lattice\/"/u,
      /aria-haspopup="dialog"/u,
      /id="lattice-demo-dialog"/u,
      /id="lattice-demo-input"/u,
      /id="lattice-use-confirmation"/u,
    ]) {
      if (!pattern.test(interactiveSource)) fail(`enabled project surface omits its required interaction contract: ${pattern}.`);
    }
    if ((interactiveSource.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length !== 1) {
      fail("enabled project surface must expose exactly one Text to Lattice modal launcher.");
    }
  } else {
    if (register.overallStatus !== "held" || register.publicClient?.status !== "held") fail("any noneligible state must be held consistently.");
    if (register.publicClient.publicationMode !== "documentation-only") fail("held publication must be documentation-only.");
    requireStringArray(register.publicClient.heldBoundary?.allow, "held publication allow boundary");
    requireStringArray(register.publicClient.heldBoundary?.deny, "held publication deny boundary");
    if (!viewSource.includes('from "./ResumeProjectsHeld"') || viewSource.includes('from "./ResumeProjects"')) fail("held mode must import only the held project surface.");
    if (!viewSource.includes('from "./ResumeSearch"')) fail("held mode must preserve the résumé search wrapper.");
    if (/from\s+["']\.\/ResumeProjects["']/u.test(searchSource)
      || /onLatticeLaunch|followLatticeResult|requestRemoteLattice|\.\/lattice\//u.test(searchSource)) {
      fail("held résumé search must not import or replay the interactive Text to Lattice path.");
    }
    if (lattice.interactiveRelease !== "held") fail("held mode requires the Lattice project record to say held.");
    if (lattice.interaction !== null) fail("held mode must remove the public interaction activation marker.");
    const heldImports = [...projectsSource.matchAll(/^import\s+.+?from\s+["']([^"']+)["'];?$/gmu)].map((match) => match[1]);
    if (heldImports.some((specifier) => specifier.includes("siteContent") || /(?:^|\/)lattice(?:\/|$)/u.test(specifier))) {
      fail("held project metadata must not import the model, usage policy, or monolithic site-content graph.");
    }
    for (const pattern of [/<form\b/iu, /<textarea\b/iu, /role="dialog"/u, /aria-haspopup=/u, /from\s+["'].+\/(?:lattice|latticeDemo)/u]) {
      if (pattern.test(heldSource)) fail(`held project surface contains prohibited interactive code: ${pattern}.`);
    }
  }

  for (const filename of ["LLAMA-USE-EVALUATION-CASES.json", "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md", "TEXT-TO-LATTICE-RELEASE-REGISTER.json"]) {
    if (!routesSource.includes(filename)) fail(`${filename} is not exported with the static documentation.`);
  }
  for (const label of [
    "Lattice Concept and Ecosystem Map",
    "Lattice System Skill Map",
    "Text to Lattice Service Blueprint",
    "Text to Lattice Security Model",
    "Text to Lattice Release Qualification",
  ]) {
    if (!lattice.resources.some((resource) => resource.label === label && resource.icon === "backpack4")) fail(`Lattice resource ${label} is missing its documentation icon.`);
  }

  return { register, enabled };
}

async function filesBelow(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) fail(`release site contains a symbolic link: ${relative(root, path).split("\\").join("/")}.`);
    return entry.isDirectory() ? filesBelow(path) : [path];
  }))).flat();
}

function htmlTagEnd(source, start) {
  let quote = null;
  for (let cursor = start; cursor < source.length; cursor += 1) {
    const character = source[cursor];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return cursor;
    }
  }
  return -1;
}

function scanHtmlStartTags(source) {
  const tags = [];
  const rawTextElements = new Set(["script", "style", "textarea", "title"]);
  let cursor = 0;
  while (cursor < source.length) {
    const start = source.indexOf("<", cursor);
    if (start < 0) break;
    if (source.startsWith("<!--", start)) {
      const commentEnd = source.indexOf("-->", start + 4);
      cursor = commentEnd < 0 ? source.length : commentEnd + 3;
      continue;
    }
    if (["!", "?", "/"].includes(source[start + 1])) {
      const end = htmlTagEnd(source, start + 2);
      cursor = end < 0 ? source.length : end + 1;
      continue;
    }
    if (!/[a-z]/iu.test(source[start + 1] ?? "")) {
      cursor = start + 1;
      continue;
    }

    let nameEnd = start + 2;
    while (/[\w:-]/u.test(source[nameEnd] ?? "")) nameEnd += 1;
    const name = source.slice(start + 1, nameEnd).toLowerCase();
    const end = htmlTagEnd(source, nameEnd);
    if (end < 0) {
      tags.push({ name, attributes: source.slice(nameEnd), content: "", closed: false });
      break;
    }
    const tag = { name, attributes: source.slice(nameEnd, end), content: null, closed: true };
    tags.push(tag);
    cursor = end + 1;

    if (rawTextElements.has(name)) {
      const closing = new RegExp(`</${name}\\s*>`, "giu");
      closing.lastIndex = cursor;
      const match = closing.exec(source);
      tag.content = match ? source.slice(cursor, match.index) : source.slice(cursor);
      tag.closed = Boolean(match);
      cursor = match ? closing.lastIndex : source.length;
    }
  }
  return tags;
}

function tokenizeHtmlAttributes(source) {
  const attributes = new Map();
  const isSpace = (character) => character !== undefined && " \t\n\f\r".includes(character);
  let cursor = 0;
  while (cursor < source.length) {
    while (isSpace(source[cursor]) || source[cursor] === "/") cursor += 1;
    if (cursor >= source.length || source[cursor] === ">") break;

    const nameStart = cursor;
    while (cursor < source.length
      && !isSpace(source[cursor])
      && !["/", "=", ">"].includes(source[cursor])) cursor += 1;
    const name = source.slice(nameStart, cursor).toLowerCase();
    if (!name) {
      cursor += 1;
      continue;
    }

    while (isSpace(source[cursor])) cursor += 1;
    let value = "";
    if (source[cursor] === "=") {
      cursor += 1;
      while (isSpace(source[cursor])) cursor += 1;
      const quote = source[cursor] === '"' || source[cursor] === "'" ? source[cursor] : null;
      if (quote) {
        cursor += 1;
        const valueStart = cursor;
        while (cursor < source.length && source[cursor] !== quote) cursor += 1;
        value = source.slice(valueStart, cursor);
        if (source[cursor] === quote) cursor += 1;
      } else {
        const valueStart = cursor;
        while (cursor < source.length && !isSpace(source[cursor]) && source[cursor] !== ">") cursor += 1;
        value = source.slice(valueStart, cursor);
      }
    }
    if (!attributes.has(name)) attributes.set(name, value);
  }
  return attributes;
}

function htmlAttribute(attributes, name) {
  const parsed = tokenizeHtmlAttributes(attributes);
  return parsed.has(name.toLowerCase()) ? parsed.get(name.toLowerCase()) : null;
}

function decodeHtmlAttribute(value) {
  const decoded = value.replace(/&(?:#(\d+);?|#x([a-f\d]+);?|(amp|apos|gt|lt|quot);)/giu, (entity, decimal, hexadecimal, named) => {
    if (decimal || hexadecimal) {
      const codePoint = Number.parseInt(decimal ?? hexadecimal, hexadecimal ? 16 : 10);
      return Number.isSafeInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : entity;
    }
    return { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' }[named.toLowerCase()];
  });
  if (/&(?:#(?:\d+|x[a-f\d]+);?|[a-z][a-z\d]+;)/iu.test(decoded)) {
    fail(`HTML attribute contains an unsupported character reference: ${value}.`);
  }
  return decoded;
}

function executableInlineSource(source) {
  const serializedPayload = serializedVinextRscScript.exec(source);
  // Vinext's exact, closed wrapper executes only a push of serialized RSC data.
  // Remove that inert payload so visible documentation is not mistaken for code.
  return serializedPayload ? source.replace(serializedPayload[1], '""') : source;
}

function verifyForbiddenStrings(source, label, forbiddenStrings) {
  const decodedSource = source.replace(/(?:%[a-f\d]{2})+/giu, (sequence) => {
    try {
      return decodeURIComponent(sequence);
    } catch {
      return sequence;
    }
  });
  for (const forbidden of forbiddenStrings) {
    const urlLike = /^(?:https?:\/\/|huggingface\.co\/|raw\.githubusercontent\.com\/)/u.test(forbidden);
    if (source.includes(forbidden)
      || decodedSource.includes(forbidden)
      || (urlLike && (source.toLowerCase().includes(forbidden.toLowerCase())
        || decodedSource.toLowerCase().includes(forbidden.toLowerCase())))) {
      fail(`${label} contains ${forbidden}.`);
    }
  }
}

function verifyExecutableSource(source, label) {
  if (/\b(?:fetch|sendBeacon)\s*\(\s*["'`]\/api\/lattice(?:[?#"'`])/iu.test(source)
    || /\.open\s*\(\s*["'`]POST["'`]\s*,\s*["'`]\/api\/lattice(?:[?#"'`])/iu.test(source)) {
    fail(`${label} contains an executable /api/lattice request path.`);
  }
  verifyForbiddenStrings(source, label, heldForbiddenExecutableStrings);
}

function verifyNetworkReference(source, label) {
  verifyForbiddenStrings(source, label, heldForbiddenNetworkStrings);
}

function htmlRouteUrl(site, htmlPath) {
  return `https://hah.dev/${relative(site, htmlPath).split("\\").join("/")}`;
}

function localScriptTarget(site, htmlPath, rawSource) {
  const source = decodeHtmlAttribute(rawSource.trim());
  if (!source) fail(`held HTML route ${relative(site, htmlPath)} contains an empty script source.`);
  let url;
  try {
    url = new URL(source, htmlRouteUrl(site, htmlPath));
  } catch (error) {
    fail(`held HTML route ${relative(site, htmlPath)} contains an invalid script source ${rawSource}: ${error.message}`);
  }
  if (url.origin !== "https://hah.dev") {
    fail(`held HTML route ${relative(site, htmlPath)} references a cross-origin executable script: ${rawSource}.`);
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (error) {
    fail(`local script source has invalid percent encoding ${rawSource}: ${error.message}`);
  }
  const target = resolve(site, `.${pathname}`);
  const targetRelative = relative(site, target);
  if (targetRelative === ".." || targetRelative.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(targetRelative)) {
    fail(`local script source escapes the held site root: ${rawSource}.`);
  }
  return target;
}

async function verifyReferencedScript(site, htmlPath, rawSource, inspectedScripts) {
  const target = localScriptTarget(site, htmlPath, rawSource);
  if (!target || inspectedScripts.has(target)) return;
  inspectedScripts.add(target);
  let bytes;
  try {
    bytes = await readFile(target);
  } catch (error) {
    fail(`local script source ${rawSource} from ${relative(site, htmlPath)} is unreadable: ${error.message}`);
  }
  const rel = relative(site, target).split("\\").join("/");
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d) {
    fail(`held referenced script asset ${rel} is WebAssembly.`);
  }
  verifyExecutableSource(bytes.toString("utf8"), `held referenced script asset ${rel}`);
}

function verifyHeldNavigationBoundary(site, htmlPath, tags) {
  const rel = relative(site, htmlPath).split("\\").join("/");
  for (const [element, attribute] of [["iframe", "src"], ["form", "action"], ["button", "formaction"], ["input", "formaction"]]) {
    for (const tag of tags.filter(({ name }) => name === element)) {
      const rawTarget = htmlAttribute(tag.attributes, attribute);
      if (rawTarget === null || rawTarget.trim() === "") continue;
      const target = decodeHtmlAttribute(rawTarget.trim());
      let url;
      try {
        url = new URL(target, htmlRouteUrl(site, htmlPath));
      } catch (error) {
        fail(`held HTML route ${rel} contains an invalid ${element} ${attribute}: ${error.message}`);
      }
      if (url.hostname === "verify.hah.dev" || (url.origin === "https://hah.dev" && url.pathname.startsWith("/api/text-to-lattice/lease"))) {
        fail(`held HTML route ${rel} exposes the verification or lease boundary through ${element} ${attribute}.`);
      }
      if (url.origin === "https://hah.dev" && url.pathname.startsWith("/api/lattice")) {
        fail(`held HTML route ${rel} exposes the remote API boundary through ${element} ${attribute}.`);
      }
    }
  }
}

function verifyAutomaticFetchContexts(site, htmlPath, tags) {
  const rel = relative(site, htmlPath).split("\\").join("/");
  const verifyAttribute = (element, attributes, attribute) => {
    const rawValue = htmlAttribute(attributes, attribute);
    if (rawValue === null || rawValue.trim() === "") return;
    verifyNetworkReference(
      decodeHtmlAttribute(rawValue),
      `held network-active ${element} ${attribute} in ${rel}`,
    );
  };

  for (const tag of tags.filter(({ name }) => name === "link")) {
    const rawRel = htmlAttribute(tag.attributes, "rel");
    const relationships = new Set((rawRel === null ? "" : decodeHtmlAttribute(rawRel).toLowerCase()).split(/\s+/u));
    if (["icon", "modulepreload", "prefetch", "preload", "stylesheet"].some((value) => relationships.has(value))) {
      verifyAttribute("link", tag.attributes, "href");
    }
  }

  for (const [element, attributes] of [
    ["audio", ["src"]],
    ["embed", ["src"]],
    ["iframe", ["src"]],
    ["image", ["href", "xlink:href"]],
    ["img", ["src", "srcset"]],
    ["input", ["src"]],
    ["object", ["data"]],
    ["source", ["src", "srcset"]],
    ["track", ["src"]],
    ["video", ["poster", "src"]],
  ]) {
    for (const tag of tags.filter(({ name }) => name === element)) {
      for (const attribute of attributes) verifyAttribute(element, tag.attributes, attribute);
    }
  }

  for (const tag of tags) {
    verifyAttribute("element", tag.attributes, "style");
  }
  for (const tag of tags.filter(({ name }) => name === "style")) {
    verifyNetworkReference(tag.content ?? "", `held inline style block in ${rel}`);
  }
}

async function verifyHtmlRoute(site, htmlPath, inspectedScripts) {
  const source = await readFile(htmlPath, "utf8");
  const rel = relative(site, htmlPath).split("\\").join("/");
  const tags = scanHtmlStartTags(source);
  const interactiveIds = new Set(["lattice-demo-dialog", "lattice-demo-input", "lattice-use-confirmation"]);
  for (const tag of tags) {
    const attributes = tokenizeHtmlAttributes(tag.attributes);
    if (tag.name === "base") fail(`held HTML route ${rel} contains a base element.`);
    if (tag.name === "iframe" && attributes.has("srcdoc")) {
      fail(`held HTML route ${rel} contains an executable iframe srcdoc.`);
    }
    const id = attributes.has("id") ? decodeHtmlAttribute(attributes.get("id")) : "";
    const controls = attributes.has("aria-controls")
      ? decodeHtmlAttribute(attributes.get("aria-controls")).split(/\s+/u)
      : [];
    const classes = attributes.has("class")
      ? decodeHtmlAttribute(attributes.get("class")).split(/\s+/u)
      : [];
    if (interactiveIds.has(id) || controls.some((value) => interactiveIds.has(value)) || classes.includes("lattice-modal")) {
      fail(`held HTML route ${rel} contains a Lattice interactive marker.`);
    }
    if ([...attributes.keys()].some((name) => /^on[a-z]/u.test(name))) {
      fail(`held HTML route ${rel} contains an inline event handler.`);
    }
    for (const name of ["href", "src", "action", "formaction"]) {
      if (!attributes.has(name)) continue;
      const value = decodeHtmlAttribute(attributes.get(name)).trim();
      let protocol = null;
      try {
        protocol = new URL(value, htmlRouteUrl(site, htmlPath)).protocol;
      } catch {
        // Other malformed navigation values are inert for this held-boundary check.
      }
      if (protocol === "javascript:") fail(`held HTML route ${rel} contains a javascript: URL.`);
    }
  }
  verifyHeldNavigationBoundary(site, htmlPath, tags);
  verifyAutomaticFetchContexts(site, htmlPath, tags);

  for (const tag of tags.filter(({ name }) => name === "script")) {
    if (!tag.closed) fail(`held HTML route ${rel} contains an unmatched script element.`);
    const scriptSource = htmlAttribute(tag.attributes, "src");
    if (scriptSource !== null) {
      await verifyReferencedScript(site, htmlPath, scriptSource, inspectedScripts);
      continue;
    }
    const rawType = htmlAttribute(tag.attributes, "type");
    const type = rawType === null ? "" : decodeHtmlAttribute(rawType).trim().toLowerCase().split(";", 1)[0];
    if (type === "application/ld+json") continue;
    if (type === "application/json") {
      verifyNetworkReference(tag.content ?? "", `held inline JSON data in ${rel}`);
      continue;
    }
    verifyExecutableSource(executableInlineSource(tag.content ?? ""), `held inline executable script in ${rel}`);
  }
}

export async function verifyHeldBuiltBoundary(site, files) {
  files ??= await filesBelow(site);
  const resume = await readFile(join(site, "resume/index.html"), "utf8");
  if (!/href="\/projects\/lattice\/"[^>]*>Lattice<\/a>/u.test(resume)) {
    fail("held résumé lacks the canonical Lattice title link.");
  }
  if (!/<a(?=[^>]*class="tool-icon project-modal-trigger signal-fuzz")(?=[^>]*href="\/projects\/lattice\/text-to-lattice\/")(?=[^>]*aria-label="Read Text to Lattice release status")[^>]*>\s*<svg\b[\s\S]*?<\/svg>\s*<\/a>/u.test(resume)) {
    fail("held résumé lacks the SVG-only Text to Lattice contract link.");
  }

  const inspectedScripts = new Set();
  for (const path of files.filter((candidate) => extname(candidate).toLowerCase() === ".html")) {
    await verifyHtmlRoute(site, path, inspectedScripts);
  }

  for (const path of files) {
    const rel = relative(site, path).split("\\").join("/");
    if (/latticeWebllm|text-to-lattice[^/]*worker/iu.test(rel)) fail(`held site contains a Lattice model worker: ${rel}.`);
    if (heldRuntimeAssetPatterns.some((pattern) => pattern.test(rel))) {
      fail(`held site contains a model or inference-runtime asset: ${rel}.`);
    }
    const bytes = await readFile(path);
    if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d) {
      fail(`held site contains WebAssembly bytes regardless of filename: ${rel}.`);
    }
    if (heldArtifactDigests.has(digest(bytes))) {
      fail(`held site contains a registered WASM or tokenizer artifact regardless of filename: ${rel}.`);
    }
    const extension = extname(path).toLowerCase();
    if (extension === ".css") {
      verifyNetworkReference(bytes.toString("utf8"), `held stylesheet ${rel}`);
      continue;
    }
    if (!heldExecutableExtensions.has(extension)) continue;
    verifyExecutableSource(bytes.toString("utf8"), `held executable asset ${rel}`);
  }

}

export async function verifyHistoricalBrowserLocalEnabledBuiltBoundary(site, files) {
  const [resume, project] = await Promise.all([
    readFile(join(site, "resume/index.html"), "utf8"),
    readFile(join(site, "projects/lattice/text-to-lattice/index.html"), "utf8"),
  ]);
  for (const pattern of [
    /class="tool-icon project-modal-trigger signal-fuzz"/u,
    /data-lattice-launch="text-to-lattice"/u,
    /aria-label="Use Text to Lattice"/u,
    /href="\/projects\/lattice\/text-to-lattice\/"/u,
    /aria-haspopup="dialog"/u,
    /id="lattice-demo-dialog"/u,
    /id="lattice-demo-input"/u,
    /id="lattice-use-confirmation"/u,
  ]) {
    if (!pattern.test(resume)) fail(`enabled résumé artifact omits its required interaction contract: ${pattern}.`);
  }
  if ((resume.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length !== 1) {
    fail("enabled résumé artifact must expose exactly one Text to Lattice modal launcher.");
  }
  if (!/href="\/resume\/#text-to-lattice"[^>]*>Use Text to Lattice<\/a>/u.test(project)) {
    fail("enabled canonical project page lacks its direct Text to Lattice launch path.");
  }

  const renderedEvidence = await Promise.all(files
    .filter((path) => [".html", ".json", ".jsonld", ".md", ".txt"].includes(extname(path).toLowerCase()))
    .map(async (path) => [relative(site, path).split("\\").join("/"), await readFile(path, "utf8")]));
  const staleEvidence = renderedEvidence.find(([, source]) => staleEnabledPublicationPattern.test(source));
  if (staleEvidence) {
    fail(`enabled release artifact contains stale held-gate copy in ${staleEvidence[0]}.`);
  }

  const executable = (await Promise.all(files
    .filter((path) => heldExecutableExtensions.has(extname(path).toLowerCase()))
    .map((path) => readFile(path, "utf8"))))
    .join("\n");
  for (const required of ["/api/text-to-lattice/lease", "https://verify.hah.dev"]) {
    if (!executable.includes(required)) fail(`enabled release artifact omits the pinned runtime binding ${required}.`);
  }

  const modelWorkerPaths = files.filter((path) => (
    /^_next\/static\/workers\/latticeWebllm\.worker-[a-zA-Z0-9_-]+\.js$/u
      .test(relative(site, path).split("\\").join("/"))
  ));
  if (modelWorkerPaths.length !== 1) {
    fail("enabled release artifact must contain exactly one dedicated Text to Lattice model Worker.");
  }
  const modelWorker = await readFile(modelWorkerPaths[0], "utf8");
  const firstModelLibrary = new URL(LATTICE_MODEL_ROLES.generator.modelLib);
  const factoredModelLibraryBindings = [
    `${firstModelLibrary.origin}/mlc-ai/binary-mlc-llm-libs/`,
    LATTICE_WASM_REVISION,
    LATTICE_WASM_BUILD_LINEAGE.releaseDirectory,
    ...Object.values(LATTICE_MODEL_ROLES).flatMap((role) => [
      role.id,
      role.model,
      new URL(role.modelLib).pathname.split("/").at(-1),
    ]),
    ...Object.values(LATTICE_COMPATIBILITY_WASM).map(({ name }) => name),
  ];
  for (const required of factoredModelLibraryBindings) {
    if (!required || !modelWorker.includes(required)) {
      fail(`enabled model Worker omits the pinned runtime binding ${required}.`);
    }
  }
}

function currentRegisterCopy(publishedBytes, canonicalRegisterBytes) {
  if (!Buffer.isBuffer(canonicalRegisterBytes) || !publishedBytes.equals(canonicalRegisterBytes)) {
    fail("enabled release register is not byte-identical to its canonical source.");
  }
  const register = JSON.parse(publishedBytes);
  const history = register.priorCoreWeaveObservedEnvelopeHeldValuesBeforeCombinedQualificationPhase;
  const previous = history?.values?.ownerDisposition?.record;
  if (history?.heldMain !== "44a3effca8e7fb0f670024889cbbe3d987c1352b"
    || typeof previous !== "string" || digest(previous) !== previousOwnerDecisionSha256) {
    fail("enabled release register differs from its pinned prior owner decision.");
  }
  // The canonical register encodes non-ASCII UTF-16 units with JSON escapes.
  const literal = Buffer.from(JSON.stringify(previous).replace(/[\u007f-\uffff]/g,
    (unit) => "\\u" + unit.charCodeAt(0).toString(16).padStart(4, "0")));
  const at = publishedBytes.indexOf(literal);
  if (at < 0 || publishedBytes.indexOf(literal, at + literal.length) !== -1) {
    fail("enabled release register must carry one exact archived owner decision.");
  }
  history.values.ownerDisposition.record = "";
  if (staleEnabledPublicationPattern.test(JSON.stringify(register))) {
    fail("enabled release register contains stale held-gate copy outside the archived owner decision.");
  }
  return Buffer.concat([publishedBytes.subarray(0, at), publishedBytes.subarray(at + literal.length)]);
}

function datedDossierCurrentBytes(publishedBytes) {
  const boundary = publishedBytes.indexOf(datedHeldDossierBoundary);
  if (boundary < 0
    || publishedBytes.indexOf(datedHeldDossierBoundary, boundary + datedHeldDossierBoundary.length) !== -1
    || (boundary > 0 && publishedBytes[boundary - 1] !== 10)
    || !publishedBytes.subarray(boundary, boundary + datedHeldDossierSeparator.length).equals(datedHeldDossierSeparator)) {
    fail("enabled release dossier must retain its unique exact dated-history boundary.");
  }
  const historyBytes = publishedBytes.subarray(boundary + datedHeldDossierSeparator.length);
  if (historyBytes.length !== datedHeldDossierBytes || digest(historyBytes) !== datedHeldDossierSha256) {
    fail("enabled release dossier dated history differs from the independently pinned held dossier.");
  }
  return publishedBytes.subarray(0, boundary);
}

export function verifyEnabledPublicationCopy(relativePath, publishedBytes, canonicalDossierBytes, canonicalRegisterBytes, qualificationHistoryBytes) {
  if (!Buffer.isBuffer(publishedBytes)) fail("enabled publication copy must be verified as raw bytes.");
  let currentBytes = publishedBytes;
  if (relativePath === publishedReleaseRegister) {
    currentBytes = currentRegisterCopy(publishedBytes, canonicalRegisterBytes);
  } else if (relativePath === datedHeldDossierPublicationPath) {
    if (!Buffer.isBuffer(canonicalDossierBytes) || !publishedBytes.equals(canonicalDossierBytes)) {
      fail("enabled release dossier is not byte-identical to its canonical source.");
    }
    const register = Buffer.isBuffer(canonicalRegisterBytes) ? JSON.parse(canonicalRegisterBytes) : null;
    if (approvedSourceCarry(register)) {
      verifyQualificationHistory(register, publishedBytes, qualificationHistoryBytes);
    } else {
      currentBytes = datedDossierCurrentBytes(publishedBytes);
    }
  } else if (relativePath === "documentation/release-evidence/text-to-lattice/qualification-history-2026-11-23.md"
    && Buffer.isBuffer(canonicalRegisterBytes) && approvedSourceCarry(JSON.parse(canonicalRegisterBytes))) {
    verifyQualificationHistory(JSON.parse(canonicalRegisterBytes), canonicalDossierBytes, publishedBytes);
    currentBytes = datedDossierCurrentBytes(publishedBytes);
  }
  if (staleEnabledPublicationPattern.test(currentBytes.toString("utf8"))) {
    fail(`enabled release artifact contains stale held-gate copy in ${relativePath}.`);
  }
}

async function verifyEnabledBuiltBoundary(site, files) {
  const [resume, project] = await Promise.all([
    readFile(join(site, "resume/index.html"), "utf8"),
    readFile(join(site, "projects/lattice/text-to-lattice/index.html"), "utf8"),
  ]);
  for (const pattern of [
    /data-lattice-launch="text-to-lattice"/u,
    /aria-label="Use Text to Lattice"/u,
    /aria-haspopup="dialog"/u,
    /id="lattice-demo-dialog"/u,
    /id="lattice-demo-input"/u,
    /id="lattice-use-confirmation"/u,
  ]) {
    if (!pattern.test(resume)) fail(`enabled résumé artifact omits its required interaction contract: ${pattern}.`);
  }
  if ((resume.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length !== 1) {
    fail("enabled résumé artifact must expose exactly one Text to Lattice modal launcher.");
  }
  if (!/href="\/resume\/#text-to-lattice"[^>]*>Use Text to Lattice<\/a>/u.test(project)) {
    fail("enabled canonical project page lacks its direct Text to Lattice launch path.");
  }

  const [canonicalDossierBytes, canonicalRegisterBytes] = await Promise.all([
    readFile(join(root, canonicalQualificationSource)),
    readFile(join(root, "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json")),
  ]);
  const qualificationHistoryBytes = approvedSourceCarry(JSON.parse(canonicalRegisterBytes))
    ? await readFile(join(root, qualificationHistory.path)) : undefined;
  const renderedEvidence = await Promise.all(files
    .filter((path) => [".html", ".json", ".jsonld", ".md", ".txt"].includes(extname(path).toLowerCase()))
    .map(async (path) => [relative(site, path).split("\\").join("/"), await readFile(path)]));
  for (const [path, publishedBytes] of renderedEvidence) {
    verifyEnabledPublicationCopy(path, publishedBytes, canonicalDossierBytes, canonicalRegisterBytes, qualificationHistoryBytes);
  }

  const executableEntries = await Promise.all(files
    .filter((path) => heldExecutableExtensions.has(extname(path).toLowerCase()))
    .map(async (path) => [relative(site, path).split("\\").join("/"), await readFile(path, "utf8")]));
  const executable = executableEntries.map(([, source]) => source).join("\n");
  if (!executable.includes(LATTICE_API_PATH)) {
    fail(`enabled release artifact omits the same-origin capability ${LATTICE_API_PATH}.`);
  }
  for (const forbidden of [
    "/api/text-to-lattice/lease",
    "https://verify.hah.dev",
    HUGGING_FACE_CHAT_COMPLETIONS_URL,
    HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL,
    LATTICE_VERIFICATION_REQUEST_MODEL,
    LATTICE_REMOTE_MODELS.generator,
    LATTICE_REMOTE_MODELS.verifier,
    "@mlc-ai/web-llm",
    "CreateWebWorkerMLCEngine",
  ]) {
    if (executable.includes(forbidden)) fail(`enabled browser executable graph contains forbidden boundary ${forbidden}.`);
  }
  const modelWorker = files.find((path) => /latticeWebllm|text-to-lattice[^/]*worker/iu.test(relative(site, path)));
  if (modelWorker) fail(`enabled remote release contains a retired local model Worker: ${relative(site, modelWorker)}.`);
}

async function verifyExportedReleaseEvidence(site, files) {
  for (const filename of ["LLAMA-USE-EVALUATION-CASES.json", "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md", "TEXT-TO-LATTICE-RELEASE-REGISTER.json"]) {
    const exportedPath = files.find((path) => relative(site, path).split("\\").join("/") === `documentation/text-to-lattice/${filename}`);
    if (!exportedPath) {
      fail(`release site omits exported release evidence ${filename}.`);
    }
    const sourcePath = join(root, "docs/text-to-lattice", filename);
    const [sourceBytes, exportedBytes] = await Promise.all([readFile(sourcePath), readFile(exportedPath)]);
    if (!sourceBytes.equals(exportedBytes)) fail(`release-site evidence ${filename} is not byte-identical to its canonical source.`);
  }
}

async function verifyBuiltBoundary(register, site) {
  if (!(await stat(site)).isDirectory()) fail("--site requires a built site directory.");
  const files = await filesBelow(site);
  if (register.publicClient.status === "held") await verifyHeldBuiltBoundary(site, files);
  else if (register.publicClient.status === "enabled") await verifyEnabledBuiltBoundary(site, files);
  else fail("site verification requires a held or enabled public-client status.");
  await verifyExportedReleaseEvidence(site, files);
}

const isCommand = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isCommand) {
  const args = process.argv.slice(2);
  const requested = new Set(args.filter((value) => !value.startsWith("--register=") && !value.startsWith("--site-root=")));
  const registerArguments = args.filter((value) => value.startsWith("--register="));
  const siteRootArguments = args.filter((value) => value.startsWith("--site-root="));
  if ([...requested].some((value) => !["--source", "--site"].includes(value)) || registerArguments.length > 1 || siteRootArguments.length > 1) {
    fail("supported options are --source, --site, one --register=<path> test fixture, and one --site-root=<path> fixture.");
  }
  if (siteRootArguments.length && !requested.has("--site")) fail("--site-root requires --site.");
  if (siteRootArguments[0] === "--site-root=") fail("--site-root requires a nonempty path.");
  const selectedRegisterPath = registerArguments.length
    ? resolve(root, registerArguments[0].slice("--register=".length))
    : registerPath;
  const selectedSiteRoot = siteRootArguments.length
    ? resolve(root, siteRootArguments[0].slice("--site-root=".length))
    : join(root, "site");
  const { register } = await verifySourceBoundary(await readJson(selectedRegisterPath, "release register"));
  if (requested.has("--site")) await verifyBuiltBoundary(register, selectedSiteRoot);
  process.stdout.write(`Text to Lattice release boundary verified (${register.publicClient.status}${requested.has("--site") ? ", source and site" : ", source"}).\n`);
}
