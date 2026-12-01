import {
  createLatticeAdmissionObservation, observeLatticeAdmissionTrustedStep,
  observeLatticeAdmissionValidation, beginLatticeAdmissionClaim, endLatticeAdmissionClaim,
  observeLatticeAdmissionPipeline, sealLatticeAdmissionObservation,
} from "./admissionObservation.js";
import {
  LATTICE_INPUT_SAFETY_LIMIT,
  LATTICE_INPUT_UTF8_LIMIT,
  LATTICE_WORD_LIMIT,
  countLatticeWords,
  latticeUtf8Length,
} from "../../app/resume/lattice/inputPolicy.js";
import {
  LATTICE_SERVICE_EVENTS_MIME,
  LATTICE_SERVICE_KEEPALIVE_MS,
  LATTICE_SERVICE_PHASE_LIMIT,
  LATTICE_SERVICE_ERROR_RESERVE_BYTES,
  isLatticeServicePhase,
} from "../../app/resume/lattice/serviceTelemetry.js";
import {
  LATTICE_API_PATH,
  LATTICE_API_REQUEST_TIMEOUT_MS,
  LATTICE_LONG_API_REQUEST_TIMEOUT_MS,
  LATTICE_LONG_JOB_POLICY,
  LATTICE_EDGE_EXTERNAL_CALL_LIMIT,
  LATTICE_LONG_WAIT_PREFERENCE,
  LATTICE_API_SCHEMA_VERSION,
  LATTICE_STANDARD_PROCESSING_NOTICE,
  LATTICE_PROCESSING_NOTICE,
  LATTICE_PROCESSING_NOTICE_HEADER,
  LATTICE_REVIEW_PASSES_HEADER,
  LATTICE_REVIEW_PASSES_VALUE,
  LATTICE_LEGACY_LONG_JOB_CALL_LIMIT,
  LATTICE_VISITOR_SESSION_ACCEPT,
  isLatticeApiRequest,
  isLatticeApiResult,
  latticeProviderCallLimitForPlan,
} from "../../app/resume/lattice/remoteProtocol.js";
import {
  LatticePlanCapacityError,
  balanceLongLatticePlan,
  getLatticeVerificationPriorRejection,
  getLatticeWithheldPipelineObservation,
  preflightLatticeInput,
  executeLatticePlan,
  runTextToLattice,
} from "../../app/resume/latticeDemo.js";
import {
  LATTICE_PROVIDER_ANALYSIS_ATTEMPTS,
  LATTICE_PROVIDER_ANALYSIS_ORIGINS,
  LATTICE_PROVIDER_CALL_LIMIT,
  LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS,
  LATTICE_PROVIDER_FAILURE_CLASSES,
  LATTICE_PROVIDER_FINISH_REASONS,
  LATTICE_PROVIDER_MALFORMED_SUBTYPES,
  LATTICE_PROVIDER_SIZE_BUCKETS,
  LATTICE_PROVIDER_STAGES,
  LatticeProviderError,
  createHuggingFaceLatticeAdapter,
  isClosedProviderHttpHeaders,
  isClosedProviderEnvelopeShape,
  getLatticeProviderStrictMessageShape,
  getLatticeProviderOutputLimitShape,
  getLatticeQualificationUsage,
  providerEnvelopeSubtypeIsConsistent,
} from "./huggingFaceAdapter.js";
import {
  LATTICE_ANALYSIS_VALIDATION_CATEGORIES,
} from "../../app/resume/lattice/promptContract.js";
import { isClosedWithheldTrace, withheldPipelineTraceIsConsistent } from "../../app/resume/lattice/qualificationDiagnostics.js";
import {
  claimGlobalLatticeTransformation,
  usedLatticeReleaseSmoke,
} from "./capacityClient.js";
import {
  LATTICE_QUALIFICATION_MODE_BINDING,
  isOperatorEndedQualification,
} from "./capacityPolicy.js";
import {
  LatticeApiVisitorCookieError,
  establishLatticeApiVisitor,
  resolveLatticeApiVisitor,
  withLatticeApiVisitorCookie,
} from "./visitorCookie.js";

export const LATTICE_API_ORIGIN = "https://hah.dev";
export { LATTICE_API_PATH, LATTICE_API_SCHEMA_VERSION };
export { LATTICE_API_REQUEST_TIMEOUT_MS };
// This deployment can make 50 external fetches per incoming Worker request.
export { LATTICE_EDGE_EXTERNAL_CALL_LIMIT };
export const LATTICE_API_REQUEST_BYTE_LIMIT = 65_536;
const RELEASE_SMOKE_SHA256 = "d6066ba65eeef647ff23bec6d85b6657d1643890d448f40d7c476ff1a225e69b";

async function isFixedReleaseSmoke(request, payload) {
  if (payload.requested_mode !== "operative" || payload.text.length !== 83
    || request.headers.get("accept") !== "application/json"
    || request.headers.get(LATTICE_PROCESSING_NOTICE_HEADER) !== LATTICE_PROCESSING_NOTICE
    || request.headers.get(LATTICE_REVIEW_PASSES_HEADER) !== LATTICE_REVIEW_PASSES_VALUE
    || request.headers.get(LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER) !== LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload.text)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") === RELEASE_SMOKE_SHA256;
}
export const LATTICE_API_RESPONSE_BYTE_LIMIT = 262_144;
export const LATTICE_API_RATE_LIMIT_KEY = "text-to-lattice:transform";
export const LATTICE_API_RATE_LIMIT_RETRY_AFTER_SECONDS = 60;
export const LATTICE_QUALIFICATION_EXPIRES_AT_BINDING = "LATTICE_QUALIFICATION_EXPIRES_AT";
export const LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER =
  "X-Lattice-Qualification-Diagnostic";
