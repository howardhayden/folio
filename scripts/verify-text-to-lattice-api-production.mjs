import { createHash, randomInt } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  LATTICE_CLIENT_TIMEOUT_MS, LATTICE_LONG_CLIENT_TIMEOUT_MS,
  LATTICE_API_ERROR_CODES,
  LATTICE_API_PATH,
  LATTICE_API_SCHEMA_VERSION,
  LATTICE_PROCESSING_NOTICE,
  LATTICE_PROCESSING_NOTICE_HEADER, LATTICE_REVIEW_PASSES_HEADER, LATTICE_REVIEW_PASSES_VALUE,
  LATTICE_RESULT_VERSION,
  LATTICE_VISITOR_SESSION_ACCEPT,
  LATTICE_LONG_JOB_POLICY,
  exactRecord,
  isLatticeApiError,
  isLatticeApiResult,
} from "../app/resume/lattice/remoteProtocol.js";
import {
  LATTICE_PROVIDER_ANALYSIS_ATTEMPTS,
  LATTICE_PROVIDER_ANALYSIS_ORIGINS,
  HUGGING_FACE_CHAT_COMPLETIONS_URL,
  HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL,
  LATTICE_VERIFICATION_REQUEST_MODEL,
  LATTICE_PROVIDER_CALL_LIMIT,
  LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS,
  LATTICE_PROVIDER_FAILURE_CLASSES,
  LATTICE_PROVIDER_FINISH_REASONS,
  LATTICE_PROVIDER_MALFORMED_SUBTYPES,
  LATTICE_PROVIDER_MAX_CALL_TIMEOUT_MS,
  LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST,
  LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL,
  LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS,
  LATTICE_PROVIDER_REQUEST_BYTE_LIMIT,
  LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT,
  LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS,
  LATTICE_REMOTE_MODELS,
  LATTICE_PROVIDER_SIZE_BUCKETS,
  LATTICE_PROVIDER_STAGES,
  providerEnvelopeSubtypeIsConsistent,
  isClosedProviderHttpHeaders,
  isClosedProviderEnvelopeShape,
  isClosedProviderStrictMessageShape,
  providerStrictMessageShapeIsConsistent,
  isClosedProviderOutputLimitShape,
} from "../workers/text-to-lattice-api/huggingFaceAdapter.js";
import {
  LATTICE_ANALYSIS_VALIDATION_CATEGORIES,
} from "../app/resume/lattice/promptContract.js";
import { requestRemoteLattice, LatticeRemoteError } from "../app/resume/lattice/remoteRequest.js";
import { LATTICE_SERVICE_EVENTS_MIME } from "../app/resume/lattice/serviceTelemetry.js";
import { BATCH_PASSAGE_LIMIT } from "../app/resume/lattice/segments.js";
import { countLatticeWords } from "../app/resume/lattice/inputPolicy.js";
import {
  deterministicDocumentReview,
  materiallyDifferent,
} from "../app/resume/lattice/validators.js";
import {
  LATTICE_API_ORIGIN,
  LATTICE_API_REQUEST_BYTE_LIMIT,
  LATTICE_API_REQUEST_TIMEOUT_MS,
  LATTICE_API_RESPONSE_BYTE_LIMIT,
  LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER,
  LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE,
  LATTICE_QUALIFICATION_DIAGNOSTIC_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_ADMISSION_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_HTTP_DIAGNOSTIC_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_ENVELOPE_SHAPE_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_OUTPUT_LIMIT_SHAPE_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_TERMINAL_ANALYSIS_DIAGNOSTIC_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_WITHHELD_DIAGNOSTIC_RESPONSE_HEADERS,
  LATTICE_QUALIFICATION_PIPELINE_DIAGNOSTIC_RESPONSE_HEADERS,
} from "../workers/text-to-lattice-api/worker.js";
import { isClosedLatticeAdmissionObservation } from "../workers/text-to-lattice-api/admissionObservation.js";
import {
  LATTICE_WITHHELD_TRACE_FIELDS,
  isClosedWithheldTrace,
  isClosedWithheldPipelineObservation,
  withheldPipelineTraceIsConsistent,
  isClosedPriorVerificationRejection,
} from "../app/resume/lattice/qualificationDiagnostics.js";
import {
  LATTICE_TRANSFORMATIONS_PER_UTC_DAY,
  LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY,
} from "../workers/text-to-lattice-api/capacityPolicy.js";
import {
  LATTICE_API_VISITOR_COOKIE_MAX_AGE_SECONDS,
  LATTICE_API_VISITOR_COOKIE_NAME,
  LATTICE_API_VISITOR_COOKIE_PATH,
} from "../workers/text-to-lattice-api/visitorCookie.js";
import {
  TEXT_TO_LATTICE_DOCUMENT_POLICY,
} from "../workers/text-to-lattice-response-policy/worker.js";
import {
  LATTICE_PRODUCTION_CANARY_REQUEST,
  LATTICE_PRODUCTION_CANARY_TEXT,
  makeLongProseFixture,
} from "./text-to-lattice-production-canary.mjs";
import {
  createLatticeQualificationUsageEvidence,
  LATTICE_QUALIFICATION_USAGE_EVIDENCE_BASENAME,
  parseLatticeQualificationUsageHeaders,
} from "./text-to-lattice-qualification-usage.mjs";

export {
  LATTICE_PRODUCTION_CANARY_REQUEST,
  LATTICE_PRODUCTION_CANARY_TEXT,
  makeLongProseFixture,
} from "./text-to-lattice-production-canary.mjs";

export const LATTICE_PRODUCTION_EVIDENCE_SCHEMA =
  "TEXT_TO_LATTICE_REMOTE_DEPLOYMENT_EVIDENCE";
export const LATTICE_PRODUCTION_PREFLIGHT_EVIDENCE_SCHEMA =
  "TEXT_TO_LATTICE_REMOTE_PREFLIGHT_EVIDENCE";

const API_RESPONSE_LIMIT = LATTICE_API_RESPONSE_BYTE_LIMIT;
const ERROR_RESPONSE_LIMIT = 4_096;
const PAGE_RESPONSE_LIMIT = 2 * 1024 * 1024;
const NEGATIVE_PROBE_TIMEOUT_MS = 15_000;
export const CANARY_TIMEOUT_MS = LATTICE_CLIENT_TIMEOUT_MS;
const COOKIE_CLOCK_TOLERANCE_MS = 1_000;
export const LATTICE_PRODUCTION_VISITOR_SESSION_ACCEPT = LATTICE_VISITOR_SESSION_ACCEPT;
export const LATTICE_PRODUCTION_READINESS_CONTENT_TYPE = "application/json";
export const LATTICE_PRODUCTION_READINESS_CONTRACT = Object.freeze({
  attemptLimit: 18,
  deadlineMs: 45_000,
  intervalMs: 2_000,
  requestTimeoutMs: 7_000,
  requiredConsecutiveActiveSamples: 6,
});
const SYNTHETIC_NEGATIVE_MARKER = "lattice-live-negative-canary-2026-09-14";
const CERTIFICATION_CANARY_STATUS_SET = new Set([
  "translated",
  "conformant-for-context",
]);
const UNABLE_CANARY_CLASSES = new Map([
  ["atomization-unavailable", "pre-candidate-analysis-contract"],
  ["generation-context-unavailable", "pre-candidate-generation-context"],
  ["generation-unavailable", "pre-candidate-generation-contract"],
  ["candidate-withheld", "post-candidate-withheld"],
]);
const PROVIDER_FAILURE_CLASS_SET = new Set(LATTICE_PROVIDER_FAILURE_CLASSES);
const PROVIDER_STAGE_SET = new Set(LATTICE_PROVIDER_STAGES);
const PROVIDER_MALFORMED_SUBTYPE_SET = new Set(LATTICE_PROVIDER_MALFORMED_SUBTYPES);
const PROVIDER_FINISH_REASON_SET = new Set(LATTICE_PROVIDER_FINISH_REASONS);
const PROVIDER_SIZE_BUCKET_SET = new Set(LATTICE_PROVIDER_SIZE_BUCKETS);
const PROVIDER_COMPLETION_TOKEN_BUCKET_SET = new Set(LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS);
const PROVIDER_ANALYSIS_ORIGIN_SET = new Set(LATTICE_PROVIDER_ANALYSIS_ORIGINS);
const PROVIDER_ANALYSIS_ATTEMPT_SET = new Set(LATTICE_PROVIDER_ANALYSIS_ATTEMPTS);
const PROVIDER_ACTIVE_ANALYSIS_ATTEMPT_SET = new Set(["1", "2"]);
const PROVIDER_STAGE_ATTEMPT_SET = new Set(["initial", "correction"]);
const ANALYSIS_VALIDATION_CATEGORY_SET = new Set(LATTICE_ANALYSIS_VALIDATION_CATEGORIES);
const TERMINAL_ANALYSIS_CAUSE_SET = new Set([
  "planning",
  "host-validation",
  "output-limit",
  "context-capacity",
]);
const TERMINAL_ANALYSIS_ORIGIN_SET = new Set(["none", "initial", "split"]);
const TERMINAL_ANALYSIS_ATTEMPT_SET = new Set(["none", "1", "2"]);

function terminalAnalysisDiagnosticIsConsistent(diagnostic) {
  const atomLimitIsValid = diagnostic.atomLimit === "none"
    || /^(?:[1-9]|1\d|2[0-4])$/u.test(diagnostic.atomLimit);
  if (!atomLimitIsValid) return false;
  if (diagnostic.cause === "planning") {
    return diagnostic.validationCategory === "none"
      && diagnostic.priorValidationCategory === "none"
      && diagnostic.origin === "none"
      && diagnostic.attempt === "none";
  }
  if (diagnostic.validationCategory === "none"
    || !["initial", "split"].includes(diagnostic.origin)
    || !["1", "2"].includes(diagnostic.attempt)
    || diagnostic.atomLimit === "none"
    || (diagnostic.attempt === "1" && diagnostic.priorValidationCategory !== "none")
    || (diagnostic.attempt === "2" && diagnostic.priorValidationCategory === "none")
    || (diagnostic.cause === "host-validation" && diagnostic.attempt !== "2")
    || (["output-limit", "context-capacity"].includes(diagnostic.cause)
      && diagnostic.validationCategory !== "capacity")) {
    return false;
  }
  return true;
}
const DOCUMENT_PATHS = Object.freeze([
  "/",
  "/index.html",
  "/resume/",
  "/resume/index.html",
]);
const EXPECTED_API_HEADERS = Object.freeze({
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
});
const BROWSER_NAVIGATION_HEADERS = Object.freeze({
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15",
});

function fail(message) {
  throw new Error(`Text to Lattice live API verification failed: ${message}`);
}

function waitMilliseconds(milliseconds) {
  return new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));
}

function jsonBody(value) {
  return JSON.stringify(value);
}

function apiPost(body, {
  contentType = "application/json",
  headers = {},
  origin = LATTICE_API_ORIGIN,
  raw = false,
} = {}) {
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };
  if (contentType !== null) requestHeaders["Content-Type"] = contentType;
  if (origin !== null) requestHeaders.Origin = origin;
  return Object.freeze({
    method: "POST",
    headers: requestHeaders,
    body: raw ? body : jsonBody(body),
  });
}

function visitorSessionPost() {
  return Object.freeze({
    method: "POST",
    headers: Object.freeze({
      Accept: LATTICE_PRODUCTION_VISITOR_SESSION_ACCEPT,
      Origin: LATTICE_API_ORIGIN,
    }),
  });
}

function activeReadinessPost() {
  return Object.freeze({
    method: "POST",
    headers: Object.freeze({
      Accept: LATTICE_PRODUCTION_VISITOR_SESSION_ACCEPT,
      "Content-Type": LATTICE_PRODUCTION_READINESS_CONTENT_TYPE,
      Origin: LATTICE_API_ORIGIN,
    }),
  });
}

function credentialProbe(name) {
  return apiPost("{", {
    headers: { [name]: "synthetic-credential" },
    raw: true,
  });
}

function exactPayload(text = SYNTHETIC_NEGATIVE_MARKER) {
  return Object.freeze({
    text,
    requested_mode: "operative",
    schema_version: LATTICE_API_SCHEMA_VERSION,
  });
}

