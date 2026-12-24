import { breaksLatticeSentenceJoin, containsLatticeBoundaryWord, deterministicPassageReview, latticeBoundaryWordRanges, materiallyDifferent } from "../../app/resume/lattice/validators.js";
import { containsUnpairedSurrogate, countLatticeWords } from "../../app/resume/lattice/inputPolicy.js";
import { beginLatticeAdmissionProviderFetch, endLatticeAdmissionProviderFetch } from "./admissionObservation.js";
import { carryLatticeRegenerationRetentionContext } from "../../app/resume/lattice/regenerationContext.js";
import { getLatticeVerificationCorrection, getLatticeVerificationMissingPositions } from "../../app/resume/lattice/verificationCorrection.js";
import {
  ANALYSIS_SCHEMA,
  CANDIDATE_SCHEMA,
  DOCUMENT_CERTIFICATION_SCHEMA,
  LATTICE_ANALYSIS_DIAGNOSTIC_CONTEXT,
  LATTICE_ANALYSIS_DIAGNOSTIC_ORIGINS,
  LATTICE_ANALYSIS_VALIDATION_CATEGORIES,
  LATTICE_BATCH_ATOM_LIMIT,
  LATTICE_CONFORMANCE_CRITERIA,
  LATTICE_COMPACT_ANALYSIS_HOST_DERIVATION_INSTRUCTION,
  LATTICE_FITTED_ANALYSIS_CONTEXT,
  LATTICE_STAGE_DIAGNOSTIC_CONTEXT,
  LATTICE_VERIFICATION_MASK_LAYOUT_INSTRUCTION,
  LATTICE_NAMED_ATOM_LAYOUT_INSTRUCTION,
  LATTICE_VERIFICATION_ISSUE_WIRE_INSTRUCTION,
  REANALYSIS_SCHEMA,
  VERIFICATION_SCHEMA,
  analysisMessages, assessmentRecoveryMessages,
  candidateMessages,
  documentCertificationMessages, documentJudgmentComparisons, documentEvidenceComparisons, documentCommitmentComparisons, editorialEditWindow, LATTICE_INFERENCE_READINGS, LATTICE_OBJECTION_RELATIONS,
  presentationOrderMessages,
  editableFrameRepairMessages,
  singlePassageDraftMessages,
  repairMessages,
  verificationMessages,
  isVerificationAlignmentCorrection,
} from "../../app/resume/lattice/promptContract.js";
import {
  isLatticeWholePhraseRange,
  latticeSentenceEndsAtAbbreviation,
  LATTICE_PASSAGE_LIMIT,
  LITERAL_BATCH_SPAN_LIMIT,
  MODEL_SOURCE_SPAN_LIMIT,
  PASSAGE_CHARACTER_LIMIT,
  PASSAGE_WORD_LIMIT,
  SOURCE_SPAN_LIMIT,
  graphemeExcerpt,
} from "../../app/resume/lattice/segments.js";
import { isLatticeLongJobCallLimit, LATTICE_LONG_JOB_POLICY, LATTICE_PROVIDER_CALL_LIMIT } from "../../app/resume/lattice/remoteProtocol.js";
import { rememberLatticeAnalysisRetentionDowngrade } from "../../app/resume/lattice/qualificationDiagnostics.js";
import { rememberLatticeAnalysisPassageOrigins } from "../../app/resume/lattice/analysisProvenance.js";
import { deterministicFindingRule, LATTICE_LONG_DRAFT_REPAIR_RULES, rememberRejectedResult, stageCorrectionRequestDiagnostic } from "../../app/resume/lattice/rejectionDiagnostics.js";

export { LATTICE_PROVIDER_CALL_LIMIT };

export const HUGGING_FACE_CHAT_COMPLETIONS_URL =
  "https://router.huggingface.co/v1/chat/completions";
export const HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL = HUGGING_FACE_CHAT_COMPLETIONS_URL;

const STANDARD_GENERATOR = "Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra";
export const LATTICE_REMOTE_MODELS = Object.freeze({
  generator: "Qwen/Qwen3-235B-A22B-Instruct-2507:parasail",
  verifier: "meta-llama/Llama-3.3-70B-Instruct:coreweave",
});

export const LATTICE_PROVIDER_FAILURE_CLASSES = Object.freeze([
  "provider_not_configured",
  "provider_timeout",
  "provider_unavailable",
  "provider_request_too_large",
  "provider_redirect",
  "provider_http_error",
  "provider_response_too_large",
  "provider_output_limit",
  "provider_malformed_response",
]);

const TOOL_ENVELOPE_SUBTYPES = Object.freeze([
  "E00", "E01", "E02", "E03", "E04", "E05", "E06", "E07",
  "S01", "S02", "S02N", "S03", "S04", "S05", "S06", "S07",
]);
export const LATTICE_PROVIDER_MALFORMED_SUBTYPES = Object.freeze([
  "none",
  "response_read",
  "response_type",
  "media_type",
  "envelope_json",
  "choice_count",
  "choice_shape",
  "finish_reason",
  "message_shape",
  "M01",
  // Fixed host predicates on already rejected transport envelopes. These
  // permit bounded shape inference without retaining values or field names.
  ...TOOL_ENVELOPE_SUBTYPES,
  "message_role",
  "content_empty",
  "content_json",
  "content_shape",
  "response_processing",
]);

export const LATTICE_PROVIDER_FINISH_REASONS = Object.freeze([
  "none",
  "stop",
  "tool_calls",
  "length",
  "other",
]);

export const LATTICE_PROVIDER_SIZE_BUCKETS = Object.freeze([
  "none",
  "0",
  "1-4096",
  "4097-16384",
  "16385-65536",
  "65537-262144",
  "262145-1048576",
  "1048577-plus",
]);

export const LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS = Object.freeze([
  "none",
  "0",
  "1-255",
  "256-511",
  "512-1023",
  "1024-2047",
  "2048-3071",
  "3072-plus",
]);

export const LATTICE_PROVIDER_ANALYSIS_ORIGINS = Object.freeze([
  "none",
  ...LATTICE_ANALYSIS_DIAGNOSTIC_ORIGINS,
]);

export const LATTICE_PROVIDER_ANALYSIS_ATTEMPTS = Object.freeze([
  "none",
  "1",
  "2",
]);

// Qualification-only observations of an already rejected HTTP response. These
// are advertised metadata, never proof of the internal serving target or hop.
export const LATTICE_PROVIDER_HTTP_HEADER_VALUES = Object.freeze({
  mediaType: Object.freeze(["absent", "json", "text", "html", "other", "invalid", "unavailable"]),
  allow: Object.freeze(["absent", "empty", "includes-POST", "excludes-POST", "invalid", "unavailable"]),
  routerRoute: Object.freeze(["absent", "present", "invalid", "unavailable"]),
  routerModel: Object.freeze([
    "absent", "expected-selector", "expected-model", "mapped-model",
    "replacement-literal", "other", "invalid", "unavailable",
  ]),
  inferenceProvider: Object.freeze(["absent", "expected", "other", "invalid", "unavailable"]),
});
const HTTP_HEADER_VALUE_SETS = Object.freeze(Object.fromEntries(
  Object.entries(LATTICE_PROVIDER_HTTP_HEADER_VALUES).map(([field, values]) => [field, new Set(values)]),
));
const HTTP_HEADER_CHARACTER_LIMIT = 256;
const HTTP_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u;
// Historical HF Scaleway mapping label; advertised headers do not prove serving identity.
const VERIFIER_MAPPED_MODEL = "llama-3.3-70b-instruct";
export const LATTICE_VERIFICATION_REQUEST_MODEL = LATTICE_REMOTE_MODELS.verifier;

export function isClosedProviderHttpHeaders(value) {
  try {
    return record(value)
      && Object.isFrozen(value)
      && Object.getPrototypeOf(value) === Object.prototype
      && Reflect.ownKeys(value).length === Object.keys(HTTP_HEADER_VALUE_SETS).length
      && Object.entries(HTTP_HEADER_VALUE_SETS).every(([field, values]) => {
        const descriptor = Object.getOwnPropertyDescriptor(value, field);
        return descriptor !== undefined && "value" in descriptor && values.has(descriptor.value);
      });
  } catch {
    return false;
  }
}

// Fixed dictionary slots, never copied provider keys. The last three names are
// request-schema observations only, not asserted provider response contracts.
export const LATTICE_PROVIDER_ENVELOPE_SHAPE_FIELDS = Object.freeze([
  "reasoning", "tool_call_id", "refusal", "audio", "annotations",
  "name", "reasoning_content", "cache_control",
]);
export const LATTICE_PROVIDER_STRICT_MESSAGE_SHAPE_FIELDS = Object.freeze([
  ...LATTICE_PROVIDER_ENVELOPE_SHAPE_FIELDS, "tool_calls", "function_call",
]);
const ENVELOPE_SHAPE_CODES = "nsSaAoObd";
const ENVELOPE_SHAPE_ALLOWED_KEYS = new Set([
  "role", "content", "tool_calls", ...LATTICE_PROVIDER_ENVELOPE_SHAPE_FIELDS,
]);

function isClosedProviderMessageShape(value, fieldCount) {
  try {
    if (!record(value) || !Object.isFrozen(value)
      || Object.getPrototypeOf(value) !== Object.prototype
      || Reflect.ownKeys(value).length !== 3) return false;
    const fields = ["namedShape", "unknownCount", "unknownShapes"];
    if (!fields.every((field) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, field);
      return descriptor !== undefined && "value" in descriptor && typeof descriptor.value === "string";
    })) return false;
    if (value.namedShape.length !== fieldCount || !/^[-nsSaAoObd]+$/u.test(value.namedShape)
      || !["0", "1", "2", "3-plus"].includes(value.unknownCount)
      || value.unknownShapes.length !== 9 || !/^[01]{9}$/u.test(value.unknownShapes)) return false;
    const unknownTypes = [...value.unknownShapes].filter((bit) => bit === "1").length;
    return (value.unknownCount === "0") === (unknownTypes === 0)
      && (value.unknownCount === "3-plus" || unknownTypes <= Number(value.unknownCount))
      && (value.namedShape !== "-".repeat(fieldCount) || value.unknownCount !== "0");
  } catch { return false; }
}

export function isClosedProviderEnvelopeShape(value) {
  return isClosedProviderMessageShape(value, LATTICE_PROVIDER_ENVELOPE_SHAPE_FIELDS.length);
}

export function isClosedProviderStrictMessageShape(value) {
  return isClosedProviderMessageShape(value, LATTICE_PROVIDER_STRICT_MESSAGE_SHAPE_FIELDS.length);
}

export function providerStrictMessageShapeIsConsistent(subtype, shape) {
  if (!isClosedProviderStrictMessageShape(shape)) return false;
  // S05 is decided before observation: the legacy field exists and earlier
  // tool-collection checks permit only absence, empty or singleton arrays.
  return subtype === "M01" || (subtype === "S05"
    && shape.namedShape[9] !== "-" && "-aA".includes(shape.namedShape[8]));
}

export const LATTICE_PROVIDER_OUTPUT_LIMIT_SHAPE_VALUES = Object.freeze({
  syntax: Object.freeze(["complete-object", "complete-nonobject", "invalid-or-incomplete", "unavailable"]),
  rootShape: Object.freeze(["verification-root-fields", "schema-root-fields", "other", "not-applicable"]),
  leadingWhitespace: Object.freeze(["none", "1-63", "64-1023", "1024+", "unavailable"]),
  trailingWhitespace: Object.freeze(["none", "1-63", "64-1023", "1024+", "unavailable"]),
});

export function isClosedProviderOutputLimitShape(value) {
  try {
    if (!record(value) || !Object.isFrozen(value)
      || Object.getPrototypeOf(value) !== Object.prototype
      || Reflect.ownKeys(value).length !== 4
      || !Object.entries(LATTICE_PROVIDER_OUTPUT_LIMIT_SHAPE_VALUES).every(([field, values]) => {
        const descriptor = Object.getOwnPropertyDescriptor(value, field);
        return descriptor?.enumerable === true && Object.hasOwn(descriptor, "value")
          && values.includes(descriptor.value);
      })) return false;
    if (value.syntax === "unavailable") return value.rootShape === "not-applicable"
      && value.leadingWhitespace === "unavailable" && value.trailingWhitespace === "unavailable";
    return value.leadingWhitespace !== "unavailable" && value.trailingWhitespace !== "unavailable"
      && ((value.syntax === "complete-object") === (value.rootShape !== "not-applicable"));
  } catch { return false; }
}

function qualificationOutputLimitShape(message) {
  // Observe only an already rejected length finish. Parsing cannot validate or
  // rescue the response; root labels describe own field sets, never validity.
  // The existing content bound also limits this optional parse and allocation.
  try {
    const descriptor = record(message) ? Object.getOwnPropertyDescriptor(message, "content") : undefined;
    const content = descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
    if (typeof content !== "string" || content.length > LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT) {
      return Object.freeze({ syntax: "unavailable", rootShape: "not-applicable",
        leadingWhitespace: "unavailable", trailingWhitespace: "unavailable" });
    }
    const whitespace = (index) => {
      const code = content.charCodeAt(index);
      return code === 32 || code === 9 || code === 10 || code === 13;
    };
    let leading = 0, trailing = 0;
    while (leading < content.length && whitespace(leading)) leading += 1;
    while (trailing < content.length && whitespace(content.length - trailing - 1)) trailing += 1;
    const bucket = (count) => count === 0 ? "none" : count < 64 ? "1-63" : count < 1024 ? "64-1023" : "1024+";
    let syntax = "invalid-or-incomplete", rootShape = "not-applicable";
    try {
      const parsed = JSON.parse(content);
      syntax = record(parsed) ? "complete-object" : "complete-nonobject";
      if (syntax === "complete-object") {
        const keys = Object.keys(parsed);
        const exact = (expected) => keys.length === expected.length && expected.every((key) => Object.hasOwn(parsed, key));
        rootShape = exact(["d", "g", "p", "i"]) ? "verification-root-fields"
          : exact(["type", "properties", "required", "additionalProperties"]) ? "schema-root-fields" : "other";
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      // Incomplete or invalid JSON remains the original output-limit failure.
    }
    return Object.freeze({ syntax, rootShape, leadingWhitespace: bucket(leading), trailingWhitespace: bucket(trailing) });
  } catch { return null; }
}

function qualificationMessageShape(message, fields, allowedKeys) {
  // Called only after the envelope has already been rejected.
  // Strict emptiness, no trimming, recursive inspection, names, values or hashes.
  try {
    const code = (value) => {
      if (value === null) return "n";
      if (typeof value === "string") return value.length === 0 ? "s" : "S";
      if (Array.isArray(value)) return value.length === 0 ? "a" : "A";
      if (typeof value === "object") return Object.keys(value).length === 0 ? "o" : "O";
      if (typeof value === "boolean") return "b";
      if (typeof value === "number") return "d";
      throw new TypeError("Unobservable JSON shape.");
    };
    const namedShape = fields.map((field) =>
      Object.hasOwn(message, field) ? code(message[field]) : "-").join("");
    const unknownShapes = Array(ENVELOPE_SHAPE_CODES.length).fill("0");
    let count = 0;
    for (const key of Object.keys(message)) {
      if (allowedKeys.has(key)) continue;
      count += 1;
      unknownShapes[ENVELOPE_SHAPE_CODES.indexOf(code(message[key]))] = "1";
    }
    const observed = Object.freeze({ namedShape,
      unknownCount: count < 3 ? `${count}` : "3-plus", unknownShapes: unknownShapes.join("") });
    return isClosedProviderMessageShape(observed, fields.length) ? observed : null;
  } catch { return null; } // Observation cannot alter the original rejection.
}

function qualificationEnvelopeShape(message) {
  return qualificationMessageShape(message, LATTICE_PROVIDER_ENVELOPE_SHAPE_FIELDS, ENVELOPE_SHAPE_ALLOWED_KEYS);
}

const STRICT_MESSAGE_SHAPE_ALLOWED_KEYS = new Set([
  "role", "content", ...LATTICE_PROVIDER_STRICT_MESSAGE_SHAPE_FIELDS,
]);
function qualificationStrictMessageShape(message) {
  return qualificationMessageShape(message, LATTICE_PROVIDER_STRICT_MESSAGE_SHAPE_FIELDS, STRICT_MESSAGE_SHAPE_ALLOWED_KEYS);
}

function qualificationHttpHeaders(response, role, selector) {
  const observe = (name, classify) => {
    try {
      const raw = response.headers.get(name);
      if (raw === null) return "absent";
      if (typeof raw !== "string" || raw.length > HTTP_HEADER_CHARACTER_LIMIT
        || /[^\t\x20-\x7e]/u.test(raw)) return "invalid";
      return classify(raw.replace(/^[\t ]+|[\t ]+$/gu, ""));
    } catch {
      return "unavailable";
    }
  };
  // Derive only the trusted configured literal; never normalize an observed ID.
  const separator = selector.lastIndexOf(":");
  const expectedModel = selector.slice(0, separator);
  const expectedProvider = selector.slice(separator + 1);
  return Object.freeze({
    mediaType: observe("content-type", (value) => {
      const match = /^([^/;\t ]+)\/([^/;\t ]+)(?:[\t ]*;[\t\x20-\x7e]*)?$/u.exec(value);
      if (match === null || !HTTP_TOKEN.test(match[1]) || !HTTP_TOKEN.test(match[2])) return "invalid";
      const media = `${match[1]}/${match[2]}`.toLowerCase();
      if (media === "application/json") return "json";
      if (media === "text/plain") return "text";
      if (media === "text/html") return "html";
      return "other";
    }),
    allow: observe("allow", (value) => {
      if (value === "") return "empty";
      const methods = value.split(",").map((method) => method.replace(/^[\t ]+|[\t ]+$/gu, ""));
      // Empty list members are permitted by HTTP list syntax. A bounded list
      // still distinguishes the case-sensitive POST token from arbitrary text.
      if (methods.length > 32 || methods.some((method) => method !== "" && !HTTP_TOKEN.test(method))) {
        return "invalid";
      }
      if (methods.every((method) => method === "")) return "empty";
      return methods.includes("POST") ? "includes-POST" : "excludes-POST";
    }),
    routerRoute: observe("x-router-route", (value) => value ? "present" : "invalid"),
    routerModel: observe("x-router-model", (value) => {
      if (!value || /[\t ]/u.test(value)) return "invalid";
      if (value === selector) return "expected-selector";
      if (value === expectedModel) return "expected-model";
      if (role === "verifier" && value === VERIFIER_MAPPED_MODEL) return "mapped-model";
      return "other";
    }),
    inferenceProvider: observe("x-inference-provider", (value) => {
      if (!value || /[\t ]/u.test(value)) return "invalid";
      return value === expectedProvider ? "expected" : "other";
    }),
  });
}

export const LATTICE_PROVIDER_CALL_TIMEOUT_MS = 120_000;
const LATTICE_PROVIDER_ANALYSIS_CALL_TIMEOUT_MS = 300_000;
const LATTICE_PROVIDER_VERIFICATION_CALL_TIMEOUT_MS = 180_000;
export const LATTICE_PROVIDER_REQUEST_BYTE_LIMIT = 1_048_576;
export const LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT = 262_144;
export const LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT = 128_000;

const REMOTE_ROLES = new Set(Object.keys(LATTICE_REMOTE_MODELS));
const REQUESTED_MODES = new Set(["auto", "operative", "experiential"]);
const RESPONSE_FORMATS = new Set(["json_object", "json_schema"]);
const MALFORMED_SUBTYPE_SET = new Set(LATTICE_PROVIDER_MALFORMED_SUBTYPES);
const FINISH_REASON_SET = new Set(LATTICE_PROVIDER_FINISH_REASONS);
const SIZE_BUCKET_SET = new Set(LATTICE_PROVIDER_SIZE_BUCKETS);
const COMPLETION_TOKEN_BUCKET_SET = new Set(LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS);
const ANALYSIS_ORIGIN_SET = new Set(LATTICE_ANALYSIS_DIAGNOSTIC_ORIGINS);
const ANALYSIS_VALIDATION_CATEGORY_SET = new Set(LATTICE_ANALYSIS_VALIDATION_CATEGORIES);
const PROVIDER_DIAGNOSTICS = new WeakMap();
const QUALIFICATION_USAGE = new WeakMap();
const QUALIFICATION_USAGE_OBSERVER = Symbol("qualification-usage-observer");
export const LATTICE_QUALIFICATION_USAGE_TOKEN_LIMIT_PER_CALL = 1_048_576;
export const LATTICE_QUALIFICATION_USAGE_TOKEN_LIMIT_AGGREGATE = 33_554_432;

export function getLatticeQualificationUsage(adapter) {
  const usage = QUALIFICATION_USAGE.get(adapter);
  if (!usage) return null;
  if (usage.budget.used === 0 || usage.reportedCalls !== usage.budget.used) return Object.freeze({ status: "unavailable" });
  return Object.freeze({ status: "complete", generator: Object.freeze({ ...usage.generator }), verifier: Object.freeze({ ...usage.verifier }) });
}

function providerReportedUsage(envelope) {
  const usage = envelope?.usage;
  if (!record(usage)) return null;
  const bounded = (value) => Number.isSafeInteger(value) && value >= 0 && value <= LATTICE_QUALIFICATION_USAGE_TOKEN_LIMIT_PER_CALL;
  if (!bounded(usage.prompt_tokens) || !bounded(usage.completion_tokens)) return null;
  const total = usage.prompt_tokens + usage.completion_tokens;
  if (Object.hasOwn(usage, "total_tokens") && usage.total_tokens !== total) return null;
  return Object.freeze({ promptTokens: usage.prompt_tokens, completionTokens: usage.completion_tokens });
}

export function getLatticeProviderStrictMessageShape(error) {
  const diagnostic = PROVIDER_DIAGNOSTICS.get(error);
  return diagnostic?.finishReason === "stop"
    && providerStrictMessageShapeIsConsistent(diagnostic.subtype, diagnostic.strictMessageShape)
    ? diagnostic.strictMessageShape : null;
}

export function getLatticeProviderOutputLimitShape(error) {
  const diagnostic = PROVIDER_DIAGNOSTICS.get(error);
  return diagnostic?.finishReason === "length" && isClosedProviderOutputLimitShape(diagnostic.outputLimitShape)
    ? diagnostic.outputLimitShape : null;
}
const ANALYSIS_DECODER_FAILURE_CATEGORY_SET = new Set([
  "response-shape",
  "passage-coverage",
  "capacity",
  "evidence",
  "relation",
  "ambiguity",
  "conformance",
]);
const ANALYSIS_DECODER_FAILURES = new WeakMap();
const JSON_HEADERS = Object.freeze({
  Accept: "application/json",
  "Content-Type": "application/json",
});
const PROVIDER_JSON_CONTENT_TYPE = /^application\/json(?:\s*;.*)?$/iu;
const ANALYSIS_CONFORMANCE_ITEM_LIMIT = 5;
const ANALYSIS_LINK_ITEM_LIMIT = LATTICE_BATCH_ATOM_LIMIT;
const ANALYSIS_MAX_OUTPUT_TOKENS = 2_048;
const ANALYSIS_MIN_OUTPUT_TOKENS = 768;
const ANALYSIS_OUTPUT_TOKEN_STEP = 256;
const CANDIDATE_MAX_OUTPUT_TOKENS = 800;
// Exhaustive allocation of the supported 4-passage, 24-atom, 72-evidence,
// 5-conformance-check, 24-issue production contract measures at most 729
// reviewed-tokenizer tokens minified, 742 in compact native-tool form, 1,313
// with conventional two-space formatting, and 1,326 in pretty native-tool form.
// The 2,048-token limit is the smallest 256-token step retaining at least a
// 50-percent margin over that complete legal maximum:
// ceil((1.5 * 1,326) / 256) * 256. It leaves 722 repository-tokenizer tokens
// (54.45 percent) above the legal maximum. A retained predecessor-wire live run
// at 2,048 tokens ended with finish_reason=length without a complete legal
// arguments object, so it does not size this wire. A broader decoder-valid but
// nonproduction sensitivity fixture measures 1,386 pretty native-tool tokens.
const VERIFICATION_MAX_OUTPUT_TOKENS = 2_048;
const CERTIFICATION_MAX_OUTPUT_TOKENS = 520;
const REPAIR_MAX_OUTPUT_TOKENS = 800;
export const LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS = Object.freeze({
  analysis: ANALYSIS_MAX_OUTPUT_TOKENS,
  candidate: CANDIDATE_MAX_OUTPUT_TOKENS,
  verification: VERIFICATION_MAX_OUTPUT_TOKENS,
  certification: CERTIFICATION_MAX_OUTPUT_TOKENS,
  repair: REPAIR_MAX_OUTPUT_TOKENS,
});
export const LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL = Math.max(
  ...Object.values(LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS),
);
export const LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST =
  LATTICE_LONG_JOB_POLICY.providerCallLimit * LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL;
// Certification identifiers are host-generated ASCII. This conservative
// adapter-boundary guard also covers valid fitted requests that the production
// orchestrator does not generate, without consuming the full 520-token budget.
export const LATTICE_CERTIFICATION_WIRE_CHARACTER_LIMIT = 440;
const CERTIFICATION_WIRE_ID_PATTERN = /^[A-Za-z0-9:._-]+$/u;

function fixedTuple(...items) {
  return Object.freeze({
    type: "array",
    minItems: items.length,
    maxItems: items.length,
    prefixItems: Object.freeze(items),
  });
}

const INTERNAL_ANALYSIS_PASSAGE_SCHEMA = REANALYSIS_SCHEMA.properties.passages.items;
const INTERNAL_ANALYSIS_ATOM_SCHEMA = INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.atoms.items;
const INTERNAL_ANALYSIS_LINK_SCHEMA = INTERNAL_ANALYSIS_ATOM_SCHEMA.properties.links.items;
const INTERNAL_ANALYSIS_ASSERTION_SCHEMA =
  INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.conformanceAssertions.items;
const ANALYSIS_DOCUMENT_KINDS = Object.freeze([
  ...REANALYSIS_SCHEMA.properties.documentKind.enum,
]);
const ANALYSIS_LAYERS = Object.freeze([
  ...INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.layer.enum,
]);
const ANALYSIS_DISPOSITIONS = Object.freeze([
  ...INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.disposition.enum,
]);
const ANALYSIS_ATOM_KINDS = Object.freeze([
  ...INTERNAL_ANALYSIS_ATOM_SCHEMA.properties.kind.enum,
]);
const ANALYSIS_PRIORITIES = Object.freeze([
  ...INTERNAL_ANALYSIS_ATOM_SCHEMA.properties.priority.enum,
]);
const ANALYSIS_PRESERVATIONS = Object.freeze([
  ...INTERNAL_ANALYSIS_ATOM_SCHEMA.properties.preservation.enum,
]);
const ANALYSIS_RELATIONS = Object.freeze([
  ...INTERNAL_ANALYSIS_LINK_SCHEMA.properties.relation.enum,
]);
function wireEnumIndexSchema(values) {
  return Object.freeze({ type: "integer", minimum: 0, maximum: values.length - 1 });
}
const ANALYSIS_WIRE_LINK_SCHEMA = fixedTuple(
  Object.freeze({ type: "integer", minimum: 0 }),
  wireEnumIndexSchema(ANALYSIS_RELATIONS),
  Object.freeze({ type: "integer" }),
);
const ANALYSIS_WIRE_ATOM_SCHEMA = fixedTuple(
  wireEnumIndexSchema(ANALYSIS_ATOM_KINDS),
  wireEnumIndexSchema(ANALYSIS_PRIORITIES),
  wireEnumIndexSchema(ANALYSIS_PRESERVATIONS),
  Object.freeze({
    type: "array",
    minItems: 1,
    maxItems: 3,
    items: Object.freeze({ type: "integer", minimum: 0 }),
  }),
);
const ANALYSIS_WIRE_PASSAGE_SCHEMA = fixedTuple(
  wireEnumIndexSchema(ANALYSIS_LAYERS),
  wireEnumIndexSchema(ANALYSIS_DISPOSITIONS),
  Object.freeze({
    ...INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.atoms,
    items: ANALYSIS_WIRE_ATOM_SCHEMA,
  }),
  Object.freeze({
    type: "array",
    minItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT,
    maxItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT,
    items: Object.freeze({ type: "string", minLength: 1 }),
  }),
);
const ANALYSIS_WIRE_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: Object.freeze({
    d: wireEnumIndexSchema(ANALYSIS_DOCUMENT_KINDS),
    p: Object.freeze({
      ...REANALYSIS_SCHEMA.properties.passages,
      items: ANALYSIS_WIRE_PASSAGE_SCHEMA,
    }),
    l: Object.freeze({
      type: "array",
      maxItems: ANALYSIS_LINK_ITEM_LIMIT,
      items: ANALYSIS_WIRE_LINK_SCHEMA,
    }),
  }),
  required: Object.freeze(["d", "p", "l"]),
});
function analysisWireGuide(positionAnchors, assessSource = false, namedDocumentKind = false) {
  // The ordinary indexed wire already receives the host derivation rules
  // and strict response contract. Keep its positional legend alongside the
  // schema enums, without repeating those instructions for each tuple.
  if (!positionAnchors && !assessSource && !namedDocumentKind) {
    return [
      "Minify the mandatory d/p/l index layout. No IDs, long keys, free text, Markdown or explanations.",
      `Zero-based indices. d indexes document kinds [${ANALYSIS_DOCUMENT_KINDS.join(",")}]. p lists one tuple per passage in order. l lists document links.`,
      `Passage [layer,disposition,atoms,criterion masks]. Layers [${ANALYSIS_LAYERS.join(",")}]. Dispositions [${ANALYSIS_DISPOSITIONS.join(",")}].`,
      `Atom [kind,priority,preservation,evidence positions]. Kinds [${ANALYSIS_ATOM_KINDS.join(",")}]. Priorities [${ANALYSIS_PRIORITIES.join(",")}]. Preservation [${ANALYSIS_PRESERVATIONS.join(",")}].`,
      `Link [source atom,relation,target]. Relations [${ANALYSIS_RELATIONS.join(",")}]. Index atoms in global passage/atom order. Targets >=0 index emitted atoms, -1,-2,... the supplied ledger in order. Only existing endpoints. No self-links or typed duplicates.`,
      "Use the smallest complete atom graph allowed by the fitted cap. Cite 1-3 distinct ascending evidence positions per atom. Cover all positions per passage.",
      "Five fitted binary masks in evidence order, four universal criteria then one layer criterion. All zero for rewrite. For retention each must be nonempty and together cover all evidence.",
      "Use equivalent or implicit unless all selectable evidence is literal. Host derives ambiguity from ambiguity or uncertainty kinds.",
    ].join("\n");
  }
  const kindGuide = namedDocumentKind
    ? "Write the whole document’s genre in d using its exact name. Judge the document’s purpose, including instructions directed to its reader."
    : "Root d is the zero-based document-kind index";
  return [
    "Return one minified private analysis instance using only the mandatory d/p/l index layout; never echo the schema.",
    `${kindGuide} [${ANALYSIS_DOCUMENT_KINDS.join(",")}]. Root p contains one ${assessSource ? "assessment object" : "passage tuple"} per supplied passage in supplied order. Root l contains the document link tuples. Passage and atom IDs are host-generated and must not be emitted.`,
    assessSource
      ? `Each passage is an object with layer, atoms, evidence and meets, in that order. Layer indices are [${ANALYSIS_LAYERS.join(",")}]. Atoms are the fitted atom tuples. Read the continuous original before assessing it. ${LATTICE_COMPACT_ANALYSIS_HOST_DERIVATION_INSTRUCTION}`
      : `Passage tuple positions 0-3: [layer index,disposition index,atom tuples,criterion evidence masks]. Layer indices are [${ANALYSIS_LAYERS.join(",")}]; disposition indices are [${ANALYSIS_DISPOSITIONS.join(",")}]. ${LATTICE_COMPACT_ANALYSIS_HOST_DERIVATION_INSTRUCTION}`,
    `Atom tuple positions 0-3: [kind index,priority index,preservation index,evidence positions]. Kind indices are [${ANALYSIS_ATOM_KINDS.join(",")}]; priority indices are [${ANALYSIS_PRIORITIES.join(",")}]; preservation indices are [${ANALYSIS_PRESERVATIONS.join(",")}]. The host derives each atom value from its selected source evidence.`,
    `Each l tuple is [source atom position,relation index,target position]. Atom positions use global passage/atom order. Relation indices are [${ANALYSIS_RELATIONS.join(",")}]. Nonnegative targets select emitted atoms; -1 selects the first supplied ledger atom, -2 the second, and so on. Select only existing non-self positions and never repeat a typed link.`,
    positionAnchors
      ? "Evidence positions start at zero in supplied order. In a passage with fitted evidence anchors, atom 0 starts with evidence 0, atom 1 with evidence 1, and so on through the fitted prefix. Classify what that source record means. Each atom may also select other evidence supporting the same unit, up to three distinct records total. Put the fixed position first and the others in ascending order. Add further atoms for distinct meanings when needed. Across all atoms, include every source span and nested annotation. For retention, assess the actual wording against all five criteria. Choose rewrite when meeting a criterion requires changing the wording."
      : "Evidence positions are zero-based in exact supplied evidence order. List each atom's one to three unique positions in ascending order, and cover every supplied evidence position across the passage's atoms.",
    ...(positionAnchors ? [
      `The first four mask positions in order are ${LATTICE_CONFORMANCE_CRITERIA.universal.join(", ")}. Check commitments, relations, clarity, and distracting ornament in the existing wording.`,
      `The fifth mask depends on the chosen layer: ${ANALYSIS_LAYERS.map((layer) => `${layer}=${LATTICE_CONFORMANCE_CRITERIA[layer][0]}`).join("; ")}.`,
      ...(assessSource ? [] : ["Cite wording that demonstrates each criterion. If the wording needs work on any criterion or evidence is missing, choose rewrite with five zero masks."]),
    ] : []),
    assessSource
      ? "For every passage first fill evidence: five fitted span masks citing the words relevant to each judgment, including any weakness. Then fill meets: five bits in the same order. Mark 1 when the original wording demonstrates that criterion, and 0 when it falls short or lacks evidence. A 0 identifies a reason to edit. The five positive criteria together must account for the whole passage to propose keeping it. Subordination, a clear conditional, deliberate ambiguity and literary voice can already do their job. Examine the actual relationship and its expression."
      : "The five criterion masks use this order: the four universal criteria followed by the selected layer criterion. Each mask is a fitted binary string in evidence order. A rewrite uses five all-zero masks. A retain-if-conformant plan gives every criterion a nonempty selection and the five masks jointly cover every evidence position.",
    "Ordinary evidence uses equivalent or implicit preservation; exact is available only when every selectable evidence record is literal. Ambiguity membership is derived from emitted ambiguity or uncertainty kinds.",
    "Use the smallest complete atom graph allowed by the fitted cap. Carry source meaning through evidence positions. Emit no identifiers, free text, long field names, Markdown, explanations, schema text, or prose outside the object.",
  ].join("\n");
}