export const LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE = "v22";
export const LATTICE_QUALIFICATION_ADMISSION_RESPONSE_HEADERS = Object.freeze({
  status: "X-Lattice-Qualification-Admission-Status",
  claim: "X-Lattice-Qualification-Admission-Claim",
  order: "X-Lattice-Qualification-Admission-Order",
  provider: "X-Lattice-Qualification-Admission-Provider",
});
export const LATTICE_QUALIFICATION_DIAGNOSTIC_RESPONSE_HEADERS = Object.freeze({
  failureClass: "X-Lattice-Qualification-Failure-Class",
  upstreamStatus: "X-Lattice-Qualification-Upstream-Status",
  stage: "X-Lattice-Qualification-Stage",
  callOrdinal: "X-Lattice-Qualification-Call-Ordinal",
  subtype: "X-Lattice-Qualification-Subtype",
  finishReason: "X-Lattice-Qualification-Finish-Reason",
  requestSize: "X-Lattice-Qualification-Request-Size",
  responseSize: "X-Lattice-Qualification-Response-Size",
  contentSize: "X-Lattice-Qualification-Content-Size",
  completionTokens: "X-Lattice-Qualification-Completion-Tokens",
  stageAttempt: "X-Lattice-Qualification-Stage-Attempt",
  analysisOrigin: "X-Lattice-Qualification-Analysis-Origin",
  analysisAttempt: "X-Lattice-Qualification-Analysis-Attempt",
  priorValidationCategory: "X-Lattice-Qualification-Prior-Validation",
});
export const LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS = Object.freeze({
  boundary: "X-Lattice-Qualification-Prior-Verification-Rejection-Boundary",
  category: "X-Lattice-Qualification-Prior-Verification-Rejection-Category",
  rule: "X-Lattice-Qualification-Prior-Verification-Rejection-Rule",
});
export const LATTICE_QUALIFICATION_ENVELOPE_SHAPE_RESPONSE_HEADERS = Object.freeze({
  namedShape: "X-Lattice-Qualification-Envelope-Named-Shape",
  unknownCount: "X-Lattice-Qualification-Envelope-Unknown-Count",
  unknownShapes: "X-Lattice-Qualification-Envelope-Unknown-Shapes",
});
export const LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS = Object.freeze({
  namedShape: "X-Lattice-Qualification-Strict-Message-Named-Shape",
  unknownCount: "X-Lattice-Qualification-Strict-Message-Unknown-Count",
  unknownShapes: "X-Lattice-Qualification-Strict-Message-Unknown-Shapes",
});
export const LATTICE_QUALIFICATION_OUTPUT_LIMIT_SHAPE_RESPONSE_HEADERS = Object.freeze({
  syntax: "X-Lattice-Qualification-Output-Limit-Syntax",
  rootShape: "X-Lattice-Qualification-Output-Limit-Root-Shape",
  leadingWhitespace: "X-Lattice-Qualification-Output-Limit-Leading-Whitespace",
  trailingWhitespace: "X-Lattice-Qualification-Output-Limit-Trailing-Whitespace",
});
export const LATTICE_QUALIFICATION_USAGE_RESPONSE_HEADERS = Object.freeze({
  status: "X-Lattice-Qualification-Usage-Status",
  generator: "X-Lattice-Qualification-Generator-Usage",
  verifier: "X-Lattice-Qualification-Verifier-Usage",
});
export const LATTICE_QUALIFICATION_HTTP_DIAGNOSTIC_RESPONSE_HEADERS = Object.freeze({
  mediaType: "X-Lattice-Qualification-Http-Media-Type",
  allow: "X-Lattice-Qualification-Http-Allow",
  routerRoute: "X-Lattice-Qualification-Http-Router-Route",
  routerModel: "X-Lattice-Qualification-Http-Router-Model",
  inferenceProvider: "X-Lattice-Qualification-Http-Inference-Provider",
});
export const LATTICE_QUALIFICATION_TERMINAL_ANALYSIS_DIAGNOSTIC_RESPONSE_HEADERS = Object.freeze({
  cause: "X-Lattice-Qualification-Terminal-Analysis-Cause",
  validationCategory: "X-Lattice-Qualification-Terminal-Analysis-Validation",
  priorValidationCategory: "X-Lattice-Qualification-Terminal-Analysis-Prior-Validation",
  origin: "X-Lattice-Qualification-Terminal-Analysis-Origin",
  attempt: "X-Lattice-Qualification-Terminal-Analysis-Attempt",
  atomLimit: "X-Lattice-Qualification-Terminal-Analysis-Atom-Limit",
  callOrdinal: "X-Lattice-Qualification-Terminal-Analysis-Call-Ordinal",
});
export const LATTICE_QUALIFICATION_WITHHELD_DIAGNOSTIC_RESPONSE_HEADERS = Object.freeze({
  revision: "X-Lattice-Qualification-Withheld-Revision",
  deterministic: "X-Lattice-Qualification-Withheld-Deterministic",
  firstDeterministicRule: "X-Lattice-Qualification-Withheld-First-Deterministic-Rule",
  verification: "X-Lattice-Qualification-Withheld-Verification",
  certification: "X-Lattice-Qualification-Withheld-Certification",
  failureCause: "X-Lattice-Qualification-Withheld-Failure-Cause",
  stage: "X-Lattice-Qualification-Withheld-Stage",
  attempt: "X-Lattice-Qualification-Withheld-Attempt",
  validationCategory: "X-Lattice-Qualification-Withheld-Validation",
  priorValidationCategory: "X-Lattice-Qualification-Withheld-Prior-Validation",
  rejectionBoundary: "X-Lattice-Qualification-Withheld-Rejection-Boundary",
  rejectionCategory: "X-Lattice-Qualification-Withheld-Rejection-Category",
  rejectionRule: "X-Lattice-Qualification-Withheld-Rejection-Rule",
  priorRejectionBoundary: "X-Lattice-Qualification-Withheld-Prior-Rejection-Boundary",
  priorRejectionCategory: "X-Lattice-Qualification-Withheld-Prior-Rejection-Category",
  priorRejectionRule: "X-Lattice-Qualification-Withheld-Prior-Rejection-Rule",
  callsUsed: "X-Lattice-Qualification-Withheld-Calls-Used",
});
export const LATTICE_QUALIFICATION_PIPELINE_DIAGNOSTIC_RESPONSE_HEADERS = Object.freeze({
  retryPath: "X-Lattice-Qualification-Pipeline-Retry-Path",
  candidateLineage: "X-Lattice-Qualification-Pipeline-Candidate-Lineage",
  initialDeterministic: "X-Lattice-Qualification-Pipeline-Initial-Deterministic",
  successfulCorrectionStage: "X-Lattice-Qualification-Pipeline-Successful-Correction-Stage",
  initialRetentionDowngrade: "X-Lattice-Qualification-Pipeline-Initial-Retention-Downgrade",
  initialRetainedPlan: "X-Lattice-Qualification-Pipeline-Initial-Retained-Plan",
  structuralRetryReason: "X-Lattice-Qualification-Pipeline-Structural-Retry-Reason",
  committedRetainOverride: "X-Lattice-Qualification-Pipeline-Committed-Retain-Override",
  finalD14Comparison: "X-Lattice-Qualification-Pipeline-Final-D14-Comparison",
});

const JSON_CONTENT_TYPE = /^application\/json(?:\s*;\s*charset=utf-8)?$/iu;
const EXPLICIT_CALLER_CREDENTIAL_HEADERS = new Set([
  "apikey",
  "authorization",
  "cf-access-client-id",
  "cf-access-client-secret",
  "cf-access-jwt-assertion",
  "cookie2",
  "dpop",
  "proxy-authorization",
  "signature",
  "signature-input",
  "ssl-client-cert",
  "x-amz-security-token",
  "x-api-key",
  "x-auth-token",
  "x-client-cert",
  "x-forwarded-client-cert",
  "x-goog-api-key",
]);
const EXPLICIT_CALLER_CREDENTIAL_HEADER_PATTERN =
  /(?:^|-)(?:auth(?:entication|orization)?|cookies?|credentials?|password|private-key|secret|signature|tokens?)(?:-|$)|(?:^|-)api-?key(?:-|$)/u;