const NEGATIVE_PROBES = Object.freeze([
  Object.freeze({
    id: "wrong-path",
    pathname: `${LATTICE_API_PATH}/undeclared`,
    init: Object.freeze({ method: "GET", headers: { Accept: "application/json" } }),
    status: 404,
    apiJson: false,
  }),
  Object.freeze({
    id: "wrong-query",
    pathname: `${LATTICE_API_PATH}?undeclared=1`,
    init: apiPost(exactPayload()),
    status: 405,
    apiJson: false,
  }),
  Object.freeze({
    id: "wrong-method",
    pathname: LATTICE_API_PATH,
    init: Object.freeze({ method: "GET", headers: { Accept: "application/json" } }),
    status: 405,
    error: "invalid_request",
    allow: "POST",
  }),
  Object.freeze({
    id: "missing-origin",
    pathname: LATTICE_API_PATH,
    init: apiPost(exactPayload(), { origin: null }),
    status: 403,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "wrong-origin",
    pathname: LATTICE_API_PATH,
    init: apiPost(exactPayload(), { origin: "https://attacker.invalid" }),
    status: 403,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "missing-visitor-session",
    pathname: LATTICE_API_PATH,
    init: apiPost(exactPayload()),
    status: 428,
    error: "visitor_session_required",
    visitorCookie: false,
  }),
  Object.freeze({
    id: "wrong-media-type",
    pathname: LATTICE_API_PATH,
    init: apiPost(SYNTHETIC_NEGATIVE_MARKER, { contentType: "text/plain", raw: true }),
    status: 415,
    error: "unsupported_media_type",
  }),
  Object.freeze({
    id: "malformed-json",
    pathname: LATTICE_API_PATH,
    init: apiPost("{", { raw: true }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "missing-text",
    pathname: LATTICE_API_PATH,
    init: apiPost({ requested_mode: "operative", schema_version: LATTICE_API_SCHEMA_VERSION }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "missing-requested-mode",
    pathname: LATTICE_API_PATH,
    init: apiPost({ text: SYNTHETIC_NEGATIVE_MARKER, schema_version: LATTICE_API_SCHEMA_VERSION }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "missing-schema-version",
    pathname: LATTICE_API_PATH,
    init: apiPost({ text: SYNTHETIC_NEGATIVE_MARKER, requested_mode: "operative" }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "additional-field",
    pathname: LATTICE_API_PATH,
    init: apiPost({ ...exactPayload(), undeclared: true }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "invalid-text-type",
    pathname: LATTICE_API_PATH,
    init: apiPost({ ...exactPayload(), text: 42 }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "invalid-mode",
    pathname: LATTICE_API_PATH,
    init: apiPost({ ...exactPayload(), requested_mode: "interpretive" }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "invalid-schema-version",
    pathname: LATTICE_API_PATH,
    init: apiPost({ ...exactPayload(), schema_version: 2 }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "credential-cookie",
    pathname: LATTICE_API_PATH,
    init: apiPost(exactPayload(), {
      headers: { Cookie: "synthetic-credential" },
    }),
    status: 403,
    error: "invalid_request",
  }),
  ...[
    ["authorization", "Authorization"],
    ["proxy-authorization", "Proxy-Authorization"],
    ["api-key", "X-Api-Key"],
    ["auth-token", "X-Auth-Token"],
    ["message-signature", "Signature-Input"],
  ].map(([id, name]) => Object.freeze({
    id: `credential-${id}`,
    pathname: LATTICE_API_PATH,
    init: credentialProbe(name),
    status: 403,
    error: "invalid_request",
  })),
  Object.freeze({
    id: "word-limit-701",
    pathname: LATTICE_API_PATH,
    init: apiPost(exactPayload(Array.from({ length: 701 }, () => "word").join(" "))),
    status: 413,
    error: "input_too_large",
  }),
  Object.freeze({
    id: "request-byte-limit-exact",
    pathname: LATTICE_API_PATH,
    init: apiPost("x".repeat(LATTICE_API_REQUEST_BYTE_LIMIT), { raw: true }),
    status: 400,
    error: "invalid_request",
  }),
  Object.freeze({
    id: "request-byte-limit-plus-one",
    pathname: LATTICE_API_PATH,
    init: apiPost("x".repeat(LATTICE_API_REQUEST_BYTE_LIMIT + 1), { raw: true }),
    status: 413,
    error: "input_too_large",
  }),
]);

export const LATTICE_PRODUCTION_NEGATIVE_PROBE_IDS = Object.freeze(
  NEGATIVE_PROBES.map(({ id }) => id),
);
export const LATTICE_PRODUCTION_NEGATIVE_PROBE_CONTRACT = Object.freeze(
  NEGATIVE_PROBES.map(({ id, status, error, apiJson = true, allow = null }) => Object.freeze({
    id,
    status,
    error: error ?? null,
    apiJson,
    allow,
  })),
);

export const LATTICE_PRODUCTION_ADMISSION_NEGATIVE_PROBE_IDS = Object.freeze([
  "missing-visitor-session", "malformed-json", "missing-text", "missing-requested-mode",
  "missing-schema-version", "additional-field", "invalid-text-type", "invalid-mode",
  "invalid-schema-version", "credential-cookie", "word-limit-701",
  "request-byte-limit-exact", "request-byte-limit-plus-one",
]);
const ADMISSION_NEGATIVE_PROBE_SET = new Set(LATTICE_PRODUCTION_ADMISSION_NEGATIVE_PROBE_IDS);
const ADMISSION_ZERO = Object.freeze({
  status: "complete", claim: "not-called", order: "not-called", provider: "not-started",
});
const ADMISSION_CANARY = Object.freeze({
  status: "complete", claim: "allowed-once", order: "after-validation", provider: "after-admission",
});

function observationMatches(value, expected) {
  return isClosedLatticeAdmissionObservation(value)
    && Object.keys(expected).every((field) => value[field] === expected[field]);
}

export function parseLatticeQualificationAdmissionHeaders(headers, { required = null } = {}) {
  try {
    if (![null, "zero", "canary", "absent"].includes(required)) throw new Error();
    const names = Object.values(LATTICE_QUALIFICATION_ADMISSION_RESPONSE_HEADERS).map((name) => name.toLowerCase());
    for (const name of headers.keys()) {
      if (name.toLowerCase().startsWith("x-lattice-qualification-admission")
        && !names.includes(name.toLowerCase())) throw new Error();
    }
    const value = Object.fromEntries(Object.entries(LATTICE_QUALIFICATION_ADMISSION_RESPONSE_HEADERS)
      .map(([field, name]) => [field, headers.get(name)]));
    if (Object.values(value).every((entry) => entry === null)) {
      if (required !== null && required !== "absent") throw new Error();
      return null;
    }
    if (required === "absent" || !isClosedLatticeAdmissionObservation(value)
      || (required === "zero" && !observationMatches(value, ADMISSION_ZERO))
      || (required === "canary" && !observationMatches(value, ADMISSION_CANARY))) throw new Error();
    return Object.freeze(value);
  } catch {
    fail("qualification admission observation is absent, malformed or inconsistent");
  }
}

function qualificationObservationPost(init) {
  return { ...init, headers: { ...init.headers,
    [LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER]: LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE,
  } };
}

export function parseLatticeRequireAdmissionEvidence(value) {
  if (value === undefined || value === "true") return true;
  if (value === "false") return false;
  fail("LATTICE_REQUIRE_ADMISSION_EVIDENCE must be true or false");
}

function closedAdmissionRecord(value, fields) {
  try {
    if (value === null || typeof value !== "object" || Array.isArray(value)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    return Reflect.ownKeys(descriptors).length === fields.length
      && fields.every((field) => Object.hasOwn(descriptors, field)
        && Object.hasOwn(descriptors[field], "value") && descriptors[field].enumerable);
  } catch { return false; }
}

export function verifyLatticeProductionAdmissionEvidence(value, { requireComplete = true } = {}) {
  const complete = requireComplete === true;
  const fields = ["status", "diagnostic_revision", "scope", "completed_at",
    ...(complete ? ["setup", "negative_probes", "canary", "preservation", "tampered_cookie"] : [])];
  if (typeof requireComplete !== "boolean" || !closedAdmissionRecord(value, fields)
    || value.status !== (complete ? "complete" : "not-observed")
    || value.diagnostic_revision !== LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE
    || value.scope !== "request-scoped-host-observation"
    || typeof value.completed_at !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value.completed_at)
    || value.completed_at.length !== 24 || !Number.isFinite(Date.parse(value.completed_at))
    || new Date(value.completed_at).toISOString() !== value.completed_at
    || (complete && (
      ![value.setup, value.preservation, value.tampered_cookie].every((item) => observationMatches(item, ADMISSION_ZERO))
      || !observationMatches(value.canary, ADMISSION_CANARY)
      || !Array.isArray(value.negative_probes)
      || value.negative_probes.length !== LATTICE_PRODUCTION_ADMISSION_NEGATIVE_PROBE_IDS.length
      || !value.negative_probes.every((entry, index) => closedAdmissionRecord(entry, ["id", "observation"])
        && entry.id === LATTICE_PRODUCTION_ADMISSION_NEGATIVE_PROBE_IDS[index]
        && observationMatches(entry.observation, ADMISSION_ZERO))))) {
    fail("the request-scoped admission evidence is incomplete or inconsistent");
  }
  return value;
}

function assertOrigin(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    fail("the production origin is invalid");
  }
  if (parsed.origin !== value || value !== LATTICE_API_ORIGIN) {
    fail(`the exact ${LATTICE_API_ORIGIN} production origin is required`);
  }
  return value;
}

function safeContext(context) {
  const commit = `${context?.commit ?? ""}`;
  const runId = `${context?.runId ?? ""}`;
  const runAttempt = `${context?.runAttempt ?? ""}`;
  const job = `${context?.job ?? ""}`;
  const repository = `${context?.repository ?? ""}`;
  const serverUrl = `${context?.serverUrl ?? ""}`;
  if (!/^[a-f0-9]{40}$/u.test(commit)
    || !/^[1-9]\d*$/u.test(runId)
    || !/^[1-9]\d*$/u.test(runAttempt)
    || !/^[A-Za-z0-9_-]{1,100}$/u.test(job)
    || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)
    || !/^https:\/\/[A-Za-z0-9.-]+$/u.test(serverUrl)) {
    fail("the deployment evidence context is incomplete or malformed");
  }
  return Object.freeze({ commit, runId, runAttempt, job, repository, serverUrl });
}

function responseHeader(response, name, label) {
  const value = response.headers.get(name);
  if (!value) fail(`${label} omitted ${name}`);
  return value;
}

function cookieWallTime(now, label) {
  const value = now();
  if (!(value instanceof Date) || !Number.isSafeInteger(value.valueOf()) || value.valueOf() < 0) {
    fail(`${label} has an invalid cookie expiry observation time`);
  }
  return value.valueOf();
}

function assertCookieClockProgress(previous, current, label) {
  const wallElapsed = current.wallTime - previous.wallTime;
  const monotonicElapsed = current.monotonicTime - previous.monotonicTime;
  if (!Number.isFinite(monotonicElapsed) || monotonicElapsed < 0 || wallElapsed < 0
    || Math.abs(wallElapsed - monotonicElapsed) > COOKIE_CLOCK_TOLERANCE_MS) {
    fail(`${label} has an inconsistent cookie expiry observation clock`);
  }
}

function cookieExpiryEvidence(maxAgeSeconds, startedAt, receivedAt, label) {
  const dayMilliseconds = 86_400_000;
  if (receivedAt < startedAt
    || Math.floor(startedAt / dayMilliseconds) !== Math.floor(receivedAt / dayMilliseconds)) {
    fail(`${label} has a reversed or cross-midnight cookie expiry observation interval`);
  }
  const nextDay = (Math.floor(startedAt / dayMilliseconds) + 1) * dayMilliseconds;
  const minimum = Math.ceil((nextDay - receivedAt) / 1_000);
  const maximum = Math.ceil((nextDay - startedAt) / 1_000);
  if (maxAgeSeconds < minimum || maxAgeSeconds > maximum) {
    fail(`${label} returned a cookie expiry outside its next UTC-day boundary interval`);
  }
  return Object.freeze({
    basis: "runner-wall-clock-interval",
    request_started_at: new Date(startedAt).toISOString(),
    response_received_at: new Date(receivedAt).toISOString(),
    minimum_max_age_seconds: minimum,
    maximum_max_age_seconds: maximum,
    clock_tolerance_ms: COOKIE_CLOCK_TOLERANCE_MS,
    wall_clock_consistent: true,
    next_utc_boundary_matched: true,
  });
}

function quotaCookie(response, label) {
  const header = response.headers.get("set-cookie");
  if (header === null) fail(`${label} omitted the browser quota cookie`);
  const escapedName = LATTICE_API_VISITOR_COOKIE_NAME.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const escapedPath = LATTICE_API_VISITOR_COOKIE_PATH.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = header.match(new RegExp(
    `^${escapedName}=v1\\.[A-Za-z0-9_-]{24}\\.[A-Za-z0-9_-]{43}; Max-Age=([1-9][0-9]{0,4}); Path=${escapedPath}; Secure; HttpOnly; SameSite=Strict$`,
    "u",
  ));
  const maxAgeSeconds = Number(match?.[1]);
  if (!match || match[0].length !== header.length || !Number.isSafeInteger(maxAgeSeconds)
    || maxAgeSeconds < 1 || maxAgeSeconds > LATTICE_API_VISITOR_COOKIE_MAX_AGE_SECONDS) {
    fail(`${label} returned an invalid browser quota cookie`);
  }
  return Object.freeze({
    requestHeader: header.slice(0, header.indexOf(";")),
    metadata: Object.freeze({
      name: LATTICE_API_VISITOR_COOKIE_NAME,
      path: LATTICE_API_VISITOR_COOKIE_PATH,
      max_age_seconds: maxAgeSeconds,
      secure: true,
      http_only: true,
      same_site: "Strict",
      domain_attribute_present: false,
      value_recorded: false,
    }),
  });
}

function assertApiHeaders(response, label, {
  contentType = "application/json; charset=utf-8",
  quotaCookie: expectedQuotaCookie = "absent",
} = {}) {
  for (const [name, expected] of Object.entries(EXPECTED_API_HEADERS)) {
    const actual = responseHeader(response, name, label);
    if (actual.toLowerCase() !== expected) fail(`${label} returned an invalid ${name}`);
  }
  if (response.headers.has("access-control-allow-origin")) {
    fail(`${label} exposed a cross-origin response allowance`);
  }
  if (contentType === null) {
    if (response.headers.has("content-type")) fail(`${label} set an undeclared content-type`);
  } else if (responseHeader(response, "content-type", label).toLowerCase() !== contentType) {
    fail(`${label} returned an invalid content-type`);
  }
  if (expectedQuotaCookie === "required") return quotaCookie(response, label);
  if (response.headers.has("set-cookie")) fail(`${label} set an undeclared cookie`);
  return null;
}

async function boundedBytes(response, maximumBytes, label) {
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > maximumBytes)) {
    await response.body?.cancel().catch(() => {});
    fail(`${label} exceeded its response-size boundary`);
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maximumBytes) {
        await reader.cancel().catch(() => {});
        fail(`${label} exceeded its response-size boundary`);
      }
      chunks.push(part.value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The bounded read has already settled.
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function utf8(bytes, label) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    fail(`${label} did not return UTF-8`);
  }
}

function parseJson(bytes, label) {
  try {
    return JSON.parse(utf8(bytes, label));
  } catch {
    fail(`${label} did not return JSON`);
  }
}

function elapsedMilliseconds(startedAt, monotonicNow, label) {
  const finishedAt = monotonicNow();
  if (!Number.isFinite(startedAt) || !Number.isFinite(finishedAt) || finishedAt < startedAt) {
    fail(`${label} produced an invalid elapsed-time measurement`);
  }
  return Math.round(finishedAt - startedAt);
}

function unableCanaryClass(result) {
  const firstId = result.findings[0]?.id;
  if (typeof firstId !== "string"
    || !result.findings.every(({ id }) => id === firstId)) {
    return "unclassified-unable";
  }
  return UNABLE_CANARY_CLASSES.get(firstId) ?? "unclassified-unable";
}

const NEGATIVE_FAILURE_READ_TIMEOUT_MS = 1_000;
const NEGATIVE_FAILURE_READ_LIMIT = 128;
const NEGATIVE_FAILURE_TRANSPORT_CODES = new Set([
  "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "ENOTFOUND",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET", "UND_ERR_ABORTED", "ABORT_ERR",
]);
const NEGATIVE_RESPONSE_CONTEXT = new WeakMap();

function ownDiagnosticValue(value, key) {
  try {
    if (value === null || typeof value !== "object") return undefined;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
  } catch { return undefined; }
}

function negativeTransportCode(error) {
  const codes = [ownDiagnosticValue(error, "code"),
    ownDiagnosticValue(ownDiagnosticValue(error, "cause"), "code")]
    .filter((value) => typeof value === "string" && NEGATIVE_FAILURE_TRANSPORT_CODES.has(value));
  return codes.length > 0 && codes.every((code) => code === codes[0]) ? codes[0] : "unclassified";
}

function negativeFailureAdmission(headers) {
  try {
    const observation = parseLatticeQualificationAdmissionHeaders(headers);
    return observation ?? { status: "absent", claim: "none", order: "none", provider: "none" };
  } catch { return { status: "invalid", claim: "none", order: "none", provider: "none" }; }
}

function negativeFailureSuffix({
  transportCode = "not-applicable", responseClass = "not-observed", bodyRead = "not-attempted",
  admission = { status: "not-observed", claim: "none", order: "none", provider: "none" },
} = {}) {
  return `; negative_probe_diagnostic=v1; transport_code=${transportCode}; response_class=${responseClass}`
    + `; body_read=${bodyRead}; admission_status=${admission.status}; admission_claim=${admission.claim}`
    + `; admission_order=${admission.order}; admission_provider=${admission.provider}`;
}

function cancelDiagnosticBody(body) {
  try { void Promise.resolve(body?.cancel()).catch(() => {}); } catch { /* Failure already established. */ }
}

async function negativeFailureBytes(response, signal) {
  let reader;
  let timer;
  let abort;
  try {
    const length = response.headers.get("content-length");
    if (length !== null && !/^\d+$/u.test(length)) return { state: "invalid-length" };
    if (length !== null && Number(length) > ERROR_RESPONSE_LIMIT) return { state: "too-large" };
    if (signal?.aborted) return { state: "timeout" };
    if (!response.body) return { state: "complete", bytes: new Uint8Array() };
    reader = response.body.getReader();
    const deadline = new Promise((resolveDeadline) => {
      abort = () => resolveDeadline({ state: "timeout" });
      timer = setTimeout(abort, NEGATIVE_FAILURE_READ_TIMEOUT_MS);
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
    });
    const read = (async () => {
      try {
        const chunks = [];
        let total = 0;
        let reads = 0;
        while (true) {
          if (reads >= NEGATIVE_FAILURE_READ_LIMIT) return { state: "read-limit" };
          reads += 1;
          const part = await reader.read();
          if (part.done) break;
          if (!(part.value instanceof Uint8Array)) return { state: "read-failed" };
          total += part.value.byteLength;
          if (total > ERROR_RESPONSE_LIMIT) return { state: "too-large" };
          chunks.push(part.value);
        }
        const bytes = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
        return { state: "complete", bytes };
      } catch { return { state: signal?.aborted ? "timeout" : "read-failed" }; }
    })();
    return await Promise.race([read, deadline]);
  } catch { return { state: "read-failed" }; }
  finally {
    clearTimeout(timer);
    if (abort) signal?.removeEventListener("abort", abort);
    if (reader) {
      cancelDiagnosticBody(reader);
      try { reader.releaseLock(); } catch { /* No diagnostic error can replace the original failure. */ }
    } else cancelDiagnosticBody(response.body);
  }
}

async function negativeHttpFailureSuffix(response, probe, status) {
  let admission = { status: "not-observed", claim: "none", order: "none", provider: "none" };
  let bodyRead = "not-attempted";
  let responseClass = "unclassified";
  try {
    admission = negativeFailureAdmission(response.headers);
    if (probe.apiJson === false || status !== 503
      || response.headers.get("content-type")?.toLowerCase() !== "application/json; charset=utf-8") {
      responseClass = "other";
    } else {
      const read = await negativeFailureBytes(response, NEGATIVE_RESPONSE_CONTEXT.get(response)?.signal);
      bodyRead = read.state;
      if (read.state === "complete") {
        responseClass = "other";
        // Reuse the existing strict held/header/envelope predicate on only the bounded bytes.
        const profile = new Response(read.bytes, { status, headers: response.headers });
        if (await inspectApiReadinessResponse(profile, "negative-probe held profile") === "held"
          && admission.status === "absent") responseClass = "held-profile";
      }
    }
  } catch { /* Preserve the already-observed failure, never a diagnostic parse error. */ }
  finally { cancelDiagnosticBody(response.body); }
  return negativeFailureSuffix({ responseClass, bodyRead, admission });
}

async function fetchOnce(fetchImpl, url, init, timeoutMs, label, negativeProbe = null) {
  let response;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    response = await fetchImpl(url, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
  } catch (error) {
    const diagnostic = NEGATIVE_PROBES.includes(negativeProbe)
      ? negativeFailureSuffix({ transportCode: negativeTransportCode(error) }) : "";
    fail(`${label} could not reach the deployed boundary${diagnostic}`);
  }
  const negative = NEGATIVE_PROBES.includes(negativeProbe);
  let status;
  if (negative && response instanceof Response) {
    try { status = response.status; } catch { /* Invalid injected response; never reflect its getter error. */ }
  }
  if (!(response instanceof Response)
    || (negative && !(status === 0 || (Number.isInteger(status) && status >= 100 && status <= 599)))) {
    fail(`${label} returned an invalid response`);
  }
  if (negative) NEGATIVE_RESPONSE_CONTEXT.set(response, Object.freeze({ signal, status }));
  return response;
}

async function readinessResponseBytes(response, label) {
  try {
    return await boundedBytes(response, ERROR_RESPONSE_LIMIT, label);
  } catch (error) {
    if (error instanceof Error
      && error.message.startsWith("Text to Lattice live API verification failed:")) {
      throw error;
    }
    return null;
  }
}

async function inspectApiReadinessResponse(response, label) {
  if (!(response instanceof Response)) fail(`${label} returned an invalid response`);
  if (response.status !== 400 && response.status !== 503) {
    const bytes = await readinessResponseBytes(response, label);
    if (bytes === null) return "network-error";
    fail(`${label} returned HTTP ${response.status}; expected the active 400 or held 503 boundary`);
  }

  assertApiHeaders(response, label);
  if (response.headers.has("allow")) fail(`${label} returned an undeclared Allow header`);
  if (response.status === 503) {
    if (responseHeader(response, "content-security-policy", label).toLowerCase()
      !== "default-src 'none'; frame-ancestors 'none'") {
      fail(`${label} returned an invalid Content-Security-Policy`);
    }
  }

  const bytes = await readinessResponseBytes(response, label);
  if (bytes === null) return "network-error";
  const body = parseJson(bytes, label);
  const expectedError = response.status === 400 ? "invalid_request" : "upstream_unavailable";
  if (!isLatticeApiError(body)
    || !exactRecord(body, ["error"])
    || body.error !== expectedError) {
    fail(`${label} returned an unexpected closed error envelope`);
  }
  return response.status === 400 ? "active" : "held";
}

async function verifyActiveApiReadiness(origin, fetchImpl, wait) {
  const {
    attemptLimit,
    deadlineMs,
    intervalMs,
    requestTimeoutMs,
    requiredConsecutiveActiveSamples,
  } = LATTICE_PRODUCTION_READINESS_CONTRACT;
  const deadline = Date.now() + deadlineMs;
  let consecutiveActiveSamples = 0;
  let activeResponseCount = 0;
  let heldResponseCount = 0;
  let networkErrorCount = 0;

  for (let attempt = 1; attempt <= attemptLimit; attempt += 1) {
    const remainingMilliseconds = deadline - Date.now();
    if (remainingMilliseconds <= 0) break;
    const label = `content-free active-API readiness sample ${attempt}`;
    let disposition = "network-error";
    try {
      const response = await fetchImpl(`${origin}${LATTICE_API_PATH}`, {
        ...activeReadinessPost(),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(Math.min(requestTimeoutMs, remainingMilliseconds)),
      });
      disposition = await inspectApiReadinessResponse(response, label);
    } catch (error) {
      if (error instanceof Error
        && error.message.startsWith("Text to Lattice live API verification failed:")) {
        throw error;
      }
    }

    if (disposition === "active") {
      activeResponseCount += 1;
      consecutiveActiveSamples += 1;
      if (consecutiveActiveSamples === requiredConsecutiveActiveSamples) {
        return Object.freeze({
          request_count: attempt,
          method: "POST",
          path: LATTICE_API_PATH,
          accept: LATTICE_PRODUCTION_VISITOR_SESSION_ACCEPT,
          content_type: LATTICE_PRODUCTION_READINESS_CONTENT_TYPE,
          content_type_header_present: true,
          required_consecutive_active_samples: requiredConsecutiveActiveSamples,
          observed_consecutive_active_samples: consecutiveActiveSamples,
          active_response_count: activeResponseCount,
          held_response_count: heldResponseCount,
          network_error_count: networkErrorCount,
          final_http_status: 400,
          final_error_code: "invalid_request",
          request_body_present: false,
          request_body_bytes: 0,
          origin_header_present: true,
          cookie_header_present: false,
          visitor_session_created: false,
          quota_claimed: false,
          provider_called: false,
          response_bodies_retained: false,
        });
      }
    } else {
      consecutiveActiveSamples = 0;
      if (disposition === "held") heldResponseCount += 1;
      else networkErrorCount += 1;
    }

    if (attempt === attemptLimit || Date.now() >= deadline) break;
    await wait(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
  }
  fail("the content-free active API boundary did not settle within its fixed readiness window");
}

async function verifyDocumentPolicies(origin, fetchImpl, monotonicNow) {
  const evidence = [];
  for (const pathname of DOCUMENT_PATHS) {
    const label = `document policy ${pathname}`;
    const startedAt = monotonicNow();
    const response = await fetchOnce(
      fetchImpl,
      `${origin}${pathname}`,
      { method: "GET", headers: BROWSER_NAVIGATION_HEADERS },
      NEGATIVE_PROBE_TIMEOUT_MS,
      label,
    );
    if (response.status !== 200) fail(`${label} returned HTTP ${response.status}`);
    const policy = responseHeader(response, "content-security-policy", label);
    if (policy !== TEXT_TO_LATTICE_DOCUMENT_POLICY["Content-Security-Policy"]) {
      await response.body?.cancel().catch(() => {});
      fail(`${label} returned an unexpected Content-Security-Policy`);
    }
    if (responseHeader(response, "permissions-policy", label)
      !== TEXT_TO_LATTICE_DOCUMENT_POLICY["Permissions-Policy"]) {
      await response.body?.cancel().catch(() => {});
      fail(`${label} returned an unexpected Permissions-Policy`);
    }
    const cacheTokens = responseHeader(response, "cache-control", label)
      .toLowerCase()
      .split(/\s*,\s*/u);
    if (!cacheTokens.includes("no-transform")) {
      await response.body?.cancel().catch(() => {});
      fail(`${label} omitted Cache-Control: no-transform`);
    }
    const bytes = await boundedBytes(response, PAGE_RESPONSE_LIMIT, label);
    const source = utf8(bytes, label);
    if (/static\.cloudflareinsights\.com\/beacon\.min\.js|data-cf-beacon|\/cdn-cgi\/rum/iu.test(source)) {
      fail(`${label} contains an injected analytics marker`);
    }
    evidence.push(Object.freeze({
      path: pathname,
      status: response.status,
      elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
      response_bytes: bytes.byteLength,
      connect_src: Object.freeze(["'self'"]),
      analytics_markers_absent: true,
    }));
  }
  return Object.freeze(evidence);
}

function withVisitorCookie(init, visitorCookieHeader) {
  const headers = { ...init.headers };
  if (!Object.keys(headers).some((name) => name.toLowerCase() === "cookie")) {
    headers.Cookie = visitorCookieHeader;
  }
  return Object.freeze({ ...init, headers: Object.freeze(headers) });
}

async function verifyVisitorSessionSetup(
  origin, fetchImpl, monotonicNow, now, visitorCookieHeader = null, priorClockObservation = null, requireAdmissionEvidence = true,
) {
  const label = visitorCookieHeader === null
    ? "content-free visitor-session setup" : "postflight visitor-session preservation";
  const startedAt = monotonicNow();
  const requestedAt = cookieWallTime(now, label);
  const requestClock = { wallTime: requestedAt, monotonicTime: startedAt };
  if (priorClockObservation !== null) assertCookieClockProgress(priorClockObservation, requestClock, label);
  const response = await fetchOnce(
    fetchImpl,
    `${origin}${LATTICE_API_PATH}`,
    visitorCookieHeader === null
      ? qualificationObservationPost(visitorSessionPost())
      : qualificationObservationPost(withVisitorCookie(visitorSessionPost(), visitorCookieHeader)),
    NEGATIVE_PROBE_TIMEOUT_MS,
    label,
  );
  const receivedAt = cookieWallTime(now, label);
  const responseClock = { wallTime: receivedAt, monotonicTime: monotonicNow() };
  assertCookieClockProgress(requestClock, responseClock, label);
  if (responseClock.monotonicTime - startedAt > NEGATIVE_PROBE_TIMEOUT_MS) {
    fail(`${label} exceeded its bounded cookie expiry observation interval`);
  }
  if (priorClockObservation !== null) assertCookieClockProgress(priorClockObservation, responseClock, label);
  if (response.status !== 204) {
    if (response.status === 503) {
      const disposition = await inspectApiReadinessResponse(response, label);
      if (disposition === "held") {
        fail(`${label} reached the exact held API boundary after active readiness; expected 204`);
      }
      fail(`${label} returned an unreadable HTTP 503 after active readiness; expected 204`);
    }
    await response.body?.cancel().catch(() => {});
    fail(`${label} returned HTTP ${response.status}; expected 204`);
  }
  const cookie = assertApiHeaders(response, label, {
    contentType: null,
    quotaCookie: "required",
  });
  const expiry = cookieExpiryEvidence(cookie.metadata.max_age_seconds, requestedAt, receivedAt, label);
  if (visitorCookieHeader !== null && cookie.requestHeader !== visitorCookieHeader) {
    fail(`${label} rotated the established browser quota cookie`);
  }
  const bytes = await boundedBytes(response, ERROR_RESPONSE_LIMIT, label);
  if (bytes.byteLength !== 0) fail(`${label} returned an undeclared response body`);
  return Object.freeze({
    requestHeader: cookie.requestHeader,
    admissionObservation: parseLatticeQualificationAdmissionHeaders(response.headers, { required: requireAdmissionEvidence ? "zero" : "absent" }),
    expiry,
    clockObservation: Object.freeze(responseClock),
    evidence: Object.freeze({
      request_count: 1,
      automatic_retry: false,
      method: "POST",
      path: LATTICE_API_PATH,
      accept: LATTICE_PRODUCTION_VISITOR_SESSION_ACCEPT,
      content_type_header_present: false,
      request_body_present: false,
      request_body_bytes: 0,
      elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
      http_status: response.status,
      response_body_present: false,
      response_body_bytes: 0,
      browser_quota: cookie.metadata,
    }),
  });
}

function mutatedCookieSignature(visitorCookieHeader) {
  const offset = visitorCookieHeader.lastIndexOf(".") + 1;
  const signature = visitorCookieHeader.slice(offset);
  const signatureBytes = Buffer.from(signature, "base64url");
  if (signatureBytes.byteLength !== 32 || signatureBytes.toString("base64url") !== signature) {
    fail("postflight received a noncanonical browser quota signature");
  }
  // Change one actual signature bit, preserving the name, opaque visitor ID,
  // decoded width and canonical base64url encoding. No secret is read.
  signatureBytes[0] ^= 1;
  return `${visitorCookieHeader.slice(0, offset)}${signatureBytes.toString("base64url")}`;
}

async function verifyVisitorSessionPostflight(origin, fetchImpl, monotonicNow, now, visitorSession, requireAdmissionEvidence) {
  const preserved = await verifyVisitorSessionSetup(
    origin, fetchImpl, monotonicNow, now, visitorSession.requestHeader, visitorSession.clockObservation, requireAdmissionEvidence,
  );
  const label = "postflight tampered visitor-session cookie";
  const startedAt = monotonicNow();
  // Deliberately invalid JSON keeps this probe pre-admission even if a future
  // authentication regression were to accept the altered signature.
  const init = apiPost("{", {
    raw: true,
    headers: { Cookie: mutatedCookieSignature(visitorSession.requestHeader) },
  });
  const response = await fetchOnce(
    fetchImpl, `${origin}${LATTICE_API_PATH}`, qualificationObservationPost(init), NEGATIVE_PROBE_TIMEOUT_MS, label,
  );
  if (response.status !== 403) {
    await response.body?.cancel().catch(() => {});
    fail(`${label} returned HTTP ${response.status}; expected 403`);
  }
  assertApiHeaders(response, label);
  if (response.headers.has("allow")) fail(`${label} returned an undeclared Allow header`);
  const bytes = await boundedBytes(response, ERROR_RESPONSE_LIMIT, label);
  const body = parseJson(bytes, label);
  if (!isLatticeApiError(body) || !exactRecord(body, ["error"]) || body.error !== "invalid_request") {
    fail(`${label} returned an unexpected closed error envelope`);
  }
  const admissionObservations = Object.freeze({
    preservation: preserved.admissionObservation,
    tampered_cookie: parseLatticeQualificationAdmissionHeaders(response.headers, { required: requireAdmissionEvidence ? "zero" : "absent" }),
  });
  return Object.freeze({ admissionObservations, evidence: Object.freeze({
    scope: "backend-probes-after-successful-canary",
    request_count: 2,
    automatic_retry: false,
    raw_request_or_response_content_recorded: false,
    initial_setup_expiry: visitorSession.expiry,
    preservation: Object.freeze({
      ...preserved.evidence,
      cookie_header_present: true,
      cookie_value_preserved: true,
      expiry: preserved.expiry,
    }),
    tampered_cookie: Object.freeze({
      request_count: 1,
      method: "POST",
      path: LATTICE_API_PATH,
      canonical_signature_mutation: true,
      request_body_present: true,
      request_body_bytes: 1,
      elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
      http_status: response.status,
      error: body.error,
      response_bytes: bytes.byteLength,
      no_store: true,
      non_reflective: true,
    }),
  }) });
}

async function verifyNegativeProbes(origin, fetchImpl, monotonicNow, visitorCookieHeader, requireAdmissionEvidence) {
  const evidence = [];
  const admissionObservations = [];
  for (const probe of NEGATIVE_PROBES) {
    const label = `negative probe ${probe.id}`;
    const startedAt = monotonicNow();
    const requestInit = probe.visitorCookie === false
      ? probe.init : withVisitorCookie(probe.init, visitorCookieHeader);
    const covered = ADMISSION_NEGATIVE_PROBE_SET.has(probe.id);
    const response = await fetchOnce(
      fetchImpl,
      `${origin}${probe.pathname}`,
      covered ? qualificationObservationPost(requestInit) : requestInit,
      NEGATIVE_PROBE_TIMEOUT_MS,
      label,
      probe,
    );
    const status = NEGATIVE_RESPONSE_CONTEXT.get(response).status;
    if (status !== probe.status) {
      const diagnostic = await negativeHttpFailureSuffix(response, probe, status)
        .catch(() => negativeFailureSuffix({ responseClass: "unclassified" }));
      fail(`${label} returned HTTP ${status}; expected ${probe.status}${diagnostic}`);
    }
    if (probe.apiJson === false) {
      const bytes = await boundedBytes(response, PAGE_RESPONSE_LIMIT, label);
      if (utf8(bytes, label).includes(SYNTHETIC_NEGATIVE_MARKER)) {
        fail(`${label} reflected the synthetic marker`);
      }
      evidence.push(Object.freeze({
        id: probe.id,
        status: response.status,
        api_json: false,
        elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
        response_bytes: bytes.byteLength,
      }));
      continue;
    }

    assertApiHeaders(response, label);
    const bytes = await boundedBytes(response, ERROR_RESPONSE_LIMIT, label);
    const source = utf8(bytes, label);
    if (source.includes(SYNTHETIC_NEGATIVE_MARKER)
      || source.includes("synthetic-credential")) {
      fail(`${label} reflected probe content`);
    }
    const body = parseJson(bytes, label);
    if (!isLatticeApiError(body)
      || !exactRecord(body, ["error"])
      || body.error !== probe.error
      || !LATTICE_API_ERROR_CODES.includes(body.error)) {
      fail(`${label} returned an unexpected closed error envelope`);
    }
    if (probe.allow !== undefined) {
      if (response.headers.get("allow") !== probe.allow) fail(`${label} returned an invalid Allow header`);
    } else if (response.headers.has("allow")) {
      fail(`${label} returned an undeclared Allow header`);
    }
    const observation = parseLatticeQualificationAdmissionHeaders(response.headers, { required: covered ? (requireAdmissionEvidence ? "zero" : "absent") : null });
    if (!covered && observation !== null) fail("an uncovered negative probe returned admission evidence");
    if (covered) admissionObservations.push(Object.freeze({ id: probe.id, observation }));
    evidence.push(Object.freeze({
      id: probe.id,
      status: response.status,
      error: body.error,
      elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
      response_bytes: bytes.byteLength,
      no_store: true,
      non_reflective: true,
    }));
  }
  return Object.freeze({ outcomes: Object.freeze(evidence), admissionObservations: Object.freeze(admissionObservations) });
}

async function verifyTransformationCanary(origin, fetchImpl, monotonicNow, visitorCookieHeader, requireAdmissionEvidence, requestedMode) {
  const label = "synthetic transformation canary";
  const startedAt = monotonicNow();
  const response = await fetchOnce(
    fetchImpl,
    `${origin}${LATTICE_API_PATH}`,
    withVisitorCookie(apiPost({ ...LATTICE_PRODUCTION_CANARY_REQUEST, requested_mode: requestedMode }, {
      headers: {
        [LATTICE_PROCESSING_NOTICE_HEADER]: LATTICE_PROCESSING_NOTICE,
        [LATTICE_REVIEW_PASSES_HEADER]: LATTICE_REVIEW_PASSES_VALUE,
        [LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER]:
          LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE,
      },
    }), visitorCookieHeader),
    CANARY_TIMEOUT_MS,
    label,
  );
  assertApiHeaders(response, label);
  const bytes = await boundedBytes(response, API_RESPONSE_LIMIT, label);
  const envelope = parseJson(bytes, label);
  const admissionObservation = parseLatticeQualificationAdmissionHeaders(response.headers);
  const usageObservation = parseLatticeQualificationUsageHeaders(response.headers, {
    acceptedSuccess: response.status === 200
      && CERTIFICATION_CANARY_STATUS_SET.has(envelope?.result?.status),
  });
  const diagnosticValues = Object.freeze(Object.fromEntries(
    Object.entries(LATTICE_QUALIFICATION_DIAGNOSTIC_RESPONSE_HEADERS).map(([field, header]) => (
      [field, response.headers.get(header)]
    )),
  ));
  const diagnosticPresent = Object.values(diagnosticValues).filter((value) => value !== null).length;
  const diagnosticFieldCount = Object.keys(LATTICE_QUALIFICATION_DIAGNOSTIC_RESPONSE_HEADERS).length;
  if (diagnosticPresent !== 0 && diagnosticPresent !== diagnosticFieldCount) {
    fail(`${label} returned an incomplete qualification diagnostic`);
  }
  let diagnostic = null;
  if (diagnosticPresent === diagnosticFieldCount) {
    const ordinal = Number(diagnosticValues.callOrdinal);
    if (!PROVIDER_FAILURE_CLASS_SET.has(diagnosticValues.failureClass)
      || !(diagnosticValues.upstreamStatus === "none"
        || /^[45]\d{2}$/u.test(diagnosticValues.upstreamStatus))
      || (diagnosticValues.failureClass === "provider_http_error")
        !== /^[45]\d{2}$/u.test(diagnosticValues.upstreamStatus)
      || !PROVIDER_STAGE_SET.has(diagnosticValues.stage)
      || !/^(?:[1-9]|[12]\d|3[0-2])$/u.test(diagnosticValues.callOrdinal)
      || !Number.isSafeInteger(ordinal)
      || ordinal < 1
      || ordinal > LATTICE_PROVIDER_CALL_LIMIT
      || !PROVIDER_MALFORMED_SUBTYPE_SET.has(diagnosticValues.subtype)
      || !PROVIDER_FINISH_REASON_SET.has(diagnosticValues.finishReason)
      || !providerEnvelopeSubtypeIsConsistent(diagnosticValues.subtype, diagnosticValues.stage, diagnosticValues.finishReason)
      || !PROVIDER_SIZE_BUCKET_SET.has(diagnosticValues.requestSize)
      || !PROVIDER_SIZE_BUCKET_SET.has(diagnosticValues.responseSize)
      || !PROVIDER_SIZE_BUCKET_SET.has(diagnosticValues.contentSize)
      || !PROVIDER_COMPLETION_TOKEN_BUCKET_SET.has(diagnosticValues.completionTokens)
      || !PROVIDER_STAGE_ATTEMPT_SET.has(diagnosticValues.stageAttempt)
      || !PROVIDER_ANALYSIS_ORIGIN_SET.has(diagnosticValues.analysisOrigin)
      || !PROVIDER_ANALYSIS_ATTEMPT_SET.has(diagnosticValues.analysisAttempt)
      || !ANALYSIS_VALIDATION_CATEGORY_SET.has(diagnosticValues.priorValidationCategory)
      || (diagnosticValues.failureClass === "provider_malformed_response"
        && diagnosticValues.subtype === "none")
      || (diagnosticValues.failureClass !== "provider_malformed_response"
        && diagnosticValues.subtype !== "none")
      || (diagnosticValues.failureClass === "provider_output_limit"
        && diagnosticValues.finishReason !== "length")
      || (diagnosticValues.stageAttempt === "initial"
        && diagnosticValues.priorValidationCategory !== "none")
      || (diagnosticValues.stageAttempt === "correction"
        && diagnosticValues.priorValidationCategory === "none")
      || (diagnosticValues.stage === "analysis" && (
        diagnosticValues.analysisOrigin === "none"
        || !PROVIDER_ACTIVE_ANALYSIS_ATTEMPT_SET.has(diagnosticValues.analysisAttempt)
        || (diagnosticValues.analysisAttempt === "1"
          && diagnosticValues.stageAttempt !== "initial")
        || (diagnosticValues.analysisAttempt === "2"
          && diagnosticValues.stageAttempt !== "correction")
      ))
      || (diagnosticValues.stage !== "analysis" && (
        diagnosticValues.analysisOrigin !== "none"
        || diagnosticValues.analysisAttempt !== "none"
      ))) {
      fail(`${label} returned an invalid qualification diagnostic`);
    }
    diagnostic = Object.freeze({ ...diagnosticValues, callOrdinal: ordinal });
  }
  const shapeValues = Object.freeze(Object.fromEntries(Object.entries(
    LATTICE_QUALIFICATION_ENVELOPE_SHAPE_RESPONSE_HEADERS,
  ).map(([field, header]) => [field, response.headers.get(header)])));
  const shapePresent = Object.values(shapeValues).filter((value) => value !== null).length;
  const expectsShapeObservation = diagnostic?.failureClass === "provider_malformed_response"
    && diagnostic.subtype === "S06";
  if (expectsShapeObservation) {
    if (shapePresent !== Object.keys(LATTICE_QUALIFICATION_ENVELOPE_SHAPE_RESPONSE_HEADERS).length) {
      fail(`${label} returned an incomplete qualification envelope shape`);
    }
    if (!isClosedProviderEnvelopeShape(shapeValues)) fail(`${label} returned an invalid qualification envelope shape`);
  } else if (shapePresent !== 0) {
    fail(`${label} returned an incompatible qualification envelope shape`);
  }
  const strictShapeHeaders = new Set(Object.values(LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS)
    .map((header) => header.toLowerCase()));
  for (const header of response.headers.keys()) {
    if (header.startsWith("x-lattice-qualification-strict-message-") && !strictShapeHeaders.has(header)) {
      fail(`${label} returned an invalid qualification strict message shape`);
    }
  }
  const strictShapeValues = Object.freeze(Object.fromEntries(Object.entries(
    LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS,
  ).map(([field, header]) => [field, response.headers.get(header)])));
  const strictShapePresent = Object.values(strictShapeValues).filter((value) => value !== null).length;
  const expectsStrictShapeObservation = diagnostic?.failureClass === "provider_malformed_response"
    && ["M01", "S05"].includes(diagnostic.subtype);
  if (expectsStrictShapeObservation) {
    if (strictShapePresent !== Object.keys(LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS).length) {
      fail(`${label} returned an incomplete qualification strict message shape`);
    }
    if (!isClosedProviderStrictMessageShape(strictShapeValues)
      || !providerStrictMessageShapeIsConsistent(diagnostic.subtype, strictShapeValues)) {
      fail(`${label} returned an invalid qualification strict message shape`);
    }
  } else if (strictShapePresent !== 0) {
    fail(`${label} returned an incompatible qualification strict message shape`);
  }
  const httpValues = Object.freeze(Object.fromEntries(Object.entries(
    LATTICE_QUALIFICATION_HTTP_DIAGNOSTIC_RESPONSE_HEADERS,
  ).map(([field, header]) => [field, response.headers.get(header)])));
  const httpPresent = Object.values(httpValues).filter((value) => value !== null).length;
  const expectsHttpObservation = diagnostic?.failureClass === "provider_http_error";
  if (expectsHttpObservation) {
    if (httpPresent !== Object.keys(LATTICE_QUALIFICATION_HTTP_DIAGNOSTIC_RESPONSE_HEADERS).length) {
      fail(`${label} returned an incomplete qualification HTTP diagnostic`);
    }
    if (!isClosedProviderHttpHeaders(httpValues)) fail(`${label} returned an invalid qualification HTTP diagnostic`);
  } else if (httpPresent !== 0) {
    fail(`${label} returned an incompatible qualification HTTP diagnostic`);
  }
  const priorVerificationHeaderNames = new Set(Object.values(
    LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS,
  ).map((header) => header.toLowerCase()));
  for (const header of response.headers.keys()) {
    const name = header.toLowerCase();
    if (name.startsWith("x-lattice-qualification-prior-verification-rejection-")
      && !priorVerificationHeaderNames.has(name)) {
      fail(`${label} returned an invalid prior verification rejection diagnostic`);
    }
  }
  const priorVerificationValues = Object.freeze(Object.fromEntries(Object.entries(
    LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS,
  ).map(([field, header]) => [field, response.headers.get(header)])));
  const priorVerificationPresent = Object.values(priorVerificationValues)
    .filter((value) => value !== null).length;
  const priorVerificationFieldCount = Object.keys(
    LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS,
  ).length;
  let priorVerificationRejection = null;
  if (priorVerificationPresent !== 0) {
    if (priorVerificationPresent !== priorVerificationFieldCount) {
      fail(`${label} returned an incomplete prior verification rejection diagnostic`);
    }
    if (response.status === 200 || diagnostic === null
      || diagnostic.stage !== "verification" || diagnostic.stageAttempt !== "correction"
      || diagnostic.callOrdinal <= 1) {
      fail(`${label} returned an incompatible prior verification rejection diagnostic`);
    }
    if (!isClosedPriorVerificationRejection(priorVerificationValues)) {
      fail(`${label} returned an invalid prior verification rejection diagnostic`);
    }
    priorVerificationRejection = priorVerificationValues;
  }
  const outputLimitHeaders = new Set(Object.values(LATTICE_QUALIFICATION_OUTPUT_LIMIT_SHAPE_RESPONSE_HEADERS)
    .map((header) => header.toLowerCase()));
  for (const header of response.headers.keys()) {
    if (header.startsWith("x-lattice-qualification-output-limit") && !outputLimitHeaders.has(header)) {
      fail(`${label} returned an invalid qualification output-limit shape`);
    }
  }
  const outputLimitValues = Object.freeze(Object.fromEntries(Object.entries(
    LATTICE_QUALIFICATION_OUTPUT_LIMIT_SHAPE_RESPONSE_HEADERS,
  ).map(([field, header]) => [field, response.headers.get(header)])));
  const outputLimitPresent = Object.values(outputLimitValues).filter((value) => value !== null).length;
  const expectsOutputLimitShape = response.status !== 200
    && diagnostic?.failureClass === "provider_output_limit" && diagnostic.stage === "verification";
  if (expectsOutputLimitShape) {
    if (outputLimitPresent !== outputLimitHeaders.size) {
      fail(`${label} returned an incomplete qualification output-limit shape`);
    }
    if (!isClosedProviderOutputLimitShape(outputLimitValues)) {
      fail(`${label} returned an invalid qualification output-limit shape`);
    }
  } else if (outputLimitPresent !== 0) {
    fail(`${label} returned an incompatible qualification output-limit shape`);
  }
  const terminalDiagnosticValues = Object.freeze(Object.fromEntries(
    Object.entries(LATTICE_QUALIFICATION_TERMINAL_ANALYSIS_DIAGNOSTIC_RESPONSE_HEADERS)
      .map(([field, header]) => [field, response.headers.get(header)]),
  ));
  const terminalDiagnosticPresent = Object.values(terminalDiagnosticValues)
    .filter((value) => value !== null).length;
  const terminalDiagnosticFieldCount = Object.keys(
    LATTICE_QUALIFICATION_TERMINAL_ANALYSIS_DIAGNOSTIC_RESPONSE_HEADERS,
  ).length;
  if (terminalDiagnosticPresent !== 0
    && terminalDiagnosticPresent !== terminalDiagnosticFieldCount) {
    fail(`${label} returned an incomplete terminal analysis diagnostic`);
  }
  let terminalDiagnostic = null;
  if (terminalDiagnosticPresent === terminalDiagnosticFieldCount) {
    const ordinal = Number(terminalDiagnosticValues.callOrdinal);
    if (!TERMINAL_ANALYSIS_CAUSE_SET.has(terminalDiagnosticValues.cause)
      || !ANALYSIS_VALIDATION_CATEGORY_SET.has(terminalDiagnosticValues.validationCategory)
      || !ANALYSIS_VALIDATION_CATEGORY_SET.has(
        terminalDiagnosticValues.priorValidationCategory,
      )
      || !TERMINAL_ANALYSIS_ORIGIN_SET.has(terminalDiagnosticValues.origin)
      || !TERMINAL_ANALYSIS_ATTEMPT_SET.has(terminalDiagnosticValues.attempt)
      || !terminalAnalysisDiagnosticIsConsistent(terminalDiagnosticValues)
      || !/^(?:0|[1-9]|[12]\d|3[0-2])$/u.test(terminalDiagnosticValues.callOrdinal)
      || !Number.isSafeInteger(ordinal)
      || ordinal < 0
      || ordinal > LATTICE_PROVIDER_CALL_LIMIT) {
      fail(`${label} returned an invalid terminal analysis diagnostic`);
    }
    terminalDiagnostic = Object.freeze({
      ...terminalDiagnosticValues,
      callOrdinal: ordinal,
    });
  }
  const withheldValues = Object.fromEntries(
    Object.entries(LATTICE_QUALIFICATION_WITHHELD_DIAGNOSTIC_RESPONSE_HEADERS)
      .map(([field, header]) => [field, response.headers.get(header)]),
  );
  const withheldPresent = Object.values(withheldValues).filter((value) => value !== null).length;
  const withheldFieldCount = Object.keys(LATTICE_QUALIFICATION_WITHHELD_DIAGNOSTIC_RESPONSE_HEADERS).length;
  if (withheldPresent !== 0 && withheldPresent !== withheldFieldCount) {
    fail(`${label} returned an incomplete withheld diagnostic`);
  }
  let withheldDiagnostic = null;
  if (withheldPresent === withheldFieldCount) {
    const trace = Object.freeze(Object.fromEntries(LATTICE_WITHHELD_TRACE_FIELDS
      .map((field) => [field, withheldValues[field]])));
    const callsUsed = Number(withheldValues.callsUsed);
    if (!isClosedWithheldTrace(trace)
      || !/^(?:[1-9]|[12]\d|3[0-2])$/u.test(withheldValues.callsUsed)
      || !Number.isSafeInteger(callsUsed) || callsUsed < 1 || callsUsed > LATTICE_PROVIDER_CALL_LIMIT) {
      fail(`${label} returned an invalid withheld diagnostic`);
    }
    withheldDiagnostic = Object.freeze({ ...trace, callsUsed });
  }
  const pipelineHeaders = Object.values(LATTICE_QUALIFICATION_PIPELINE_DIAGNOSTIC_RESPONSE_HEADERS)
    .map((header) => header.toLowerCase());
  for (const [header] of response.headers) {
    if (header.toLowerCase().startsWith("x-lattice-qualification-pipeline")
      && !pipelineHeaders.includes(header.toLowerCase())) {
      fail(`${label} returned an invalid pipeline diagnostic`);
    }
  }
  const pipelineValues = Object.fromEntries(Object.entries(LATTICE_QUALIFICATION_PIPELINE_DIAGNOSTIC_RESPONSE_HEADERS)
    .map(([field, header]) => [field, response.headers.get(header)]));
  const pipelinePresent = Object.values(pipelineValues).filter((value) => value !== null).length;
  let pipelineDiagnostic = null;
  if (pipelinePresent !== 0) {
    if (pipelinePresent !== pipelineHeaders.length) fail(`${label} returned an incomplete pipeline diagnostic`);
    const observation = Object.freeze(pipelineValues);
    if (!isClosedWithheldPipelineObservation(observation)) fail(`${label} returned an invalid pipeline diagnostic`);
    if (withheldDiagnostic === null) fail(`${label} returned a pipeline diagnostic without a withheld diagnostic`);
    const trace = Object.freeze(Object.fromEntries(LATTICE_WITHHELD_TRACE_FIELDS
      .map((field) => [field, withheldDiagnostic[field]])));
    if (!withheldPipelineTraceIsConsistent(observation, trace)) fail(`${label} returned an inconsistent pipeline diagnostic`);
    pipelineDiagnostic = observation;
  }
  if (terminalDiagnostic !== null && withheldDiagnostic !== null) {
    fail(`${label} returned incompatible terminal diagnostics`);
  }
  if (response.status !== 200) {
    const code = isLatticeApiError(envelope) ? envelope.error : "invalid_response";
    if (terminalDiagnostic !== null) {
      fail(`${label} returned a terminal analysis diagnostic on a non-success response`);
    }
    if (withheldDiagnostic !== null) {
      fail(`${label} returned a withheld diagnostic on a non-success response`);
    }
    if (diagnostic === null) {
      fail(`${label} returned HTTP ${response.status} (${code}) without a qualification diagnostic`);
    }
    fail(`${label} returned HTTP ${response.status} (${code}); `
      + `failure_class=${diagnostic.failureClass}; `
      + `upstream_status=${diagnostic.upstreamStatus}; `
      + `stage=${diagnostic.stage}; `
      + `call_ordinal=${diagnostic.callOrdinal}; `
      + `subtype=${diagnostic.subtype}; `
      + `finish_reason=${diagnostic.finishReason}; `
      + `request_size=${diagnostic.requestSize}; `
      + `response_size=${diagnostic.responseSize}; `
      + `content_size=${diagnostic.contentSize}; `
      + `completion_tokens=${diagnostic.completionTokens}; `
      + `stage_attempt=${diagnostic.stageAttempt}; `
      + `analysis_origin=${diagnostic.analysisOrigin}; `
      + `analysis_attempt=${diagnostic.analysisAttempt}; `
      + (expectsOutputLimitShape
        ? `output_limit_syntax=${outputLimitValues.syntax}; `
          + `output_limit_root_shape=${outputLimitValues.rootShape}; `
          + `output_limit_leading_whitespace=${outputLimitValues.leadingWhitespace}; `
          + `output_limit_trailing_whitespace=${outputLimitValues.trailingWhitespace}; `
        : "")
      + `prior_validation=${diagnostic.priorValidationCategory}`
      + (priorVerificationRejection === null ? ""
        : `; prior_rejection_boundary=${priorVerificationRejection.boundary}`
          + `; prior_rejection_category=${priorVerificationRejection.category}`
          + `; prior_rejection_rule=${priorVerificationRejection.rule}`)
      + (expectsShapeObservation
        ? Object.entries(shapeValues).map(([field, value]) => `; envelope_${field}=${value}`).join("")
        : "")
      + (expectsStrictShapeObservation
        ? Object.entries(strictShapeValues).map(([field, value]) => `; strict_message_${field}=${value}`).join("")
        : "")
      + (expectsHttpObservation
        ? Object.entries(httpValues).map(([field, value]) => `; http_${field}=${value}`).join("")
        : ""));
  }
  if (diagnostic !== null) {
    fail(`${label} returned a qualification diagnostic on success`);
  }
  if (!exactRecord(envelope, ["result", "schema_version"])
    || envelope.schema_version !== LATTICE_API_SCHEMA_VERSION
    || !isLatticeApiResult(envelope.result)) {
    fail(`${label} returned an invalid strict result envelope`);
  }
  if (envelope.result.status === "unable-to-attempt") {
    const unableClass = unableCanaryClass(envelope.result);
    if (withheldDiagnostic !== null && unableClass !== "post-candidate-withheld") {
      fail(`${label} returned a withheld diagnostic on an incompatible unable result`);
    }
    if (unableClass === "pre-candidate-analysis-contract") {
      if (terminalDiagnostic === null) {
        fail(`${label} returned a pre-candidate analysis failure without a terminal analysis diagnostic`);
      }
      fail(`${label} did not reach a non-error terminal transformation result (`
        + `class=${unableClass}; `
        + `terminal_cause=${terminalDiagnostic.cause}; `
        + `validation=${terminalDiagnostic.validationCategory}; `
        + `prior_validation=${terminalDiagnostic.priorValidationCategory}; `
        + `analysis_origin=${terminalDiagnostic.origin}; `
        + `analysis_attempt=${terminalDiagnostic.attempt}; `
        + `atom_limit=${terminalDiagnostic.atomLimit}; `
        + `call_ordinal=${terminalDiagnostic.callOrdinal}; `
        + `batch_count=${envelope.result.batchCount}; `
        + `verification_passes=${envelope.result.verificationPasses}; `
        + `finding_count=${envelope.result.findings.length})`);
    }
    if (terminalDiagnostic !== null) {
      fail(`${label} returned a terminal analysis diagnostic on an incompatible unable result`);
    }
    if (unableClass === "post-candidate-withheld") {
      if (withheldDiagnostic === null) fail(`${label} returned a withheld result without a withheld diagnostic`);
      if (pipelineDiagnostic === null) fail(`${label} returned a withheld result without a pipeline diagnostic`);
      fail(`${label} did not reach a non-error terminal transformation result (`
        + `class=${unableClass}; revision=${withheldDiagnostic.revision}; `
        + `deterministic=${withheldDiagnostic.deterministic}; verification=${withheldDiagnostic.verification}; `
        + `first_deterministic_rule=${withheldDiagnostic.firstDeterministicRule}; `
        + `certification=${withheldDiagnostic.certification}; terminal_failure=${withheldDiagnostic.failureCause}; `
        + `stage=${withheldDiagnostic.stage}; attempt=${withheldDiagnostic.attempt}; `
        + `validation=${withheldDiagnostic.validationCategory}; prior_validation=${withheldDiagnostic.priorValidationCategory}; `
        + `rejection_boundary=${withheldDiagnostic.rejectionBoundary}; rejection_category=${withheldDiagnostic.rejectionCategory}; `
        + `rejection_rule=${withheldDiagnostic.rejectionRule}; `
        + `prior_rejection_boundary=${withheldDiagnostic.priorRejectionBoundary}; prior_rejection_category=${withheldDiagnostic.priorRejectionCategory}; `
        + `prior_rejection_rule=${withheldDiagnostic.priorRejectionRule}; `
        + `calls_used=${withheldDiagnostic.callsUsed}; batch_count=${envelope.result.batchCount}; `
        + `verification_passes=${envelope.result.verificationPasses}; finding_count=${envelope.result.findings.length}; `
        + `retry_path=${pipelineDiagnostic.retryPath}; candidate_lineage=${pipelineDiagnostic.candidateLineage}; `
        + `initial_deterministic=${pipelineDiagnostic.initialDeterministic}; `
        + `successful_correction_stage=${pipelineDiagnostic.successfulCorrectionStage}; `
        + `initial_retention_downgrade=${pipelineDiagnostic.initialRetentionDowngrade}; `
        + `initial_retained_plan=${pipelineDiagnostic.initialRetainedPlan}; `
        + `structural_retry_reason=${pipelineDiagnostic.structuralRetryReason}; `
        + `committed_retain_override=${pipelineDiagnostic.committedRetainOverride}; `
        + `final_d14_comparison=${pipelineDiagnostic.finalD14Comparison})`);
    }
    fail(`${label} did not reach a non-error terminal transformation result (`
      + `class=${unableClass}; `
      + `batch_count=${envelope.result.batchCount}; `
      + `verification_passes=${envelope.result.verificationPasses}; `
      + `finding_count=${envelope.result.findings.length})`);
  }
  if (terminalDiagnostic !== null) {
    fail(`${label} returned a terminal analysis diagnostic on success`);
  }
  if (withheldDiagnostic !== null) fail(`${label} returned a withheld diagnostic on success`);
  if (!CERTIFICATION_CANARY_STATUS_SET.has(envelope.result.status)) {
    fail(`${label} did not prove an accepted certified result`);
  }
  const resultTextWithoutTerminalLineFeed = envelope.result.text.slice(0, -1);
  if (!envelope.result.text.endsWith("\n")
    || /[\r\n\u2028\u2029]$/u.test(resultTextWithoutTerminalLineFeed)) {
    fail(`${label} did not preserve its required terminal document boundary`);
  }
  if (deterministicDocumentReview(
    LATTICE_PRODUCTION_CANARY_TEXT,
    envelope.result.text,
  ).length !== 0) {
    fail(`${label} did not preserve its required document invariants`);
  }
  if (envelope.result.wordCount !== countLatticeWords(LATTICE_PRODUCTION_CANARY_TEXT)) {
    fail(`${label} did not preserve its exact source word count`);
  }
  if (envelope.result.batchCount !== envelope.result.passageCount) {
    fail(`${label} did not account for every supported canary passage batch`);
  }
  if (envelope.result.verificationPasses < 1
    || envelope.result.verificationPasses > 2) {
    fail(`${label} did not complete a supported verification pass count`);
  }
  if (envelope.result.findings.length !== 0) {
    fail(`${label} returned unresolved certification findings`);
  }
  if (envelope.result.status === "translated") {
    if (!materiallyDifferent(LATTICE_PRODUCTION_CANARY_TEXT, envelope.result.text)
      || envelope.result.revisedPassageCount < 1
      || envelope.result.revisedPassageCount + envelope.result.retainedPassageCount
        !== envelope.result.passageCount) {
      fail(`${label} did not prove a materially revised accounted result`);
    }
  } else if (envelope.result.text !== LATTICE_PRODUCTION_CANARY_TEXT
    || envelope.result.revisedPassageCount !== 0
    || envelope.result.retainedPassageCount !== envelope.result.passageCount) {
    fail(`${label} did not prove an unchanged conformant accounted result`);
  }
  const canary = Object.freeze({
    request_count: 1,
    automatic_retry: false,
    elapsed_ms: elapsedMilliseconds(startedAt, monotonicNow, label),
    response_bytes: bytes.byteLength,
    input_id: requestedMode === "auto" ? "synthetic-notebook-auto-certification-v2" : "synthetic-notebook-certification-v2",
    input_requires_document_certification: true,
    input_content_recorded: false,
    result_content_recorded: false,
    http_status: response.status,
    schema_version: envelope.schema_version,
    result_version: envelope.result.version,
    terminal_status: envelope.result.status,
    primary_layer: envelope.result.primaryLayer,
    layers_used: Object.freeze([...envelope.result.layersUsed]),
    word_count: envelope.result.wordCount,
    passage_count: envelope.result.passageCount,
    revised_passage_count: envelope.result.revisedPassageCount,
    retained_passage_count: envelope.result.retainedPassageCount,
    batch_count: envelope.result.batchCount,
    verification_passes: envelope.result.verificationPasses,
    finding_count: envelope.result.findings.length,
    question_count: envelope.result.questions.length,
    strict_result_valid: true,
    browser_quota_cookie_sent: true,
    browser_quota_cookie_value_recorded: false,
    set_cookie_header_present: false,
    browser_quota_cookie_rotated: false,
  });
  if ((requireAdmissionEvidence && !observationMatches(admissionObservation, ADMISSION_CANARY))
    || (!requireAdmissionEvidence && admissionObservation !== null)) {
    fail("the successful canary lacks complete request-scoped admission evidence");
  }
  const releaseAdmission = response.headers.get("X-Lattice-Release-Admission");
  if (releaseAdmission !== null && (requireAdmissionEvidence || releaseAdmission !== "targeted-smoke")) {
    fail("The synthetic canary returned an unexpected release admission.");
  }
  return Object.freeze({ canary, usageObservation, admissionObservation, targetedSmoke: releaseAdmission !== null });
}

export function serializeLatticeProductionEvidence(evidence) {
  const serialized = `${JSON.stringify(evidence, null, 2)}\n`;
  const payloadSha256 = createHash("sha256").update(serialized).digest("hex");
  return Object.freeze({
    payload: Object.freeze({ ...evidence }),
    payloadSha256,
    serialized,
  });
}

export async function writeLatticeProductionEvidenceReceipt(evidencePath, evidence) {
  if (typeof evidencePath !== "string" || !isAbsolute(evidencePath)) {
    fail("the evidence receipt path must be absolute");
  }
  const serialized = serializeLatticeProductionEvidence(evidence);
  const resolvedEvidencePath = resolve(evidencePath);
  await mkdir(dirname(resolvedEvidencePath), { recursive: true });
  await writeFile(resolvedEvidencePath, serialized.serialized, { encoding: "utf8", mode: 0o600 });
  await writeFile(
    `${resolvedEvidencePath}.sha256`,
    `${serialized.payloadSha256}  ${basename(resolvedEvidencePath)}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
  return serialized;
}

export async function verifyTextToLatticeApiProduction({
  origin = LATTICE_API_ORIGIN,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  monotonicNow = () => performance.now(),
  wait = waitMilliseconds,
  onPreflightEvidence,
  onUsageEvidence,
  requireAdmissionEvidence = true,
  retryMaintenanceSmoke = false,
  maintenanceVisitorCookie = null,
  onMaintenanceAdmission,
  canaryRequestedMode = LATTICE_PRODUCTION_CANARY_REQUEST.requested_mode,
  context,
} = {}) {
  if (!["operative", "auto"].includes(canaryRequestedMode)
    || (canaryRequestedMode === "auto" && requireAdmissionEvidence !== true)) {
    throw new TypeError("The live API verifier received an invalid qualification canary mode.");
  }
  if (typeof retryMaintenanceSmoke !== "boolean" || (retryMaintenanceSmoke && requireAdmissionEvidence)) {
    throw new TypeError("One smoke retry is available only for an ordinary maintenance deployment.");
  }
  if ((maintenanceVisitorCookie !== null && (!retryMaintenanceSmoke || !releaseVisitorId(maintenanceVisitorCookie)))
    || (onMaintenanceAdmission !== undefined && (!retryMaintenanceSmoke || typeof onMaintenanceAdmission !== "function"))) {
    throw new TypeError("The protected release requires its own signed visitor and ordinary maintenance verification.");
  }
  if (typeof requireAdmissionEvidence !== "boolean" || typeof fetchImpl !== "function" || typeof now !== "function"
    || typeof monotonicNow !== "function" || typeof wait !== "function"
    || (onPreflightEvidence !== undefined && typeof onPreflightEvidence !== "function")
    || (onUsageEvidence !== undefined && typeof onUsageEvidence !== "function")) {
    throw new TypeError("The live API verifier received an invalid dependency.");
  }
  const exactOrigin = assertOrigin(origin);
  const deployment = safeContext(context);
  const verifiedAt = now();
  if (!(verifiedAt instanceof Date) || Number.isNaN(verifiedAt.valueOf())) {
    fail("the verification timestamp is invalid");
  }

  const documentPolicies = await verifyDocumentPolicies(exactOrigin, fetchImpl, monotonicNow);
  const deploymentReadiness = await verifyActiveApiReadiness(exactOrigin, fetchImpl, wait);
  const visitorSession = await verifyVisitorSessionSetup(exactOrigin, fetchImpl, monotonicNow, now, maintenanceVisitorCookie, null, requireAdmissionEvidence);
  const negativeProbes = await verifyNegativeProbes(
    exactOrigin,
    fetchImpl,
    monotonicNow,
    visitorSession.requestHeader,
    requireAdmissionEvidence,
  );
  const runUrl = `${deployment.serverUrl}/${deployment.repository}/actions/runs/${deployment.runId}`;
  const commonEvidence = Object.freeze({
    schemaVersion: 3,
    verified_at: verifiedAt.toISOString(),
    deployment: Object.freeze({
      repository: deployment.repository,
      run_url: runUrl,
      run_attempt: Number(deployment.runAttempt),
      job: deployment.job,
      commit: deployment.commit,
    }),
    boundary: Object.freeze({
      origin: exactOrigin,
      path: LATTICE_API_PATH,
      method: "POST",
      request_schema_version: LATTICE_API_SCHEMA_VERSION,
      response_result_version: LATTICE_RESULT_VERSION,
      application_content_recorded: false,
    }),
    declared_provider_contract: Object.freeze({
      endpoint: HUGGING_FACE_CHAT_COMPLETIONS_URL,
      verification_endpoint: HUGGING_FACE_VERIFICATION_CHAT_COMPLETIONS_URL,
      verification_request_model: LATTICE_VERIFICATION_REQUEST_MODEL,
      verification_response_format: "json_schema",
      verification_schema_strict: true,
      certification_endpoint: HUGGING_FACE_CHAT_COMPLETIONS_URL,
      certification_request_model: LATTICE_REMOTE_MODELS.verifier,
      certification_response_format: "json_schema",
      certification_schema_strict: true,
      generator_model: LATTICE_REMOTE_MODELS.generator,
      verifier_model: LATTICE_REMOTE_MODELS.verifier,
      automatic_retry: false,
      alternate_provider_or_model_fallback: false,
    }),
    declared_hard_limits: Object.freeze({
      api_request_timeout_ms: LATTICE_API_REQUEST_TIMEOUT_MS,
      api_request_bytes: LATTICE_API_REQUEST_BYTE_LIMIT,
      api_response_bytes: LATTICE_API_RESPONSE_BYTE_LIMIT,
      provider_stage_call_timeout_ms: LATTICE_PROVIDER_STAGE_CALL_TIMEOUTS_MS,
      maximum_provider_call_timeout_ms: LATTICE_PROVIDER_MAX_CALL_TIMEOUT_MS,
      provider_request_bytes: LATTICE_PROVIDER_REQUEST_BYTE_LIMIT,
      provider_response_bytes: LATTICE_PROVIDER_RESPONSE_BYTE_LIMIT,
      provider_calls_per_request: LATTICE_LONG_JOB_POLICY.providerCallLimit,
      default_provider_calls_per_request: LATTICE_PROVIDER_CALL_LIMIT,
      long_job_minimum_words: LATTICE_LONG_JOB_POLICY.minimumWords,
      long_job_minimum_batches: LATTICE_LONG_JOB_POLICY.minimumBatches,
      provider_stage_max_output_tokens: LATTICE_PROVIDER_OUTPUT_TOKEN_LIMITS,
      maximum_requested_output_tokens_per_provider_call:
        LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_CALL,
      maximum_requested_output_tokens_per_admitted_request:
        LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST,
      accepted_transformations_per_utc_day: LATTICE_TRANSFORMATIONS_PER_UTC_DAY,
      accepted_transformations_per_cooperating_ordinary_persistent_browser_cookie_jar_utc_day:
        LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY,
      maximum_provider_calls_from_accepted_transformations_per_utc_day:
        LATTICE_TRANSFORMATIONS_PER_UTC_DAY * LATTICE_LONG_JOB_POLICY.providerCallLimit,
      maximum_requested_output_tokens_from_accepted_transformations_per_utc_day:
        LATTICE_TRANSFORMATIONS_PER_UTC_DAY
          * LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST,
      maximum_requested_output_tokens_from_one_cooperating_ordinary_persistent_browser_cookie_jar_per_utc_day:
        LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY
          * LATTICE_PROVIDER_MAX_OUTPUT_TOKENS_PER_ADMITTED_REQUEST,
    }),
    document_policy: Object.freeze({
      exact_connect_src: Object.freeze(["'self'"]),
      paths: documentPolicies,
    }),
    deployment_readiness: deploymentReadiness,
    negative_probes: Object.freeze({
      count: negativeProbes.outcomes.length,
      all_rejected: true,
      raw_request_or_response_content_recorded: false,
      outcomes: negativeProbes.outcomes,
    }),
    visitor_session_setup: visitorSession.evidence,
  });
  const preflightEvidence = Object.freeze({
    format: LATTICE_PRODUCTION_PREFLIGHT_EVIDENCE_SCHEMA,
    ...commonEvidence,
    qualification: Object.freeze({
      status: "preflight-only",
      gate_closing: false,
      transformation_canary_performed: false,
      provider_success_observed: false,
    }),
  });
  const visitorCookieValue = visitorSession.requestHeader.slice(
    visitorSession.requestHeader.indexOf("=") + 1,
  );
  const serializedPreflightEvidence = JSON.stringify(preflightEvidence);
  if (serializedPreflightEvidence.includes(LATTICE_PRODUCTION_CANARY_TEXT)
    || serializedPreflightEvidence.includes(SYNTHETIC_NEGATIVE_MARKER)
    || serializedPreflightEvidence.includes("synthetic-credential")
    || serializedPreflightEvidence.includes(visitorSession.requestHeader)
    || serializedPreflightEvidence.includes(visitorCookieValue)) {
    fail("the preflight evidence receipt contains probe or visitor-session content");
  }
  if (onPreflightEvidence !== undefined) {
    await onPreflightEvidence(preflightEvidence);
  }

  const runSmoke = () => verifyTransformationCanary(
    exactOrigin,
    fetchImpl,
    monotonicNow,
    visitorSession.requestHeader,
    requireAdmissionEvidence,
    canaryRequestedMode,
  );
  let smoke;
  try {
    smoke = await runSmoke();
  } catch (firstFailure) {
    if (!retryMaintenanceSmoke) throw firstFailure;
    console.warn("The first maintenance smoke failed. Retrying once on the same version and visitor session.");
    smoke = await runSmoke();
  }
  const { canary: transformationCanary, usageObservation, admissionObservation } = smoke;
  if (smoke.targetedSmoke) console.info("The verified short canary used the protected release allowance after the public daily quota filled.");
  if (onMaintenanceAdmission) await onMaintenanceAdmission({
    format: "TEXT_TO_LATTICE_RELEASE_SMOKE_ADMISSION_V1",
    commit: deployment.commit, runId: deployment.runId, runAttempt: deployment.runAttempt,
    admission: smoke.targetedSmoke ? "targeted-release" : "ordinary",
  });
  const visitorSessionPostflight = await verifyVisitorSessionPostflight(
    exactOrigin, fetchImpl, monotonicNow, now, visitorSession, requireAdmissionEvidence,
  );
  const completedAt = now();
  if (!(completedAt instanceof Date) || !Number.isFinite(completedAt.valueOf())
    || completedAt.valueOf() < verifiedAt.valueOf()) fail("the admission completion time is invalid");
  const requestAdmission = Object.freeze(verifyLatticeProductionAdmissionEvidence({
    status: requireAdmissionEvidence ? "complete" : "not-observed",
    diagnostic_revision: LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE,
    scope: "request-scoped-host-observation",
    completed_at: completedAt.toISOString(),
    ...(requireAdmissionEvidence ? { setup: visitorSession.admissionObservation,
    negative_probes: negativeProbes.admissionObservations,
    canary: admissionObservation,
    preservation: visitorSessionPostflight.admissionObservations.preservation,
    tampered_cookie: visitorSessionPostflight.admissionObservations.tampered_cookie } : {}),
  }, { requireComplete: requireAdmissionEvidence }));
  const evidence = Object.freeze({
    format: LATTICE_PRODUCTION_EVIDENCE_SCHEMA,
    ...commonEvidence,
    transformation_canary: transformationCanary,
    visitor_session_postflight: visitorSessionPostflight.evidence,
    request_admission: requestAdmission,
  });

  if (JSON.stringify(evidence).includes(LATTICE_PRODUCTION_CANARY_TEXT)
    || JSON.stringify(evidence).includes(SYNTHETIC_NEGATIVE_MARKER)
    || JSON.stringify(evidence).includes("synthetic-credential")
    || JSON.stringify(evidence).includes(visitorSession.requestHeader)
    || JSON.stringify(evidence).includes(visitorCookieValue)) {
    fail("the evidence receipt contains probe content");
  }
  if (onUsageEvidence !== undefined) {
    await onUsageEvidence(createLatticeQualificationUsageEvidence(
      new TextEncoder().encode(serializeLatticeProductionEvidence(evidence).serialized),
      usageObservation,
    ));
  }
  return evidence;
}

// A candidate at zero percent receives this request via an explicit version
// override. Only the generated fixture and its aggregate result exercise this route.
export async function verifyLongProseCandidate(versionId, fetchImpl = fetch) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(versionId)) fail("invalid candidate version");
  const source = makeLongProseFixture((choices) => choices[randomInt(choices.length)]);
  const origin = LATTICE_API_ORIGIN;
  const url = origin + LATTICE_API_PATH;
  let cookie;
  let lastPhase = "setup";
  let streamStarted = false;
  let lastByteAt = null;
  const label = "synthetic long prose";
  const clock = () => performance.now();
  const started = clock();
  // A Node runner supplies the origin and cookie that the browser attaches.
  // Use the visitor's streaming protocol, including strict terminal/EOF checks.
  const routedFetch = async (target, init) => {
    if (String(target) !== url) fail("unexpected candidate request target");
    const headers = new Headers(init.headers);
    headers.set("Origin", origin);
    headers.set("Cloudflare-Workers-Version-Overrides", `hahdev-text-to-lattice-api="${versionId}"`);
    if (init.body) {
      if (!cookie) fail("missing candidate visitor session");
      headers.set("Cookie", cookie);
    }
    const response = await fetchImpl(target, { ...init, headers });
    if (!init.body && response.status === 204) {
      cookie = assertApiHeaders(response, label, { contentType: null, quotaCookie: "required" }).requestHeader;
    } else if (init.body && response.status === 200) {
      assertApiHeaders(response, label, { contentType: `${LATTICE_SERVICE_EVENTS_MIME}; charset=utf-8` });
      const body = response.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          if (chunk.byteLength) {
            if (lastByteAt === null) streamStarted = chunk[0] === 0x20;
            if (!streamStarted) throw new Error("missing candidate stream opening");
            lastByteAt = clock();
          }
          controller.enqueue(chunk);
        },
      }));
      return new Response(body, { status: response.status, headers: response.headers });
    }
    return response;
  };
  let result;
  try {
    result = await requestRemoteLattice(source, {
      baseOrigin: origin, fetchImpl: routedFetch,
      onServicePhase(phase) { lastPhase = phase; },
    });
  } catch (error) {
    const code = error instanceof LatticeRemoteError ? error.code : "request_failed";
    const transport = negativeTransportCode(ownDiagnosticValue(error, "cause"));
    const idleMs = lastByteAt === null ? null : elapsedMilliseconds(lastByteAt, clock, label);
    fail(`long prose stopped at ${lastPhase} (${code}) after ${elapsedMilliseconds(started, clock, label)} ms; candidate stream=${streamStarted}, idle ms=${idleMs}, transport=${transport}`);
  }
  const r = result;
  const elapsedMs = elapsedMilliseconds(started, clock, label);
  // Each group needs analysis and independent review. Every changed passage
  // also needed a draft, and the multiline result needs a document certificate.
  const minimumProviderCalls = 2 * r.batchCount + Math.ceil(r.revisedPassageCount / BATCH_PASSAGE_LIMIT) + 1;
  if (!CERTIFICATION_CANARY_STATUS_SET.has(r.status) || r.findings.length || r.wordCount !== 688
    || r.batchCount < LATTICE_LONG_JOB_POLICY.minimumBatches || minimumProviderCalls > LATTICE_LONG_JOB_POLICY.providerCallLimit
    || r.passageCount >= 48 || r.batchCount > r.passageCount || r.verificationPasses < 1
    || r.retainedPassageCount + r.revisedPassageCount !== r.passageCount
    || (r.status === "translated" ? r.revisedPassageCount < 1 || !materiallyDifferent(source, r.text)
      : r.revisedPassageCount !== 0 || source !== r.text)
    || deterministicDocumentReview(source, r.text).length || elapsedMs >= LATTICE_LONG_CLIENT_TIMEOUT_MS) {
    const finding = r.findings.find(({ id }) => UNABLE_CANARY_CLASSES.has(id))?.id ?? "none";
    fail(`long prose ended with ${r.status} at ${lastPhase} (${finding}), ${r.batchCount} groups and ${r.verificationPasses} review passes after ${elapsedMs} ms`);
  }
  return { candidateVersion: versionId, inputWords: r.wordCount, batches: r.batchCount, elapsedMs, status: r.status };
}

function releaseVisitorId(header) {
  if (typeof header !== "string" || !header.startsWith(LATTICE_API_VISITOR_COOKIE_NAME + "=")) return null;
  const value = header.slice(LATTICE_API_VISITOR_COOKIE_NAME.length + 1);
  return /^v1\.([A-Za-z0-9_-]{24})\.[A-Za-z0-9_-]{43}$/u.exec(value)?.[1] ?? null;
}

export function releaseSmokeGrant(header, revision, now) {
  const id = releaseVisitorId(header);
  if (!id || typeof revision !== "string" || !/^[a-f0-9]{40}$/u.test(revision) || !Number.isSafeInteger(now)
    || !/^[1-9]\d{12}$/u.test(String(now))) throw new Error("Invalid protected release visitor or revision.");
  return [revision, now, createHash("sha256").update(id).digest("hex")].join(".");
}

function protectedReleaseDirectory() {
  const directory = process.env.RUNNER_TEMP;
  if (process.env.GITHUB_REPOSITORY !== "howardhayden/folio" || process.env.GITHUB_JOB !== "deploy_text_to_lattice_services"
    || process.env.GITHUB_REF !== "refs/heads/main" || process.env.GITHUB_EVENT_NAME !== "push" || !directory || !isAbsolute(directory)) {
    throw new Error("Release session preparation requires the protected main deployment.");
  }
  return directory;
}

async function prepareReleaseVisitor(fetchImpl) {
  const directory = protectedReleaseDirectory();
  const session = await verifyVisitorSessionSetup(LATTICE_API_ORIGIN, fetchImpl, () => performance.now(), () => new Date(), null, null, false);
  const grant = releaseSmokeGrant(session.requestHeader, process.env.GITHUB_SHA, Date.now());
  await writeFile(resolve(directory, "lattice-release-visitor"), session.requestHeader, { mode: 0o600, flag: "wx" });
  await writeFile(resolve(directory, "lattice-release-grant.json"), JSON.stringify(grant) + "\n", { mode: 0o600, flag: "wx" });
  console.info("Prepared the protected release visitor on the preceding active Worker.");
}

// Node's default five-minute header and body-idle limits can interrupt a valid
// model phase. Keep both within the same explicit budget as the browser.
export async function withCanaryTransport(operation, Agent = createRequire(
  new URL("../workers/package.json", import.meta.url),
)("undici").Agent) {
  const dispatcher = new Agent({ headersTimeout: LATTICE_LONG_CLIENT_TIMEOUT_MS, bodyTimeout: LATTICE_LONG_CLIENT_TIMEOUT_MS });
  try {
    return await operation((url, init) => fetch(url, { ...init, dispatcher }));
  } finally {
    await dispatcher.destroy();
  }
}

async function main(fetchImpl) {
  const evidencePath = process.env.LATTICE_API_EVIDENCE_PATH;
  if (typeof evidencePath !== "string" || !isAbsolute(evidencePath)) {
    fail("LATTICE_API_EVIDENCE_PATH must be an absolute path");
  }
  const resolvedEvidencePath = resolve(evidencePath);
  const preflightEvidencePath = resolve(dirname(resolvedEvidencePath), "preflight-boundary.json");
  const usageEvidencePath = resolve(dirname(resolvedEvidencePath), LATTICE_QUALIFICATION_USAGE_EVIDENCE_BASENAME);
  if ([preflightEvidencePath, usageEvidencePath].includes(resolvedEvidencePath)) {
    fail("LATTICE_API_EVIDENCE_PATH must not use a reserved sidecar receipt path");
  }
  let usageEvidence;
  const evidence = await verifyTextToLatticeApiProduction({
    fetchImpl,
    origin: process.env.LATTICE_API_BASE_URL,
    canaryRequestedMode: process.env.LATTICE_CANARY_REQUEST_MODE,
    retryMaintenanceSmoke: process.env.LATTICE_RETRY_MAINTENANCE_SMOKE === "true",
    maintenanceVisitorCookie: process.env.LATTICE_RETRY_MAINTENANCE_SMOKE === "true"
      ? await readFile(resolve(protectedReleaseDirectory(), "lattice-release-visitor"), "utf8") : null,
    onMaintenanceAdmission: process.env.LATTICE_RETRY_MAINTENANCE_SMOKE === "true" ? async receipt => {
      await writeLatticeProductionEvidenceReceipt(resolve(dirname(resolvedEvidencePath), "release-smoke-admission.json"), receipt);
    } : undefined,
    requireAdmissionEvidence: parseLatticeRequireAdmissionEvidence(process.env.LATTICE_REQUIRE_ADMISSION_EVIDENCE),
    onUsageEvidence(value) { usageEvidence = value; },
    onPreflightEvidence: async (preflightEvidence) => {
      const serialized = await writeLatticeProductionEvidenceReceipt(
        preflightEvidencePath,
        preflightEvidence,
      );
      process.stdout.write(
        `Text to Lattice sanitized non-qualifying preflight retained; evidence SHA-256 ${serialized.payloadSha256}.\n`,
      );
    },
    context: {
      commit: process.env.GITHUB_SHA,
      runId: process.env.GITHUB_RUN_ID,
      runAttempt: process.env.GITHUB_RUN_ATTEMPT,
      job: process.env.GITHUB_JOB,
      repository: process.env.GITHUB_REPOSITORY,
      serverUrl: process.env.GITHUB_SERVER_URL,
    },
  });
  const serialized = await writeLatticeProductionEvidenceReceipt(resolvedEvidencePath, evidence);
  const serializedUsage = await writeLatticeProductionEvidenceReceipt(usageEvidencePath, usageEvidence);
  process.stdout.write(`Text to Lattice live API verified; sanitized evidence SHA-256 ${serialized.payloadSha256}.\n`);
  process.stdout.write(`Text to Lattice sanitized usage sidecar retained; evidence SHA-256 ${serializedUsage.payloadSha256}.\n`);
}

const isCommand = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isCommand) {
  await withCanaryTransport(async (fetchImpl) => {
    if (process.argv[2] === "--prepare-release-smoke" && process.argv.length === 3) return prepareReleaseVisitor(fetchImpl);
    if (process.argv[2] !== "--long-prose-candidate") return main(fetchImpl);
    if (process.argv.length !== 4) fail("pass the staged candidate version");
    console.log(JSON.stringify(await verifyLongProseCandidate(process.argv[3], fetchImpl)));
  });
}