const ANALYSIS_WIRE_GUIDE = analysisWireGuide(false);
const NAMED_DOCUMENT_KIND_GUIDE = analysisWireGuide(false, false, true);
const LONG_ANALYSIS_WIRE_GUIDE = analysisWireGuide(true);
const SOURCE_ASSESSMENT_GUIDE = analysisWireGuide(true, true);
const ASSESSMENT_NODES_GUIDE = [
  `Return d (index in [${ANALYSIS_DOCUMENT_KINDS.join(",")}]) and the named passage rows from rowLayout. Each row has layer (index in [${ANALYSIS_LAYERS.join(",")}]), atoms, evidence and meets. Use the fewest atoms that cover every source record and distinct commitment.`,
  `Each atom has kind, priority and preservation (indices in [${ANALYSIS_ATOM_KINDS.join(",")}], [${ANALYSIS_PRIORITIES.join(",")}] and [${ANALYSIS_PRESERVATIONS.join(",")}]), plus evidence. Each 1 in its evidence mask selects one supporting source record, up to three. Where an anchor is required, atom i must select record i. A single allowed atom covers all records. Reserve exact preservation for literal evidence.`,
  `Row evidence contains five masks in order, first for ${LATTICE_CONFORMANCE_CRITERIA.universal.join(", ")}, then the layer's criterion (${ANALYSIS_LAYERS.map(layer => `${layer}=${LATTICE_CONFORMANCE_CRITERIA[layer][0]}`).join("; ")}). Cite specific wording for a strength or weakness. Row meets gives one bit for each criterion in the same order. Mark 1 only for a demonstrated strength. Retention requires five positives supported across the whole passage.`,
  "Emit only the named rows for the current passages. As soon as every row is present, close the JSON object. Relationships are requested separately.",
].join("\n");
const ASSESSMENT_SCALAR_GUIDE = [
  `Return d (index in [${ANALYSIS_DOCUMENT_KINDS.join(",")}]) and each named p row in rowLayout. layer is its index in [${ANALYSIS_LAYERS.join(",")}]. Each row has three space-free strings: atoms, evidence and meets.`,
  `Write an atom as kind:priority:preservation:positions with indices in [${ANALYSIS_ATOM_KINDS.join(",")}], [${ANALYSIS_PRIORITIES.join(",")}] and [${ANALYSIS_PRESERVATIONS.join(",")}]. Separate atoms with a semicolon. Cite one to three distinct zero-based record positions joined by +. For example, 0+2 cites records zero and two. Start atom i with record i when rowLayout requires an anchor. A single allowed atom cites every record in order. The five criterion masks in evidence still use bits. Use exact preservation only for literal evidence.`,
  `evidence holds five record-width bit masks separated by a slash. They cite the wording for ${LATTICE_CONFORMANCE_CRITERIA.universal.join(", ")} and the layer criterion (${ANALYSIS_LAYERS.map(layer => `${layer}=${LATTICE_CONFORMANCE_CRITERIA[layer][0]}`).join(", ")}). meets is five bits in the same order. Give a positive bit only with supporting wording. Account for every source record and commitment. Finish at the closing brace.`,
].join("\n");
const ASSESSMENT_LINKS_GUIDE = `Return exactly {"l":[...]} with a finite list of [source position, relation index, target position] triples. Relation indices in order: [${ANALYSIS_RELATIONS.join(",")}]. Read nonnegative positions from localAtoms. Target -1 refers to the first previousLedger row, -2 to the second, and so on. Emit only supported non-self links, once each. Use [] when there are none.`;

function analysisWireMessages(request, longRegisterSelection = false, relationAtomCount = null, assessDialogue = false, assessSource = false) {
  return analysisMessages(request, { responseDialect: "compact-wire-v2", longRegisterSelection, relationAtomCount, assessDialogue, assessSource });
}

const INTERNAL_VERIFICATION_PASSAGE_SCHEMA = VERIFICATION_SCHEMA.properties.passages.items;
const INTERNAL_VERIFICATION_CRITERION_SCHEMA =
  INTERNAL_VERIFICATION_PASSAGE_SCHEMA.properties.criterionChecks.items;
const INTERNAL_VERIFICATION_ISSUE_SCHEMA = VERIFICATION_SCHEMA.properties.issues.items;
const VERIFICATION_DECISIONS = Object.freeze([...VERIFICATION_SCHEMA.properties.decision.enum]);
const VERIFICATION_GATES = Object.freeze([...VERIFICATION_SCHEMA.properties.failedGates.items.enum]);
const VERIFICATION_PASSAGE_CHECKS = Object.freeze([
  ...INTERNAL_VERIFICATION_PASSAGE_SCHEMA.properties.failedChecks.items.enum,
]);
const VERIFICATION_LAYERS = Object.freeze([
  ...INTERNAL_VERIFICATION_PASSAGE_SCHEMA.properties.independentLayer.enum,
]);
const VERIFICATION_ISSUE_CHECKS = Object.freeze([
  ...INTERNAL_VERIFICATION_ISSUE_SCHEMA.properties.check.enum,
]);
// This fixed crosswalk describes three different index spaces. It contains no
// observed failure, selected bit, issue default, or independent review result.
const VERIFICATION_ISSUE_CHECK_BINDINGS = Object.freeze(VERIFICATION_ISSUE_CHECKS.map((check, index) => {
  const gatePosition = VERIFICATION_GATES.indexOf(check);
  const passageCheckPosition = VERIFICATION_PASSAGE_CHECKS.indexOf(check);
  return Object.freeze({
    index,
    check,
    gatePosition: gatePosition < 0 ? null : gatePosition,
    passageCheckPosition: passageCheckPosition < 0 ? null : passageCheckPosition,
  });
}));
const WIRE_MASK_PLACEHOLDER_SCHEMA = Object.freeze({ type: "string", minLength: 1 });
function wireBitMaskSchema(width, { requireSelection = false } = {}) {
  if (!Number.isSafeInteger(width) || width < 1) {
    throw new TypeError("The Lattice provider received an invalid wire-mask width.");
  }
  return Object.freeze({
    type: "string",
    minLength: width,
    maxLength: width,
    pattern: requireSelection ? "^[01]*1[01]*$" : `^[01]{${width}}$`,
  });
}

function providerReviewJsonSchema(value) {
  if (Array.isArray(value)) return value.map(providerReviewJsonSchema);
  if (!record(value)) return value;
  const projected = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, providerReviewJsonSchema(item)]));
  const width = value.minLength;
  if (value.type !== "string" || !Number.isSafeInteger(width) || width < 1 || value.maxLength !== width) return projected;
  // Retain the inherited pattern-only compatibility projection, as with
  // analysisWireBitMaskSchema. This does not identify the provider's compiler or
  // prove hosted grammar support. Keep internal schema and decoder unchanged.
  // Partition nonempty binary masks by the first 1: every branch has the exact
  // fitted width, preserving the same legal fixed-width binary masks.
  if (value.pattern === "^[01]*1[01]*$") {
    projected.pattern = `^(?:${Array.from({ length: width }, (_, index) =>
      `0{${index}}1[01]{${width - index - 1}}`).join("|")})$`;
  } else if (value.pattern !== `^[01]{${width}}$` && value.pattern !== `^[012]{${width}}$`) {
    return projected;
  }
  delete projected.minLength;
  delete projected.maxLength;
  return projected;
}

function closedWireObject(properties) {
  const frozenProperties = Object.freeze(properties);
  return Object.freeze({
    type: "object",
    additionalProperties: false,
    properties: frozenProperties,
    required: Object.freeze(Object.keys(frozenProperties)),
  });
}

function analysisWireBitMaskSchema(width) {
  if (!Number.isSafeInteger(width) || width < 1) {
    throw new TypeError("The Lattice provider received an invalid analysis wire-mask width.");
  }
  // Retain the existing provider-facing exact-width pattern projection:
  // some grammar converters reject pattern combined with minLength/maxLength.
  // This does not identify the current provider's grammar implementation.
  // decodeAnalysisWire independently enforces the same
  // width and binary alphabet before the value can reach the host schema.
  return Object.freeze({
    type: "string",
    pattern: `^[01]{${width}}$`,
  });
}
const VERIFICATION_WIRE_CRITERION_SCHEMA = closedWireObject({
  v: INTERNAL_VERIFICATION_CRITERION_SCHEMA.properties.passed,
  s: WIRE_MASK_PLACEHOLDER_SCHEMA,
});
const VERIFICATION_WIRE_CONFORMANCE_SCHEMA = closedWireObject({
  v: INTERNAL_VERIFICATION_PASSAGE_SCHEMA.properties.conformanceConfirmed,
  s: WIRE_MASK_PLACEHOLDER_SCHEMA,
  k: Object.freeze({ type: "array", items: VERIFICATION_WIRE_CRITERION_SCHEMA }),
});
const VERIFICATION_WIRE_PASSAGE_SCHEMA = closedWireObject({
  a: WIRE_MASK_PLACEHOLDER_SCHEMA,
  u: Object.freeze({ type: "boolean" }),
  s: WIRE_MASK_PLACEHOLDER_SCHEMA,
  f: wireBitMaskSchema(VERIFICATION_PASSAGE_CHECKS.length),
  l: Object.freeze({ type: "integer", minimum: 0, maximum: VERIFICATION_LAYERS.length - 1 }),
  x: WIRE_MASK_PLACEHOLDER_SCHEMA,
  y: WIRE_MASK_PLACEHOLDER_SCHEMA,
  c: VERIFICATION_WIRE_CONFORMANCE_SCHEMA,
});
const VERIFICATION_WIRE_ISSUE_SCHEMA = closedWireObject({
  c: Object.freeze({ type: "integer", minimum: 0, maximum: VERIFICATION_ISSUE_CHECKS.length - 1 }),
  p: Object.freeze({
    type: "integer",
    minimum: -1,
    maximum: VERIFICATION_SCHEMA.properties.passages.maxItems - 1,
  }),
});
const VERIFICATION_WIRE_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: Object.freeze({
    d: Object.freeze({ type: "integer", minimum: 0, maximum: VERIFICATION_DECISIONS.length - 1 }),
    g: wireBitMaskSchema(VERIFICATION_GATES.length),
    p: closedWireObject({}),
    i: Object.freeze({
      ...VERIFICATION_SCHEMA.properties.issues,
      items: VERIFICATION_WIRE_ISSUE_SCHEMA,
    }),
  }),
  required: Object.freeze(["d", "g", "p", "i"]),
});
const ATOM_STATUS_NAMES = Object.freeze(["preserved", "missing", "unaccounted"]);

function verificationWireGuide(fields, namedLayer = false, namedAccounting = false) {
  return [
    namedAccounting ? LATTICE_NAMED_ATOM_LAYOUT_INSTRUCTION : LATTICE_VERIFICATION_MASK_LAYOUT_INSTRUCTION,
    namedAccounting ? "Return one complete minified object with exactly g, p, i and d. Include every passage on every verdict and keep an empty i as []." : `Return one minified private verification instance with exactly the four root fields ${fields}; never echo the schema. Keep i as [] when no additional issue is needed, never omit it. Return every fitted passage record completely for every decision, including repair and reject.`,
    `Root d is ${namedAccounting ? "one of" : "the zero-based decision index"} [${VERIFICATION_DECISIONS.join(",")}]. Root g is the ${VERIFICATION_GATES.length}-character failed-gate bit string in this order: [${VERIFICATION_GATES.join(",")}].`,
    "Set d to accept only when every reported gate and passage condition passes. Repair or reject requires at least one actual failed condition represented by g or a passage record; never invent a failure to justify a negative decision.",
    `Root p is the fitted object whose numeric keys are supplied passage positions. Each passage is {a,u,s,f,l,x,y,c}: ${namedAccounting ? "ordered atom-status names" : "atom-status digits"}, unsupported-meaning boolean, unmodeled-span bit string, failed-check bit string, independent-layer ${namedLayer ? "name" : "index"}, layer-evidence atom bit string, layer-evidence span bit string, and conformance object.`,
    `${namedAccounting ? "In a, mark each commitment preserved, missing or unaccounted, in order." : "Atom-status digits use supplied atom order: 1 checked, 2 missing, 0 unaccounted."} Failed-check mask order: [${VERIFICATION_PASSAGE_CHECKS.join(",")}]. ${namedLayer ? "Write the independent register in l as one exact name" : "Layer indices are zero-based in this order"}: [${VERIFICATION_LAYERS.join(",")}].`,
    "Every bit string uses supplied order and exact fitted width; 1 selects an item. Layer-support masks x and y each contain at least one 1, even for repair or reject. x selects supplied atoms supporting the independent layer; y selects source spans grounded by those atoms. Never select unsupported evidence merely to make a mask nonempty. Conformance c is {v,s,k}: unchanged-source retention confirmed, conformance-span bit string, and criterion checks in fitted order. It is not candidate quality or layer support. Each criterion check is {v,s}: passed and evidence-span bit string. Rewrites use {v:false,s:all-zero,k:[]}, matching wireLayout conformance.fixedProtocolValue; this emptiness applies only to c, never to x or y.",
    "The unmodeled-span mask selects at most 12 positions. Every passed criterion selects at least one evidence bit.",
    LATTICE_VERIFICATION_ISSUE_WIRE_INSTRUCTION,
    `Issue check index order: [${VERIFICATION_ISSUE_CHECKS.join(",")}]. Emit no source identifiers, long-form host field names, explanations, schema text, or whitespace after the closing brace.`,
  ].join("\n");
}

const VERIFICATION_WIRE_GUIDE = verificationWireGuide("d, g, p, and i");
const VERIFICATION_ALIGNMENT_GUIDE = verificationWireGuide("g, p, i, and d");
const NAMED_REGISTER_GUIDE = verificationWireGuide("g, p, i, and d", true);
const NAMED_ACCOUNTING_GUIDE = verificationWireGuide("g, p, i, and d", true, true);
const PAIR_GUIDE_PREFIX = "Key the two results by batchId. Apply these rules separately inside each result.\n";
const PAIRED_VERIFICATION_GUIDE = PAIR_GUIDE_PREFIX + NAMED_REGISTER_GUIDE;
const PAIRED_ACCOUNTING_GUIDE = PAIR_GUIDE_PREFIX + NAMED_ACCOUNTING_GUIDE;

function verificationWireMessages(request, wireLayout, wireCorrection, missingPositions, assessDialogue = false) {
  return verificationMessages(request, { responseDialect: "compact-wire-v2", wireLayout, wireCorrection, missingPositions, assessDialogue });
}

function verificationWireCorrectionForRequest(request) {
  const correction = getLatticeVerificationCorrection(request);
  if (correction) return correction;
  const diagnostic = stageCorrectionRequestDiagnostic(request);
  if (diagnostic?.boundary !== "wire-decoder") return null;
  if (["V06L", "V12L", "V13L", "V14L", "V14LE", "V14LS", "V14LG", "V16L", "V17L", "V18L", "V23L"].includes(diagnostic.rule)) {
    return "mask-width";
  }
  if (["V01F", "V02F", "V07F", "V09F", "V21F", "V24F"].includes(diagnostic.rule)) return "field-set";
  if (["V16M", "V17M"].includes(diagnostic.rule)) return "layer-support";
  if (diagnostic.rule === "V19") return "retained-conformance";
  if (diagnostic.rule === "V24O") return "issue-object";
  return null;
}

const CERTIFICATION_CHECK_NAMES = Object.freeze([
  ...DOCUMENT_CERTIFICATION_SCHEMA.properties.checks.required,
]);
const CERTIFICATION_DECISIONS = Object.freeze([
  ...DOCUMENT_CERTIFICATION_SCHEMA.properties.decision.enum,
]);
const CERTIFICATION_WIRE_CHECKS_SCHEMA = Object.freeze({
  type: "array",
  minItems: CERTIFICATION_CHECK_NAMES.length,
  maxItems: CERTIFICATION_CHECK_NAMES.length,
  items: Object.freeze({ type: "boolean" }),
});
const CERTIFICATION_WIRE_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: Object.freeze({
    c: DOCUMENT_CERTIFICATION_SCHEMA.properties.certificateId,
    o: DOCUMENT_CERTIFICATION_SCHEMA.properties.obligationIds,
    d: Object.freeze({ type: "integer", minimum: 0, maximum: CERTIFICATION_DECISIONS.length - 1 }),
    k: CERTIFICATION_WIRE_CHECKS_SCHEMA,
    i: Object.freeze({
      type: "array",
      maxItems: DOCUMENT_CERTIFICATION_SCHEMA.properties.issues.maxItems,
      items: Object.freeze({ type: "integer", minimum: 0, maximum: CERTIFICATION_CHECK_NAMES.length - 1 }),
    }),
  }),
  required: Object.freeze(["c", "o", "d", "k", "i"]),
});
const CERTIFICATION_WIRE_GUIDE = [
  "Return one minified private document-certification instance using only the mandatory c/o/d/k/i layout; never echo the schema.",
  `Root c is the exact certificate ID, o contains every exact obligation ID once in supplied order, d is the zero-based decision index [${CERTIFICATION_DECISIONS.join(",")}], k is the fixed-length boolean check array, and i lists only zero-based failed-check indices.`,
  `Check array order: [${CERTIFICATION_CHECK_NAMES.join(",")}].`,
  "Root i contains no duplicate index, and every listed index points to false in k. Keep i empty on acceptance. Emit no long-form host field names, explanations, issue prose, schema text, or whitespace after the closing brace.",
].join("\n");

// Keep model-written claims attached to the exact passage and graph revision.
// A missing, foreign or duplicate claim must still reach the ordinary host check.
function longDraftClaims(analysis) {
  let position = 0;
  const idsByPassage = new Map();
  const keys = analysis.passages.map(({ passageId, atoms }) => {
    const ids = new Map(atoms.map(atom => [String.fromCharCode(65 + position++), atom.id]));
    idsByPassage.set(passageId, ids);
    return [passageId, [...ids.keys()]];
  });
  return { keys, idsByPassage };
}

function expandLongDraftClaims(candidate, claims) {
  if (!record(candidate) || !Array.isArray(candidate.passages)) return candidate;
  return { ...candidate, passages: candidate.passages.map(passage => {
    const ids = claims.idsByPassage.get(passage?.passageId);
    if (!ids || !Array.isArray(passage.preservedAtomIds)) return passage;
    return { ...passage, preservedAtomIds: passage.preservedAtomIds.map(key => ids.get(key) ?? key) };
  }) };
}

// Leave every fixed character in host custody when a quoted passage has a
// bounded editable clause. A different passage can still need a full rewrite.
function writableQuoteSlot(source, group) {
  if (!group || group.directionFrames?.length || group.literalAnnotations?.length
    || !group.spans.some(span => span.kind === "literal" && span.literalType === "protected-dialogue")
    || group.spans.map(span => span.text).join("") !== source.text) return null;
  const runs = [];
  let offset = 0;
  for (const span of group.spans) {
    if (span.kind === "source") {
      if (runs.at(-1)?.end === offset) runs.at(-1).end += span.text.length;
      else runs.push({ start: offset, end: offset + span.text.length });
    }
    offset += span.text.length;
  }
  const slots = runs.map(({ start, end }) => {
    const raw = source.text.slice(start, end);
    const text = raw.trim();
    return { start: start + raw.length - raw.trimStart().length, text, words: countLatticeWords(text) };
  }).filter(slot => slot.words > 0);
  // Edit a single clause. Multiple writable regions or structural boundaries
  // use the complete-passage contract, which can express all required changes.
  if (slots.length !== 1) return null;
  const slot = slots[0];
  if (slot.words > 32 || slot.text.length > 240 || /[\r\n\u2028\u2029]/u.test(slot.text)) return null;
  return { before: source.text.slice(0, slot.start), editable: slot.text, after: source.text.slice(slot.start + slot.text.length) };
}

const proseSentences = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("und", { granularity: "sentence" }) : null;
const proseWords = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("und", { granularity: "word" }) : null;