const RESPONSE_HEADERS = Object.freeze({
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
});
const CONTENT_FREE_RESPONSE_HEADERS = Object.freeze({
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
});
const HELD_RESPONSE_HEADERS = Object.freeze({
  ...RESPONSE_HEADERS,
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
});
const CANONICAL_UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const LATTICE_PROVIDER_FAILURE_CLASS_SET = new Set(LATTICE_PROVIDER_FAILURE_CLASSES);
const LATTICE_PROVIDER_STAGE_SET = new Set(LATTICE_PROVIDER_STAGES);
const LATTICE_PROVIDER_MALFORMED_SUBTYPE_SET = new Set(LATTICE_PROVIDER_MALFORMED_SUBTYPES);
const LATTICE_PROVIDER_FINISH_REASON_SET = new Set(LATTICE_PROVIDER_FINISH_REASONS);
const LATTICE_PROVIDER_SIZE_BUCKET_SET = new Set(LATTICE_PROVIDER_SIZE_BUCKETS);
const LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKET_SET = new Set(
  LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKETS,
);
const LATTICE_PROVIDER_ANALYSIS_ORIGIN_SET = new Set(LATTICE_PROVIDER_ANALYSIS_ORIGINS);
const LATTICE_PROVIDER_ANALYSIS_ATTEMPT_SET = new Set(LATTICE_PROVIDER_ANALYSIS_ATTEMPTS);
const LATTICE_PROVIDER_ACTIVE_ANALYSIS_ATTEMPT_SET = new Set(["1", "2"]);
const LATTICE_PROVIDER_STAGE_ATTEMPT_SET = new Set(["initial", "correction"]);
const LATTICE_ANALYSIS_VALIDATION_CATEGORY_SET = new Set(LATTICE_ANALYSIS_VALIDATION_CATEGORIES);
const LATTICE_TERMINAL_ANALYSIS_CAUSE_SET = new Set([
  "planning",
  "host-validation",
  "output-limit",
  "context-capacity",
]);
const LATTICE_TERMINAL_ANALYSIS_ORIGIN_SET = new Set(["none", "initial", "split"]);
const LATTICE_TERMINAL_ANALYSIS_ATTEMPT_SET = new Set(["none", "1", "2"]);
const LATTICE_TERMINAL_ANALYSIS_TRACE_FIELDS = Object.freeze([
  "cause",
  "validationCategory",
  "priorValidationCategory",
  "origin",
  "attempt",
  "atomLimit",
]);

function terminalAnalysisTraceIsConsistent(trace) {
  const atomLimitIsValid = trace.atomLimit === "none"
    || /^(?:[1-9]|1\d|2[0-4])$/u.test(trace.atomLimit);
  if (!atomLimitIsValid) return false;
  if (trace.cause === "planning") {
    return trace.validationCategory === "none"
      && trace.priorValidationCategory === "none"
      && trace.origin === "none"
      && trace.attempt === "none";
  }
  if (trace.validationCategory === "none"
    || !["initial", "split"].includes(trace.origin)
    || !["1", "2"].includes(trace.attempt)
    || trace.atomLimit === "none"
    || (trace.attempt === "1" && trace.priorValidationCategory !== "none")
    || (trace.attempt === "2" && trace.priorValidationCategory === "none")
    || (trace.cause === "host-validation" && trace.attempt !== "2")
    || (["output-limit", "context-capacity"].includes(trace.cause)
      && trace.validationCategory !== "capacity")) {
    return false;
  }
  return true;
}