// A passive action with a particle can specify how a physical change was
// made. When another clause is available, edit it and keep that observation.
function independentMethodWindow(sentence) {
  const method = /\b(?:been|being|was|were|is|are|got)\s+(?:[\p{L}]+ly\s+)?(?:[\p{L}]+ed|cut|torn|sawn|ground|split|broken|swept|struck)\s+(?:out|off|away|apart|through)\b/iu.exec(sentence);
  if (!method) return null;
  const join = /,\s+(?:and|but|while|whereas)\s+/iu.exec(sentence);
  if (!join) return null;
  const finalMark = sentence.match(/[.!?]+$/u)?.[0].length ?? 0;
  const start = method.index < join.index ? join.index + join[0].length : 0;
  const end = method.index < join.index ? sentence.length - finalMark : join.index;
  const otherClause = sentence.slice(start, end);
  if (countLatticeWords(otherClause) < 4) return null;
  // A final verb and directional phrase can be reworded while the subject's
  // description (including its material or markings) stays in the source.
  const relation = /\b[\p{L}'’-]+\s+(?:towards?|into|onto|across|along|beside|beneath)\s+[^,;:.!?]+$/iu.exec(otherClause);
  return [start + (relation?.index ?? 0), end];
}

// When prose has a complete sentence to edit, keep both joins outside it.
// A partial first or last sentence can belong to an adjoining work unit.
function writableSentenceSlot(text, citedSpans = []) {
  if (!proseSentences) return null;
  let selected = null;
  let bestScore = 0;
  let cursor = 0;
  for (const { index, segment } of proseSentences.segment(text)) {
    if (latticeSentenceEndsAtAbbreviation(segment)) continue;
    const raw = text.slice(cursor, index + segment.length);
    const start = cursor + raw.length - raw.trimStart().length;
    const editable = raw.trim();
    cursor = index + segment.length;
    if (editable.length > 240 || !/^\p{Lu}/u.test(editable) || !/[.!?]$/u.test(editable)
      || countLatticeWords(editable) < 6) continue;
    const end = start + editable.length;
    const score = citedSpans.reduce((sum, span) => sum
      + Math.max(0, Math.min(span.end, end) - Math.max(span.start, start)) / (span.end - span.start), 0);
    if ((citedSpans.length && !score) || score < bestScore
      || (score === bestScore && selected && selected.sentenceLength >= editable.length)) continue;
    bestScore = score;
    const window = editorialEditWindow(editable) ?? independentMethodWindow(editable);
    const keepClause = window && (!citedSpans.length || citedSpans.some(span =>
      span.start < start + window[1] && span.end > start + window[0]));
    const left = keepClause ? start + window[0] : start;
    const right = keepClause ? start + window[1] : end;
    selected = { before: text.slice(0, left), editable: text.slice(left, right), after: text.slice(right),
      claimClause: Boolean(keepClause), sentenceLength: editable.length };
  }
  return selected;
}

function isCopyRepair(request, stageName) {
  return stageName === "repair" && request.correctCopiedLongDraft === true && request.candidate?.passages
    && request.deterministicFindings?.length && request.deterministicFindings.every(finding => deterministicFindingRule(finding) === "D14");
}

function fitDraftFrames(request, stageName, includeWholeDrafts, sourceAssessments) {
  const initial = stageName === "candidate" && !request.candidate;
  const boundaryIds = stageName === "repair" ? request.documentBoundaryRepairPassageIds : null;
  const copyRepair = isCopyRepair(request, stageName);
  const reviewed = includeWholeDrafts && request.verification?.available === true && request.candidate?.passages
    && !boundaryIds?.length && !request.correctCopiedLongDraft
    && (stageName === "repair" || (stageName === "candidate" && request.regenerationFromReanalysis === true));
  if (!initial && !reviewed && !boundaryIds?.length && !copyRepair) return null;
  const localized = reviewed && stageName === "repair" && !request.regenerationFromReanalysis && request.localizedMeaningIds?.length > 0;
  const ids = localized ? request.localizedMeaningIds : initial || reviewed ? request.batch.passages.map(passage => passage.id)
    : boundaryIds ?? [...new Set(request.deterministicFindings.map(finding => finding.passageId))];
  const priorReview = request.priorReviewedDraft?.verification ?? (request.regenerationFromReanalysis ? null : request.verification);
  const frames = [];
  for (const id of ids) {
    const source = request.batch.passages.find(passage => passage.id === id);
    const plan = request.analysis.passages.find(passage => passage.passageId === id);
    const retained = (reviewed || (initial && includeWholeDrafts)) && plan?.disposition === "retain-if-conformant";
    if (!source || (!retained && plan?.disposition !== "rewrite")) return null;
    const group = request.sourceSpans?.find(group => group.passageId === id);
    let slot = !retained && writableQuoteSlot(source, group);
    if (initial && !slot && !includeWholeDrafts) return null;
    const foreignWords = (request.documentBoundaryMoves ?? []).flatMap(([word, from, to]) =>
      from !== id && to === id ? [word] : []);
    const draft = boundaryIds && includeWholeDrafts ? request.candidate?.passages.find(p => p.passageId === id)?.text : null;
    const misplaced = draft ? (request.documentBoundaryMoves ?? []).filter(([, , to]) => to === id).map(([word]) => word) : [];
    const literals = [...(group?.spans ?? []).filter(s => s.kind === "literal"), ...(group?.literalAnnotations ?? [])];
    const ranges = draft && group && !group.directionFrames?.length && misplaced.length
      && !misplaced.some(word => literals.some(span => containsLatticeBoundaryWord(span.text, word)))
      ? latticeBoundaryWordRanges(draft, misplaced) : null;
    if (ranges) {
      frames.push({ id, source, plan, slot: null, foreignWords: misplaced,
        boundaryDraft: { text: draft, ranges, score: request.scoreBoundaryEdit,
          passageAlternative: request.allowBoundaryPassageAlternative === true && ids.length === 1 && ranges.length === 1
            && request.compactBoundaryRepair === true && countLatticeWords(source.text) <= PASSAGE_WORD_LIMIT && source.text.length <= PASSAGE_CHARACTER_LIMIT
            && literals.length === 0 && group.spans.every(span => span.kind === "source")
            && group.spans.map(span => span.text).join("") === source.text && !/[\r\n\u2028\u2029]/u.test(source.text) } });
      continue;
    }
    const review = reviewed && priorReview?.passages?.find(p => p.passageId === id);
    const missing = review?.missingAtomIds;
    const unaccountedUnits = !request.regenerationFromReanalysis && Array.isArray(review?.checkedAtomIds) && Array.isArray(missing)
      ? plan.atoms.flatMap((atom, i) => review.checkedAtomIds.includes(atom.id) || missing.includes(atom.id) ? [] : [i]) : [];
    // Keep surrounding commitments on their original line while the writer
    // recasts the governing clause. A full rendering can still win selection.
    const plain = group?.spans.length > 0 && group.spans.every(span => span.kind === "source")
      && !group.literalAnnotations?.length && !group.directionFrames?.length
      && group.spans.map(span => span.text).join("") === source.text && !/[\r\n\u2028\u2029]/u.test(source.text);
    const editorial = !retained && plain && !boundaryIds?.length && plan.editorialTarget;
    if (editorial && source.text.slice(editorial.start, editorial.end) === editorial.sentence) {
      // Moving a governing clause needs a complete sentence. The host keeps
      // the surrounding words while the writer makes its actual coverage claims.
      const slot = { before: source.text.slice(0, editorial.start), editable: editorial.sentence, after: source.text.slice(editorial.end) };
      frames.push({ id, source, plan, slot, editorial, foreignWords, reviewed: Boolean(reviewed), retained: false,
        unaccountedUnits, rejectedWording: localized ? request.candidate.passages.find(p => p.passageId === id)?.text : undefined });
      continue;
    }
    const phraseDraft = ids.length >= 3 || plan.atoms.length > 1;
    // An independent review can locate an error anywhere in the unit. When
    // repairing continuous prose, replace that bounded unit once: inserting
    // a second rendering inside its rejected sentence can repeat a proposition.
    const repairingProse = includeWholeDrafts && (reviewed || copyRepair) && !retained && plain
      && countLatticeWords(source.text) >= 6 && /[.!?…]$/u.test(source.text);
    const sourceAssessment = initial && !retained && plain ? sourceAssessments?.get(source) : null;
    const citedSpans = sourceAssessment && sourceAssessment.revision === request.analysis.revisionId
      ? sourceAssessment.spans : [];
    const writable = includeWholeDrafts && !retained && plain && ((initial && phraseDraft) || repairingProse)
      ? writableSentenceSlot(source.text, citedSpans) : null;
    // In continuous prose, the neighbors already have writers. A bounded
    // substitution revises the selected sentence from its original wording,
    // also on repair. Never splice into a previously rejected candidate.
    const localEdit = Boolean(writable && request.context && (writable.before.trim() || writable.after.trim()));
    const completeRepair = repairingProse && !localEdit;
    if (writable && !completeRepair) slot = writable;
    const sentence = writable && !completeRepair && !localEdit && !writable.claimClause;
    const compactCopyEdit = copyRepair && plain && countLatticeWords(source.text) <= 32;
    const compactEdit = localEdit || (!completeRepair && writable?.claimClause) || (!sentence && !completeRepair && includeWholeDrafts && ids.length >= 3
      && (initial || reviewed || compactCopyEdit) && !retained && !request.protocolFeedback && !request.singleGroupWording && (plain || Boolean(slot)));
    const proseEdit = !completeRepair && includeWholeDrafts && !retained && !slot && plain && !compactEdit
      && ((initial && plan.atoms.length > 1) || copyRepair || review?.registerFit === false || unaccountedUnits.length > 0
        || (missing?.length && plan.atoms.some(atom => missing.includes(atom.id))));
    const rejectedWording = localized ? request.candidate.passages.find(p => p.passageId === id)?.text : undefined;
    const leftJoin = request.sentenceContinuations?.find(join => join.right === id);
    const rightJoin = request.sentenceContinuations?.find(join => join.left === id);
    frames.push({ id, source, plan, slot, sentence: Boolean(sentence), citedSpans, leftJoin, rightJoin,
      completeRepair, compactEdit, localEdit, proseEdit, rejectedWording, unaccountedUnits, foreignWords, boundaryChoiceCost: includeWholeDrafts ? request.boundaryChoiceCost : null,
      rememberAlternatives: includeWholeDrafts ? request.rememberDraftAlternatives : undefined,
      clauseEdit: Boolean(includeWholeDrafts && slot && !sentence && !compactEdit),
      reviewed: Boolean(reviewed), retained: Boolean(retained) });
  }
  if (reviewed && !localized && !request.finalGroupDraft && !request.singleGroupWording && !frames.some(frame => frame.slot || frame.completeRepair || frame.proseEdit || frame.compactEdit)) return null;
  // Compact initial drafts and targeted copy repairs can afford two complete
  // renderings per passage in the same response.
  const compactAlternatives = (initial || reviewed || boundaryIds?.length || request.correctCopiedLongDraft === true) && includeWholeDrafts
    && frames.reduce((sum, frame) => sum + frame.source.text.length, 0) <= 600
    && frames.reduce((sum, frame) => sum + countLatticeWords(frame.source.text), 0) <= 100;
  for (const frame of frames) {
    const alternatives = frame.slot || frame.proseEdit || frame.compactEdit || compactAlternatives || (frames.length === 1 && frame.source.text.length <= 600
      && countLatticeWords(frame.source.text) <= 100);
    frame.choiceCount = !frame.retained && (frame.boundaryDraft || alternatives) ? 2 : 1;
    if (frame.sentence || frame.completeRepair || frame.editorial) frame.choiceCount = 1;
    if (request.finalGroupDraft && !frame.boundaryDraft && !frame.slot && !frame.proseEdit && !frame.compactEdit) frame.choiceCount = 1;
    if (copyRepair && frame.compactEdit) frame.choiceCount = 1;
    if (request.singleGroupWording) {
      frame.choiceCount = 1;
      frame.clauseEdit = false;
      frame.proseEdit = false;
    }
    if (boundaryIds?.length === 1 && request.compactBoundaryRepair) {
      frame.choiceCount = 1;
      frame.clauseEdit = false;
    }
  }
  return frames.length ? frames : null;
}

const RESTATEMENT_OPERATIONS = Object.freeze(["use-source-reason", "keep-original"]);

function frameRepairSchema(frames) {
  return closedWireObject(Object.fromEntries(frames.map(({ id, slot, plan, choiceCount, clauseEdit, proseEdit, compactEdit, retained, boundaryDraft, editorial }) => {
    const text = editorial?.standaloneReason
      ? { type: "string", enum: RESTATEMENT_OPERATIONS }
      : { type: "string", minLength: 1, maxLength: slot ? 240 : 2800 };
    const coverage = analysisWireBitMaskSchema(plan.atoms.length);
    if (boundaryDraft) {
      const option = closedWireObject({
        replacements: { type: "array", minItems: boundaryDraft.ranges.length, maxItems: boundaryDraft.ranges.length,
          items: { type: "string", minLength: 1, maxLength: 100 } },
        coverage,
        ...(boundaryDraft.passageAlternative ? { passage: closedWireObject({ wording: { type: "string", minLength: 1, maxLength: PASSAGE_CHARACTER_LIMIT }, coverage }) } : {}),
      });
      return [id, { type: "array", minItems: choiceCount, maxItems: choiceCount, items: option }];
    }
    if (retained) return [id, closedWireObject({ coverage })];
    const clause = closedWireObject({ wording: text, coverage });
    if (compactEdit) {
      const phrase = { type: "string", minLength: 1, maxLength: 240 };
      return [id, closedWireObject({ from: phrase, options: {
        type: "array", minItems: choiceCount, maxItems: choiceCount, items: closedWireObject({ wording: phrase, coverage }),
      } })];
    }
    if (clauseEdit || proseEdit) {
      const phrase = { type: "string", minLength: 1, maxLength: 240 };
      return [id, closedWireObject({
        edit: closedWireObject({ from: phrase, to: phrase, coverage }), [proseEdit ? "passage" : "clause"]: clause,
      })];
    }
    return [id, { type: "array", minItems: choiceCount, maxItems: choiceCount, items: clause }];
  })));
}

// A short writer response can change a clause while the host carries the
// surrounding facts. Both the source and the result must have whole boundaries.
// A clause edit cannot take credit for words that the host will append
// unchanged. A complete-passage alternative can express legitimate repetition.
function repeatsFixedEditContext(replacement, removed, before, after) {
  const words = value => value.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
  const padded = value => " " + words(value).join(" ") + " ";
  const proposed = padded(replacement);
  const old = padded(removed);
  const edges = [words(before).slice(-8), words(after).slice(0, 8)];
  return edges.some(edge => {
    if (edge.length < 8 || new Set(edge).size < 4) return false;
    const fixed = " " + edge.join(" ") + " ";
    return proposed.includes(fixed) && !old.includes(fixed);
  });
}

function replaceDraftPhrase(original, from, to, maximum) {
  const at = original.indexOf(from);
  if (at < 0 || original.indexOf(from, at + 1) >= 0 || !isLatticeWholePhraseRange(original, at, at + from.length)) return null;
  const before = original.slice(0, at), after = original.slice(at + from.length);
  // A finished sentence cannot replace only the start of one and leave
  // an uncapitalized source clause hanging after its new terminal mark.
  if (/^[ \t]+\p{Ll}/u.test(after) && /[.!?]$/u.test(to.trimEnd())
    && !latticeSentenceEndsAtAbbreviation(to) && !/[.!?]$/u.test(from.trimEnd())) return null;
  if (repeatsFixedEditContext(to, from, before, after)) return null;
  const wording = before + to + after;
  return wording.length <= maximum && isLatticeWholePhraseRange(wording, at, at + to.length) ? wording : null;
}

// Measure the words actually changed. Some writers quote the entire sentence
// around an otherwise small substitution. Identical surroundings cost nothing.
function isLocalProseEdit(from, to) {
  const segments = text => Array.from(proseWords.segment(text.trim()), part => part.segment);
  const before = segments(from);
  const after = segments(to);
  let start = 0;
  let oldEnd = before.length;
  let newEnd = after.length;
  while (start < oldEnd && start < newEnd && before[start] === after[start]) start++;
  while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  const oldSize = countLatticeWords(before.slice(start, oldEnd).join(""));
  const newSize = countLatticeWords(after.slice(start, newEnd).join(""));
  if (oldSize + newSize === 0 || oldSize > 8 || newSize > 10 || newSize > oldSize + 2
    || (newSize === 0 && oldSize > 2)) return false;
  // The local format cannot add a sentence or a clause delimiter. In
  // particular a phrase before a fixed comma cannot grow a terminal mark.
  const delimiters = value => value.match(/[.!?;:,。！？]/gu) ?? [];
  const original = delimiters(from);
  for (const mark of delimiters(to)) {
    const found = original.indexOf(mark);
    if (found < 0) return false;
    original.splice(0, found + 1);
  }
  return true;
}

function compactEditChoices(value, original, width, maximum, choiceCount, localEdit) {
  const phrase = s => typeof s === "string" && s.trim().length > 0 && s.length <= 240
    && !containsUnpairedSurrogate(s) && !/[\r\n\u2028\u2029]/u.test(s);
  if (!exactKeys(value, ["from", "options"]) || !phrase(value.from) || !Array.isArray(value.options) || value.options.length !== choiceCount) return null;
  const choices = [];
  const pronounChoices = [];
  const at = original.indexOf(value.from);
  const startsWithExplicitSubject = /^(?:the|these|those|this|that|both)\s+\p{L}/iu.test(value.from)
    && (at === 0 || /[.!?…]["'”’)]*\s+$/u.test(original.slice(0, at)));
  for (const option of value.options) {
    if (!exactKeys(option, ["wording", "coverage"]) || !phrase(option.wording) || typeof option.coverage !== "string"
      || option.coverage.length !== width || /[^01]/u.test(option.coverage)) return null;
    if (localEdit && !isLocalProseEdit(value.from, option.wording)) continue;
    const wording = replaceDraftPhrase(original, value.from, option.wording, maximum);
    if (!wording) continue;
    // On otherwise equal choices, keep a stated subject visible to the reader.
    // Pronouns are still eligible and each selected wording receives full review.
    const alternatives = startsWithExplicitSubject && /^(?:they|it|she|he)\b/iu.test(option.wording)
      ? pronounChoices : choices;
    alternatives.push({ wording, coverage: option.coverage });
  }
  choices.push(...pronounChoices);
  return choices.length ? choices : null;
}

function wordingEditChoices(value, original, width, wholeKey, maximum) {
  if (!exactKeys(value, ["edit", wholeKey]) || !exactKeys(value.edit, ["from", "to", "coverage"])) return null;
  const { from, to, coverage } = value.edit;
  if ([from, to].some(s => typeof s !== "string" || !s.trim() || s.length > 240
    || containsUnpairedSurrogate(s) || /[\r\n\u2028\u2029]/u.test(s))) return null;
  if (typeof coverage !== "string" || coverage.length !== width || /[^01]/u.test(coverage)) return null;
  const wording = replaceDraftPhrase(original, from, to, maximum);
  return wording ? [{ wording, coverage }, value[wholeKey]] : [value[wholeKey]];
}

// Some writers return the entire sentence in the clause field. Extract the
// editable part only when every fixed surrounding character already matches.
function realizeClause(slot, value, acceptComplete) {
  const text = value.trim();
  const before = slot.before.trimStart(), after = slot.after.trimEnd();
  const complete = acceptComplete && (before || after) && text.startsWith(before) && text.endsWith(after)
    && text.length > before.length + after.length;
  const edit = complete ? text.slice(before.length, text.length - after.length).trim() : text;
  return slot.before + (edit || text) + slot.after;
}

// Share one generation response only when both complete drafts fit the ordinary
// 800-token writing budget. Verification still receives each original group.
function fitDraftPair(first, second, sourceAssessments) {
  if (!first.sourceFingerprint || first.sourceFingerprint !== second.sourceFingerprint
    || first.signal !== second.signal || first.batch === second.batch
    || first.protocolFeedback || second.protocolFeedback || first.candidate || second.candidate) return null;
  const left = fitDraftFrames(first, "candidate", true, sourceAssessments);
  const right = fitDraftFrames(second, "candidate", true, sourceAssessments);
  if (!left || !right || left.every(f => f.retained) || right.every(f => f.retained)) return null;
  const frames = [...left, ...right];
  if (new Set(frames.map(f => f.id)).size !== frames.length) return null;
  if (draftPairFits(frames)) return { left, right, frames, second };
  // One source-anchored edit keeps the rest of a short passage in its own
  // wording. It also avoids spending the next repair on a verbatim full draft.
  if (!frames.every(f => f.retained || (f.compactEdit && !f.slot && countLatticeWords(f.source.text) <= 32))) return null;
  for (const frame of frames) frame.choiceCount = 1;
  return draftPairFits(frames) ? { left, right, frames, second } : null;
}

function draftPairFits(frames) {
  const estimatedWords = frames.reduce((count, f) =>
    count + (f.retained ? 4 : f.compactEdit ? (1 + f.choiceCount) * Math.min(18, countLatticeWords(f.slot?.editable ?? f.source.text)) + 10
      : f.choiceCount * (countLatticeWords(f.slot?.editable ?? f.source.text) + 6)), 0);
  const estimatedBytes = frames.reduce((count, f) =>
    count + (f.retained ? 32 : f.compactEdit ? (1 + f.choiceCount) * Math.min(88, new TextEncoder().encode(f.slot?.editable ?? f.source.text).byteLength) + 64
      : f.choiceCount * (new TextEncoder().encode(f.slot?.editable ?? f.source.text).byteLength + 32)), 0);
  return estimatedWords <= 380 && estimatedBytes <= 2300;
}

function expandFrameRepair(result, frames, previous) {
  if (!exactKeys(result, frames.map(frame => frame.id))) return {};
  const replacements = new Map();
  const availableAlternatives = [];
  for (const { id, source, plan, slot, sentence, leftJoin, rightJoin, choiceCount, foreignWords, boundaryChoiceCost, rememberAlternatives, clauseEdit, proseEdit, compactEdit, localEdit, editorial, rejectedWording, retained, boundaryDraft } of frames) {
    const value = result[id];
    if (boundaryDraft) {
      const { ranges } = boundaryDraft;
      if (!Array.isArray(value) || value.length !== choiceCount) return {};
      let bestScore = Infinity;
      for (const option of value) {
        const fields = boundaryDraft.passageAlternative ? ["replacements", "coverage", "passage"] : ["replacements", "coverage"];
        if (!exactKeys(option, fields) || !Array.isArray(option.replacements)
          || option.replacements.length !== ranges.length || !option.replacements.every(word =>
            typeof word === "string" && word.trim() === word && word.length > 0 && word.length <= 100
            && !containsUnpairedSurrogate(word) && !/[\r\n\u2028\u2029]/u.test(word))) return {};
        const claims = wireMaskSelections(option.coverage, plan.atoms);
        if (claims === null) return {};
        let text = boundaryDraft.text;
        for (let i = ranges.length - 1; i >= 0; i--) {
          text = text.slice(0, ranges[i].start) + option.replacements[i] + text.slice(ranges[i].end);
        }
        const proposals = [{ text, claims }];
        if (boundaryDraft.passageAlternative) {
          const passage = option.passage;
          if (!exactKeys(passage, ["wording", "coverage"]) || typeof passage.wording !== "string"
            || !passage.wording.trim() || passage.wording.length > PASSAGE_CHARACTER_LIMIT || /[\r\n\u2028\u2029]/u.test(passage.wording)
            || containsUnpairedSurrogate(passage.wording)) return {};
          const wholeClaims = wireMaskSelections(passage.coverage, plan.atoms);
          if (wholeClaims === null) return {};
          proposals.push({ text: passage.wording, claims: wholeClaims });
        }
        for (const proposal of proposals) {
          const edited = { passageId: id, layer: plan.layer, text: proposal.text, preservedAtomIds: proposal.claims.map(atom => atom.id) };
          if (foreignWords.some(word => containsLatticeBoundaryWord(edited.text, word)) || deterministicPassageReview(source, plan, edited).length) continue;
          const score = boundaryDraft.score?.(id, edited.text) ?? 0;
          if (score < bestScore) {
            bestScore = score;
            replacements.set(id, edited);
          }
        }
      }
      continue;
    }
    if (retained) {
      if (!exactKeys(value, ["coverage"])) return {};
      const claims = wireMaskSelections(value.coverage, plan.atoms);
      if (claims === null) return {};
      replacements.set(id, { passageId: id, layer: plan.layer, text: source.text, preservedAtomIds: claims.map(atom => atom.id) });
      continue;
    }
    const choices = compactEdit ? compactEditChoices(value, slot?.editable ?? source.text, plan.atoms.length, slot ? 240 : 2800, choiceCount, localEdit) : clauseEdit || proseEdit
      ? wordingEditChoices(value, slot?.editable ?? source.text, plan.atoms.length, proseEdit ? "passage" : "clause", proseEdit ? 2800 : 240)
      : value;
    if (!Array.isArray(choices) || (!compactEdit && !clauseEdit && !proseEdit && choices.length !== choiceCount)) return {};
    let first;
    let bestCost = Infinity;
    const eligible = [];
    for (const option of choices) {
      let choice = option;
      if (editorial?.standaloneReason) {
        if (!exactKeys(option, ["wording", "coverage"]) || !RESTATEMENT_OPERATIONS.includes(option.wording)) return {};
        choice = { wording: option.wording === "use-source-reason" ? editorial.standaloneReason : slot.editable, coverage: option.coverage };
      }
      if (!exactKeys(choice, ["wording", "coverage"]) || typeof choice.wording !== "string"
        || !choice.wording.trim() || choice.wording.length > (slot ? 240 : 2800)
        || (slot && /[\r\n\u2028\u2029]/u.test(choice.wording))
        || typeof choice.coverage !== "string" || choice.coverage.length !== plan.atoms.length
        || /[^01]/u.test(choice.coverage)) return {};
      if (editorial && (!/^\p{Lu}/u.test(choice.wording.trim()) || !/[.!?]$/u.test(choice.wording.trim())
        || repeatsFixedEditContext(choice.wording, slot.editable, slot.before, slot.after))) continue;
      if ((sentence || (localEdit && !slot.claimClause)) && (!/^\p{Lu}/u.test(choice.wording.trim()) || !/[.!?]$/u.test(choice.wording.trim())
        || [...proseSentences.segment(choice.wording.trim())].slice(0, -1)
          .some(part => !latticeSentenceEndsAtAbbreviation(part.segment.trim()))
        || repeatsFixedEditContext(choice.wording, slot.editable, slot.before, slot.after))) continue;
      const candidate = { passageId: id, layer: plan.layer,
        text: slot ? realizeClause(slot, choice.wording, clauseEdit) : choice.wording,
        preservedAtomIds: plan.atoms.filter((_, i) => choice.coverage[i] === "1").map(atom => atom.id) };
      if (rejectedWording !== undefined && !materiallyDifferent(rejectedWording, candidate.text)) continue;
      first ??= candidate;
      if ((bestCost > 0 || rememberAlternatives) && deterministicPassageReview(source, plan, candidate).length === 0
        && !(leftJoin && breaksLatticeSentenceJoin(leftJoin, leftJoin.before, candidate.text))
        && !(rightJoin && breaksLatticeSentenceJoin(rightJoin, candidate.text, rightJoin.after))
        && !foreignWords.some(word => containsLatticeBoundaryWord(candidate.text, word))) {
        // A threshold change is a draft preference only. The complete
        // contextual comparison belongs to the independently fitted certificate.
        const cost = (boundaryChoiceCost?.(id, candidate.text) ?? 0) * 4
          + (documentCommitmentComparisons(source.text, candidate.text).length ? 2 : 0)
          + Number(documentEvidenceComparisons(source.text, candidate.text).length > 0);
        if (rememberAlternatives) eligible.push(candidate);
        if (cost < bestCost) { replacements.set(id, candidate); bestCost = cost; }
      }
    }
    // During initial drafting, surface the writer's actual failed proposal
    // for bounded correction. A correction with no valid choice keeps its D14.
    if (rejectedWording !== undefined && !replacements.has(id)) return {};
    if (!first) return {};
    if (!previous && !replacements.has(id)) replacements.set(id, first);
    const selected = replacements.get(id);
    if (selected && eligible.length > 1) availableAlternatives.push([rememberAlternatives, plan, selected, eligible.filter(p => p.text !== selected.text)]);
  }
  for (const [remember, plan, selected, other] of availableAlternatives) remember(plan, selected, other);
  return { passages: previous ? previous.passages.map(p => replacements.get(p.passageId) ?? p) : [...replacements.values()] };
}

function candidateWirePlanMessages(request) {
  return candidateMessages(request, { analysisPlanDialect: "compact-wire-v2" });
}

function repairWirePlanMessages(request) {
  return repairMessages(request, { analysisPlanDialect: "compact-wire-v2" });
}

function certificationWireMessages(request) {
  return documentCertificationMessages(request, { responseDialect: "compact-wire-v2" });
}

const VERIFICATION_TOOL_NAME = "lattice_verification_wire_v2";
const NAMED_ACCOUNTING_SCHEMA_NAME = "lattice_named_atom_verification_v1";
const PAIRED_ACCOUNTING_SCHEMA_NAME = "lattice_paired_named_atom_verification_v1";
const NAMED_REGISTER_SCHEMA_NAME = "lattice_named_register_verification_v1";
const PAIRED_VERIFICATION_SCHEMA_NAME = "lattice_paired_named_register_v1";
const CERTIFICATION_TOOL_NAME = "lattice_certification_wire_v2";
const SCALEWAY_NULL_REVIEW_METADATA_MODEL = "meta-llama/Llama-3.3-70B-Instruct:scaleway";
const DEEPINFRA_NULL_REVIEW_PAIR_MODEL = "meta-llama/Llama-3.3-70B-Instruct:deepinfra";
const COREWEAVE_NULL_REVIEW_PAIR_MODEL = "meta-llama/Llama-3.3-70B-Instruct:coreweave";
const FIXED_REVIEW_METADATA_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";
const SCALEWAY_NULL_REVIEW_METADATA_FIELDS = new Set([
  "reasoning", "refusal", "audio", "annotations", "function_call",
]);
const STOPPED_TOOL_CONTENT_NAMES = new Set([
  VERIFICATION_TOOL_NAME,
  CERTIFICATION_TOOL_NAME,
]);

const STAGES = Object.freeze({
  analysis: Object.freeze({
    role: "generator",
    schema: ANALYSIS_WIRE_SCHEMA,
    schemaName: "lattice_analysis_wire_v2",
    responseFormat: "json_schema",
    responseGuide: ANALYSIS_WIRE_GUIDE,
    schemaDescription: "Return one complete private fitted d/p/l analysis result.",
    messages: analysisWireMessages,
    maxTokens: ANALYSIS_MAX_OUTPUT_TOKENS,
    callTimeoutMs: LATTICE_PROVIDER_ANALYSIS_CALL_TIMEOUT_MS,
    temperature: 0.7,
    topP: 0.8,
  }),
  candidate: Object.freeze({
    role: "generator",
    schema: CANDIDATE_SCHEMA,
    schemaName: "lattice_candidate_v1",
    messages: candidateWirePlanMessages,
    maxTokens: CANDIDATE_MAX_OUTPUT_TOKENS,
    callTimeoutMs: LATTICE_PROVIDER_CALL_TIMEOUT_MS,
    temperature: 0.45,
    topP: 0.9,
  }),
  verification: Object.freeze({
    role: "verifier",
    schema: VERIFICATION_WIRE_SCHEMA,
    schemaName: "lattice_verification_wire_v2",
    responseFormat: "json_schema",
    schemaDescription: "Supply one complete private verification result using the fitted closed index-and-mask schema.",
    requireMinimalVerificationContent: true,
    allowEmptyStoppedToolCalls: true,
    allowNullStoppedScalewayReviewMetadata: false,
    responseGuide: VERIFICATION_WIRE_GUIDE,
    messages: verificationWireMessages,
    maxTokens: VERIFICATION_MAX_OUTPUT_TOKENS,
    callTimeoutMs: LATTICE_PROVIDER_VERIFICATION_CALL_TIMEOUT_MS,
    temperature: 0,
    topP: 1,
  }),
  certification: Object.freeze({
    role: "verifier",
    schema: CERTIFICATION_WIRE_SCHEMA,
    schemaName: "lattice_certification_wire_v2",
    responseFormat: "json_schema",
    schemaDescription: "Supply one complete private document certificate using the fitted closed schema.",
    requireMinimalVerificationContent: true,
    allowEmptyStoppedToolCalls: true,
    allowNullStoppedScalewayReviewMetadata: false,
    responseGuide: CERTIFICATION_WIRE_GUIDE,
    messages: certificationWireMessages,
    maxTokens: CERTIFICATION_MAX_OUTPUT_TOKENS,
    callTimeoutMs: LATTICE_PROVIDER_CALL_TIMEOUT_MS,
    temperature: 0,
    topP: 1,
  }),
  repair: Object.freeze({
    role: "generator",
    schema: CANDIDATE_SCHEMA,
    schemaName: "lattice_repair_v1",
    messages: repairWirePlanMessages,
    maxTokens: REPAIR_MAX_OUTPUT_TOKENS,
    callTimeoutMs: LATTICE_PROVIDER_CALL_TIMEOUT_MS,
    temperature: 0.45,
    topP: 0.9,
  }),
});

export const LATTICE_PROVIDER_STAGES = Object.freeze(Object.keys(STAGES));
export const LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS = Object.freeze(
  Object.fromEntries(
    Object.entries(STAGES).map(([stageName, stage]) => [stageName, stage.callTimeoutMs]),
  ),
);
export const LATTICE_PROVIDER_MAX_CALL_TIMEOUT_MS = Math.max(
  ...Object.values(LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS),
);

export class LatticeProviderError extends Error {
  constructor(code, message, { status = null, retryAfterSeconds = null, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "LatticeProviderError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function sizeBucket(value) {
  if (!Number.isSafeInteger(value) || value < 0) return "none";
  if (value === 0) return "0";
  if (value <= 4_096) return "1-4096";
  if (value <= 16_384) return "4097-16384";
  if (value <= 65_536) return "16385-65536";
  if (value <= 262_144) return "65537-262144";
  if (value <= 1_048_576) return "262145-1048576";
  return "1048577-plus";
}

function completionTokenBucket(value) {
  if (!Number.isSafeInteger(value) || value < 0) return "none";
  if (value === 0) return "0";
  if (value <= 255) return "1-255";
  if (value <= 511) return "256-511";
  if (value <= 1_023) return "512-1023";
  if (value <= 2_047) return "1024-2047";
  if (value <= 3_071) return "2048-3071";
  return "3072-plus";
}

function finishReason(value) {
  if (value === "stop" || value === "tool_calls" || value === "length") return value;
  return value === undefined || value === null ? "none" : "other";
}

function withProviderDiagnostic(error, patch) {
  if (!(error instanceof LatticeProviderError) || !record(patch)) return error;
  const current = PROVIDER_DIAGNOSTICS.get(error) ?? Object.freeze({
    subtype: "none",
    finishReason: "none",
    requestSize: "none",
    responseSize: "none",
    contentSize: "none",
    completionTokens: "none",
  });
  const next = { ...current };
  if (MALFORMED_SUBTYPE_SET.has(patch.subtype)) next.subtype = patch.subtype;
  if (FINISH_REASON_SET.has(patch.finishReason)) next.finishReason = patch.finishReason;
  if (SIZE_BUCKET_SET.has(patch.requestSize)) next.requestSize = patch.requestSize;
  if (SIZE_BUCKET_SET.has(patch.responseSize)) next.responseSize = patch.responseSize;
  if (SIZE_BUCKET_SET.has(patch.contentSize)) next.contentSize = patch.contentSize;
  if (COMPLETION_TOKEN_BUCKET_SET.has(patch.completionTokens)) {
    next.completionTokens = patch.completionTokens;
  }
  if (error.code === "provider_http_error" && isClosedProviderHttpHeaders(patch.httpHeaders)) {
    next.httpHeaders = patch.httpHeaders;
  }
  if (error.code === "provider_malformed_response" && next.subtype === "S06"
    && isClosedProviderEnvelopeShape(patch.envelopeShape)) next.envelopeShape = patch.envelopeShape;
  if (error.code === "provider_malformed_response"
    && providerStrictMessageShapeIsConsistent(next.subtype, patch.strictMessageShape)) {
    next.strictMessageShape = patch.strictMessageShape;
  }
  if (error.code === "provider_output_limit" && next.finishReason === "length"
    && isClosedProviderOutputLimitShape(patch.outputLimitShape)) next.outputLimitShape = patch.outputLimitShape;
  if (error.code !== "provider_malformed_response") next.subtype = "none";
  PROVIDER_DIAGNOSTICS.set(error, Object.freeze(next));
  return error;
}

function providerError(code, message, options) {
  return new LatticeProviderError(code, message, options);
}

function analysisQualificationDiagnostic(stage, context) {
  if (stage !== "analysis" || !record(context) || !Object.isFrozen(context)
    || !ANALYSIS_ORIGIN_SET.has(context.origin)
    || ![1, 2].includes(context.attempt)
    || !ANALYSIS_VALIDATION_CATEGORY_SET.has(context.priorValidationCategory)
    || (context.attempt === 1 && context.priorValidationCategory !== "none")
    || (context.attempt === 2 && context.priorValidationCategory === "none")) {
    return Object.freeze({
      origin: "none",
      attempt: "none",
      priorValidationCategory: "none",
    });
  }
  return Object.freeze({
    origin: context.origin,
    attempt: `${context.attempt}`,
    priorValidationCategory: context.priorValidationCategory,
  });
}

function stageQualificationDiagnostic(context) {
  if (!record(context)
    || !Object.isFrozen(context)
    || Object.getPrototypeOf(context) !== Object.prototype
    || Reflect.ownKeys(context).length !== 2
    || !Object.prototype.hasOwnProperty.call(context, "attempt")
    || !Object.prototype.hasOwnProperty.call(context, "priorValidationCategory")
    || !["initial", "correction"].includes(context.attempt)
    || !ANALYSIS_VALIDATION_CATEGORY_SET.has(context.priorValidationCategory)
    || (context.attempt === "initial" && context.priorValidationCategory !== "none")
    || (context.attempt === "correction" && context.priorValidationCategory === "none")) {
    return Object.freeze({ attempt: "none", priorValidationCategory: "none" });
  }
  return Object.freeze({
    attempt: context.attempt,
    priorValidationCategory: context.priorValidationCategory,
  });
}

function withQualificationDiagnostic(
  error,
  stage,
  callOrdinal,
  stageContext,
  analysisContext,
) {
  if (!(error instanceof LatticeProviderError)
    || !LATTICE_PROVIDER_STAGES.includes(stage)
    || !Number.isSafeInteger(callOrdinal)
    || callOrdinal < 1
    || callOrdinal > LATTICE_LONG_JOB_POLICY.providerCallLimit) {
    return error;
  }
  const providerDiagnostic = PROVIDER_DIAGNOSTICS.get(error) ?? Object.freeze({
    subtype: "none",
    finishReason: "none",
    requestSize: "none",
    responseSize: "none",
    contentSize: "none",
    completionTokens: "none",
  });
  const stageDiagnostic = stageQualificationDiagnostic(stageContext);
  const analysisDiagnostic = analysisQualificationDiagnostic(stage, analysisContext);
  Object.defineProperties(error, {
    qualificationStage: {
      configurable: false,
      enumerable: false,
      value: stage,
      writable: false,
    },
    qualificationCallOrdinal: {
      configurable: false,
      enumerable: false,
      value: callOrdinal,
      writable: false,
    },
    qualificationSubtype: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.subtype,
      writable: false,
    },
    qualificationFinishReason: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.finishReason,
      writable: false,
    },
    qualificationRequestSize: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.requestSize,
      writable: false,
    },
    qualificationResponseSize: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.responseSize,
      writable: false,
    },
    qualificationContentSize: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.contentSize,
      writable: false,
    },
    qualificationCompletionTokens: {
      configurable: false,
      enumerable: false,
      value: providerDiagnostic.completionTokens,
      writable: false,
    },
    qualificationStageAttempt: {
      configurable: false,
      enumerable: false,
      value: stageDiagnostic.attempt,
      writable: false,
    },
    qualificationAnalysisOrigin: {
      configurable: false,
      enumerable: false,
      value: analysisDiagnostic.origin,
      writable: false,
    },
    qualificationAnalysisAttempt: {
      configurable: false,
      enumerable: false,
      value: analysisDiagnostic.attempt,
      writable: false,
    },
    qualificationPriorValidationCategory: {
      configurable: false,
      enumerable: false,
      value: stageDiagnostic.priorValidationCategory,
      writable: false,
    },
    qualificationEnvelopeShape: {
      configurable: false,
      enumerable: false,
      value: error.code === "provider_malformed_response" && providerDiagnostic.subtype === "S06"
        ? providerDiagnostic.envelopeShape ?? null : null,
      writable: false,
    },
    qualificationHttpHeaders: {
      configurable: false,
      enumerable: false,
      value: error.code === "provider_http_error" ? providerDiagnostic.httpHeaders ?? null : null,
      writable: false,
    },
  });
  return error;
}