class LatticeApiError extends Error {
  constructor(status, code, retryAfterSeconds = null) {
    super(code);
    this.name = "LatticeApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

class LatticeQualificationExpiredError extends Error {
  constructor() {
    super("The Lattice qualification window expired.");
    this.name = "LatticeQualificationExpiredError";
  }
}

function apiError(status, code, retryAfterSeconds) {
  return new LatticeApiError(status, code, retryAfterSeconds);
}

function abortError(message = "The Lattice request was canceled.") {
  return new DOMException(message, "AbortError");
}

function raceAbort(operation, signal) {
  if (signal.aborted) {
    // A synchronous progress callback can abort while creating the operation.
    // Observe its eventual rejection even though the deadline already won.
    void Promise.resolve(operation).catch(() => {});
    return Promise.reject(signal.reason ?? abortError());
  }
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

function cancelReader(reader, reason) {
  try {
    const cancellation = reader.cancel(reason);
    if (cancellation && typeof cancellation.catch === "function") {
      cancellation.catch(() => {});
    }
  } catch {
    // Cancellation is best-effort and must not extend the public deadline.
  }
}

function cancelRequestBody(request) {
  try {
    if (!request.body || typeof request.body.cancel !== "function") return;
    const cancellation = request.body.cancel();
    if (cancellation && typeof cancellation.catch === "function") {
      cancellation.catch(() => {});
    }
  } catch {
    // Header rejection must not wait on or expose request-body cancellation.
  }
}

function requestDeadline(
  request,
  milliseconds,
  qualificationWindow,
  scheduleTimeout,
  cancelTimeout,
) {
  const controller = new AbortController();
  const { requestStartedAt, expiresAt } = qualificationWindow;
  let endAt = Math.min(requestStartedAt + milliseconds, expiresAt ?? Infinity);
  let deadlineCause = null;
  const abortFromClient = () => controller.abort(request.signal.reason ?? abortError());
  if (request.signal.aborted) abortFromClient();
  else request.signal.addEventListener("abort", abortFromClient, { once: true });
  const expire = () => {
    deadlineCause = endAt === expiresAt ? "qualification-expiry" : "request-timeout";
    controller.abort(abortError(endAt === expiresAt
      ? "The Lattice qualification window expired." : "The Lattice request timed out."));
  };
  let timeout = scheduleTimeout(expire, endAt - requestStartedAt);
  return Object.freeze({
    signal: controller.signal,
    allowLongJob(currentTime) {
      if (controller.signal.aborted || milliseconds !== LATTICE_API_REQUEST_TIMEOUT_MS) return;
      if (currentTime >= endAt) { expire(); return; }
      const extended = Math.min(requestStartedAt + LATTICE_LONG_API_REQUEST_TIMEOUT_MS, expiresAt ?? Infinity);
      if (extended <= endAt || currentTime < requestStartedAt) return;
      cancelTimeout(timeout);
      endAt = extended;
      timeout = scheduleTimeout(expire, endAt - currentTime);
    },
    didQualificationExpire: () => deadlineCause === "qualification-expiry",
    remainingMs: currentTime => Math.max(0, endAt - currentTime),
    didTimeOut: () => deadlineCause === "request-timeout",
    abort: (reason) => controller.abort(reason ?? abortError()),
    dispose() {
      cancelTimeout(timeout);
      request.signal.removeEventListener("abort", abortFromClient);
    },
  });
}

function jsonResponse(value, status) {
  return new Response(JSON.stringify(value), {
    status,
    headers: RESPONSE_HEADERS,
  });
}

function errorBody(code, retryAfterSeconds = null) {
  const body = { error: code };
  if (Number.isSafeInteger(retryAfterSeconds) && retryAfterSeconds >= 1 && retryAfterSeconds <= 300) {
    body.retry_after_seconds = retryAfterSeconds;
  }
  return body;
}

function errorResponse(status, code, retryAfterSeconds = null) {
  return jsonResponse(errorBody(code, retryAfterSeconds), status);
}

function qualificationHeldResponse() {
  return new Response(JSON.stringify({ error: "upstream_unavailable" }), {
    status: 503,
    headers: HELD_RESPONSE_HEADERS,
  });
}

function visitorSessionResponse() {
  return new Response(null, { status: 204, headers: CONTENT_FREE_RESPONSE_HEADERS });
}

export function qualificationWindowAllowsRequests(value, now = Date.now()) {
  return captureQualificationWindow(value, now).allowsRequests;
}

function captureQualificationWindow(value, requestStartedAt) {
  if (value === undefined) {
    return Object.freeze({ allowsRequests: true, expiresAt: null, requestStartedAt });
  }
  if (typeof value !== "string" || !CANONICAL_UTC_TIMESTAMP.test(value)
    || !Number.isFinite(requestStartedAt)) {
    return Object.freeze({ allowsRequests: false, expiresAt: null, requestStartedAt });
  }
  const expiresAt = new Date(value).valueOf();
  const isCanonical = Number.isFinite(expiresAt) && new Date(expiresAt).toISOString() === value;
  return Object.freeze({
    allowsRequests: isCanonical && requestStartedAt < expiresAt,
    expiresAt: isCanonical ? expiresAt : null,
    requestStartedAt,
  });
}

function qualificationWindowAllowsOutput(qualificationWindow, responseTime) {
  return qualificationWindow.expiresAt === null
    || (Number.isFinite(responseTime) && responseTime < qualificationWindow.expiresAt);
}

function assertRequestPhaseOpen(deadline, qualificationWindow, currentTime) {
  if (deadline.signal.aborted) {
    throw deadline.signal.reason ?? abortError();
  }
  if (!qualificationWindowAllowsOutput(qualificationWindow, currentTime)) {
    throw new LatticeQualificationExpiredError();
  }
}

function hasExplicitCallerCredentialHeader(headers) {
  for (const name of headers.keys()) {
    if (name === "cookie") continue;
    if (EXPLICIT_CALLER_CREDENTIAL_HEADERS.has(name)
      || EXPLICIT_CALLER_CREDENTIAL_HEADER_PATTERN.test(name)) {
      return true;
    }
  }
  return false;
}

async function boundedRequestText(request, maximumBytes, signal) {
  const claimedLength = request.headers.get("content-length");
  if (claimedLength !== null) {
    if (!/^\d+$/u.test(claimedLength)) {
      cancelRequestBody(request);
      throw apiError(400, "invalid_request");
    }
    if (Number(claimedLength) > maximumBytes) {
      cancelRequestBody(request);
      throw apiError(413, "input_too_large");
    }
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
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
        throw apiError(413, "input_too_large");
      }
      result += decoder.decode(part.value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } catch (error) {
    if (error instanceof LatticeApiError || signal.aborted) throw error;
    throw apiError(400, "invalid_request");
  } finally {
    if (signal.aborted) {
      cancelReader(reader, signal.reason);
    }
    try {
      reader.releaseLock();
    } catch {
      // A pending platform read remains governed by the same abort signal.
    }
  }
}

async function requestBodyHasBytes(request, signal) {
  if (request.body === null) return false;
  let reader;
  try {
    reader = request.body.getReader();
    // Cloudflare can represent a zero-byte POST as a non-null, already-closing
    // stream. Inspect only until closure or the first actual payload byte.
    while (true) {
      const part = await raceAbort(reader.read(), signal);
      if (part.done) return false;
      if ((part.value?.byteLength ?? 0) > 0) return true;
    }
  } catch (error) {
    if (signal.aborted) throw signal.reason ?? error;
    return true;
  } finally {
    if (reader) {
      cancelReader(reader);
      try {
        reader.releaseLock();
      } catch {
        // The content-free body check has already settled.
      }
    }
  }
}

function validateEnvelope(value) {
  if (!isLatticeApiRequest(value)) {
    throw apiError(400, "invalid_request");
  }
  return value;
}

function safeProviderResponse(error, respond = errorResponse) {
  switch (error.code) {
    case "provider_timeout":
      return respond(504, "upstream_timeout");
    case "provider_not_configured":
      return respond(500, "internal_error");
    case "provider_http_error":
      return error.status === 429
        ? respond(429, "rate_limited", error.retryAfterSeconds)
        : respond(502, "upstream_unavailable");
    case "provider_call_limit":
      return respond(413, "input_too_large");
    case "provider_unavailable":
    case "provider_request_too_large":
    case "provider_redirect":
      return respond(502, "upstream_unavailable");
    case "provider_response_too_large":
    case "provider_output_limit":
    case "provider_malformed_response":
      return respond(502, "malformed_upstream_response");
    default:
      return respond(502, "upstream_unavailable");
  }
}

function qualificationProviderDiagnostic(error) {
  const failureClass = error.code;
  const upstreamStatus = error.status === null ? "none" : `${error.status}`;
  const stage = error.qualificationStage;
  const callOrdinal = error.qualificationCallOrdinal;
  const subtype = error.qualificationSubtype;
  const finishReason = error.qualificationFinishReason;
  const requestSize = error.qualificationRequestSize;
  const responseSize = error.qualificationResponseSize;
  const contentSize = error.qualificationContentSize;
  const completionTokens = error.qualificationCompletionTokens;
  const stageAttempt = error.qualificationStageAttempt;
  const analysisOrigin = error.qualificationAnalysisOrigin;
  const analysisAttempt = error.qualificationAnalysisAttempt;
  const priorValidationCategory = error.qualificationPriorValidationCategory;
  if (!LATTICE_PROVIDER_FAILURE_CLASS_SET.has(failureClass)
    || !(upstreamStatus === "none" || /^[45]\d{2}$/u.test(upstreamStatus))
    || (failureClass === "provider_http_error") !== /^[45]\d{2}$/u.test(upstreamStatus)
    || !LATTICE_PROVIDER_STAGE_SET.has(stage)
    || !Number.isSafeInteger(callOrdinal)
    || callOrdinal < 1
    || callOrdinal > LATTICE_PROVIDER_CALL_LIMIT
    || !LATTICE_PROVIDER_MALFORMED_SUBTYPE_SET.has(subtype)
    || !LATTICE_PROVIDER_FINISH_REASON_SET.has(finishReason)
    || !providerEnvelopeSubtypeIsConsistent(subtype, stage, finishReason)
    || (["M01", "S05"].includes(subtype) && getLatticeProviderStrictMessageShape(error) === null)
    || !LATTICE_PROVIDER_SIZE_BUCKET_SET.has(requestSize)
    || !LATTICE_PROVIDER_SIZE_BUCKET_SET.has(responseSize)
    || !LATTICE_PROVIDER_SIZE_BUCKET_SET.has(contentSize)
    || !LATTICE_PROVIDER_COMPLETION_TOKEN_BUCKET_SET.has(completionTokens)
    || !LATTICE_PROVIDER_STAGE_ATTEMPT_SET.has(stageAttempt)
    || !LATTICE_PROVIDER_ANALYSIS_ORIGIN_SET.has(analysisOrigin)
    || !LATTICE_PROVIDER_ANALYSIS_ATTEMPT_SET.has(analysisAttempt)
    || !LATTICE_ANALYSIS_VALIDATION_CATEGORY_SET.has(priorValidationCategory)
    || (failureClass === "provider_malformed_response" && subtype === "none")
    || (failureClass !== "provider_malformed_response" && subtype !== "none")
    || (failureClass === "provider_output_limit" && finishReason !== "length")
    || (stageAttempt === "initial" && priorValidationCategory !== "none")
    || (stageAttempt === "correction" && priorValidationCategory === "none")
    || (stage === "analysis" && (
      analysisOrigin === "none"
      || !LATTICE_PROVIDER_ACTIVE_ANALYSIS_ATTEMPT_SET.has(analysisAttempt)
      || (analysisAttempt === "1" && stageAttempt !== "initial")
      || (analysisAttempt === "2" && stageAttempt !== "correction")
    ))
    || (stage !== "analysis" && (
      analysisOrigin !== "none"
      || analysisAttempt !== "none"
    ))) {
    return null;
  }
  return Object.freeze({
    failureClass,
    upstreamStatus,
    stage,
    callOrdinal: `${callOrdinal}`,
    subtype,
    finishReason,
    requestSize,
    responseSize,
    contentSize,
    completionTokens,
    stageAttempt,
    analysisOrigin,
    analysisAttempt,
    priorValidationCategory,
  });
}

function withQualificationProviderDiagnostic(response, error, enabled) {
  if (!enabled) return response;
  const diagnostic = qualificationProviderDiagnostic(error);
  if (diagnostic === null) return response;
  for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_DIAGNOSTIC_RESPONSE_HEADERS)) {
    response.headers.set(header, diagnostic[field]);
  }
  if (diagnostic.stage === "verification" && diagnostic.stageAttempt === "correction"
    && Number(diagnostic.callOrdinal) > 1) {
    const prior = getLatticeVerificationPriorRejection(error);
    if (prior !== null) {
      for (const [field, header] of Object.entries(
        LATTICE_QUALIFICATION_PRIOR_VERIFICATION_REJECTION_RESPONSE_HEADERS,
      )) {
        response.headers.set(header, prior[field]);
      }
    }
  }
  if (diagnostic.failureClass === "provider_malformed_response" && diagnostic.subtype === "S06"
    && isClosedProviderEnvelopeShape(error.qualificationEnvelopeShape)) {
    for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_ENVELOPE_SHAPE_RESPONSE_HEADERS)) {
      response.headers.set(header, error.qualificationEnvelopeShape[field]);
    }
  }
  if (diagnostic.failureClass === "provider_malformed_response" && ["M01", "S05"].includes(diagnostic.subtype)) {
    const shape = getLatticeProviderStrictMessageShape(error);
    for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_STRICT_MESSAGE_SHAPE_RESPONSE_HEADERS)) {
      response.headers.set(header, shape[field]);
    }
  }
  if (diagnostic.failureClass === "provider_output_limit" && diagnostic.stage === "verification") {
    const shape = getLatticeProviderOutputLimitShape(error);
    if (shape !== null) {
      for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_OUTPUT_LIMIT_SHAPE_RESPONSE_HEADERS)) {
        response.headers.set(header, shape[field]);
      }
    }
  }
  if (error.code === "provider_http_error" && isClosedProviderHttpHeaders(error.qualificationHttpHeaders)) {
    for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_HTTP_DIAGNOSTIC_RESPONSE_HEADERS)) {
      response.headers.set(header, error.qualificationHttpHeaders[field]);
    }
  }
  return response;
}