function abortError(message = "The Lattice provider request was canceled.") {
  return new DOMException(message, "AbortError");
}

function validPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function analysisAtomLimitForRequest(request) {
  const value = request?.analysisAtomLimit ?? LATTICE_BATCH_ATOM_LIMIT;
  if (!validPositiveInteger(value) || value > LATTICE_BATCH_ATOM_LIMIT) {
    throw new TypeError("The Lattice provider received an invalid analysis atom limit.");
  }
  return value;
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function jsonObjectMessages(messages, schemaName, schema, responseGuide) {
  const contract = [
    `Response contract ${schemaName}: Return exactly one minified JSON object matching the following closed JSON Schema.`,
    "Do not wrap the JSON object in Markdown or add text before or after it.",
    ...(responseGuide ? [responseGuide] : []),
    `<LATTICE_RESPONSE_SCHEMA>${JSON.stringify(schema)}</LATTICE_RESPONSE_SCHEMA>`,
  ].join("\n");
  const content = contract;
  const systemIndex = messages.findIndex((message) => (
    record(message) && message.role === "system" && typeof message.content === "string"
  ));
  if (systemIndex === -1) {
    return Object.freeze([
      Object.freeze({ role: "system", content }),
      ...messages.map((message) => Object.freeze({ ...message })),
    ]);
  }
  return Object.freeze(messages.map((message, index) => Object.freeze(index === systemIndex
    ? { ...message, content: `${message.content}\n${content}` }
    : { ...message })));
}

function jsonSchemaMessages(messages, schemaName, responseGuide) {
  const contract = [
    `Response contract ${schemaName}: Return exactly one JSON object satisfying the supplied strict JSON Schema.`,
    "Do not wrap the JSON object in Markdown or add text before or after it.",
    ...(responseGuide ? [responseGuide] : []),
  ].join("\n");
  const systemIndex = messages.findIndex((message) => (
    record(message) && message.role === "system" && typeof message.content === "string"
  ));
  if (systemIndex === -1) {
    return Object.freeze([
      Object.freeze({ role: "system", content: contract }),
      ...messages.map((message) => Object.freeze({ ...message })),
    ]);
  }
  return Object.freeze(messages.map((message, index) => Object.freeze(index === systemIndex
    ? { ...message, content: `${message.content}\n${contract}` }
    : { ...message })));
}

function forcedToolMessages(messages, toolName) {
  const contract = [
    `Response channel ${toolName}: Call this function exactly once with the complete structured result as its arguments.`,
    "Do not return a normal assistant response or call any other function.",
  ].join("\n");
  const content = contract;
  const systemIndex = messages.findIndex((message) => (
    record(message) && message.role === "system" && typeof message.content === "string"
  ));
  if (systemIndex === -1) {
    return Object.freeze([
      Object.freeze({ role: "system", content }),
      ...messages.map((message) => Object.freeze({ ...message })),
    ]);
  }
  return Object.freeze(messages.map((message, index) => Object.freeze(index === systemIndex
    ? { ...message, content: `${message.content}\n${content}` }
    : { ...message })));
}

function analysisPassagesForRequest(request) {
  const passages = request?.batch?.passages;
  if (!Array.isArray(passages) || passages.length === 0
    || passages.length > REANALYSIS_SCHEMA.properties.passages.maxItems
    || passages.some((passage) => (
    !record(passage) || typeof passage.id !== "string" || !passage.id || passage.id.length > 120
    || typeof passage.text !== "string" || passage.text.length === 0
  )) || new Set(passages.map((passage) => passage.id)).size !== passages.length) {
    throw new TypeError("The Lattice provider received invalid analysis passages.");
  }
  return passages;
}

function analysisEvidenceIdsForRequest(request, passages) {
  // Keep this fallback identical to sourcePassagesForModel so direct adapter
  // callers receive one fitted schema and prompt view of the same evidence.
  if (request?.sourceSpans === undefined) {
    return passages.map(({ id, text }) => Object.freeze({
      records: Object.freeze([Object.freeze({ id: `${id}:s01`, kind: "source", text })]),
      ids: Object.freeze([`${id}:s01`]),
      literalIds: Object.freeze([]),
    }));
  }
  if (!Array.isArray(request.sourceSpans)) {
    throw new TypeError("The Lattice provider received invalid analysis evidence.");
  }
  const groups = new Map();
  for (const group of request.sourceSpans) {
    if (!record(group) || typeof group.passageId !== "string"
      || groups.has(group.passageId) || !Array.isArray(group.spans)
      || (group.literalAnnotations !== undefined && !Array.isArray(group.literalAnnotations))) {
      throw new TypeError("The Lattice provider received invalid analysis evidence.");
    }
    const records = [...group.spans, ...(group.literalAnnotations ?? [])];
    const ids = records.map((span) => span?.id);
    if (ids.length === 0 || ids.some((id) => (
      typeof id !== "string" || !id || id.length > 160
    )) || new Set(ids).size !== ids.length) {
      throw new TypeError("The Lattice provider received invalid analysis evidence.");
    }
    groups.set(group.passageId, Object.freeze({
      records: Object.freeze(records.map((span) => Object.freeze({ ...span }))),
      ids: Object.freeze(ids),
      literalIds: Object.freeze(records
        .filter((span) => span?.kind === "literal")
        .map((span) => span.id)),
    }));
  }
  if (groups.size !== passages.length
    || passages.some(({ id }, index) => (
      !groups.has(id) || request.sourceSpans[index]?.passageId !== id
    ))) {
    throw new TypeError("The Lattice provider received invalid analysis evidence coverage.");
  }
  return passages.map(({ id }) => groups.get(id));
}

function analysisAtomAllocations(passages, evidenceIdsByPassage, atomLimit) {
  const minimums = evidenceIdsByPassage.map((ids) => Math.max(1, Math.ceil(ids.length / 3)));
  const maximums = evidenceIdsByPassage.map((ids, index) => (
    Math.max(minimums[index], Math.min(LATTICE_BATCH_ATOM_LIMIT, 4 * ids.length))
  ));
  const allocations = [...minimums];
  const required = minimums.reduce((sum, count) => sum + count, 0);
  const available = maximums.reduce((sum, count) => sum + count, 0);
  const analysisAtomLimit = Math.min(atomLimit, available);
  if (required > analysisAtomLimit) {
    throw new TypeError("The Lattice provider received an analysis atom limit outside evidence capacity.");
  }
  let remaining = analysisAtomLimit - required;
  while (remaining > 0) {
    for (let index = 0; index < passages.length && remaining > 0; index += 1) {
      if (allocations[index] >= maximums[index]) continue;
      allocations[index] += 1;
      remaining -= 1;
    }
  }
  return Object.freeze({
    analysisAtomLimit,
    minimumAllocations: Object.freeze(minimums),
    allocations: Object.freeze(allocations),
  });
}

function fitAnalysisRequest(request) {
  const passages = analysisPassagesForRequest(request);
  const evidenceByPassage = analysisEvidenceIdsForRequest(request, passages);
  const evidenceIdsByPassage = Object.freeze(evidenceByPassage.map(({ ids }) => ids));
  const literalEvidenceIdsByPassage = Object.freeze(
    evidenceByPassage.map(({ literalIds }) => literalIds),
  );
  const evidenceRecordsByPassage = Object.freeze(
    evidenceByPassage.map(({ records }) => records),
  );
  const maximumEvidence = (SOURCE_SPAN_LIMIT * passages.length) + (2 * LITERAL_BATCH_SPAN_LIMIT);
  if (evidenceIdsByPassage.some((ids) => ids.length > MODEL_SOURCE_SPAN_LIMIT)
    || evidenceIdsByPassage.reduce((sum, ids) => sum + ids.length, 0) > maximumEvidence) {
    throw new TypeError("The Lattice provider received oversized analysis evidence.");
  }
  const requestedAtomLimit = analysisAtomLimitForRequest(request);
  const atomPlan = analysisAtomAllocations(
    passages,
    evidenceIdsByPassage,
    requestedAtomLimit,
  );
  return Object.freeze({
    request: Object.freeze({ ...request, analysisAtomLimit: atomPlan.analysisAtomLimit }),
    passages,
    evidenceIdsByPassage,
    literalEvidenceIdsByPassage,
    evidenceRecordsByPassage,
    analysisAtomLimit: atomPlan.analysisAtomLimit,
    minimumAtomAllocations: atomPlan.minimumAllocations,
    atomAllocations: atomPlan.allocations,
  });
}

function analysisWireSchemaForFit(fit, positionAnchors = false, assessSource = false, namedDocumentKind = false) {
  const {
    request, passages, evidenceIdsByPassage, literalEvidenceIdsByPassage,
    analysisAtomLimit, minimumAtomAllocations, atomAllocations,
  } = fit;
  const visibleLedgerIds = (request.documentLedger ?? []).map(({ id }) => id);
  const reservedWireAtomIds = new Set(Array.from(
    { length: analysisAtomLimit },
    (_value, index) => `a${index.toString(36)}`,
  ));
  if (visibleLedgerIds.length > LATTICE_PROVIDER_CALL_LIMIT * LATTICE_BATCH_ATOM_LIMIT
    || visibleLedgerIds.some((id) => typeof id !== "string" || !id || id.length > 180)
    || new Set(visibleLedgerIds).size !== visibleLedgerIds.length
    || visibleLedgerIds.some((id) => reservedWireAtomIds.has(id))) {
    throw new TypeError("The Lattice provider received invalid analysis ledger identifiers.");
  }
  const passageSchemas = passages.map((_passage, index) => {
    const evidenceIds = evidenceIdsByPassage[index];
    const literalEvidenceIds = literalEvidenceIdsByPassage[index];
    const atomLimit = atomAllocations[index];
    const evidenceSchema = Object.freeze({
      ...ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[3],
      items: Object.freeze({
        ...ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[3].items,
        maximum: evidenceIds.length - 1,
      }),
    });
    const preservationSchema = literalEvidenceIds.length === evidenceIds.length
      ? ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[2]
      : Object.freeze({
        ...ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[2],
        minimum: ANALYSIS_PRESERVATIONS.indexOf("equivalent"),
      });
    const atomSchema = fixedTuple(
      ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[0],
      ANALYSIS_WIRE_ATOM_SCHEMA.prefixItems[1],
      preservationSchema,
      evidenceSchema,
    );
    // For long jobs, anchor one model-classified atom to each source record
    // when the fitted allocation permits. The model may cite shared evidence
    // and add atoms. The decoder and independent reviewer validate the graph.
    let requiredAtomSchemas = [];
    if (atomLimit === 1) {
      requiredAtomSchemas = [fixedTuple(
        ...atomSchema.prefixItems.slice(0, 3),
        fixedTuple(...evidenceIds.map((_id, position) => Object.freeze({ const: position }))),
      )];
    } else if (positionAnchors && evidenceIds.length <= atomLimit) {
      requiredAtomSchemas = evidenceIds.map((_id, position) => fixedTuple(
        ...atomSchema.prefixItems.slice(0, 3),
        Object.freeze({ ...evidenceSchema, prefixItems: Object.freeze([Object.freeze({ const: position })]) }),
      ));
    }
    const atomsSchema = Object.freeze({
      ...ANALYSIS_WIRE_PASSAGE_SCHEMA.prefixItems[2],
      minItems: Math.max(minimumAtomAllocations[index], requiredAtomSchemas.length),
      maxItems: atomLimit,
      ...(requiredAtomSchemas.length === 0 ? {} : { prefixItems: Object.freeze(requiredAtomSchemas) }),
      items: atomSchema,
    });
    const conformanceMaskSchema = analysisWireBitMaskSchema(evidenceIds.length);
    const conformanceMasksSchema = Object.freeze({
      type: "array",
      minItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT,
      maxItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT,
      prefixItems: Object.freeze(Array.from(
        { length: ANALYSIS_CONFORMANCE_ITEM_LIMIT },
        () => conformanceMaskSchema,
      )),
    });
    if (assessSource) return closedWireObject({
      layer: ANALYSIS_WIRE_PASSAGE_SCHEMA.prefixItems[0],
      atoms: atomsSchema,
      evidence: conformanceMasksSchema,
      meets: analysisWireBitMaskSchema(ANALYSIS_CONFORMANCE_ITEM_LIMIT),
    });
    return fixedTuple(
      ANALYSIS_WIRE_PASSAGE_SCHEMA.prefixItems[0],
      ANALYSIS_WIRE_PASSAGE_SCHEMA.prefixItems[1],
      atomsSchema,
      conformanceMasksSchema,
    );
  });
  const linkEndpointCount = fit.relationAtomCount ?? analysisAtomLimit;
  const singletonLedgerTargets = linkEndpointCount === 1 && visibleLedgerIds.length > 0
    ? Object.freeze({
      type: "integer",
      enum: Object.freeze(visibleLedgerIds.map((_id, index) => -index - 1)),
    })
    : null;
  const linkSchema = fixedTuple(
    Object.freeze({
      ...ANALYSIS_WIRE_LINK_SCHEMA.prefixItems[0],
      maximum: linkEndpointCount - 1,
    }),
    ANALYSIS_WIRE_LINK_SCHEMA.prefixItems[1],
    singletonLedgerTargets ?? Object.freeze({
      ...ANALYSIS_WIRE_LINK_SCHEMA.prefixItems[2],
      minimum: visibleLedgerIds.length > 0 ? -visibleLedgerIds.length : 0,
      maximum: linkEndpointCount - 1,
    }),
  );
  return Object.freeze({
    ...ANALYSIS_WIRE_SCHEMA,
    properties: Object.freeze({
      ...ANALYSIS_WIRE_SCHEMA.properties,
      ...(namedDocumentKind ? { d: { type: "string", enum: ANALYSIS_DOCUMENT_KINDS } } : {}),
      p: Object.freeze({
        type: "array",
        minItems: passageSchemas.length,
        maxItems: passageSchemas.length,
        prefixItems: Object.freeze(passageSchemas),
      }),
      l: Object.freeze({
        ...ANALYSIS_WIRE_SCHEMA.properties.l,
        maxItems: linkEndpointCount === 1 && visibleLedgerIds.length === 0
          ? 0
          : Math.min(ANALYSIS_LINK_ITEM_LIMIT, analysisAtomLimit),
        items: linkSchema,
      }),
    }),
  });
}

// Recovery uses named passage slots and homogeneous arrays so the provider
// can finish a different grammar after its positional answer was truncated.
function assessmentRecoverySchema(analysisSchema, fit) {
  const properties = { d: analysisSchema.properties.d };
  for (const [index, row] of analysisSchema.properties.p.prefixItems.entries()) {
    const { layer, atoms, meets } = row.properties;
    const [kind, priority, preservation] = atoms.items.prefixItems;
    const evidence = analysisWireBitMaskSchema(fit.evidenceIdsByPassage[index].length);
    properties[`p${index}`] = closedWireObject({
      layer,
      atoms: { type: "array", minItems: atoms.minItems, maxItems: atoms.maxItems,
        items: closedWireObject({ kind, priority, preservation, evidence }) },
      evidence: { type: "array", minItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT,
        maxItems: ANALYSIS_CONFORMANCE_ITEM_LIMIT, items: evidence },
      meets,
    });
  }
  return closedWireObject(properties);
}

// When the same request has already exhausted multiple structured completions,
// use scalar fields for the same model judgments. The generator cannot spend
// its remaining tokens on whitespace inside these fixed-alphabet fields.
function scalarAssessmentSchema(named, fit) {
  const properties = { d: named.properties.d };
  for (const [index, ids] of fit.evidenceIdsByPassage.entries()) {
    const name = `p${index}`, row = named.properties[name].properties;
    const bounds = row.atoms;
    const codes = ["kind", "priority", "preservation"].map(key => {
      const { minimum, maximum } = bounds.items.properties[key];
      return "(" + Array.from({ length: maximum - minimum + 1 }, (_, n) => minimum + n).join("|") + ")";
    }).join(":") + ":";
    const positions = ids.map((_, position) => position);
    const oneOf = values => values.length === 1 ? String(values[0]) : "(" + values.join("|") + ")";
    const additional = values => values.length ? `([+]${oneOf(values)}){0,${Math.min(2, values.length)}}` : "";
    const atom = codes + oneOf(positions) + additional(positions);
    const required = Array.from({ length: bounds.minItems }, (_, i) => {
      if (bounds.maxItems === 1) return codes + positions.join("[+]");
      if (i < ids.length && ids.length <= bounds.maxItems) return codes + i + additional(positions.filter(position => position !== i));
      return atom;
    });
    const extra = bounds.maxItems - bounds.minItems;
    properties[name] = closedWireObject({
      layer: row.layer,
      atoms: { type: "string", pattern: "^" + required.join(";") + (extra ? `(;${atom}){0,${extra}}` : "") + "$" },
      evidence: { type: "string", pattern: `^[01]{${ids.length}}(/[01]{${ids.length}}){4}$` },
      meets: row.meets,
    });
  }
  return closedWireObject(properties);
}

function expandScalarAssessment(value, schema, fit) {
  if (!exactKeys(value, schema.required)) return null;
  const result = { d: value.d };
  for (const [index, name] of schema.required.slice(1).entries()) {
    const row = value[name], rule = schema.properties[name];
    if (!exactKeys(row, rule.required) || ["atoms", "evidence"].some(key =>
      typeof row[key] !== "string" || row[key].length > 2048
      || !new RegExp(rule.properties[key].pattern, "u").test(row[key]) || /\s/u.test(row[key]))) return null;
    const atoms = [];
    for (const record of row.atoms.split(";")) {
      const [kind, priority, preservation, references] = record.split(":");
      const width = fit.evidenceIdsByPassage[index].length;
      const indices = references.split("+").map(Number);
      if (indices.length > 3 || new Set(indices).size !== indices.length
        || indices.some(position => !Number.isSafeInteger(position) || position < 0 || position >= width)) return null;
      const evidence = Array.from({ length: width }, (_, position) => indices.includes(position) ? "1" : "0").join("");
      atoms.push({ kind: Number(kind), priority: Number(priority), preservation: Number(preservation), evidence });
    }
    result[name] = { layer: row.layer, atoms, evidence: row.evidence.split("/"), meets: row.meets };
  }
  return result;
}

function unpackAssessmentRecovery(value, schema, fit) {
  if (!exactKeys(value, schema.required)) return null;
  const passages = [];
  for (const [index, ids] of fit.evidenceIdsByPassage.entries()) {
    const name = `p${index}`;
    const row = value[name], rowSchema = schema.properties[name];
    if (!exactKeys(row, rowSchema.required) || !Array.isArray(row.atoms)) return null;
    const limits = rowSchema.properties.atoms;
    if (row.atoms.length < limits.minItems || row.atoms.length > limits.maxItems) return null;
    const positions = ids.map((_, position) => position);
    const atoms = [];
    for (const [ordinal, atom] of row.atoms.entries()) {
      if (!exactKeys(atom, limits.items.required)
        || !Number.isSafeInteger(atom.preservation)
        || atom.preservation < limits.items.properties.preservation.minimum) return null;
      const selected = wireMaskSelections(atom.evidence, positions, { minimum: 1, maximum: 3 });
      if (selected === null || (limits.maxItems === 1 && selected.length !== ids.length)) return null;
      if (ids.length <= limits.maxItems && ordinal < ids.length) {
        if (!selected.includes(ordinal)) return null;
        selected.splice(selected.indexOf(ordinal), 1);
        selected.unshift(ordinal);
      }
      atoms.push([atom.kind, atom.priority, atom.preservation, selected]);
    }
    passages.push({ layer: row.layer, atoms, evidence: row.evidence, meets: row.meets });
  }
  return { d: value.d, p: passages };
}

// A rejected link does not invalidate the counts of an otherwise fitted node
// list. Constrain the existing correction to addresses the model can emit.
function fitPriorRelationCounts(fit, counts) {
  if (!Array.isArray(counts) || counts.length !== fit.passages.length
    || counts.some((count, index) => !Number.isSafeInteger(count)
      || count < fit.minimumAtomAllocations[index] || count > fit.atomAllocations[index])) return fit;
  const total = counts.reduce((sum, count) => sum + count, 0);
  return { ...fit, atomAllocations: counts, minimumAtomAllocations: counts, relationAtomCount: total };
}

// A node-only answer can supply immutable addresses for a second, independent
// link request. It cannot itself become the host's completed analysis.
function assessmentNodes(wire, fit) {
  if (!exactKeys(wire, ["d", "p"])) return null;
  const provisional = decodeAnalysisWire({ ...wire, l: [] }, fit, false, null, true);
  if (!Array.isArray(provisional.passages)) return null;
  const localAtoms = [];
  for (const [passageIndex, passage] of provisional.passages.entries()) {
    const evidence = fit.evidenceIdsByPassage[passageIndex];
    for (const atom of passage.atoms) {
      localAtoms.push([localAtoms.length, passageIndex, atom.kind, atom.evidenceSpanIds.map(id => evidence.indexOf(id))]);
    }
  }
  return { wire, localAtoms, counts: provisional.passages.map(passage => passage.atoms.length) };
}

function rememberSourceAssessments(assessments, fit, wire, decoded) {
  const revision = fit.request.analysisRevisionId;
  if (typeof revision !== "string" || !Array.isArray(decoded.passages)) return;
  for (const [index, plan] of decoded.passages.entries()) {
    const source = fit.passages[index];
    assessments.delete(source);
    if (plan.disposition !== "rewrite") continue;
    const row = wire.p[index];
    const records = fit.evidenceRecordsByPassage[index];
    if (records.some(record => typeof record.text !== "string") || records.map(record => record.text).join("") !== source.text) continue;
    const criteria = [...LATTICE_CONFORMANCE_CRITERIA.universal, ...LATTICE_CONFORMANCE_CRITERIA[plan.layer]];
    const spans = [];
    let start = 0;
    for (const [position, record] of records.entries()) {
      const end = start + record.text.length;
      const failed = criteria.filter((_, c) => row.meets[c] === "0" && row.evidence[c][position] === "1");
      if (failed.length && end > start) spans.push({ start, end, failed });
      start = end;
    }
    if (spans.length) assessments.set(source, { revision, spans });
  }
}

function verificationPlansForRequest(request, passages, evidenceByPassage) {
  const plans = request?.analysis?.passages;
  if (!Array.isArray(plans) || plans.length !== passages.length) {
    throw new TypeError("The Lattice provider received invalid verification plans.");
  }
  const fitted = Object.freeze(plans.map((plan, index) => {
    const atoms = plan?.atoms;
    const atomIds = atoms?.map((atom) => atom?.id);
    const evidenceIds = new Set(evidenceByPassage[index].ids);
    const expectedCriteria = plan?.disposition === "retain-if-conformant"
      ? [
        ...LATTICE_CONFORMANCE_CRITERIA.universal,
        ...(LATTICE_CONFORMANCE_CRITERIA[plan?.layer] ?? []),
      ]
      : [];
    if (!record(plan) || plan.passageId !== passages[index].id
      || !INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.layer.enum.includes(plan.layer)
      || !INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.disposition.enum.includes(plan.disposition)
      || !Array.isArray(atomIds) || atomIds.length === 0
      || atomIds.length > INTERNAL_ANALYSIS_PASSAGE_SCHEMA.properties.atoms.maxItems
      || atomIds.some((id) => typeof id !== "string" || !id || id.length > 160)
      || new Set(atomIds).size !== atomIds.length
      || atoms.some((atom) => !record(atom)
        || !Array.isArray(atom.evidenceSpanIds)
        || atom.evidenceSpanIds.length === 0
        || atom.evidenceSpanIds.some((id) => !evidenceIds.has(id)))
      || !Array.isArray(plan.conformanceCriteria)
      || new Set(plan.conformanceCriteria).size !== plan.conformanceCriteria.length
      || plan.conformanceCriteria.some((criterion) => (
        !INTERNAL_VERIFICATION_CRITERION_SCHEMA.properties.criterion.enum.includes(criterion)
      ))
      || plan.conformanceCriteria.length !== expectedCriteria.length
      || expectedCriteria.some((criterion) => !plan.conformanceCriteria.includes(criterion))) {
      throw new TypeError("The Lattice provider received an invalid verification plan.");
    }
    return Object.freeze({
      passageId: plan.passageId,
      layer: plan.layer,
      disposition: plan.disposition,
      atomIds: Object.freeze(atomIds),
      conformanceCriteria: Object.freeze([...plan.conformanceCriteria]),
    });
  }));
  if (fitted.reduce((sum, plan) => sum + plan.atomIds.length, 0) > LATTICE_BATCH_ATOM_LIMIT) {
    throw new TypeError("The Lattice provider received an oversized verification atom plan.");
  }
  return fitted;
}

function fitVerificationRequest(request, namedLayer = false, nameSmallGroupAtoms = false) {
  const passages = analysisPassagesForRequest(request);
  const evidenceByPassage = analysisEvidenceIdsForRequest(request, passages);
  const maximumEvidence = (SOURCE_SPAN_LIMIT * passages.length) + (2 * LITERAL_BATCH_SPAN_LIMIT);
  if (evidenceByPassage.some(({ ids }) => ids.length > MODEL_SOURCE_SPAN_LIMIT)
    || evidenceByPassage.reduce((sum, { ids }) => sum + ids.length, 0) > maximumEvidence) {
    throw new TypeError("The Lattice provider received oversized verification evidence.");
  }
  const plans = verificationPlansForRequest(request, passages, evidenceByPassage);
  return Object.freeze({ passages, evidenceByPassage, plans, namedLayer, namedAccounting: namedLayer && (passages.length >= 3 || nameSmallGroupAtoms) });
}

function verificationWireSchemaForFit(fit, evidenceFirst) {
  const passageSchemas = fit.passages.map((_passage, index) => {
    const plan = fit.plans[index];
    const atomCount = plan.atomIds.length;
    const evidenceCount = fit.evidenceByPassage[index].ids.length;
    const rewrite = plan.disposition === "rewrite";
    const criteria = rewrite ? Object.freeze([]) : plan.conformanceCriteria;
    const evidenceMask = wireBitMaskSchema(evidenceCount);
    const criterionFields = closedWireObject({
      v: VERIFICATION_WIRE_CRITERION_SCHEMA.properties.v,
      s: evidenceMask,
    });
    // A passed retained-source criterion must cite at least one fitted span.
    // Keep each alternative complete for grammar converters that select anyOf
    // before processing sibling object properties. False may cite no evidence.
    const criterionSchema = rewrite ? criterionFields : Object.freeze({
      ...criterionFields,
      anyOf: Object.freeze([
        closedWireObject({
          v: Object.freeze({ type: "boolean", enum: Object.freeze([false]) }),
          s: evidenceMask,
        }),
        closedWireObject({
          v: Object.freeze({ type: "boolean", enum: Object.freeze([true]) }),
          s: wireBitMaskSchema(evidenceCount, { requireSelection: true }),
        }),
      ]),
    });
    const conformanceSchema = closedWireObject({
      v: rewrite
        ? Object.freeze({ type: "boolean", enum: Object.freeze([false]) })
        : VERIFICATION_WIRE_CONFORMANCE_SCHEMA.properties.v,
      s: rewrite
        ? Object.freeze({ ...evidenceMask, enum: Object.freeze(["0".repeat(evidenceCount)]) })
        : evidenceMask,
      k: Object.freeze({
        type: "array",
        minItems: criteria.length,
        maxItems: criteria.length,
        items: criterionSchema,
      }),
    });
    return closedWireObject({
      a: fit.namedAccounting ? { type: "array", minItems: atomCount, maxItems: atomCount, items: { type: "string", enum: ATOM_STATUS_NAMES } } : Object.freeze({
        type: "string",
        minLength: atomCount,
        maxLength: atomCount,
        pattern: `^[012]{${atomCount}}$`,
      }),
      u: VERIFICATION_WIRE_PASSAGE_SCHEMA.properties.u,
      s: evidenceMask,
      f: VERIFICATION_WIRE_PASSAGE_SCHEMA.properties.f,
      l: fit.namedLayer ? { type: "string", enum: VERIFICATION_LAYERS } : VERIFICATION_WIRE_PASSAGE_SCHEMA.properties.l,
      x: wireBitMaskSchema(atomCount, { requireSelection: true }),
      y: wireBitMaskSchema(evidenceCount, { requireSelection: true }),
      c: conformanceSchema,
    });
  });
  const issueSchema = Object.freeze({
    ...closedWireObject({
      c: VERIFICATION_WIRE_ISSUE_SCHEMA.properties.c,
      p: Object.freeze({
        ...VERIFICATION_WIRE_ISSUE_SCHEMA.properties.p,
        maximum: fit.passages.length - 1,
      }),
    }),
    // Local-only checks cannot support a document-wide issue. Keep both
    // alternatives complete; neither selects a failure or an issue default.
    anyOf: Object.freeze([
      closedWireObject({
        c: Object.freeze({ type: "integer", enum: Object.freeze(
          VERIFICATION_ISSUE_CHECK_BINDINGS.filter(({ gatePosition }) => gatePosition !== null)
            .map(({ index }) => index),
        ) }),
        p: Object.freeze({ type: "integer", enum: Object.freeze([-1]) }),
      }),
      closedWireObject({
        c: Object.freeze({ type: "integer", enum: Object.freeze(
          VERIFICATION_ISSUE_CHECK_BINDINGS.map(({ index }) => index),
        ) }),
        p: Object.freeze({ type: "integer", enum: Object.freeze(
          fit.passages.map((_passage, index) => index),
        ) }),
      }),
    ]),
  });
  const passageProperties = Object.fromEntries(
    passageSchemas.map((schema, index) => [String(index), schema]),
  );
  const { g } = VERIFICATION_WIRE_SCHEMA.properties;
  const d = fit.namedAccounting ? { type: "string", enum: VERIFICATION_DECISIONS } : VERIFICATION_WIRE_SCHEMA.properties.d;
  const p = closedWireObject(passageProperties);
  const i = Object.freeze({ ...VERIFICATION_WIRE_SCHEMA.properties.i, items: issueSchema });
  // Both presentations require the same fields and enforce the same fitted constraints.
  return closedWireObject(evidenceFirst ? { g, p, i, d } : { d, g, p, i });
}

function verificationWireLayoutForSchema(schema, fit, analysis) {
  const passages = schema.properties.p;
  return Object.freeze({
    rootFields: Object.freeze([...schema.required]),
    ...(fit.namedLayer ? { independentRegisterNames: VERIFICATION_LAYERS } : {}),
    ...(fit.namedAccounting ? { atomStatusNames: ATOM_STATUS_NAMES, decisionNames: VERIFICATION_DECISIONS } : {}),
    gateWidth: schema.properties.g.minLength,
    passagePositions: Object.freeze([...passages.required]),
    passages: Object.freeze(Object.fromEntries(passages.required.map((position) => {
      const passage = passages.properties[position];
      const conformance = passage.properties.c;
      const criteria = conformance.properties.k;
      const confirmed = conformance.properties.v;
      const spans = conformance.properties.s;
      // Project only existing fitted single-value constraints. Never infer a
      // semantic result or supply defaults for retained-source assessment.
      const fixedProtocolValue = confirmed.enum?.length === 1 && confirmed.enum[0] === false
        && spans.enum?.length === 1 && typeof spans.enum[0] === "string"
        && /^0+$/u.test(spans.enum[0]) && spans.enum[0].length === spans.minLength
        && spans.minLength === spans.maxLength && criteria.minItems === 0 && criteria.maxItems === 0
        ? Object.freeze({ v: confirmed.enum[0], s: spans.enum[0], k: Object.freeze([]) }) : null;
      // The verifier chooses both masks. These indices only translate each
      // supplied atom's existing evidence IDs into the fitted y-mask order.
      const evidenceOrder = fit.evidenceByPassage[position].ids;
      const sourcePositionsByAtom = analysis?.passages[position].atoms.map(({ evidenceSpanIds }) =>
        Object.freeze(evidenceSpanIds.map((id) => evidenceOrder.indexOf(id))));
      return [position, Object.freeze({
        fields: Object.freeze([...passage.required]),
        ...(sourcePositionsByAtom ? {
          sourcePositionsByAtom: Object.freeze(sourcePositionsByAtom),
          sourceAtomsByPosition: Object.freeze(evidenceOrder.map((_, index) => Object.freeze(
            sourcePositionsByAtom.flatMap((positions, atom) => positions.includes(index) ? [atom] : []),
          ))),
        } : {}),
        widths: Object.freeze(Object.fromEntries(["a", "s", "f", "x", "y"].map((key) => (
          [key, passage.properties[key].minLength ?? passage.properties[key].minItems]
        )))),
        conformance: Object.freeze({
          fields: Object.freeze([...conformance.required]),
          spanWidth: conformance.properties.s.minLength,
          criterionCount: criteria.minItems,
          criterionFields: Object.freeze([...criteria.items.required]),
          criterionSpanWidth: criteria.items.properties.s.minLength,
          ...(fixedProtocolValue === null ? {} : { fixedProtocolValue }),
        }),
      })];
    }))),
    issueType: schema.properties.i.type,
    issueItemType: schema.properties.i.items.type,
    issueFields: Object.freeze([...schema.properties.i.items.required]),
    issueCheckBindings: VERIFICATION_ISSUE_CHECK_BINDINGS,
  });
}

// Each group keeps the exact single-review schema, evidence indices and verdict.
// The enclosing keys identify the two original groups within one assembly.
function fitReviewPair(first, second) {
  if (!first.sourceFingerprint || first.sourceFingerprint !== second.sourceFingerprint
    || !first.candidateFingerprint || first.candidateFingerprint !== second.candidateFingerprint
    || first.signal !== second.signal || first.batch.id === second.batch.id
    || first.protocolFeedback || second.protocolFeedback
    || Object.hasOwn(first, "verification") !== Object.hasOwn(second, "verification")) return null;
  const ids = new Set(first.batch.passages.map(p => p.id));
  if (second.batch.passages.some(p => ids.has(p.id))) return null;
  const groups = [first, second].map(request => {
    const fit = fitVerificationRequest(request, true);
    const schema = verificationWireSchemaForFit(fit, true);
    return { request, fit, schema, layout: verificationWireLayoutForSchema(schema, fit, request.analysis) };
  });
  // Both minified group results use the same 2,048-token response allowance.
  // Long retained-source criterion arrays can take up that room individually.
  const criteria = groups.flatMap(group => group.fit.plans).reduce((n, plan) => n + plan.conformanceCriteria.length, 0);
  if (criteria > 20 || groups[0].fit.namedAccounting !== groups[1].fit.namedAccounting) return null;
  return { groups, schema: closedWireObject(Object.fromEntries(groups.map(g => [g.request.batch.id, g.schema]))) };
}

function presentationPlanSchema(count) {
  if (!Number.isSafeInteger(count) || count < 2 || count > LATTICE_PASSAGE_LIMIT) throw new TypeError("Invalid presentation unit count.");
  return closedWireObject({ paragraphs: { type: "array", minItems: 0, maxItems: count, items: {
    type: "array", minItems: 1, maxItems: count, items: { type: "integer", minimum: 1, maximum: count },
  } } });
}

const EDITORIAL_VERDICTS = Object.freeze(["clear-and-faithful", "still-obscure", "changed-meaning"]);

function fitCertificationRequest(request) {
  const certificateId = request?.certificateId;
  const obligationIds = request?.obligationIds;
  if (typeof certificateId !== "string" || !certificateId
    || certificateId.length > DOCUMENT_CERTIFICATION_SCHEMA.properties.certificateId.maxLength
    || !CERTIFICATION_WIRE_ID_PATTERN.test(certificateId)
    || !Array.isArray(obligationIds)
    || obligationIds.length < DOCUMENT_CERTIFICATION_SCHEMA.properties.obligationIds.minItems
    || obligationIds.length > DOCUMENT_CERTIFICATION_SCHEMA.properties.obligationIds.maxItems
    || obligationIds.some((id) => typeof id !== "string" || !id || id.length > 160
      || !CERTIFICATION_WIRE_ID_PATTERN.test(id))
    || new Set(obligationIds).size !== obligationIds.length) {
    throw new TypeError("The Lattice provider received an invalid certification obligation.");
  }
  const judgments = documentJudgmentComparisons(request);
  const citations = judgments.filter(comparison => comparison.localFamily === null);
  const inferences = documentEvidenceComparisons(request.source, request.candidate);
  const commitments = documentCommitmentComparisons(request.source, request.candidate);
  const frames = commitments.filter(row => !row.isolated);
  const editorialCount = request.analysis?.passages?.filter(plan => plan.editorialTarget).length ?? 0;
  const maximalWire = JSON.stringify({
    ...(editorialCount ? { f: Array(editorialCount).fill("clear-and-faithful") } : {}),
    ...(frames.length ? { r: frames.map(row => row.choices.reduce((longest, choice) => choice.length > longest.length ? choice : longest)) } : {}),
    ...(inferences.length ? { e: inferences.map(() => ["support-only", "support-only", "compensating-change"]) } : {}),
    ...(citations.length ? { j: citations.map(() => "changed-or-missing") } : {}),
    c: certificateId,
    o: obligationIds,
    d: CERTIFICATION_DECISIONS.length - 1,
    k: CERTIFICATION_CHECK_NAMES.map(() => false),
    i: Array.from(
      { length: DOCUMENT_CERTIFICATION_SCHEMA.properties.issues.maxItems },
      (_value, index) => CERTIFICATION_CHECK_NAMES.length - 1 - index,
    ),
  });
  if (maximalWire.length > LATTICE_CERTIFICATION_WIRE_CHARACTER_LIMIT) {
    throw new TypeError("The Lattice provider received oversized certification identifiers.");
  }
  return Object.freeze({ certificateId, obligationIds: Object.freeze([...obligationIds]), judgments, citations, inferences, commitments, frames, editorialCount });
}

function certificationWireSchemaForFit(fit) {
  return Object.freeze({
    ...CERTIFICATION_WIRE_SCHEMA,
    required: [...(fit.editorialCount ? ["f"] : []), ...(fit.frames.length ? ["r"] : []), ...(fit.inferences.length ? ["e"] : []), ...(fit.citations.length ? ["j"] : []), ...CERTIFICATION_WIRE_SCHEMA.required],
    properties: Object.freeze({
      ...(fit.editorialCount ? { f: { type: "array", minItems: fit.editorialCount, maxItems: fit.editorialCount, items: { type: "string", enum: EDITORIAL_VERDICTS } } } : {}),
      ...(fit.frames.length ? { r: { type: "array", minItems: fit.frames.length, maxItems: fit.frames.length,
        items: { type: "string", enum: [...new Set(fit.frames.flatMap(row => row.choices))] } } } : {}),
      ...(fit.inferences.length ? { e: { type: "array", minItems: fit.inferences.length, maxItems: fit.inferences.length,
        items: { type: "array", minItems: 3, maxItems: 3, items: { type: "string", enum: [...new Set([...LATTICE_INFERENCE_READINGS, ...LATTICE_OBJECTION_RELATIONS])] } } } } : {}),
      ...(fit.citations.length ? { j: {
        type: "array", minItems: fit.citations.length, maxItems: fit.citations.length,
        items: { type: "string", enum: [...fit.citations[0].candidateWords.keys(), "unlisted-equivalent", "changed-or-missing"] },
      } } : {}),
      ...CERTIFICATION_WIRE_SCHEMA.properties,
      c: Object.freeze({
        ...CERTIFICATION_WIRE_SCHEMA.properties.c,
        enum: Object.freeze([fit.certificateId]),
      }),
      o: Object.freeze({
        type: "array",
        minItems: fit.obligationIds.length,
        maxItems: fit.obligationIds.length,
        items: Object.freeze({
          ...CERTIFICATION_WIRE_SCHEMA.properties.o.items,
          enum: fit.obligationIds,
        }),
      }),
    }),
  });
}

function exactKeys(value, keys) {
  if (!record(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length
    && actual.every((key, index) => key === expected[index]);
}

function fittedStringLength(schema) {
  const explicitLength = schema.maxLength ?? schema.minLength;
  if (Number.isSafeInteger(explicitLength) && explicitLength >= 0) return explicitLength;
  const binaryWidth = typeof schema.pattern === "string"
    ? /^\^\[01\]\{([1-9]\d*)\}\$$/u.exec(schema.pattern)
    : null;
  const parsedWidth = binaryWidth ? Number(binaryWidth[1]) : null;
  if (Number.isSafeInteger(parsedWidth)) return parsedWidth;
  return 1;
}

function maximalFittedSchemaValue(schema) {
  if (!record(schema)) throw new TypeError("The Lattice provider received an invalid fitted schema.");
  if (Object.hasOwn(schema, "const")) return schema.const;
  if (Array.isArray(schema.enum)) {
    return [...schema.enum].sort((left, right) => (
      JSON.stringify(right).length - JSON.stringify(left).length
    ))[0];
  }
  if (schema.type === "string") return "1".repeat(fittedStringLength(schema));
  if (schema.type === "integer") {
    const candidates = [schema.minimum, schema.maximum].filter(Number.isSafeInteger);
    if (candidates.length === 0) return 0;
    return candidates.sort((left, right) => (
      JSON.stringify(right).length - JSON.stringify(left).length
    ))[0];
  }
  if (schema.type === "array") {
    if (Array.isArray(schema.prefixItems)) {
      const prefix = schema.prefixItems.map(maximalFittedSchemaValue);
      const maximumLength = schema.maxItems ?? schema.minItems ?? prefix.length;
      if (maximumLength <= prefix.length || !record(schema.items)) return prefix;
      return [
        ...prefix,
        ...Array.from(
          { length: maximumLength - prefix.length },
          () => maximalFittedSchemaValue(schema.items),
        ),
      ];
    }
    if (!record(schema.items)) return [];
    return Array.from(
      { length: schema.maxItems ?? schema.minItems ?? 0 },
      () => maximalFittedSchemaValue(schema.items),
    );
  }
  if (schema.type === "object" && Array.isArray(schema.required)) {
    return Object.fromEntries(schema.required.map((key) => (
      [key, maximalFittedSchemaValue(schema.properties[key])]
    )));
  }
  if (schema.type === "boolean") return false;
  throw new TypeError("The Lattice provider received an unsupported fitted schema.");
}

function analysisOutputTokenLimitForSchema(schema) {
  const canonicalCharacters = JSON.stringify(maximalFittedSchemaValue(schema)).length;
  if (canonicalCharacters > ANALYSIS_MAX_OUTPUT_TOKENS) {
    throw new TypeError("The Lattice provider received an oversized fitted analysis wire.");
  }
  const fitted = Math.max(ANALYSIS_MIN_OUTPUT_TOKENS, 2 * canonicalCharacters);
  const rounded = Math.ceil(fitted / ANALYSIS_OUTPUT_TOKEN_STEP) * ANALYSIS_OUTPUT_TOKEN_STEP;
  return Math.min(ANALYSIS_MAX_OUTPUT_TOKENS, rounded);
}

function wireEnumValue(index, values) {
  return Number.isSafeInteger(index) && index >= 0 && index < values.length
    ? values[index]
    : null;
}

function wireMaskSelections(mask, values, { minimum = 0, maximum = values.length } = {}) {
  if (typeof mask !== "string" || mask.length !== values.length || !/^[01]+$/u.test(mask)
    || !Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum)
    || minimum < 0 || maximum < minimum) return null;
  const selected = values.filter((_value, index) => mask[index] === "1");
  return selected.length >= minimum && selected.length <= maximum ? selected : null;
}

function wireIndexPositions(indices, valueCount, { minimum = 0, maximum = valueCount } = {}) {
  if (!Array.isArray(indices) || !Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum)
    || minimum < 0 || maximum < minimum || indices.length < minimum || indices.length > maximum
    || indices.some((index) => (
      !Number.isSafeInteger(index) || index < 0 || index >= valueCount
    ))) return null;
  const positions = [...new Set(indices)].sort((left, right) => left - right);
  return positions.length >= minimum && positions.length <= maximum ? positions : null;
}

function derivedAnalysisAtomValue(records, kind) {
  const sourceText = records.map((record) => (
    typeof record?.text === "string" ? record.text : ""
  )).join(" ").replace(/\s+/gu, " ").trim();
  const excerpt = graphemeExcerpt(sourceText, "start", 180).trim();
  let isolateDepth = 0;
  for (const character of excerpt) {
    const codePoint = character.codePointAt(0);
    if (codePoint >= 0x2066 && codePoint <= 0x2068) isolateDepth += 1;
    else if (codePoint === 0x2069) isolateDepth -= 1;
    if (isolateDepth < 0 || isolateDepth > 8) return `Evidence-grounded ${kind}`;
  }
  const balancedExcerpt = isolateDepth > 0
    ? `${excerpt}${"\u2069".repeat(isolateDepth)}`
    : excerpt;
  return balancedExcerpt || `Evidence-grounded ${kind}`;
}

function derivedAnalysisDiscourse(layer) {
  return `Preserve the passage's evidence-grounded ${layer} function.`;
}

function derivedAnalysisRationale(layer) {
  return `Use the ${layer} layer to make cited source commitments legible without adding meaning.`;
}

function rejectedAnalysisWire(category, rejectionCategory = "other", rule = "unknown") {
  const result = {};
  ANALYSIS_DECODER_FAILURES.set(
    result,
    ANALYSIS_DECODER_FAILURE_CATEGORY_SET.has(category) ? category : "response-shape",
  );
  return rememberRejectedResult(result, rejectionCategory, rule);
}

// Classify only an already rejected index list. These static predicate codes
// retain no position, count, source span, provider value, or error prose.
function rejectedAnalysisEvidencePositions(indices, valueCount) {
  try {
    if (!Array.isArray(indices)) return rejectedAnalysisWire("evidence", "value-type", "A02T");
    if (indices.length < 1) return rejectedAnalysisWire("evidence", "coverage", "A02M");
    if (indices.length > 3) return rejectedAnalysisWire("evidence", "collection-bound", "A02X");
    if (indices.some((index) => !Number.isSafeInteger(index))) {
      return rejectedAnalysisWire("evidence", "value-domain", "A02I");
    }
    if (indices.some((index) => index < 0 || index >= valueCount)) {
      return rejectedAnalysisWire("evidence", "reference", "A02R");
    }
  } catch { /* Observation must preserve the original evidence rejection. */ }
  return rejectedAnalysisWire("evidence");
}

function decodeAnalysisWire(value, fit, observeRetentionDowngrade = false, onInvalidLinks = null, assessSource = false, namedDocumentKind = false) {
  const ledgerIds = (fit?.request?.documentLedger ?? []).map(({ id }) => id);
  if (!fit || !exactKeys(value, ["d", "p", "l"])
    || !Array.isArray(value.p) || !Array.isArray(value.l)) {
    return rejectedAnalysisWire("response-shape");
  }
  if (value.p.length !== fit.passages.length) {
    return rejectedAnalysisWire("passage-coverage");
  }
  if (value.l.length > Math.min(ANALYSIS_LINK_ITEM_LIMIT, fit.analysisAtomLimit)) {
    return rejectedAnalysisWire("relation");
  }
  const documentKind = namedDocumentKind ? value.d : wireEnumValue(value.d, ANALYSIS_DOCUMENT_KINDS);
  if (!ANALYSIS_DOCUMENT_KINDS.includes(documentKind)) return rejectedAnalysisWire("response-shape");
  const rawPassages = [];
  const flatAtoms = [];
  for (let passageIndex = 0; passageIndex < value.p.length; passageIndex += 1) {
    let passage = value.p[passageIndex];
    if (assessSource) {
      if (!exactKeys(passage, ["layer", "atoms", "evidence", "meets"])
        || typeof passage.meets !== "string" || !/^[01]{5}$/u.test(passage.meets)) {
        return rejectedAnalysisWire("conformance");
      }
      // All five positive judgments still need nonempty evidence with full
      // coverage below. An actual failed criterion requires a writer.
      const choice = passage.meets === "11111" ? "retain-if-conformant" : "rewrite";
      passage = [passage.layer, ANALYSIS_DISPOSITIONS.indexOf(choice), passage.atoms, passage.evidence];
    }
    const evidenceIds = fit.evidenceIdsByPassage[passageIndex];
    const evidenceRecords = fit.evidenceRecordsByPassage[passageIndex];
    if (!Array.isArray(passage) || passage.length !== 4
      || !Array.isArray(passage[2]) || !Array.isArray(passage[3])) {
      return rejectedAnalysisWire("response-shape");
    }
    if (passage[2].length < fit.minimumAtomAllocations[passageIndex]) {
      return rejectedAnalysisWire("evidence", "coverage", "A01");
    }
    if (passage[2].length > fit.atomAllocations[passageIndex]) {
      return rejectedAnalysisWire("capacity");
    }
    if (passage[3].length !== ANALYSIS_CONFORMANCE_ITEM_LIMIT) {
      return rejectedAnalysisWire("conformance");
    }
    const layer = wireEnumValue(passage[0], ANALYSIS_LAYERS);
    const disposition = wireEnumValue(passage[1], ANALYSIS_DISPOSITIONS);
    if (layer === null || disposition === null) {
      return rejectedAnalysisWire("response-shape");
    }
    const conformanceSelections = passage[3].map((mask) => (
      wireMaskSelections(mask, evidenceIds)
    ));
    if (conformanceSelections.some((selection) => selection === null)) {
      return rejectedAnalysisWire("conformance");
    }
    const atoms = [];
    for (const rawAtom of passage[2]) {
      if (!Array.isArray(rawAtom) || rawAtom.length !== 4) {
        return rejectedAnalysisWire("response-shape");
      }
      const kind = wireEnumValue(rawAtom[0], ANALYSIS_ATOM_KINDS);
      const priority = wireEnumValue(rawAtom[1], ANALYSIS_PRIORITIES);
      const rawPreservation = wireEnumValue(rawAtom[2], ANALYSIS_PRESERVATIONS);
      const evidencePositions = wireIndexPositions(rawAtom[3], evidenceIds.length, {
        minimum: 1,
        maximum: 3,
      });
      if (kind === null || priority === null || rawPreservation === null) {
        return rejectedAnalysisWire("response-shape");
      }
      if (evidencePositions === null) return rejectedAnalysisEvidencePositions(rawAtom[3], evidenceIds.length);
      const evidenceSpanIds = evidencePositions.map((evidenceIndex) => evidenceIds[evidenceIndex]);
      const selectedEvidenceRecords = evidencePositions.map((evidenceIndex) => (
        evidenceRecords[evidenceIndex]
      ));
      const preservation = rawPreservation === "exact"
        && !selectedEvidenceRecords.every(({ kind: evidenceKind }) => evidenceKind === "literal")
        ? "equivalent"
        : rawPreservation;
      const atom = {
        id: `a${flatAtoms.length.toString(36)}`,
        kind,
        value: derivedAnalysisAtomValue(selectedEvidenceRecords, kind),
        priority,
        preservation,
        evidenceSpanIds,
        links: [],
      };
      atoms.push(atom);
      flatAtoms.push(atom);
    }
    rawPassages.push({
      passageId: fit.passages[passageIndex].id,
      discourseFunction: derivedAnalysisDiscourse(layer),
      layer,
      disposition,
      rationale: derivedAnalysisRationale(layer),
      atoms,
      conformanceSelections,
      evidenceIds,
    });
  }
  if (flatAtoms.length > fit.analysisAtomLimit) return rejectedAnalysisWire("capacity");
  const invalidLinks = () => {
    onInvalidLinks?.(rawPassages.map(passage => passage.atoms.length));
    return rejectedAnalysisWire("relation");
  };
  const linkKeys = new Set();
  for (const rawLink of value.l) {
    if (!Array.isArray(rawLink) || rawLink.length !== 3
      || !Number.isSafeInteger(rawLink[0]) || !Number.isSafeInteger(rawLink[2])) {
      return invalidLinks();
    }
    const sourceAtom = flatAtoms[rawLink[0]];
    const relation = wireEnumValue(rawLink[1], ANALYSIS_RELATIONS);
    const targetAtomId = rawLink[2] >= 0
      ? flatAtoms[rawLink[2]]?.id
      : ledgerIds[-rawLink[2] - 1];
    const key = `${rawLink[0]}\u241f${relation}\u241f${targetAtomId}`;
    if (relation === null || !sourceAtom || typeof targetAtomId !== "string") {
      return invalidLinks();
    }
    if (targetAtomId === sourceAtom.id || linkKeys.has(key)) continue;
    if (sourceAtom.links.length >= INTERNAL_ANALYSIS_ATOM_SCHEMA.properties.links.maxItems) {
      return invalidLinks();
    }
    linkKeys.add(key);
    sourceAtom.links.push({ relation, targetAtomId });
  }
  const passages = [];
  const passageOrigins = [];
  let retentionDowngraded = false;
  for (const rawPassage of rawPassages) {
    const coveredEvidence = new Set(rawPassage.atoms.flatMap(({ evidenceSpanIds }) => evidenceSpanIds));
    if (coveredEvidence.size !== rawPassage.evidenceIds.length
      || rawPassage.evidenceIds.some((id) => !coveredEvidence.has(id))) {
      return rejectedAnalysisWire("evidence", "coverage", "A03");
    }
    const ambiguityAtomIds = rawPassage.atoms
      .filter(({ kind }) => kind === "ambiguity" || kind === "uncertainty")
      .map(({ id }) => id);
    if (ambiguityAtomIds.length > INTERNAL_ANALYSIS_PASSAGE_SCHEMA
      .properties.ambiguityAtomIds.maxItems) return rejectedAnalysisWire("ambiguity");
    let conformanceCriteria = [];
    let conformanceEvidenceSpanIds = [];
    let conformanceAssertions = [];
    let disposition = rawPassage.disposition;
    let passageRetentionDowngraded = false;
    if (disposition === "retain-if-conformant") {
      conformanceCriteria = [
        ...LATTICE_CONFORMANCE_CRITERIA.universal,
        ...LATTICE_CONFORMANCE_CRITERIA[rawPassage.layer],
      ];
      if (conformanceCriteria.length !== ANALYSIS_CONFORMANCE_ITEM_LIMIT) {
        return rejectedAnalysisWire("conformance");
      }
      conformanceAssertions = rawPassage.conformanceSelections.map((evidenceSpanIds, index) => (
        evidenceSpanIds.length === 0 ? null : {
          criterion: conformanceCriteria[index],
          evidenceSpanIds,
        }
      ));
      const assertedEvidence = new Set(
        conformanceAssertions.flatMap((assertion) => assertion?.evidenceSpanIds ?? []),
      );
      if (conformanceAssertions.some((assertion) => assertion === null)
        || assertedEvidence.size !== rawPassage.evidenceIds.length
        || rawPassage.evidenceIds.some((id) => !assertedEvidence.has(id))) {
        disposition = "rewrite";
        retentionDowngraded = true;
        passageRetentionDowngraded = true;
        conformanceCriteria = [];
        conformanceAssertions = [];
      } else {
        conformanceEvidenceSpanIds = [...rawPassage.evidenceIds];
      }
    }
    passages.push({
      passageId: rawPassage.passageId,
      discourseFunction: rawPassage.discourseFunction,
      layer: rawPassage.layer,
      disposition,
      rationale: rawPassage.rationale,
      atoms: rawPassage.atoms,
      ambiguityAtomIds,
      conformanceCriteria,
      conformanceEvidenceSpanIds,
      conformanceAssertions,
    });
    passageOrigins.push({
      passage: passages.at(-1),
      source: fit.passages[passages.length - 1],
      retentionDowngraded: passageRetentionDowngraded,
    });
  }
  const result = { documentKind, passages, questions: [] };
  rememberLatticeAnalysisPassageOrigins(result, passageOrigins);
  // Attach no observation to a partial or rejected decode. This branch changes
  // neither the canonicalization above nor any accepted analysis value.
  if (observeRetentionDowngrade) {
    rememberLatticeAnalysisRetentionDowngrade(result, retentionDowngraded ? "present" : "none");
  }
  return result;
}

function namedAtomStatuses(statuses, atomIds) {
  if (!Array.isArray(statuses) || statuses.length !== atomIds.length || !statuses.every(s => ATOM_STATUS_NAMES.includes(s))) return null;
  return { checked: atomIds.filter((_, i) => statuses[i] === "preserved"), missing: atomIds.filter((_, i) => statuses[i] === "missing") };
}

function wireAtomStatuses(statuses, atomIds) {
  if (typeof statuses !== "string" || statuses.length !== atomIds.length
    || !/^[012]+$/u.test(statuses)) return null;
  return Object.freeze({
    checked: atomIds.filter((_id, index) => statuses[index] === "1"),
    missing: atomIds.filter((_id, index) => statuses[index] === "2"),
  });
}

function rejectedPrivateWire(category, rule = "unknown") {
  return rememberRejectedResult({}, category, rule);
}

function rejectedFieldSetCategory(value) {
  return record(value) ? "field-set" : "object-type";
}

function rejectedEnumCategory(value) {
  return typeof value === "number" ? "value-domain" : "value-type";
}

function rejectedMaskCategory(mask, values, { minimum = 0, maximum = values.length } = {}) {
  try {
    if (typeof mask !== "string") return "value-type";
    if (mask.length !== values.length || !/^[01]+$/u.test(mask)) return "value-domain";
    const selectedCount = values.filter((_value, index) => mask[index] === "1").length;
    if (selectedCount < minimum) return "coverage";
    if (selectedCount > maximum) return "collection-bound";
    return "other";
  } catch {
    return "other";
  }
}

// Classify only an already rejected guard with a source-defined base code.
function rejectedFieldSetRule(value, base) {
  try { return base + (record(value) ? "F" : "O"); } catch { return "unknown"; }
}

function rejectedEnumRule(value, base) {
  try { return base + (typeof value !== "number" ? "T" : !Number.isSafeInteger(value) ? "I" : "R"); }
  catch { return "unknown"; }
}

function rejectedStringRule(value, values, base, { alphabet = /^[01]+$/u, minimum = 0, maximum = values.length } = {}) {
  try {
    if (typeof value !== "string") return base + "T";
    if (value.length !== values.length) {
      // Refine only an already rejected passage-check width. No raw length or
      // mask bits leave this boundary; length still precedes alphabet checks.
      if (base === "V14") return value.length === 0 ? "V14LE" : value.length < values.length ? "V14LS" : "V14LG";
      return base + "L";
    }
    if (!alphabet.test(value)) return base + "A";
    const selected = values.filter((_item, index) => value[index] === "1").length;
    if (selected < minimum) return base + "M";
    if (selected > maximum) return base + "X";
  } catch { /* Observation must preserve rejection. */ }
  return "unknown";
}

function decodeVerificationWire(value, fit) {
  const passageKeys = fit?.passages?.map((_passage, index) => String(index));
  if (!fit) return rejectedPrivateWire("other", "V00");
  if (!exactKeys(value, ["d", "g", "p", "i"])) return rejectedPrivateWire(rejectedFieldSetCategory(value), rejectedFieldSetRule(value, "V01"));
  if (!exactKeys(value.p, passageKeys)) return rejectedPrivateWire(rejectedFieldSetCategory(value.p), rejectedFieldSetRule(value.p, "V02"));
  if (!Array.isArray(value.i)) return rejectedPrivateWire("value-type", "V03");
  if (value.i.length > VERIFICATION_SCHEMA.properties.issues.maxItems) return rejectedPrivateWire("collection-bound", "V04");
  const decision = fit.namedAccounting ? (VERIFICATION_DECISIONS.includes(value.d) ? value.d : null) : wireEnumValue(value.d, VERIFICATION_DECISIONS);
  const failedGates = wireMaskSelections(value.g, VERIFICATION_GATES);
  if (decision === null) {
    if (fit.namedAccounting) return typeof value.d === "string" ? rejectedPrivateWire("value-domain", "V05R") : rejectedPrivateWire("value-type", "V05T");
    return rejectedPrivateWire(rejectedEnumCategory(value.d), rejectedEnumRule(value.d, "V05"));
  }
  if (failedGates === null) return rejectedPrivateWire(rejectedMaskCategory(value.g, VERIFICATION_GATES), rejectedStringRule(value.g, VERIFICATION_GATES, "V06"));
  const passages = [];
  for (let index = 0; index < fit.passages.length; index += 1) {
    const passage = value.p[String(index)];
    const plan = fit.plans[index];
    const evidenceIds = fit.evidenceByPassage[index].ids;
    if (!exactKeys(passage, ["a", "u", "s", "f", "l", "x", "y", "c"])) return rejectedPrivateWire(rejectedFieldSetCategory(passage), rejectedFieldSetRule(passage, "V07"));
    if (typeof passage.u !== "boolean") return rejectedPrivateWire("value-type", "V08");
    if (!exactKeys(passage.c, ["v", "s", "k"])) return rejectedPrivateWire(rejectedFieldSetCategory(passage.c), rejectedFieldSetRule(passage.c, "V09"));
    if (typeof passage.c.v !== "boolean") return rejectedPrivateWire("value-type", "V10");
    if (!Array.isArray(passage.c.k)) return rejectedPrivateWire("value-type", "V11");
    const atomStatuses = fit.namedAccounting ? namedAtomStatuses(passage.a, plan.atomIds) : wireAtomStatuses(passage.a, plan.atomIds);
    const unmodeledSpanIds = wireMaskSelections(passage.s, evidenceIds, { maximum: 12 });
    const failedChecks = wireMaskSelections(passage.f, VERIFICATION_PASSAGE_CHECKS);
    const independentLayer = fit.namedLayer
      ? (VERIFICATION_LAYERS.includes(passage.l) ? passage.l : null)
      : wireEnumValue(passage.l, VERIFICATION_LAYERS);
    const layerEvidenceAtomIds = wireMaskSelections(passage.x, plan.atomIds, { minimum: 1 });
    const layerEvidenceSpanIds = wireMaskSelections(passage.y, evidenceIds, { minimum: 1 });
    const conformanceEvidenceSpanIds = wireMaskSelections(passage.c.s, evidenceIds);
    if (atomStatuses === null) {
      if (fit.namedAccounting) {
        if (!Array.isArray(passage.a)) return rejectedPrivateWire("value-type", "V12T");
        return rejectedPrivateWire("value-domain", passage.a.length === plan.atomIds.length ? "V12A" : "V12L");
      }
      return rejectedPrivateWire(typeof passage.a === "string" ? "value-domain" : "value-type", rejectedStringRule(passage.a, plan.atomIds, "V12", { alphabet: /^[012]+$/u }));
    }
    if (unmodeledSpanIds === null) return rejectedPrivateWire(rejectedMaskCategory(passage.s, evidenceIds, { maximum: 12 }), rejectedStringRule(passage.s, evidenceIds, "V13", { maximum: 12 }));
    if (failedChecks === null) return rejectedPrivateWire(rejectedMaskCategory(passage.f, VERIFICATION_PASSAGE_CHECKS), rejectedStringRule(passage.f, VERIFICATION_PASSAGE_CHECKS, "V14"));
    if (independentLayer === null) {
      if (fit.namedLayer) return typeof passage.l === "string" ? rejectedPrivateWire("value-domain", "V15R") : rejectedPrivateWire("value-type", "V15T");
      return rejectedPrivateWire(rejectedEnumCategory(passage.l), rejectedEnumRule(passage.l, "V15"));
    }
    if (layerEvidenceAtomIds === null) return rejectedPrivateWire(rejectedMaskCategory(passage.x, plan.atomIds, { minimum: 1 }), rejectedStringRule(passage.x, plan.atomIds, "V16", { minimum: 1 }));
    if (layerEvidenceSpanIds === null) return rejectedPrivateWire(rejectedMaskCategory(passage.y, evidenceIds, { minimum: 1 }), rejectedStringRule(passage.y, evidenceIds, "V17", { minimum: 1 }));
    if (conformanceEvidenceSpanIds === null) return rejectedPrivateWire(rejectedMaskCategory(passage.c.s, evidenceIds), rejectedStringRule(passage.c.s, evidenceIds, "V18"));
    const rewrite = plan.disposition === "rewrite";
    const rawCriterionChecks = passage.c.k;
    if (rewrite) {
      if (passage.c.v !== false || conformanceEvidenceSpanIds.length !== 0
        || rawCriterionChecks.length !== 0) return rejectedPrivateWire("consistency", "V19");
    } else if (rawCriterionChecks.length !== plan.conformanceCriteria.length) {
      return rejectedPrivateWire("coverage", "V20");
    }
    const criterionChecks = [];
    for (let criterionIndex = 0; criterionIndex < rawCriterionChecks.length; criterionIndex += 1) {
      const check = rawCriterionChecks[criterionIndex];
      if (!exactKeys(check, ["v", "s"])) return rejectedPrivateWire(rejectedFieldSetCategory(check), rejectedFieldSetRule(check, "V21"));
      if (typeof check.v !== "boolean") return rejectedPrivateWire("value-type", "V22");
      const evidenceSpanIds = wireMaskSelections(check.s, evidenceIds, {
        minimum: check.v ? 1 : 0,
      });
      if (evidenceSpanIds === null) return rejectedPrivateWire(rejectedMaskCategory(check.s, evidenceIds, { minimum: check.v ? 1 : 0 }), rejectedStringRule(check.s, evidenceIds, "V23", { minimum: check.v ? 1 : 0 }));
      criterionChecks.push({
        criterion: plan.conformanceCriteria[criterionIndex],
        passed: check.v,
        evidenceSpanIds,
      });
    }
    passages.push({
      passageId: plan.passageId,
      checkedAtomIds: atomStatuses.checked,
      missingAtomIds: atomStatuses.missing,
      unsupportedClaims: passage.u
        ? [{ claim: "The candidate contains unsupported meaning.", evidence: "" }]
        : [],
      unmodeledSpanIds,
      failedChecks,
      conformanceConfirmed: passage.c.v,
      conformanceEvidenceSpanIds,
      independentLayer,
      layerEvidenceAtomIds,
      layerEvidenceSpanIds,
      criterionChecks,
    });
  }
  const issues = [];
  const issueKeys = new Set();
  for (let index = 0; index < value.i.length; index += 1) {
    const issue = value.i[index];
    if (!exactKeys(issue, ["c", "p"])) return rejectedPrivateWire(rejectedFieldSetCategory(issue), rejectedFieldSetRule(issue, "V24"));
    if (!Number.isSafeInteger(issue.p)) return rejectedPrivateWire(rejectedEnumCategory(issue.p), rejectedEnumRule(issue.p, "V25"));
    if (issue.p < -1 || issue.p >= fit.passages.length) return rejectedPrivateWire("reference", "V26");
    const checkIndex = issue.c;
    const check = wireEnumValue(checkIndex, VERIFICATION_ISSUE_CHECKS);
    if (check === null) return rejectedPrivateWire(rejectedEnumCategory(checkIndex), rejectedEnumRule(checkIndex, "V27"));
    const issueKey = `${checkIndex}:${issue.p}`;
    if (issueKeys.has(issueKey)) return rejectedPrivateWire("duplicate", "V28");
    issueKeys.add(issueKey);
    issues.push({
      id: `wire-issue-${index + 1}`,
      check,
      passageId: issue.p === -1 ? "" : fit.passages[issue.p].id,
      atomIds: [],
      message: "The independent check did not clear a required condition.",
    });
  }
  return {
    decision,
    failedGates,
    passages,
    issues,
    questions: [],
  };
}

function decodeCertificationWire(value, fit) {
  if (!fit) return rejectedPrivateWire("other", "C00");
  const fields = [...(fit.editorialCount ? ["f"] : []), ...(fit.frames.length ? ["r"] : []), ...(fit.inferences.length ? ["e"] : []), ...(fit.citations.length ? ["j"] : []), "c", "o", "d", "k", "i"];
  if (!exactKeys(value, fields)) return rejectedPrivateWire(rejectedFieldSetCategory(value), rejectedFieldSetRule(value, "C01"));
  if (fit.editorialCount && (!Array.isArray(value.f) || value.f.length !== fit.editorialCount
    || value.f.some(verdict => !EDITORIAL_VERDICTS.includes(verdict)))) return rejectedPrivateWire("value-type", "C08");
  if (fit.frames.length && (!Array.isArray(value.r) || value.r.length !== fit.frames.length
    || value.r.some((answer, index) => !fit.frames[index].choices.includes(answer)))) return rejectedPrivateWire("value-type", "C08");
  if (fit.inferences.length && (!Array.isArray(value.e) || value.e.length !== fit.inferences.length
    || value.e.some(row => !Array.isArray(row) || row.length !== 3 || !LATTICE_INFERENCE_READINGS.includes(row[0])
      || !LATTICE_INFERENCE_READINGS.includes(row[1]) || !LATTICE_OBJECTION_RELATIONS.includes(row[2])))) {
    return rejectedPrivateWire("value-type", "C08");
  }
  if (fit.citations.length && (!Array.isArray(value.j) || value.j.length !== fit.citations.length
    || value.j.some(word => !fit.citations[0].candidateWords.has(word)
      && word !== "unlisted-equivalent" && word !== "changed-or-missing"))) return rejectedPrivateWire("value-type", "C08");
  if (value.c !== fit.certificateId) return rejectedPrivateWire("reference", "C02");
  if (!Array.isArray(value.o)) return rejectedPrivateWire("value-type", "C03");
  if (value.o.length !== fit.obligationIds.length) return rejectedPrivateWire("coverage", "C04");
  if (value.o.some((id, index) => id !== fit.obligationIds[index])) return rejectedPrivateWire("reference", "C05");
  if (!Array.isArray(value.k)) return rejectedPrivateWire("value-type", "C06");
  if (value.k.length !== CERTIFICATION_CHECK_NAMES.length) return rejectedPrivateWire("collection-bound", "C07");
  if (value.k.some((check) => typeof check !== "boolean")) return rejectedPrivateWire("value-type", "C08");
  if (!Array.isArray(value.i)) return rejectedPrivateWire("value-type", "C09");
  if (value.i.length > DOCUMENT_CERTIFICATION_SCHEMA.properties.issues.maxItems) return rejectedPrivateWire("collection-bound", "C10");
  const decision = wireEnumValue(value.d, CERTIFICATION_DECISIONS);
  if (decision === null) return rejectedPrivateWire(rejectedEnumCategory(value.d), rejectedEnumRule(value.d, "C11"));
  const issueIndices = new Set();
  const issues = [];
  for (let index = 0; index < value.i.length; index += 1) {
    const checkIndex = value.i[index];
    const check = wireEnumValue(checkIndex, CERTIFICATION_CHECK_NAMES);
    if (check === null) return rejectedPrivateWire(rejectedEnumCategory(checkIndex), rejectedEnumRule(checkIndex, "C12"));
    if (issueIndices.has(checkIndex)) return rejectedPrivateWire("duplicate", "C13");
    issueIndices.add(checkIndex);
    issues.push({
      id: `wire-issue-${index + 1}`,
      check,
      message: "The independent document check did not clear a required condition.",
    });
  }
  // A mismatch can disqualify a positive certificate. It cannot repair an
  // inconsistent certificate or promote a negative verdict.
  // The same objection to a different threshold changes what the writer
  // rejects unless the record settles both levels alike. An intermediate
  // degree of support is precisely where evidence and proof diverge.
  const changedInference = fit.inferences.length > 0 && value.e.some(([before, after, relation]) =>
    before !== after || before === "unresolved" || relation === "unresolved"
    || (relation === "same-objection" && before !== "none" && before !== "proof"));
  const changedCommitment = fit.commitments.find(row => row.isolated)?.kind
    ?? fit.frames.find((_, i) => value.r[i] === "same-frame" || value.r[i] === "unresolved")?.kind;
  const lostJudgment = decision === "accept" && value.k.every(Boolean) && issues.length === 0
    && (changedCommitment || changedInference || fit.judgments.some(({ family, localFamily }) => localFamily !== null && localFamily !== family)
      || fit.citations.some(({ family, candidateWords }, index) => {
        const cited = value.j[index];
        return cited === "changed-or-missing" || (cited !== "unlisted-equivalent" && candidateWords.get(cited) !== family);
      }));
  const failedFit = new Set();
  if (decision === "accept" && value.k.every(Boolean) && issues.length === 0 && fit.editorialCount) {
    if (value.f.includes("still-obscure")) failedFit.add("registerConformance");
    if (value.f.includes("changed-meaning")) failedFit.add("semanticFidelity");
    for (const check of failedFit) {
      if (check === "semanticFidelity" && lostJudgment) continue;
      issues.push({ id: "paragraph-edit-" + check, check, message: check === "registerConformance"
        ? "The marked paragraph still requires the reader to reconstruct its governing action or read the same instruction twice."
        : "The paragraph edit did not preserve every condition, actor and distinct fact." });
    }
  }
  if (lostJudgment) issues.push({ id: changedCommitment ?? (changedInference ? "evidentiary-strength" : "evaluative-scope"), check: "semanticFidelity",
    message: changedCommitment === "inferential-confidence" ? "The revision changes how firmly the author commits to the same conclusion."
      : changedCommitment === "placement-method" ? "Use the source's physical action. The revision adds a means of securing the object that the source does not establish for this event."
      : changedCommitment === "evaluated-treatment" ? "The revision changes the conduct being judged toward the same person or subject."
      : changedInference ? "The independent comparison did not confirm the same evidentiary commitment in context."
      : "The independent comparison did not confirm the original evaluative predicate in the revised claim." });
  return {
    certificateId: value.c,
    obligationIds: [...value.o],
    decision: lostJudgment || failedFit.size ? "reject" : decision,
    checks: Object.fromEntries(CERTIFICATION_CHECK_NAMES.map((name, index) => (
      [name, value.k[index] && !failedFit.has(name) && !(lostJudgment && name === "semanticFidelity")]
    ))),
    issues,
  };
}

function raceAbort(operation, signal) {
  if (!signal) return Promise.resolve(operation);
  if (signal.aborted) return Promise.reject(signal.reason ?? abortError());
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason ?? abortError());
    signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve(operation).then(
      (value) => {
        signal.removeEventListener("abort", cancel);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", cancel);
        reject(error);
      },
    );
  });
}