function withQualificationUsage(response, result, adapter, enabled) {
  if (!enabled || !["translated", "conformant-for-context"].includes(result.status)) return response;
  // Only the authentic adapter's private observation can supply these counts.
  // Missing usage is explicit and never converted into an observed zero.
  const usage = getLatticeQualificationUsage(adapter);
  if (usage === null) return response;
  response.headers.set(LATTICE_QUALIFICATION_USAGE_RESPONSE_HEADERS.status, usage.status);
  if (usage.status === "complete") {
    for (const role of ["generator", "verifier"]) {
      const { calls, promptTokens, completionTokens } = usage[role];
      response.headers.set(LATTICE_QUALIFICATION_USAGE_RESPONSE_HEADERS[role],
        `${calls},${promptTokens},${completionTokens}`);
    }
  }
  return response;
}

function qualificationTerminalAnalysisDiagnostic(trace, adapter) {
  try {
    if (trace === null
      || typeof trace !== "object"
      || Array.isArray(trace)
      || !Object.isFrozen(trace)
      || Object.getPrototypeOf(trace) !== Object.prototype
      || Reflect.ownKeys(trace).length !== LATTICE_TERMINAL_ANALYSIS_TRACE_FIELDS.length
      || !LATTICE_TERMINAL_ANALYSIS_TRACE_FIELDS.every((field) => (
        Object.prototype.hasOwnProperty.call(trace, field)
      ))
      || !LATTICE_TERMINAL_ANALYSIS_CAUSE_SET.has(trace.cause)
      || !LATTICE_ANALYSIS_VALIDATION_CATEGORY_SET.has(trace.validationCategory)
      || !LATTICE_ANALYSIS_VALIDATION_CATEGORY_SET.has(trace.priorValidationCategory)
      || !LATTICE_TERMINAL_ANALYSIS_ORIGIN_SET.has(trace.origin)
      || !LATTICE_TERMINAL_ANALYSIS_ATTEMPT_SET.has(trace.attempt)
      || !terminalAnalysisTraceIsConsistent(trace)
      || typeof adapter?.completionCapacity !== "function") {
      return null;
    }
    const capacity = adapter.completionCapacity();
    if (capacity === null
      || typeof capacity !== "object"
      || Array.isArray(capacity)
      || !Number.isSafeInteger(capacity.used)
      || capacity.used < 0
      || capacity.used > LATTICE_PROVIDER_CALL_LIMIT) {
      return null;
    }
    return Object.freeze({
      cause: trace.cause,
      validationCategory: trace.validationCategory,
      priorValidationCategory: trace.priorValidationCategory,
      origin: trace.origin,
      attempt: trace.attempt,
      atomLimit: trace.atomLimit,
      callOrdinal: `${capacity.used}`,
    });
  } catch {
    return null;
  }
}

function isHomogeneousAtomizationUnavailable(result) {
  return result.status === "unable-to-attempt"
    && result.findings.length > 0
    && result.findings.every(({ id }) => id === "atomization-unavailable");
}

function withQualificationTerminalAnalysisDiagnostic(response, result, diagnostic, enabled) {
  if (!enabled
    || diagnostic === null
    || !isHomogeneousAtomizationUnavailable(result)) {
    return response;
  }
  for (const [field, header] of Object.entries(
    LATTICE_QUALIFICATION_TERMINAL_ANALYSIS_DIAGNOSTIC_RESPONSE_HEADERS,
  )) {
    response.headers.set(header, diagnostic[field]);
  }
  return response;
}

function qualificationWithheldDiagnostic(trace, adapter) {
  try {
    if (!isClosedWithheldTrace(trace) || typeof adapter?.completionCapacity !== "function") return null;
    const capacity = adapter.completionCapacity();
    if (capacity === null || typeof capacity !== "object" || Array.isArray(capacity)) return null;
    const used = capacity?.used;
    if (!Number.isSafeInteger(used) || used < 1 || used > LATTICE_PROVIDER_CALL_LIMIT) return null;
    const pipeline = getLatticeWithheldPipelineObservation(trace);
    return Object.freeze({ ...trace, callsUsed: `${used}`,
      pipeline: withheldPipelineTraceIsConsistent(pipeline, trace) ? pipeline : null });
  } catch {
    return null;
  }
}

function withQualificationWithheldDiagnostic(response, result, diagnostic, enabled) {
  if (!enabled || diagnostic === null || result.status !== "unable-to-attempt"
    || result.findings.length === 0 || !result.findings.every(({ id }) => id === "candidate-withheld")) {
    return response;
  }
  for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_WITHHELD_DIAGNOSTIC_RESPONSE_HEADERS)) {
    response.headers.set(header, diagnostic[field]);
  }
  if (diagnostic.pipeline !== null) {
    for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_PIPELINE_DIAGNOSTIC_RESPONSE_HEADERS)) {
      response.headers.set(header, diagnostic.pipeline[field]);
    }
  }
  return response;
}

export async function enforceLatticeApiRateLimit(binding) {
  if (!binding || typeof binding.limit !== "function") {
    throw apiError(500, "internal_error");
  }
  let outcome;
  try {
    outcome = await binding.limit({ key: LATTICE_API_RATE_LIMIT_KEY });
  } catch {
    throw apiError(500, "internal_error");
  }
  if (outcome === null || typeof outcome !== "object" || typeof outcome.success !== "boolean") {
    throw apiError(500, "internal_error");
  }
  if (!outcome.success) {
    throw apiError(429, "rate_limited", LATTICE_API_RATE_LIMIT_RETRY_AFTER_SECONDS);
  }
}