function ignoreCancellation(cancellation) {
  if (cancellation && typeof cancellation.catch === "function") {
    cancellation.catch(() => {});
  }
}

function cancelReader(reader, reason) {
  try {
    ignoreCancellation(reader.cancel(reason));
  } catch {
    // Cancellation is best-effort and must not extend the provider deadline.
  }
}

function discardResponseBody(response, reason) {
  if (!response?.body) return;
  try {
    ignoreCancellation(response.body.cancel(reason));
  } catch {
    // A rejected provider response is never read, logged, or reflected.
  }
}

function linkedDeadline(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromParent = () => controller.abort(parentSignal.reason ?? abortError());
  if (parentSignal?.aborted) abortFromParent();
  else parentSignal?.addEventListener("abort", abortFromParent, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(abortError("The Lattice provider request timed out."));
  }, timeoutMs);
  return Object.freeze({
    signal: controller.signal,
    didTimeOut: () => timedOut,
    dispose() {
      clearTimeout(timeout);
      parentSignal?.removeEventListener("abort", abortFromParent);
    },
  });
}

async function boundedResponseText(response, maximumBytes, signal) {
  const claimedLength = response.headers.get("content-length");
  if (claimedLength !== null) {
    if (!/^\d+$/u.test(claimedLength) || Number(claimedLength) > maximumBytes) {
      discardResponseBody(response);
      throw withProviderDiagnostic(
        providerError("provider_response_too_large", "The Lattice provider response exceeded its limit."),
        { responseSize: /^\d+$/u.test(claimedLength) ? sizeBucket(Number(claimedLength)) : "none" },
      );
    }
  }

  if (!response.body) return Object.freeze({ text: "", responseSize: "0" });
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let result = "";
  try {
    while (true) {
      const part = await raceAbort(reader.read(), signal);
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maximumBytes) {
        cancelReader(reader);
        throw withProviderDiagnostic(
          providerError("provider_response_too_large", "The Lattice provider response exceeded its limit."),
          { responseSize: sizeBucket(total) },
        );
      }
      result += decoder.decode(part.value, { stream: true });
    }
    result += decoder.decode();
    return Object.freeze({ text: result, responseSize: sizeBucket(total) });
  } catch (error) {
    if (error instanceof LatticeProviderError || signal?.aborted) throw error;
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an unreadable response.", {
        cause: error,
      }),
      { subtype: "response_read", responseSize: sizeBucket(total) },
    );
  } finally {
    if (signal?.aborted) {
      cancelReader(reader, signal.reason);
    }
    try {
      reader.releaseLock();
    } catch {
      // A pending platform read remains governed by the same abort signal.
    }
  }
}

export function providerEnvelopeSubtypeIsConsistent(subtype, stage, providerFinishReason) {
  if (!MALFORMED_SUBTYPE_SET.has(subtype)) return false;
  if (subtype === "M01") return ["verification", "certification"].includes(stage) && providerFinishReason === "stop";
  if (!TOOL_ENVELOPE_SUBTYPES.includes(subtype)) return true;
  if (!["verification", "certification"].includes(stage)) return false;
  if (subtype === "S01") return providerFinishReason === "tool_calls";
  return subtype.startsWith("S") ? providerFinishReason === "stop"
    : ["stop", "tool_calls"].includes(providerFinishReason);
}

function rejectedNamedToolSubtype(toolCall, toolName) {
  try {
    if (!record(toolCall)) return "E00";
    if (typeof toolCall.id !== "string") return "E01";
    if (!toolCall.id.trim()) return "E02";
    if (toolCall.id.length > 256) return "E03";
    if (toolCall.type !== "function") return "E04";
    if (!record(toolCall.function)) return "E05";
    if (toolCall.function.name !== toolName) return "E06";
    if (typeof toolCall.function.arguments !== "string") return "E07";
  } catch { /* Observation must preserve the rejected envelope outcome. */ }
  return "message_shape";
}

function stoppedToolMessageKeysAllowed(message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls = false) {
  return Object.keys(message).every((key) => key === "role" || key === "content"
    || ((allowEmptyStoppedToolCalls || allowNullJsonObjectVerificationToolCalls) && key === "tool_calls")
    || (allowNullStoppedVerificationMetadata
      && (key === "name" || key === "reasoning_content") && message[key] === null));
}