export function createLatticeApiWorker({
  runTextToLatticeImpl = runTextToLattice,
  preflightLatticeInputImpl = preflightLatticeInput,
  createAdapter = createHuggingFaceLatticeAdapter,
  fetchImpl = globalThis.fetch,
  requestTimeoutMs = LATTICE_API_REQUEST_TIMEOUT_MS,
  requestByteLimit = LATTICE_API_REQUEST_BYTE_LIMIT,
  responseByteLimit = LATTICE_API_RESPONSE_BYTE_LIMIT,
  providerCallTimeoutMs,
  providerResponseByteLimit,
  enforceRateLimit = enforceLatticeApiRateLimit,
  admitTransformation = claimGlobalLatticeTransformation,
  establishVisitor = establishLatticeApiVisitor,
  resolveVisitor = resolveLatticeApiVisitor,
  now = Date.now,
  scheduleTimeout = setTimeout,
  cancelTimeout = clearTimeout,
} = {}) {
  if (typeof runTextToLatticeImpl !== "function" || typeof preflightLatticeInputImpl !== "function"
    || typeof createAdapter !== "function" || typeof fetchImpl !== "function"
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs <= 0
    || !Number.isSafeInteger(requestByteLimit) || requestByteLimit <= 0
    || !Number.isSafeInteger(responseByteLimit) || responseByteLimit <= 0
    || typeof enforceRateLimit !== "function"
    || typeof admitTransformation !== "function"
    || typeof establishVisitor !== "function"
    || typeof resolveVisitor !== "function"
    || typeof now !== "function"
    || typeof scheduleTimeout !== "function"
    || typeof cancelTimeout !== "function") {
    throw new TypeError("The Lattice API worker received an invalid server configuration.");
  }

  return Object.freeze({
    async fetch(request, env = {}) {
      const qualificationWindow = captureQualificationWindow(
        env[LATTICE_QUALIFICATION_EXPIRES_AT_BINDING],
        now(),
      );
      const operatorEnded = isOperatorEndedQualification(env);
      if (!qualificationWindow.allowsRequests
        || (env[LATTICE_QUALIFICATION_MODE_BINDING] !== undefined && !operatorEnded)) {
        return qualificationHeldResponse();
      }
      const qualificationDiagnosticRequested = (operatorEnded || qualificationWindow.expiresAt !== null)
        && request.headers.get(LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER)
          === LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE;

      let url;
      try {
        url = new URL(request.url);
      } catch {
        return errorResponse(400, "invalid_request");
      }
      if (url.href !== `${LATTICE_API_ORIGIN}${LATTICE_API_PATH}`) {
        return errorResponse(404, "invalid_request");
      }
      if (hasExplicitCallerCredentialHeader(request.headers)) {
        return errorResponse(403, "invalid_request");
      }
      if (request.method !== "POST") {
        const response = errorResponse(405, "invalid_request");
        response.headers.set("Allow", "POST");
        return response;
      }
      if (request.headers.get("origin") !== LATTICE_API_ORIGIN) {
        return errorResponse(403, "invalid_request");
      }
      const processingNotice = request.headers.get(LATTICE_PROCESSING_NOTICE_HEADER);
      if (processingNotice !== null && processingNotice !== LATTICE_PROCESSING_NOTICE
        && processingNotice !== LATTICE_STANDARD_PROCESSING_NOTICE) {
        return errorResponse(400, "invalid_request");
      }
      const isVisitorSessionSetup = request.headers.get("accept") === LATTICE_VISITOR_SESSION_ACCEPT;
      const wantsServiceEvents = request.headers.get("accept") === LATTICE_SERVICE_EVENTS_MIME;
      if (isVisitorSessionSetup && request.headers.has("content-type")) {
        return errorResponse(400, "invalid_request");
      }
      if (!isVisitorSessionSetup && !wantsServiceEvents && request.headers.get("accept") !== "application/json") {
        return errorResponse(400, "invalid_request");
      }
      if (wantsServiceEvents && request.headers.get(LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_HEADER)
        === LATTICE_QUALIFICATION_DIAGNOSTIC_REQUEST_VALUE) {
        return errorResponse(400, "invalid_request");
      }
      if (!isVisitorSessionSetup
        && !JSON_CONTENT_TYPE.test(request.headers.get("content-type") ?? "")) {
        return errorResponse(415, "unsupported_media_type");
      }

      const deadline = requestDeadline(
        request,
        requestTimeoutMs,
        qualificationWindow,
        scheduleTimeout,
        cancelTimeout,
      );
      const admissionObservation = qualificationDiagnosticRequested
        ? createLatticeAdmissionObservation(deadline.signal) : null;
      const finishResponse = (value, responseTime) => {
        const observation = sealLatticeAdmissionObservation(admissionObservation, deadline.signal.aborted);
        if (observation !== null && qualificationDiagnosticRequested
          && qualificationWindowAllowsOutput(qualificationWindow, responseTime ?? now())) {
          for (const [field, header] of Object.entries(LATTICE_QUALIFICATION_ADMISSION_RESPONSE_HEADERS)) {
            value.headers.set(header, observation[field]);
          }
        }
        return value;
      };
      let visitorCookieValue = null;
      let response;
      let terminalBody;
      let streamOwnsDeadline = false;
      const failureResponse = (status, code, retryAfterSeconds = null) => {
        terminalBody = errorBody(code, retryAfterSeconds);
        return errorResponse(status, code, retryAfterSeconds);
      };
      const mapFailure = (error) => {
        if (deadline.didQualificationExpire()
          || error instanceof LatticeQualificationExpiredError) {
          terminalBody = errorBody("upstream_unavailable");
          return qualificationHeldResponse();
        }
        if (deadline.didTimeOut()) return failureResponse(504, "upstream_timeout");
        if (error instanceof LatticeApiError) {
          return failureResponse(error.status, error.code, error.retryAfterSeconds);
        }
        if (error instanceof LatticeProviderError) {
          return withQualificationProviderDiagnostic(
            safeProviderResponse(error, failureResponse),
            error,
            qualificationDiagnosticRequested
              && qualificationWindowAllowsOutput(qualificationWindow, now()),
          );
        }
        return deadline.signal.aborted
          ? failureResponse(400, "invalid_request")
          : failureResponse(500, "internal_error");
      };
      try {
        if (isVisitorSessionSetup) {
          if (await requestBodyHasBytes(request, deadline.signal)) {
            throw apiError(400, "invalid_request");
          }
          let visitor;
          try {
            assertRequestPhaseOpen(deadline, qualificationWindow, now());
            observeLatticeAdmissionTrustedStep(admissionObservation, establishVisitor === establishLatticeApiVisitor);
            visitor = await raceAbort(
              establishVisitor(request.headers, env.VISITOR_COOKIE_SECRET),
              deadline.signal,
            );
          } catch (error) {
            if (error instanceof LatticeApiVisitorCookieError) {
              throw apiError(403, "invalid_request");
            }
            throw error;
          }
          if (visitor === null
            || typeof visitor !== "object"
            || Array.isArray(visitor)
            || Object.keys(visitor).length !== 2
            || typeof visitor.visitorId !== "string"
            || typeof visitor.cookieValue !== "string") {
            throw apiError(500, "internal_error");
          }
          visitorCookieValue = visitor.cookieValue;
          response = visitorSessionResponse();
          const responseTime = now();
          assertRequestPhaseOpen(deadline, qualificationWindow, responseTime);
          return finishResponse(withLatticeApiVisitorCookie(response, visitorCookieValue, responseTime), responseTime);
        }

        if (!request.headers.has("cookie")) {
          throw apiError(428, "visitor_session_required");
        }
        let visitor;
        try {
          assertRequestPhaseOpen(deadline, qualificationWindow, now());
          observeLatticeAdmissionTrustedStep(admissionObservation, resolveVisitor === resolveLatticeApiVisitor);
          visitor = await raceAbort(
            resolveVisitor(request.headers, env.VISITOR_COOKIE_SECRET),
            deadline.signal,
          );
        } catch (error) {
          if (error instanceof LatticeApiVisitorCookieError) {
            throw apiError(403, "invalid_request");
          }
          throw error;
        }
        if (visitor === null) {
          throw apiError(428, "visitor_session_required");
        }
        if (typeof visitor !== "object"
          || Array.isArray(visitor)
          || Object.keys(visitor).length !== 2
          || typeof visitor.visitorId !== "string"
          || typeof visitor.cookieValue !== "string") {
          throw apiError(500, "internal_error");
        }

        let body;
        try {
          body = JSON.parse(await boundedRequestText(request, requestByteLimit, deadline.signal));
        } catch (error) {
          if (error instanceof LatticeApiError) throw error;
          if (deadline.signal.aborted) throw deadline.signal.reason ?? abortError();
          throw apiError(400, "invalid_request");
        }
        const payload = validateEnvelope(body);
        const reviewPasses = request.headers.get(LATTICE_REVIEW_PASSES_HEADER);
        const extendedReview = (processingNotice === LATTICE_PROCESSING_NOTICE && reviewPasses === LATTICE_REVIEW_PASSES_VALUE)
          || (processingNotice === LATTICE_STANDARD_PROCESSING_NOTICE && reviewPasses === "3");
        const planningOptions = {
          providerCallLimit: LATTICE_PROVIDER_CALL_LIMIT,
          longJobCallLimit: extendedReview ? LATTICE_LONG_JOB_POLICY.providerCallLimit : LATTICE_LEGACY_LONG_JOB_CALL_LIMIT,
        };
        let runPrepared;
        let providerCallLimit;
        try {
          observeLatticeAdmissionTrustedStep(admissionObservation, preflightLatticeInputImpl === preflightLatticeInput);
          const initialPlan = preflightLatticeInputImpl(payload.text, planningOptions);
          providerCallLimit = latticeProviderCallLimitForPlan(initialPlan, extendedReview);
          if (providerCallLimit === LATTICE_LONG_JOB_POLICY.providerCallLimit
            && request.headers.get("Prefer") === LATTICE_LONG_WAIT_PREFERENCE) {
            deadline.allowLongJob(now());
          }
          const plan = providerCallLimit > LATTICE_PROVIDER_CALL_LIMIT
            ? balanceLongLatticePlan(initialPlan, LATTICE_LEGACY_LONG_JOB_CALL_LIMIT)
            : initialPlan;
          runPrepared = runTextToLatticeImpl === runTextToLattice
            ? (options) => executeLatticePlan(plan, options)
            : (options) => runTextToLatticeImpl(payload.text, options);
        } catch (error) {
          if (error instanceof LatticePlanCapacityError) throw apiError(413, "input_too_large");
          const inputTooLarge = payload.text.length > LATTICE_INPUT_SAFETY_LIMIT
            || latticeUtf8Length(payload.text) > LATTICE_INPUT_UTF8_LIMIT
            || countLatticeWords(payload.text) > LATTICE_WORD_LIMIT;
          throw apiError(inputTooLarge ? 413 : 400, inputTooLarge ? "input_too_large" : "invalid_request");
        }

        observeLatticeAdmissionValidation(admissionObservation);
        observeLatticeAdmissionTrustedStep(admissionObservation, enforceRateLimit === enforceLatticeApiRateLimit);
        assertRequestPhaseOpen(deadline, qualificationWindow, now());
        await raceAbort(enforceRateLimit(env.LATTICE_API_RATE_LIMITER), deadline.signal);

        assertRequestPhaseOpen(deadline, qualificationWindow, now());
        if (typeof env.HF_TOKEN !== "string" || !env.HF_TOKEN.trim()) {
          throw apiError(500, "internal_error");
        }
        let admission;
        try {
          assertRequestPhaseOpen(deadline, qualificationWindow, now());
          const claim = beginLatticeAdmissionClaim(admissionObservation, admitTransformation === claimGlobalLatticeTransformation);
          admission = await raceAbort(admitTransformation(
            env.LATTICE_TRANSFORMATION_BUDGET,
            visitor.visitorId,
            deadline.signal,
            !operatorEnded && qualificationWindow.expiresAt === null && await isFixedReleaseSmoke(request, payload),
          ), deadline.signal);
          endLatticeAdmissionClaim(admissionObservation, claim, admission);
        } catch (error) {
          if (deadline.signal.aborted) throw error;
          throw apiError(500, "internal_error");
        }
        if (admission === null
          || typeof admission !== "object"
          || Array.isArray(admission)
          || Object.keys(admission).length !== 2
          || typeof admission.allowed !== "boolean"
          || !Object.prototype.hasOwnProperty.call(admission, "retryAfterSeconds")
          || (admission.allowed && admission.retryAfterSeconds !== null)
          || (!admission.allowed && admission.retryAfterSeconds !== null
            && (!Number.isSafeInteger(admission.retryAfterSeconds)
              || admission.retryAfterSeconds < 1
              || admission.retryAfterSeconds > 300))) {
          throw apiError(500, "internal_error");
        }
        if (!admission.allowed) {
          throw apiError(429, "rate_limited", admission.retryAfterSeconds);
        }

        assertRequestPhaseOpen(deadline, qualificationWindow, now());
        const transform = async (onProgress) => {
          const adapterOptions = {
            token: env.HF_TOKEN,
            // Keep an already-open tab on the route disclosed when it loaded.
            useParasailGenerator: processingNotice === LATTICE_PROCESSING_NOTICE,
            providerCallLimit,
            outboundCallLimit: Math.min(providerCallLimit, LATTICE_EDGE_EXTERNAL_CALL_LIMIT),
            requestedMode: payload.requested_mode,
            fetchImpl,
            observeQualificationHttpHeaders: qualificationDiagnosticRequested,
            observeQualificationEnvelopeShape: qualificationDiagnosticRequested,
            observeQualificationStrictMessageShape: qualificationDiagnosticRequested,
            observeQualificationOutputLimitShape: qualificationDiagnosticRequested,
            observeQualificationUsage: qualificationDiagnosticRequested,
            observeQualificationRetentionDowngrade: qualificationDiagnosticRequested,
          };
          if (providerCallTimeoutMs !== undefined) adapterOptions.callTimeoutMs = providerCallTimeoutMs;
          if (providerResponseByteLimit !== undefined) {
            adapterOptions.maximumResponseBytes = providerResponseByteLimit;
          }
          observeLatticeAdmissionPipeline(admissionObservation,
            createAdapter === createHuggingFaceLatticeAdapter && runTextToLatticeImpl === runTextToLattice);
          const adapter = createAdapter(adapterOptions);
          let qualificationTerminalAnalysisDiagnosticValue = null;
          let qualificationTerminalAnalysisDiagnosticRejected = false;
          const captureTerminalAnalysisDiagnostic = (trace) => {
            if (qualificationTerminalAnalysisDiagnosticRejected
              || qualificationTerminalAnalysisDiagnosticValue !== null) {
              qualificationTerminalAnalysisDiagnosticValue = null;
              qualificationTerminalAnalysisDiagnosticRejected = true;
              return;
            }
            qualificationTerminalAnalysisDiagnosticValue =
              qualificationTerminalAnalysisDiagnostic(trace, adapter);
            if (qualificationTerminalAnalysisDiagnosticValue === null) {
              qualificationTerminalAnalysisDiagnosticRejected = true;
            }
          };
          let qualificationWithheldDiagnosticValue = null;
          let qualificationWithheldDiagnosticRejected = false;
          const captureWithheldDiagnostic = (trace) => {
            if (qualificationWithheldDiagnosticRejected || qualificationWithheldDiagnosticValue !== null) {
              qualificationWithheldDiagnosticValue = null;
              qualificationWithheldDiagnosticRejected = true;
              return;
            }
            qualificationWithheldDiagnosticValue = qualificationWithheldDiagnostic(trace, adapter);
            if (qualificationWithheldDiagnosticValue === null) qualificationWithheldDiagnosticRejected = true;
          };
          assertRequestPhaseOpen(deadline, qualificationWindow, now());
          const runOptions = {
            providerCallLimit,
            remainingRequestMs: () => deadline.remainingMs(now()),
            adapter,
            signal: deadline.signal,
            allowClarification: false,
            allowExactSourceRegenerationCorrection: true,
            clarificationAnswers: Object.freeze([]),
            requestedMode: payload.requested_mode,
          };
          if (qualificationDiagnosticRequested) {
            runOptions.onAnalysisTerminalDiagnostic = captureTerminalAnalysisDiagnostic;
            runOptions.onCandidateWithheldDiagnostic = captureWithheldDiagnostic;
          }
          if (onProgress !== undefined) runOptions.onProgress = onProgress;
          const result = await raceAbort(runPrepared(runOptions), deadline.signal);
          if (!isLatticeApiResult(result) || (providerCallLimit <= LATTICE_LEGACY_LONG_JOB_CALL_LIMIT && result.verificationPasses > 2)) {
            throw apiError(502, "malformed_upstream_response");
          }
          terminalBody = {
            result,
            schema_version: LATTICE_API_SCHEMA_VERSION,
          };
          const responseBody = JSON.stringify(terminalBody);
          if (new TextEncoder().encode(responseBody).byteLength > responseByteLimit) {
            throw apiError(500, "internal_error");
          }
          const responseTime = now();
          assertRequestPhaseOpen(deadline, qualificationWindow, responseTime);
          response = withQualificationTerminalAnalysisDiagnostic(
            new Response(responseBody, { status: 200, headers: RESPONSE_HEADERS }),
            result,
            qualificationTerminalAnalysisDiagnosticValue,
            qualificationDiagnosticRequested
              && qualificationWindowAllowsOutput(qualificationWindow, responseTime),
          );
          response = withQualificationWithheldDiagnostic(
            response,
            result,
            qualificationWithheldDiagnosticValue,
            qualificationDiagnosticRequested
              && qualificationWindowAllowsOutput(qualificationWindow, responseTime),
          );
          response = withQualificationUsage(
            response,
            result,
            adapter,
            qualificationDiagnosticRequested
              && qualificationWindowAllowsOutput(qualificationWindow, responseTime),
          );
          if (usedLatticeReleaseSmoke(admission)) response.headers.set("X-Lattice-Release-Admission", "targeted-smoke");
          return response;
        };
        if (wantsServiceEvents) {
          let closed = false;
          let projectionFailed = false;
          let sequence = 0;
          let totalBytes = 0;
          let lastPhase = null;
          let keepaliveTimer;
          const encoder = new TextEncoder();
          streamOwnsDeadline = true;
          const stream = new ReadableStream({
            start(controller) {
              // A space is valid leading JSON whitespace on the next NDJSON line.
              // It keeps a quiet connection active without advancing the displayed phase.
              const keepalive = () => {
                if (closed || deadline.signal.aborted || controller.desiredSize <= 0
                  || !qualificationWindowAllowsOutput(qualificationWindow, now())
                  || totalBytes + 1 + LATTICE_SERVICE_ERROR_RESERVE_BYTES > responseByteLimit) return;
                controller.enqueue(Uint8Array.of(0x20));
                totalBytes += 1;
              };
              keepalive();
              keepaliveTimer = setInterval(keepalive, LATTICE_SERVICE_KEEPALIVE_MS);
              const rejectProjection = () => {
                projectionFailed = true;
                const error = apiError(500, "internal_error");
                deadline.abort(error);
                throw error;
              };
              const onProgress = (event) => {
                if (closed) return;
                try {
                  assertRequestPhaseOpen(deadline, qualificationWindow, now());
                } catch (error) {
                  deadline.abort(error);
                  throw error;
                }
                // Only this own data property crosses the engine boundary.
                // In particular, never inspect its text, batch or numeric fields.
                let phase;
                try {
                  const descriptor = event !== null && typeof event === "object"
                    ? Object.getOwnPropertyDescriptor(event, "phase") : null;
                  phase = descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : null;
                } catch {
                  return rejectProjection();
                }
                if (!isLatticeServicePhase(phase)) return rejectProjection();
                if (phase === lastPhase) return;
                if (sequence >= LATTICE_SERVICE_PHASE_LIMIT) return rejectProjection();
                const bytes = encoder.encode(`${JSON.stringify({ type: "phase", sequence: sequence + 1, phase })}\n`);
                if (totalBytes + bytes.byteLength + LATTICE_SERVICE_ERROR_RESERVE_BYTES > responseByteLimit) {
                  return rejectProjection();
                }
                sequence += 1;
                totalBytes += bytes.byteLength;
                lastPhase = phase;
                controller.enqueue(bytes);
              };
              void (async () => {
                let terminalResponse;
                try {
                  try {
                    terminalResponse = await transform(onProgress);
                  } catch (error) {
                    terminalResponse = mapFailure(error);
                  }
                  if (closed) return;
                  if (projectionFailed) {
                    terminalResponse = mapFailure(apiError(500, "internal_error"));
                  } else {
                    try {
                      assertRequestPhaseOpen(deadline, qualificationWindow, now());
                    } catch (error) {
                      terminalResponse = mapFailure(error);
                    }
                  }
                  const terminal = () => encoder.encode(`${JSON.stringify({
                    type: "terminal", sequence: sequence + 1,
                    status: terminalResponse.status, body: terminalBody,
                  })}\n`);
                  let bytes = terminal();
                  if (totalBytes + bytes.byteLength > responseByteLimit) {
                    terminalResponse = mapFailure(apiError(500, "internal_error"));
                    bytes = terminal();
                  }
                  if (totalBytes + bytes.byteLength > responseByteLimit) {
                    throw apiError(500, "internal_error");
                  }
                  closed = true;
                  totalBytes += bytes.byteLength;
                  controller.enqueue(bytes);
                  controller.close();
                } catch {
                  closed = true;
                  deadline.abort(apiError(500, "internal_error"));
                  controller.error(apiError(500, "internal_error"));
                } finally {
                  closed = true;
                  clearInterval(keepaliveTimer);
                  deadline.dispose();
                }
              })();
            },
            cancel() {
              closed = true;
              clearInterval(keepaliveTimer);
              deadline.abort(abortError());
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { ...HELD_RESPONSE_HEADERS, "Content-Type": `${LATTICE_SERVICE_EVENTS_MIME}; charset=utf-8` },
          });
        }
        response = await transform();
      } catch (error) {
        response = mapFailure(error);
      } finally {
        if (!streamOwnsDeadline) deadline.dispose();
      }
      return finishResponse(response);
    },
  });
}

const latticeApiWorker = createLatticeApiWorker();

export default latticeApiWorker;