function stoppedContentMessageAllowed(message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls = false) {
  return (!Object.hasOwn(message, "tool_calls")
      || (allowEmptyStoppedToolCalls && Array.isArray(message.tool_calls) && message.tool_calls.length === 0)
      || (allowNullJsonObjectVerificationToolCalls && message.tool_calls === null))
    && !Object.hasOwn(message, "function_call")
    && stoppedToolMessageKeysAllowed(message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls)
    && typeof message.content === "string";
}

function stoppedScalewayNullReviewMessageAllowed(message, allowEmptyStoppedToolCalls) {
  if (typeof message.content !== "string"
    || (Object.hasOwn(message, "tool_calls")
      && !(allowEmptyStoppedToolCalls
        && Array.isArray(message.tool_calls) && message.tool_calls.length === 0))) return false;
  let hasNullMetadata = false;
  for (const key of Object.keys(message)) {
    if (key === "role" || key === "content" || key === "tool_calls") continue;
    if (!SCALEWAY_NULL_REVIEW_METADATA_FIELDS.has(key) || message[key] !== null) return false;
    hasNullMetadata = true;
  }
  return hasNullMetadata;
}

function stoppedDeepInfraNullReviewPairAllowed(message, allowEmptyStoppedToolCalls) {
  if (message.reasoning !== null || message.refusal !== null || typeof message.content !== "string") return false;
  const keys = ["role", "content", "reasoning", "refusal"];
  if (!Object.hasOwn(message, "tool_calls")) return exactKeys(message, keys);
  return allowEmptyStoppedToolCalls && Array.isArray(message.tool_calls) && message.tool_calls.length === 0
    && exactKeys(message, [...keys, "tool_calls"]);
}

function rejectedStoppedToolSubtype(message, providerFinishReason, allowStoppedToolContent, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls = false) {
  try {
    if (!allowStoppedToolContent) return "message_shape";
    if (providerFinishReason !== "stop") return "S01";
    if (Object.hasOwn(message, "tool_calls")) {
      if (!Array.isArray(message.tool_calls)) {
        if (!(allowNullJsonObjectVerificationToolCalls && message.tool_calls === null)) {
          return message.tool_calls === null ? "S02N" : "S02";
        }
      } else {
        if (message.tool_calls.length === 0 && !allowEmptyStoppedToolCalls) return "S03";
        if (message.tool_calls.length > 1) return "S04";
      }
    }
    if (Object.hasOwn(message, "function_call")) return "S05";
    if (!stoppedToolMessageKeysAllowed(message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls)) return "S06";
    if (typeof message.content !== "string") return "S07";
  } catch { /* Observation must preserve the rejected envelope outcome. */ }
  return "message_shape";
}

const incompleteReviewObjects = new WeakSet();

function parsedProviderContent(body, responseSize, toolName, analysisResponse, allowStoppedToolContent, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls, acceptStoppedReviewMetadata, requireMinimalVerificationContent, compatibleVerificationContent, observeQualificationEnvelopeShape, observeQualificationStrictMessageShape, observeQualificationOutputLimitShape, observeUsage) {
  let envelope;
  try {
    envelope = JSON.parse(body);
  } catch (error) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned invalid JSON.", { cause: error }),
      { subtype: "envelope_json", responseSize },
    );
  }
  const completionTokens = completionTokenBucket(envelope?.usage?.completion_tokens);
  if (typeof observeUsage === "function") {
    try { observeUsage(providerReportedUsage(envelope)); } catch { /* Observation cannot alter provider handling. */ }
  }
  if (!Array.isArray(envelope?.choices) || envelope.choices.length !== 1) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
      { subtype: "choice_count", responseSize, completionTokens },
    );
  }
  const choice = envelope.choices[0];
  if (!record(choice)) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
      { subtype: "choice_shape", responseSize, completionTokens },
    );
  }
  if (analysisResponse && record(choice.message) && choice.message.refusal != null) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider declined the source assessment."),
      { subtype: "message_shape", responseSize, completionTokens },
    );
  }
  const providerFinishReason = finishReason(choice.finish_reason);
  const provisionalToolArguments = toolName !== undefined
    && record(choice.message)
    && Array.isArray(choice.message.tool_calls)
    && typeof choice.message.tool_calls[0]?.function?.arguments === "string"
    ? choice.message.tool_calls[0].function.arguments
    : null;
  const providerContentSize = sizeBucket(
    provisionalToolArguments !== null
      ? provisionalToolArguments.length
      : record(choice.message) && typeof choice.message.content === "string"
      ? choice.message.content.length
      : null,
  );
  const reviewContentAllowed = () => (compatibleVerificationContent
    ? stoppedContentMessageAllowed(choice.message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls)
    : exactKeys(choice.message, ["role", "content"]))
    || acceptStoppedReviewMetadata?.(choice.message, allowEmptyStoppedToolCalls);
  const validFinishReason = toolName === undefined
    ? choice.finish_reason === "stop"
    : choice.finish_reason === "stop" || choice.finish_reason === "tool_calls";
  if (!validFinishReason) {
    const code = choice.finish_reason === "length"
      ? "provider_output_limit"
      : "provider_malformed_response";
    const failure = withProviderDiagnostic(
      providerError(code, code === "provider_output_limit"
        ? "The Lattice provider reached its output limit."
        : "The Lattice provider returned an invalid completion envelope."),
      {
        subtype: code === "provider_malformed_response" ? "finish_reason" : "none",
        finishReason: providerFinishReason,
        responseSize,
        contentSize: providerContentSize,
        completionTokens,
        outputLimitShape: observeQualificationOutputLimitShape && code === "provider_output_limit"
          ? qualificationOutputLimitShape(choice.message) : null,
      },
    );
    if (code === "provider_output_limit" && requireMinimalVerificationContent && record(choice.message)
      && choice.message.role === "assistant" && reviewContentAllowed() && typeof choice.message.content === "string"
      && choice.message.content.length <= LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT && choice.message.content.trimStart().startsWith("{")) {
      incompleteReviewObjects.add(failure);
    }
    throw failure;
  }
  if (!record(choice.message)) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
      {
        subtype: "message_shape",
        finishReason: providerFinishReason,
        responseSize,
        completionTokens,
      },
    );
  }
  if (choice.message.role !== "assistant") {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
      {
        subtype: "message_role",
        finishReason: providerFinishReason,
        responseSize,
        completionTokens,
      },
    );
  }
  if (requireMinimalVerificationContent && !reviewContentAllowed()) {
    // Both review stages have one content channel. Explicit legacy null/empty
    // compatibility carries no arguments and never rewrites the message/content.
    // Even one otherwise valid native call is competing content.
    // Strict callers without compatibility flags still require role/content.
    const strictMessageShape = observeQualificationStrictMessageShape && !compatibleVerificationContent
      ? qualificationStrictMessageShape(choice.message) : null;
    const subtype = compatibleVerificationContent
      ? rejectedStoppedToolSubtype(choice.message, choice.finish_reason,
        true, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata, allowNullJsonObjectVerificationToolCalls)
      : strictMessageShape !== null ? "M01" : "message_shape";
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
      {
        subtype,
        envelopeShape: observeQualificationEnvelopeShape && subtype === "S06"
          ? qualificationEnvelopeShape(choice.message) : null,
        strictMessageShape: observeQualificationStrictMessageShape && subtype === "S05"
          ? qualificationStrictMessageShape(choice.message) : strictMessageShape,
        finishReason: providerFinishReason,
        responseSize,
        contentSize: providerContentSize,
        completionTokens,
      },
    );
  }
  if (toolName !== undefined) {
    const toolCalls = choice.message.tool_calls;
    let content;
    if (Array.isArray(toolCalls) && toolCalls.length === 1) {
      // A single exact named call is authoritative. Auxiliary assistant content
      // and a legacy function_call are ignored and never interpreted.
      const toolCall = toolCalls[0];
      if (!record(toolCall)
        || typeof toolCall.id !== "string"
        || !toolCall.id.trim()
        || toolCall.id.length > 256
        || toolCall.type !== "function"
        || !record(toolCall.function)
        || toolCall.function.name !== toolName
        || typeof toolCall.function.arguments !== "string") {
        throw withProviderDiagnostic(
          providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
          {
            subtype: rejectedNamedToolSubtype(toolCall, toolName),
            finishReason: providerFinishReason,
            responseSize,
            contentSize: providerContentSize,
            completionTokens,
          },
        );
      }
      content = toolCall.function.arguments;
    } else if (allowStoppedToolContent
      && choice.finish_reason === "stop"
      && stoppedContentMessageAllowed(choice.message, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata)) {
      // Normalize only the explicitly enabled, minimal stopped-content
      // compatibility envelope. Parsing and the production stage's closed wire
      // decoder remain mandatory. A separately enabled empty collection carries
      // no competing arguments; only this exact minimal stopped envelope may
      // use content. The verification-only metadata opt-in admits the observed
      // name/reasoning_content fields only when literally null; it neither reads
      // reasoning text nor changes content. Null/malformed calls, legacy fields,
      // all other extras and length-limited content remain rejected. Generic
      // callers retain the absent-only default.
      content = choice.message.content;
    } else {
      const subtype = rejectedStoppedToolSubtype(choice.message, choice.finish_reason,
        allowStoppedToolContent, allowEmptyStoppedToolCalls, allowNullStoppedVerificationMetadata);
      throw withProviderDiagnostic(
        providerError("provider_malformed_response", "The Lattice provider returned an invalid completion envelope."),
        {
          subtype,
          envelopeShape: observeQualificationEnvelopeShape && subtype === "S06"
            ? qualificationEnvelopeShape(choice.message) : null,
          strictMessageShape: observeQualificationStrictMessageShape && subtype === "S05"
            ? qualificationStrictMessageShape(choice.message) : null,
          finishReason: providerFinishReason,
          responseSize,
          contentSize: providerContentSize,
          completionTokens,
        },
      );
    }
    const contentSize = sizeBucket(content.length);
    if (!content.trim()) {
      throw withProviderDiagnostic(
        providerError("provider_malformed_response", "The Lattice provider returned no structured content."),
        {
          subtype: "content_empty",
          finishReason: providerFinishReason,
          responseSize,
          contentSize,
          completionTokens,
        },
      );
    }
    if (content.length > LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT) {
      throw withProviderDiagnostic(
        providerError("provider_response_too_large", "The Lattice provider content exceeded its limit."),
        {
          finishReason: providerFinishReason,
          responseSize,
          contentSize,
          completionTokens,
        },
      );
    }
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      throw withProviderDiagnostic(
        providerError("provider_malformed_response", "The Lattice provider returned invalid structured content.", {
          cause: error,
        }),
        {
          subtype: "content_json",
          finishReason: providerFinishReason,
          responseSize,
          contentSize,
          completionTokens,
        },
      );
    }
    if (!record(parsed)) {
      throw withProviderDiagnostic(
        providerError("provider_malformed_response", "The Lattice provider returned invalid structured content.", {
          cause: new TypeError("Structured content was not an object."),
        }),
        {
          subtype: "content_shape",
          finishReason: providerFinishReason,
          responseSize,
          contentSize,
          completionTokens,
        },
      );
    }
    return parsed;
  }
  const content = choice.message.content;
  const contentSize = providerContentSize;
  if (typeof content !== "string" || !content.trim()) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned no structured content."),
      {
        subtype: "content_empty",
        finishReason: providerFinishReason,
        responseSize,
        contentSize,
        completionTokens,
      },
    );
  }
  if (content.length > LATTICE_PROVIDER_CONTENT_CHARACTER_LIMIT) {
    throw withProviderDiagnostic(
      providerError("provider_response_too_large", "The Lattice provider content exceeded its limit."),
      {
        finishReason: providerFinishReason,
        responseSize,
        contentSize,
        completionTokens,
      },
    );
  }
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    const failure = providerError("provider_malformed_response", "The Lattice provider returned invalid structured content.", { cause: error });
    if (requireMinimalVerificationContent && providerFinishReason === "stop" && content.trimStart().startsWith("{")) {
      incompleteReviewObjects.add(failure);
    }
    throw withProviderDiagnostic(
      failure,
      {
        subtype: "content_json",
        finishReason: providerFinishReason,
        responseSize,
        contentSize,
        completionTokens,
      },
    );
  }
  if (!record(parsed)) {
    throw withProviderDiagnostic(
      providerError("provider_malformed_response", "The Lattice provider returned invalid structured content.", {
        cause: new TypeError("Structured content was not an object."),
      }),
      {
        subtype: "content_shape",
        finishReason: providerFinishReason,
        responseSize,
        contentSize,
        completionTokens,
      },
    );
  }
  return parsed;
}

export async function requestHuggingFaceJson({
  token,
  useParasailGenerator = true,
  role,
  messages,
  schema,
  schemaName,
  responseGuide,
  schemaDescription,
  responseFormat,
  toolName,
  maxTokens,
  temperature,
  topP,
  topK: unsupportedTopK,
  minP: unsupportedMinP,
  toolChoice,
  allowStoppedToolContent = false,
  allowEmptyStoppedToolCalls = false,
  allowNullStoppedVerificationMetadata = false,
  allowNullJsonObjectVerificationToolCalls = false,
  allowNullStoppedScalewayReviewMetadata = false,
  requireMinimalVerificationContent = false,
  observeQualificationHttpHeaders = false,
  observeQualificationEnvelopeShape = false,
  observeQualificationStrictMessageShape = false,
  observeQualificationOutputLimitShape = false,
  [QUALIFICATION_USAGE_OBSERVER]: observeUsage,
  presencePenalty,
  signal,
  fetchImpl = globalThis.fetch,
  callTimeoutMs = LATTICE_PROVIDER_CALL_TIMEOUT_MS,
  maximumRequestBytes = LATTICE_PROVIDER_REQUEST_BYTE_LIMIT,
  maximumResponseBytes = LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT,
}, stage) {
  const resolvedResponseFormat = toolName === undefined
    ? responseFormat ?? "json_object"
    : undefined;
  const minimalVerificationContentRequest = requireMinimalVerificationContent
    && RESPONSE_FORMATS.has(responseFormat);
  const compatibleVerificationContent = minimalVerificationContentRequest
    && (resolvedResponseFormat === "json_object" || allowEmptyStoppedToolCalls
      || allowNullStoppedVerificationMetadata || allowNullJsonObjectVerificationToolCalls);
  if (typeof token !== "string" || !token.trim()) {
    throw providerError("provider_not_configured", "The Lattice provider is not configured.");
  }
  if (typeof useParasailGenerator !== "boolean" || !REMOTE_ROLES.has(role) || !Array.isArray(messages) || !record(schema)
    || typeof schemaName !== "string" || !/^[A-Za-z0-9_-]{1,64}$/u.test(schemaName)
    || !validPositiveInteger(maxTokens) || !validPositiveInteger(callTimeoutMs)
    || !validPositiveInteger(maximumRequestBytes)
    || !validPositiveInteger(maximumResponseBytes) || typeof fetchImpl !== "function"
    || !Number.isFinite(temperature) || temperature < 0 || temperature > 2
    || !Number.isFinite(topP) || topP <= 0 || topP > 1
    || unsupportedTopK !== undefined
    || unsupportedMinP !== undefined
    || (presencePenalty !== undefined
      && (!Number.isFinite(presencePenalty) || presencePenalty < 0 || presencePenalty > 2))
    || (responseGuide !== undefined
      && (typeof responseGuide !== "string" || !responseGuide.trim() || responseGuide.length > 4_096))
    || (schemaDescription !== undefined
      && (typeof schemaDescription !== "string" || !schemaDescription.trim()
        || schemaDescription.length > 256))
    || (schemaDescription !== undefined && resolvedResponseFormat !== "json_schema")
    || (responseFormat !== undefined && !RESPONSE_FORMATS.has(responseFormat))
    || (responseFormat !== undefined && toolName !== undefined)
    || (resolvedResponseFormat === "json_schema" && role !== "generator" && !requireMinimalVerificationContent)
    || (toolName !== undefined
      && (typeof toolName !== "string" || !/^[A-Za-z0-9_-]{1,64}$/u.test(toolName)))
    || (toolChoice !== undefined && toolChoice !== "named")
    || (toolChoice !== undefined && toolName === undefined)
    || typeof allowStoppedToolContent !== "boolean"
    || typeof allowEmptyStoppedToolCalls !== "boolean"
    || typeof allowNullStoppedVerificationMetadata !== "boolean"
    || typeof allowNullJsonObjectVerificationToolCalls !== "boolean"
    || typeof allowNullStoppedScalewayReviewMetadata !== "boolean"
    || typeof requireMinimalVerificationContent !== "boolean"
    || typeof observeQualificationHttpHeaders !== "boolean"
    || typeof observeQualificationEnvelopeShape !== "boolean"
    || typeof observeQualificationStrictMessageShape !== "boolean"
    || typeof observeQualificationOutputLimitShape !== "boolean"
    || (allowNullStoppedScalewayReviewMetadata
      && (role !== "verifier"
        || LATTICE_REMOTE_MODELS.verifier !== SCALEWAY_NULL_REVIEW_METADATA_MODEL
        || HUGGING_FACE_CHAT_COMPLETIONS_URL !== FIXED_REVIEW_METADATA_ROUTER_URL
        || resolvedResponseFormat !== "json_schema"
        || !requireMinimalVerificationContent
        || !allowEmptyStoppedToolCalls
        || ![VERIFICATION_TOOL_NAME, CERTIFICATION_TOOL_NAME].includes(schemaName)
        || toolName !== undefined || toolChoice !== undefined || allowStoppedToolContent
        || allowNullStoppedVerificationMetadata || allowNullJsonObjectVerificationToolCalls))
    || (requireMinimalVerificationContent
      && (role !== "verifier"
        || !(schemaName === VERIFICATION_TOOL_NAME
          || (stage === STAGES.verification && [PAIRED_VERIFICATION_SCHEMA_NAME, NAMED_REGISTER_SCHEMA_NAME, PAIRED_ACCOUNTING_SCHEMA_NAME, NAMED_ACCOUNTING_SCHEMA_NAME].includes(schemaName)
            && resolvedResponseFormat === "json_schema" && !allowNullStoppedVerificationMetadata
            && !allowNullJsonObjectVerificationToolCalls && !allowNullStoppedScalewayReviewMetadata)
          || (schemaName === CERTIFICATION_TOOL_NAME && resolvedResponseFormat === "json_schema"
            && !allowNullStoppedVerificationMetadata
            && !allowNullJsonObjectVerificationToolCalls))
        || !minimalVerificationContentRequest
        || toolName !== undefined
        || toolChoice !== undefined
        || allowStoppedToolContent))
    || (allowStoppedToolContent
      && (role !== "verifier"
        || toolChoice !== "named"
        || !STOPPED_TOOL_CONTENT_NAMES.has(toolName)))
    || (allowEmptyStoppedToolCalls && !allowStoppedToolContent && !minimalVerificationContentRequest)
    || (allowNullJsonObjectVerificationToolCalls && !minimalVerificationContentRequest)
    || (allowNullStoppedVerificationMetadata
      && !minimalVerificationContentRequest
      && (!allowStoppedToolContent || toolName !== VERIFICATION_TOOL_NAME))
    || (toolName !== undefined && role !== "verifier")
    || (toolName === undefined && role === "verifier"
      && responseFormat !== "json_object" && !requireMinimalVerificationContent)) {
    throw new TypeError("The Lattice provider received an invalid server configuration.");
  }

  // Both fixed role selectors use the unified Hugging Face route.
  // Review stages require their closed single-content strict-schema envelope;
  // legacy helper compatibility never selects an alternate route or model.
  const providerUrl = HUGGING_FACE_CHAT_COMPLETIONS_URL;
  const providerModel = role === "generator" && !useParasailGenerator
    ? STANDARD_GENERATOR : LATTICE_REMOTE_MODELS[role];
  let acceptStoppedReviewMetadata = allowNullStoppedScalewayReviewMetadata
    ? stoppedScalewayNullReviewMessageAllowed : undefined;
  // CoreWeave #473 matched the existing stopped DeepInfra joint-null rule.
  // Only the actual adapter stages carry these private, frozen objects.
  if ((stage === STAGES.verification || stage === STAGES.certification)
    && providerUrl === FIXED_REVIEW_METADATA_ROUTER_URL
    && (providerModel === DEEPINFRA_NULL_REVIEW_PAIR_MODEL || providerModel === COREWEAVE_NULL_REVIEW_PAIR_MODEL)
    && resolvedResponseFormat === "json_schema" && requireMinimalVerificationContent) {
    acceptStoppedReviewMetadata = stoppedDeepInfraNullReviewPairAllowed;
  }
  const providerRequestBody = JSON.stringify({
    model: providerModel,
    messages: toolName === undefined
      ? resolvedResponseFormat === "json_schema"
        ? jsonSchemaMessages(messages, schemaName, responseGuide)
        : jsonObjectMessages(messages, schemaName, schema, responseGuide)
      : forcedToolMessages(messages, toolName),
    ...(toolName === undefined
      ? {
        response_format: resolvedResponseFormat === "json_schema"
          ? {
            type: "json_schema",
            json_schema: {
              name: schemaName,
              description: schemaDescription
                ?? responseGuide
                ?? "Supply one complete structured response.",
              schema: requireMinimalVerificationContent ? providerReviewJsonSchema(schema) : schema,
              strict: true,
            },
          }
          : { type: "json_object" },
      }
      : {
        tools: [{
          type: "function",
          function: {
            name: toolName,
            description: responseGuide ?? "Supply one complete structured response.",
            parameters: schema,
          },
        }],
        tool_choice: {
          type: "function",
          function: { name: toolName },
        },
      }),
    max_tokens: maxTokens,
    temperature,
    top_p: topP,
    ...(presencePenalty === undefined ? {} : { presence_penalty: presencePenalty }),
    seed: 71_903,
    stream: false,
  });
  const requestByteLength = new TextEncoder().encode(providerRequestBody).byteLength;
  const requestSize = sizeBucket(requestByteLength);
  if (requestByteLength > maximumRequestBytes) {
    throw withProviderDiagnostic(
      providerError(
        "provider_request_too_large",
        "The Lattice provider request exceeded its byte limit.",
      ),
      { requestSize },
    );
  }

  const deadline = linkedDeadline(signal, callTimeoutMs);
  let providerDispatch = null;
  let providerResponseProcessed = false;
  try {
    let response;
    try {
      providerDispatch = beginLatticeAdmissionProviderFetch(signal);
      let responsePromise;
      try {
        responsePromise = Promise.resolve(fetchImpl(providerUrl, {
          method: "POST",
          headers: {
            ...JSON_HEADERS,
            Authorization: `Bearer ${token}`,
          },
          body: providerRequestBody,
          cache: "no-store",
          credentials: "omit",
          // Workerd does not implement Fetch's `error` redirect mode. Manual
          // mode exposes a 3xx response for the explicit rejection below.
          redirect: "manual",
          referrerPolicy: "no-referrer",
          signal: deadline.signal,
        }));
      } catch (error) {
        providerResponseProcessed = true;
        throw error;
      }
      void responsePromise.then((lateResponse) => {
        if (deadline.signal.aborted) discardResponseBody(lateResponse, deadline.signal.reason);
      }, () => { providerResponseProcessed = true; });
      response = await raceAbort(responsePromise, deadline.signal);
    } catch (error) {
      if (deadline.didTimeOut()) {
        throw providerError("provider_timeout", "The Lattice provider timed out.", { cause: error });
      }
      if (signal?.aborted) throw signal.reason ?? abortError();
      throw providerError("provider_unavailable", "The Lattice provider could not be reached.", { cause: error });
    }

    try {
      if (!(response instanceof Response)) {
        providerResponseProcessed = true;
        throw withProviderDiagnostic(
          providerError("provider_malformed_response", "The Lattice provider returned an invalid response."),
          { subtype: "response_type" },
        );
      }
      if (response.redirected
        || response.type === "opaqueredirect"
        || (response.status >= 300 && response.status < 400)
        || response.url && response.url !== providerUrl) {
        discardResponseBody(response);
        throw providerError("provider_redirect", "The Lattice provider attempted an unexpected redirect.");
      }
      if (!response.ok) {
        const httpHeaders = observeQualificationHttpHeaders
          ? qualificationHttpHeaders(response, role, providerModel)
          : null;
        discardResponseBody(response);
        throw withProviderDiagnostic(providerError("provider_http_error", "The Lattice provider rejected the request.", {
          status: response.status,
          retryAfterSeconds: response.status === 429
            ? parseRetryAfterSeconds(response.headers.get("retry-after"))
            : null,
        }), { httpHeaders });
      }
      if (!PROVIDER_JSON_CONTENT_TYPE.test(response.headers.get("content-type") ?? "")) {
        discardResponseBody(response);
        throw withProviderDiagnostic(
          providerError("provider_malformed_response", "The Lattice provider returned an invalid media type."),
          { subtype: "media_type" },
        );
      }
      const boundedBody = await boundedResponseText(response, maximumResponseBytes, deadline.signal);
      providerResponseProcessed = true;
      return parsedProviderContent(
        boundedBody.text,
        boundedBody.responseSize,
        toolName,
        role === "generator" && (schemaName === "lattice_analysis_wire_v2" || schemaName.startsWith("lattice_assessment_")),
        allowStoppedToolContent,
        allowEmptyStoppedToolCalls,
        allowNullStoppedVerificationMetadata,
        allowNullJsonObjectVerificationToolCalls,
        acceptStoppedReviewMetadata,
        requireMinimalVerificationContent,
        compatibleVerificationContent,
        observeQualificationEnvelopeShape,
        observeQualificationStrictMessageShape,
        observeQualificationOutputLimitShape && role === "verifier"
          && schemaName === VERIFICATION_TOOL_NAME && requireMinimalVerificationContent,
        observeUsage,
      );
    } catch (error) {
      if (deadline.didTimeOut()) {
        throw providerError("provider_timeout", "The Lattice provider timed out.", { cause: error });
      }
      if (signal?.aborted) throw signal.reason ?? abortError();
      if (error instanceof LatticeProviderError) throw error;
      throw withProviderDiagnostic(
        providerError("provider_malformed_response", "The Lattice provider returned an invalid response.", {
          cause: error,
        }),
        { subtype: "response_processing" },
      );
    }
  } catch (error) {
    if (error instanceof LatticeProviderError) {
      throw withProviderDiagnostic(error, { requestSize });
    }
    throw error;
  } finally {
    // Headers alone do not settle a response. Discarded or unfinished bodies
    // and stage aborts make this observation unavailable without adding waits.
    endLatticeAdmissionProviderFetch(providerDispatch, providerResponseProcessed && !deadline.signal.aborted);
    deadline.dispose();
  }
}

function parseRetryAfterSeconds(value) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,8})$/u.test(value)) return null;
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 1) return null;
  return Math.min(seconds, 300);
}

function messagesWithMode(factory, request, requestedMode) {
  const messages = factory(carryLatticeRegenerationRetentionContext(request, Object.freeze({
    ...request,
    requestedMode,
    allowClarification: false,
    clarificationAnswers: Object.freeze([]),
  })));
  return Object.freeze(messages.map((message) => Object.freeze({ ...message })));
}

export function createHuggingFaceLatticeAdapter({
  token,
  useParasailGenerator = true,
  providerCallLimit = LATTICE_PROVIDER_CALL_LIMIT,
  outboundCallLimit = providerCallLimit,
  requestedMode = "auto",
  fetchImpl = globalThis.fetch,
  callTimeoutMs,
  maximumRequestBytes = LATTICE_PROVIDER_REQUEST_BYTE_LIMIT,
  maximumResponseBytes = LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT,
  observeQualificationHttpHeaders = false,
  observeQualificationEnvelopeShape = false,
  observeQualificationStrictMessageShape = false,
  observeQualificationOutputLimitShape = false,
  observeQualificationUsage = false,
  observeQualificationRetentionDowngrade = false,
} = {}) {
  if (!REQUESTED_MODES.has(requestedMode) || typeof observeQualificationHttpHeaders !== "boolean"
    || typeof observeQualificationEnvelopeShape !== "boolean" || typeof observeQualificationStrictMessageShape !== "boolean"
    || typeof observeQualificationOutputLimitShape !== "boolean"
    || typeof observeQualificationUsage !== "boolean"
    || typeof observeQualificationRetentionDowngrade !== "boolean") {
    throw new TypeError("The Lattice provider received an invalid requested mode.");
  }

  if (providerCallLimit !== LATTICE_PROVIDER_CALL_LIMIT && !isLatticeLongJobCallLimit(providerCallLimit)) {
    throw new TypeError("The Lattice provider received an invalid call limit.");
  }
  if (!Number.isSafeInteger(outboundCallLimit) || outboundCallLimit < 1 || outboundCallLimit > providerCallLimit) {
    throw new TypeError("The Lattice provider received an invalid outbound call limit.");
  }
  const budget = { used: 0 };
  const failedRelationLayouts = new WeakMap();
  let incompleteSourceAssessments = 0;
  const sourceAssessments = new WeakMap();
  const usage = observeQualificationUsage ? { budget, reportedCalls: 0,
    generator: { calls: 0, promptTokens: 0, completionTokens: 0 },
    verifier: { calls: 0, promptTokens: 0, completionTokens: 0 } } : null;

  const assessesSource = request => providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
    && requestedMode === "auto" && !request.reanalysisFeedback && request.sourceSpans?.length > 0
    && request.sourceSpans.every(group => !group.literalAnnotations?.length && !group.directionFrames?.length
      && group.spans.every(span => span.kind === "source"));
  const complete = async (stageName, request, outputPassage = null, pair = null, assessmentPart = null) => {
    if (request.signal?.aborted) throw request.signal.reason ?? abortError();
    if (budget.used >= outboundCallLimit) {
      throw providerError("provider_call_limit", "The Lattice provider call budget was exhausted.");
    }
    budget.used += 1;
    const callOrdinal = budget.used;
    const stage = STAGES[stageName];
    const orderPlan = stageName === "candidate" && request.scope === "presentation-order";
    const orderReview = stageName === "certification" && request.scope === "presentation-order";
    const reviewPair = stageName === "verification" ? pair : null;
    const standardDocument = providerCallLimit === LATTICE_PROVIDER_CALL_LIMIT
      && request.standardDocumentReview === true && requestedMode === "auto";
    const namedDocumentKind = standardDocument && stageName === "analysis";
    const positionAnchors = stageName === "analysis" && isLatticeLongJobCallLimit(providerCallLimit);
    const assessSource = positionAnchors && assessesSource(request);
    let usageObserved = false;
    const stageContext = request?.[LATTICE_STAGE_DIAGNOSTIC_CONTEXT];
    const analysisContext = stageName === "analysis"
      ? request?.[LATTICE_ANALYSIS_DIAGNOSTIC_CONTEXT]
      : null;
    let analysisFit = null;
    let recoverySchema = null;
    let scalarSchema = null;
    let verificationFit = null;
    let certificationFit = null;
    let draftClaims = null;
    let repairFrames = null;
    let boundedSingle = false;
    let result;
    try {
      analysisFit = stageName === "analysis" ? fitAnalysisRequest(request) : null;
      if (positionAnchors && !assessmentPart) {
        const prior = failedRelationLayouts.get(request.batch);
        failedRelationLayouts.delete(request.batch);
        if (prior && request.protocolFeedback?.attempt === 2 && request.protocolFeedback.category === "relation"
          && request.analysisRevisionId === prior.revision && request.documentLedger === prior.ledger
          && request.reanalysisPriorAnalysis === prior.parent) {
          analysisFit = fitPriorRelationCounts(analysisFit, prior.counts);
          if (assessSource && prior.nodes && request.sourceSpans === prior.sourceSpans
            && request.analysisAtomLimit === prior.atomLimit) assessmentPart = { nodes: prior.nodes };
        }
      }
      if (assessmentPart?.nodes) analysisFit = fitPriorRelationCounts(analysisFit, assessmentPart.nodes.counts);
      if (!orderPlan && (isLatticeLongJobCallLimit(providerCallLimit) || standardDocument)
        && (stageName === "candidate" || stageName === "repair")) draftClaims = longDraftClaims(request.analysis);
      const standardCopyRepair = providerCallLimit === LATTICE_PROVIDER_CALL_LIMIT
        && request.repairFromSource === true && isCopyRepair(request, stageName);
      if ((draftClaims || standardCopyRepair) && !outputPassage) {
        repairFrames = pair?.frames ?? fitDraftFrames(request, stageName,
          standardCopyRepair || providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit, sourceAssessments);
      } else if (outputPassage && providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
        && request.finalDraftPassageIds?.includes(outputPassage.passageId) && !request.localizedMeaningIds?.length
        && !request.documentBoundaryRepairPassageIds?.length && !request.correctCopiedLongDraft) {
        // A separate draft still owns just its editable clause when the
        // source already supplies the rest. The group and its evidence stay
        // intact, and the writer makes its claims about the assembled passage.
        const frame = fitDraftFrames(request, stageName, true, sourceAssessments)
          ?.find(row => row.id === outputPassage.passageId && (row.slot?.claimClause || row.editorial) && !row.retained);
        if (frame) {
          repairFrames = [frame];
          boundedSingle = true;
        }
      }
      verificationFit = stageName === "verification" ? reviewPair?.groups[0].fit
        ?? fitVerificationRequest(request, standardDocument || providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit,
          standardDocument) : null;
      certificationFit = stageName === "certification" ? fitCertificationRequest(request) : null;
      const verificationCorrection = verificationFit ? verificationWireCorrectionForRequest(request) : null;
      const missingPositions = ["atom-decision", "atom-verdict"].includes(verificationCorrection) ? getLatticeVerificationMissingPositions(request) : null;
      const evidenceFirst = verificationFit !== null && (
        verificationFit.namedLayer || isLatticeLongJobCallLimit(providerCallLimit)
        || isVerificationAlignmentCorrection(verificationCorrection)
      );
      const fittedRequest = analysisFit?.request ?? request;
      const analysisSchema = analysisFit && analysisWireSchemaForFit(analysisFit, positionAnchors, assessSource, namedDocumentKind);
      if (assessmentPart && !assessmentPart.nodes) {
        recoverySchema = assessmentRecoverySchema(analysisSchema, analysisFit);
        if (assessmentPart.scalar) scalarSchema = scalarAssessmentSchema(recoverySchema, analysisFit);
      }
      const certificationSchema = certificationFit ? certificationWireSchemaForFit(certificationFit) : null;
      const fittedSchema = orderPlan ? presentationPlanSchema(request.sentences.length)
        : orderReview ? closedWireObject({ ...certificationSchema.properties, better: { type: "boolean" } })
        : assessmentPart
        ? assessmentPart.nodes ? closedWireObject({ l: analysisSchema.properties.l })
          : scalarSchema ?? recoverySchema
        : outputPassage && !boundedSingle
        ? closedWireObject({ wording: { type: "string", minLength: 1, maxLength: 2_800 },
          coverage: analysisWireBitMaskSchema(outputPassage.atoms.length) })
        : analysisFit
        ? analysisSchema
        : verificationFit
        ? reviewPair?.schema ?? verificationWireSchemaForFit(verificationFit, evidenceFirst)
        : certificationFit
        ? certificationSchema
        : repairFrames ? frameRepairSchema(repairFrames) : stage.schema;
      const verificationLayout = verificationFit ? reviewPair?.groups[0].layout ?? verificationWireLayoutForSchema(
        fittedSchema, verificationFit,
        standardDocument || isLatticeLongJobCallLimit(providerCallLimit) ? request.analysis : null,
      ) : null;
      const messageFactory = orderPlan ? presentationOrderMessages : assessmentPart
        ? current => assessmentRecoveryMessages(current, assessmentPart.nodes?.localAtoms, analysisFit, scalarSchema ? recoverySchema : null)
        : outputPassage && !boundedSingle
        ? current => singlePassageDraftMessages(current, outputPassage)
        : reviewPair
        ? current => verificationMessages(current, { responseDialect: "compact-wire-v2", wireLayout: verificationLayout,
          secondGroup: reviewPair.groups[1], assessDialogue: true })
        : verificationFit
        ? (current) => verificationWireMessages(current, verificationLayout, verificationCorrection, missingPositions,
          providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit)
        : pair ? (current) => editableFrameRepairMessages(pair.left, current, { frames: pair.right, request: pair.second })
        : repairFrames ? (current) => editableFrameRepairMessages(repairFrames, current, null, boundedSingle ? outputPassage : null)
        : draftClaims ? (current) => (stageName === "candidate" ? candidateMessages : repairMessages)(
          current, { analysisPlanDialect: "compact-wire-v2", draftAtomKeys: draftClaims.keys },
        )
        : positionAnchors ? (current) => analysisWireMessages(current, true, analysisFit.relationAtomCount,
          providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit, assessSource) : stage.messages;
      result = await requestHuggingFaceJson({
        token,
        role: stage.role,
        useParasailGenerator,
        messages: messagesWithMode(messageFactory, fittedRequest, requestedMode),
        schema: fittedSchema,
        schemaName: orderPlan ? "lattice_presentation_order_v1" : assessmentPart ? (assessmentPart.nodes ? "lattice_assessment_links_v1" : scalarSchema ? "lattice_assessment_citations_v1" : "lattice_assessment_nodes_v2")
          : verificationFit?.namedAccounting ? (reviewPair ? PAIRED_ACCOUNTING_SCHEMA_NAME : NAMED_ACCOUNTING_SCHEMA_NAME)
          : reviewPair ? PAIRED_VERIFICATION_SCHEMA_NAME
          : verificationFit?.namedLayer ? NAMED_REGISTER_SCHEMA_NAME
          : outputPassage && !boundedSingle ? "lattice_single_passage_draft_v1" : repairFrames ? "lattice_quoted_draft_v1" : stage.schemaName,
        responseGuide: orderPlan ? "Return one paragraphs array of arrays of sentence IDs, or an empty array to retain the source order."
          : certificationFit?.frames.length ? "Return the fitted certificate. In r identify whether each proposed match concerns the same claim. Use both complete documents. Include every other required field."
          : certificationFit?.inferences.length ? "Return the fitted certificate. Complete e by classifying the inference in each complete document before your overall verdict. Include j and better when required by the schema."
          : certificationFit?.citations.length ? "Return the fitted certificate. First cite the candidate's actual wording in j, then record every ordinary check and issue. Include better only for the presentation-order check."
          : orderReview ? "Return the complete c/o/d/k/i certificate and the required boolean better. Judge material improvement separately from fidelity."
          : assessmentPart ? (assessmentPart.nodes ? ASSESSMENT_LINKS_GUIDE : scalarSchema ? ASSESSMENT_SCALAR_GUIDE : ASSESSMENT_NODES_GUIDE)
          : verificationFit?.namedAccounting ? (reviewPair ? PAIRED_ACCOUNTING_GUIDE : NAMED_ACCOUNTING_GUIDE)
          : reviewPair ? PAIRED_VERIFICATION_GUIDE : assessSource ? SOURCE_ASSESSMENT_GUIDE : positionAnchors ? LONG_ANALYSIS_WIRE_GUIDE
          : namedDocumentKind ? NAMED_DOCUMENT_KIND_GUIDE : verificationFit?.namedLayer ? NAMED_REGISTER_GUIDE
          : evidenceFirst ? VERIFICATION_ALIGNMENT_GUIDE : stage.responseGuide,
        schemaDescription: assessmentPart ? (assessmentPart.nodes ? "Return the supported links for these fixed meanings." : "Return the document kind and assessed passage meanings.") : stage.schemaDescription,
        responseFormat: orderPlan || outputPassage || repairFrames ? "json_schema" : stage.responseFormat,
        toolName: stage.toolName,
        toolChoice: stage.toolChoice,
        allowStoppedToolContent: stage.allowStoppedToolContent,
        allowEmptyStoppedToolCalls: stage.allowEmptyStoppedToolCalls,
        allowNullStoppedVerificationMetadata: stage.allowNullStoppedVerificationMetadata,
        allowNullJsonObjectVerificationToolCalls: stage.allowNullJsonObjectVerificationToolCalls,
        allowNullStoppedScalewayReviewMetadata: stage.allowNullStoppedScalewayReviewMetadata,
        requireMinimalVerificationContent: stage.requireMinimalVerificationContent,
        observeQualificationHttpHeaders,
        observeQualificationEnvelopeShape,
        observeQualificationStrictMessageShape,
        observeQualificationOutputLimitShape: observeQualificationOutputLimitShape && stageName === "verification",
        [QUALIFICATION_USAGE_OBSERVER]: usage === null ? undefined : (reported) => {
          if (usageObserved || reported === null) return;
          usageObserved = true;
          const roleUsage = usage[stage.role];
          const promptTokens = roleUsage.promptTokens + reported.promptTokens;
          const completionTokens = roleUsage.completionTokens + reported.completionTokens;
          if (promptTokens > LATTICE_QUALIFICATION_USAGE_TOKEN_LIMIT_AGGREGATE
            || completionTokens > LATTICE_QUALIFICATION_USAGE_TOKEN_LIMIT_AGGREGATE) return;
          roleUsage.calls += 1; roleUsage.promptTokens = promptTokens; roleUsage.completionTokens = completionTokens;
          usage.reportedCalls += 1;
        },
        maxTokens: assessmentPart || (assessSource && analysisContext?.origin === "split") ? ANALYSIS_MAX_OUTPUT_TOKENS : analysisFit
          ? analysisOutputTokenLimitForSchema(fittedSchema)
          : stage.maxTokens,
        temperature: stage.temperature,
        topP: stage.topP,
        presencePenalty: stage.presencePenalty,
        signal: fittedRequest.signal,
        fetchImpl,
        callTimeoutMs: Math.min(callTimeoutMs ?? stage.callTimeoutMs,
          orderPlan || orderReview ? request.optionalTimeoutMs ?? Infinity : Infinity),
        maximumRequestBytes,
        maximumResponseBytes,
      }, stage);
    } catch (error) {
      if (assessSource && !assessmentPart?.nodes && error instanceof LatticeProviderError
        && error.code === "provider_output_limit") {
        incompleteSourceAssessments = scalarSchema ? 0 : incompleteSourceAssessments + 1;
      }
      // A partial answer supplies no verdict. The host can correct the first
      // attempt or mark a second truncated review unavailable. A refused or
      // competing message always remains a transport failure.
      if (stageName === "verification" && providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
        && incompleteReviewObjects.has(error) && !(reviewPair && error.code === "provider_output_limit")
        && (request.protocolFeedback ? error.code === "provider_output_limit" : budget.used < outboundCallLimit)) {
        return reviewPair ? [{}, {}] : {};
      }
      throw withQualificationDiagnostic(
        error,
        stageName,
        callOrdinal,
        stageContext,
        analysisContext,
      );
    }
    if (stageName === "analysis") {
      if (assessmentPart && !assessmentPart.nodes) {
        const rows = scalarSchema ? expandScalarAssessment(result, scalarSchema, analysisFit) : result;
        const wire = unpackAssessmentRecovery(rows, recoverySchema, analysisFit);
        const nodes = wire && assessmentNodes(wire, analysisFit);
        if (nodes) return complete("analysis", request, null, null, { nodes });
        // An incompatible compact row cannot help the host's next correction
        // or a smaller group. Reopen the ordinary format on its next attempt.
        if (scalarSchema) incompleteSourceAssessments = 0;
        // Preserve the actual decoder rejection. An answer with extra fields
        // cannot pass by dropping them during reconstruction.
        result = wire ? { ...wire, l: [] } : {};
      } else if (assessmentPart?.nodes) {
        result = exactKeys(result, ["l"]) ? { ...assessmentPart.nodes.wire, l: result.l } : {};
      }
      const wire = result;
      const rememberLinkCounts = positionAnchors && !request.protocolFeedback && typeof request.analysisRevisionId === "string"
        ? counts => failedRelationLayouts.set(request.batch, {
          counts, revision: request.analysisRevisionId, ledger: request.documentLedger, parent: request.reanalysisPriorAnalysis,
          nodes: assessSource ? assessmentNodes({ d: wire.d, p: wire.p }, analysisFit) : null,
          sourceSpans: request.sourceSpans, atomLimit: request.analysisAtomLimit,
        }) : null;
      result = decodeAnalysisWire(result, analysisFit, observeQualificationRetentionDowngrade, rememberLinkCounts, assessSource, namedDocumentKind);
      if (assessSource) rememberSourceAssessments(sourceAssessments, analysisFit, wire, result);
      const decoderFailureCategory = ANALYSIS_DECODER_FAILURES.get(result);
      Object.defineProperty(result, LATTICE_FITTED_ANALYSIS_CONTEXT, {
        configurable: false,
        enumerable: false,
        writable: false,
        value: Object.freeze({
          analysisAtomLimit: analysisFit.analysisAtomLimit,
          documentLedgerAtomIds: Object.freeze((request.documentLedger ?? []).map(({ id }) => id)),
          ...(decoderFailureCategory === undefined ? {} : { decoderFailureCategory }),
        }),
      });
    } else if (stageName === "verification") {
      if (reviewPair) {
        if (!exactKeys(result, reviewPair.groups.map(group => group.request.batch.id))) return [{}, {}];
        return reviewPair.groups.map(({ request: group, fit }) => decodeVerificationWire(result[group.batch.id], fit));
      }
      result = decodeVerificationWire(result, verificationFit);
    } else if (orderReview) {
      if (!exactKeys(result, [...(certificationFit.editorialCount ? ["f"] : []), ...(certificationFit.frames.length ? ["r"] : []), ...(certificationFit.inferences.length ? ["e"] : []), ...(certificationFit.citations.length ? ["j"] : []), "c", "o", "d", "k", "i", "better"]) || typeof result.better !== "boolean") return {};
      const { better, ...wire } = result;
      return { ...decodeCertificationWire(wire, certificationFit), clearerForPurpose: better };
    } else if (stageName === "certification") {
      result = decodeCertificationWire(result, certificationFit);
    } else if (boundedSingle) {
      return expandFrameRepair(result, repairFrames).passages?.[0] ?? null;
    } else if (outputPassage) {
      if (!exactKeys(result, ["wording", "coverage"]) || typeof result.wording !== "string"
        || !result.wording.trim() || result.wording.length > 2_800) return null;
      const units = wireMaskSelections(result.coverage, outputPassage.atoms);
      if (units === null) return null;
      if (stageName === "repair" && !request.regenerationFromReanalysis && request.localizedMeaningIds?.includes(outputPassage.passageId)) {
        const previous = request.candidate?.passages.find(p => p.passageId === outputPassage.passageId);
        if (!previous || !materiallyDifferent(previous.text, result.wording)) return null;
      }
      return { passageId: outputPassage.passageId, layer: outputPassage.layer, text: result.wording,
        preservedAtomIds: units.map(atom => atom.id) };
    } else if (pair) {
      if (!exactKeys(result, pair.frames.map(frame => frame.id))) return [{}, {}];
      return [pair.left, pair.right].map(group => expandFrameRepair(
        Object.fromEntries(group.map(({ id }) => [id, result[id]])), group,
      ));
    } else if (repairFrames) {
      // A fresh revision must carry its current graph and writer's claims on
      // every passage. Only a targeted patch can reuse its original candidate.
      const prior = repairFrames[0].reviewed && repairFrames[0].rejectedWording === undefined ? undefined : request.candidate;
      result = expandFrameRepair(result, repairFrames, prior);
    } else if (draftClaims) {
      result = expandLongDraftClaims(result, draftClaims);
    }
    return result;
  };

  const draftPassagesIndividually = async (stageName, request, ids) => {
    const recovered = new Map(request.candidate?.passages.map(p => [p.passageId, p]));
    for (const id of ids) {
      if (request.signal?.aborted) throw request.signal.reason ?? abortError();
      const plan = request.analysis.passages.find(p => p.passageId === id);
      const passage = await complete(stageName, request, plan);
      if (!passage) return {};
      recovered.set(id, passage);
    }
    return { passages: request.batch.passages.map(source => recovered.get(source.id)) };
  };

  const draft = async (stageName, request) => {
    if (providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit && request.finalDraftPassageIds?.length
      && !request.correctCopiedLongDraft && !request.documentBoundaryRepairPassageIds?.length
      && !fitDraftFrames(request, stageName, true, sourceAssessments)?.[0].reviewed
      && budget.used + request.finalDraftPassageIds.length <= outboundCallLimit) {
      return draftPassagesIndividually(stageName, request, request.finalDraftPassageIds);
    }
    try {
      const grouped = await complete(stageName, request);
      const reserve = request.finalGroupReviewReserve;
      if (!Array.isArray(grouped?.passages) && request.finalGroupDraft === true
        && providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
        && Number.isSafeInteger(reserve) && reserve > 0
        && request.batch.passages.length > 1 && request.analysis.passages.every(plan => plan.disposition === "rewrite")
        && !request.documentBoundaryRepairPassageIds?.length && !request.correctCopiedLongDraft
        && budget.used + request.batch.passages.length + reserve <= outboundCallLimit) {
        const ids = request.batch.passages.map(passage => passage.id);
        return draftPassagesIndividually(stageName, { ...request, finalDraftPassageIds: ids }, ids);
      }
      return grouped;
    } catch (error) {
      // The boundary pass reserves one call for a localized correction. A
      // truncated reply cannot spend its review reserve on whole-passage drafts.
      const boundedBoundaryRepair = providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
        && request.documentBoundaryRepairPassageIds?.length;
      if (boundedBoundaryRepair || !isLatticeLongJobCallLimit(providerCallLimit)
        || !(error instanceof LatticeProviderError) || error.code !== "provider_output_limit") throw error;
      const frames = fitDraftFrames(request, stageName, providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit, sourceAssessments);
      if (!request.finalGroupDraft && frames?.some(frame => frame.compactEdit) && budget.used < outboundCallLimit) {
        // A truncated group has no usable draft. Recover all of its passages
        // with one rendering each before spending one call per passage.
        try { return await complete(stageName, { ...request, singleGroupWording: true }); }
        catch (recoveryError) {
          if (!(recoveryError instanceof LatticeProviderError) || recoveryError.code !== "provider_output_limit") throw recoveryError;
        }
      }
      if (request.finalGroupDraft) throw error;
      let ids = frames?.map(frame => frame.id) ?? request.batch.passages.map(p => p.id);
      // The engine keeps the previous wording for every passage outside an
      // authenticated draft finding. Spend single-passage recovery only on
      // replacements it can actually use.
      if (providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit && stageName === "repair"
        && request.verification === null && request.candidate?.passages?.length === request.batch.passages.length
        && request.deterministicFindings?.length && request.deterministicFindings.every(
          finding => LATTICE_LONG_DRAFT_REPAIR_RULES.includes(deterministicFindingRule(finding))
            && ids.includes(finding.passageId))) {
        const affected = new Set(request.deterministicFindings.map(finding => finding.passageId));
        ids = ids.filter(id => affected.has(id));
      }
      if (budget.used + ids.length > outboundCallLimit) throw error;
      return draftPassagesIndividually(stageName, request, ids);
    }
  };

  const completePair = async (stage, fit, first, second) => {
    if (providerCallLimit !== LATTICE_LONG_JOB_POLICY.providerCallLimit) return null;
    const pair = fit(first, second);
    if (!pair) return null;
    try { return await complete(stage, first, null, pair); }
    catch (error) {
      if (error instanceof LatticeProviderError
        && (error.code === "provider_output_limit" || error.code === "provider_request_too_large")) return null;
      throw error;
    }
  };

  const adapter = Object.freeze({
    completionCapacity() {
      return Object.freeze({
        used: budget.used,
        limit: outboundCallLimit,
        remaining: outboundCallLimit - budget.used,
      });
    },
    async analyze(request) {
      // Keep the ordinary path on a new job. Within an affected job avoid
      // spending a full completion on a format that has repeatedly truncated.
      if (incompleteSourceAssessments >= 2 && assessesSource(request) && !request.signal?.aborted
        && request.protocolFeedback?.category !== "relation" && budget.used + 2 <= outboundCallLimit) {
        return complete("analysis", request, null, null, { scalar: true });
      }
      try { return await complete("analysis", request); }
      catch (error) {
        // A length finish contains no accepted answer. Give the current
        // meanings and their relationships separate response budgets before
        // recursively dividing the source sentence into smaller fragments.
        if (!(error instanceof LatticeProviderError) || error.code !== "provider_output_limit"
          || !assessesSource(request) || request.protocolFeedback || request.signal?.aborted
          || budget.used + 2 > outboundCallLimit) throw error;
        return complete("analysis", request, null, null, { scalar: incompleteSourceAssessments >= 2 });
      }
    },
    generate: (request) => draft("candidate", request),
    generatePair: (first, second) => completePair("candidate", (a, b) => fitDraftPair(a, b, sourceAssessments), first, second),
    verify: (request) => complete("verification", request),
    verifyPair: (first, second) => completePair("verification", fitReviewPair, first, second),
    planDocumentOrder: request => complete("candidate", { ...request, scope: "presentation-order" }),
    certify: (request) => complete("certification", request),
    repair: (request) => draft("repair", request),
  });
  if (usage !== null) QUALIFICATION_USAGE.set(adapter, usage);
  return adapter;
}

// Keep the public analysis schema imported alongside the closed schema. This
// assertion fails during module evaluation if the prompt contract stops
// distinguishing public clarification from closed server execution.
if (ANALYSIS_SCHEMA === REANALYSIS_SCHEMA || REANALYSIS_SCHEMA.properties.questions.maxItems !== 0) {
  throw new Error("The closed Lattice analysis schema is unavailable.");
}

function exactRequiredFields(schema, fields) {
  return Array.isArray(schema?.required)
    && schema.required.length === fields.length
    && [...schema.required].sort().every((field, index) => field === [...fields].sort()[index]);
}

if (!exactRequiredFields(REANALYSIS_SCHEMA, ["documentKind", "passages", "questions"])
  || !exactRequiredFields(INTERNAL_ANALYSIS_PASSAGE_SCHEMA, [
    "passageId", "discourseFunction", "layer", "disposition", "rationale", "atoms",
    "ambiguityAtomIds", "conformanceCriteria", "conformanceEvidenceSpanIds",
    "conformanceAssertions",
  ])
  || !exactRequiredFields(INTERNAL_ANALYSIS_ATOM_SCHEMA, [
    "id", "kind", "value", "priority", "preservation", "evidenceSpanIds", "links",
  ])
  || !exactRequiredFields(INTERNAL_ANALYSIS_LINK_SCHEMA, ["relation", "targetAtomId"])
  || !exactRequiredFields(INTERNAL_ANALYSIS_ASSERTION_SCHEMA, ["criterion", "evidenceSpanIds"])) {
  throw new Error("The private analysis wire schema has drifted from the closed host schema.");
}

if (!exactRequiredFields(VERIFICATION_SCHEMA, [
  "decision", "failedGates", "passages", "issues", "questions",
])
  || !exactRequiredFields(INTERNAL_VERIFICATION_PASSAGE_SCHEMA, [
    "passageId", "checkedAtomIds", "missingAtomIds", "unsupportedClaims",
    "unmodeledSpanIds", "failedChecks", "conformanceConfirmed",
    "conformanceEvidenceSpanIds", "independentLayer", "layerEvidenceAtomIds",
    "layerEvidenceSpanIds", "criterionChecks",
  ])
  || !exactRequiredFields(INTERNAL_VERIFICATION_CRITERION_SCHEMA, [
    "criterion", "passed", "evidenceSpanIds",
  ])
  || !exactRequiredFields(INTERNAL_VERIFICATION_ISSUE_SCHEMA, [
    "id", "check", "passageId", "atomIds", "message",
  ])
  || !exactRequiredFields(DOCUMENT_CERTIFICATION_SCHEMA, [
    "certificateId", "obligationIds", "decision", "checks", "issues",
  ])
  || !exactRequiredFields(DOCUMENT_CERTIFICATION_SCHEMA.properties.checks, CERTIFICATION_CHECK_NAMES)
  || !exactRequiredFields(DOCUMENT_CERTIFICATION_SCHEMA.properties.issues.items, [
    "id", "check", "message",
  ])) {
  throw new Error("A private verifier wire schema has drifted from its closed host schema.");
}
