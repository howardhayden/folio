export const LATTICE_TRANSFORMATION_CAPACITY_SCHEMA_VERSION = 1;
export const LATTICE_TRANSFORMATIONS_PER_UTC_DAY = 30;
export const LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY = 3;
export const LATTICE_TRANSFORMATION_CAPACITY_DAY_MS = 24 * 60 * 60 * 1_000;
export const LATTICE_QUALIFICATION_MODE_BINDING = "LATTICE_QUALIFICATION_MODE";
export const LATTICE_OPERATOR_ENDED_MODE = "operator-ended";

export const LATTICE_RELEASE_SMOKE_LEASE_MS = 15 * 60 * 1_000;
export const LATTICE_RELEASE_SMOKE_LIMIT = 2;
// The protected uploader binds this short-lived digest to its own ordinary signed visitor.
// Ordinary builds and visitors cannot mint a reservation through a request.
export async function claimEnrolledLatticeReleaseSmoke(tx, visitorId, now, grant) {
  if (!isLatticeCapacityVisitorId(visitorId) || typeof grant !== "string" || grant.length !== 119 || !Number.isSafeInteger(now)) return false;
  const match = /^([a-f0-9]{40})\.([1-9]\d{12})\.([a-f0-9]{64})$/u.exec(grant);
  if (!match) return false;
  const issuedAt = Number(match[2]);
  if (now < issuedAt || now >= issuedAt + LATTICE_RELEASE_SMOKE_LEASE_MS) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId)));
  if (Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") !== match[3]) return false;
  const key = "release-smoke-used:" + match[1];
  const spent = (await tx.get(key)) ?? 0;
  if (!Number.isSafeInteger(spent) || spent < 0 || spent >= LATTICE_RELEASE_SMOKE_LIMIT) return false;
  await tx.put(key, spent + 1);
  return true;
}

const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{24}$/u;
const STATE_FIELDS = Object.freeze([
  "version",
  "dayStartedAt",
  "acceptedTransformations",
  "visitorTransformations",
]);

function exactRecord(value, fields) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every((field) => Object.prototype.hasOwnProperty.call(value, field));
}

function nonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function utcDayStart(now) {
  return Math.floor(now / LATTICE_TRANSFORMATION_CAPACITY_DAY_MS)
    * LATTICE_TRANSFORMATION_CAPACITY_DAY_MS;
}

export function isLatticeCapacityVisitorId(value) {
  return typeof value === "string" && VISITOR_ID_PATTERN.test(value);
}

export function isOperatorEndedQualification(env) {
  return env[LATTICE_QUALIFICATION_MODE_BINDING] === LATTICE_OPERATOR_ENDED_MODE
    && env.LATTICE_QUALIFICATION_EXPIRES_AT === undefined;
}

function freshState(dayStartedAt) {
  return {
    version: LATTICE_TRANSFORMATION_CAPACITY_SCHEMA_VERSION,
    dayStartedAt,
    acceptedTransformations: 0,
    visitorTransformations: {},
  };
}

function copyStoredState(value) {
  if (!exactRecord(value, STATE_FIELDS)
    || value.version !== LATTICE_TRANSFORMATION_CAPACITY_SCHEMA_VERSION
    || !nonNegativeInteger(value.dayStartedAt)
    || value.dayStartedAt % LATTICE_TRANSFORMATION_CAPACITY_DAY_MS !== 0
    || !nonNegativeInteger(value.acceptedTransformations)
    || value.acceptedTransformations > LATTICE_TRANSFORMATIONS_PER_UTC_DAY
    || value.visitorTransformations === null
    || typeof value.visitorTransformations !== "object"
    || Array.isArray(value.visitorTransformations)) {
    throw new TypeError("The transformation-capacity state is invalid.");
  }

  const visitorTransformations = {};
  let visitorTotal = 0;
  for (const [visitorId, count] of Object.entries(value.visitorTransformations)) {
    if (!isLatticeCapacityVisitorId(visitorId)
      || !Number.isSafeInteger(count)
      || count < 1
      || count > LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY) {
      throw new TypeError("The transformation-capacity visitor state is invalid.");
    }
    visitorTransformations[visitorId] = count;
    visitorTotal += count;
  }
  if (visitorTotal !== value.acceptedTransformations
    || Object.keys(visitorTransformations).length > LATTICE_TRANSFORMATIONS_PER_UTC_DAY) {
    throw new TypeError("The transformation-capacity totals are inconsistent.");
  }

  return {
    ...value,
    visitorTransformations,
  };
}

export function latticeTransformationStateExpiresAt(storedState) {
  if (storedState === undefined) return null;
  const state = copyStoredState(storedState);
  return state.dayStartedAt + LATTICE_TRANSFORMATION_CAPACITY_DAY_MS;
}

function retryAfterSeconds(now, dayStartedAt) {
  return Math.max(1, Math.ceil(
    (dayStartedAt + LATTICE_TRANSFORMATION_CAPACITY_DAY_MS - now) / 1_000,
  ));
}

function frozenState(state) {
  return Object.freeze({
    ...state,
    visitorTransformations: Object.freeze({ ...state.visitorTransformations }),
  });
}

function capacityDecision(state, stateChanged, scope, now) {
  return Object.freeze({
    state: frozenState(state),
    stateChanged,
    result: Object.freeze({
      allowed: scope === null,
      scope,
      retryAfterSeconds: scope === null ? null : retryAfterSeconds(now, state.dayStartedAt),
    }),
  });
}

function previousQualificationExcess(stored, dayStartedAt) {
  if (stored === undefined) return 0;
  if (!exactRecord(stored, ["dayStartedAt", "count"])
    || !nonNegativeInteger(stored.dayStartedAt)
    || stored.dayStartedAt % LATTICE_TRANSFORMATION_CAPACITY_DAY_MS !== 0
    || stored.dayStartedAt > dayStartedAt
    || !Number.isSafeInteger(stored.count) || stored.count < 1
    || stored.count > LATTICE_TRANSFORMATIONS_PER_UTC_DAY) {
    throw new TypeError("The qualification admission count is invalid.");
  }
  return stored.dayStartedAt === dayStartedAt ? stored.count : 0;
}

export function claimLatticeTransformation(storedState, { now, visitorId }, {
  operatorEnded = false,
  storedQualificationExcess,
} = {}) {
  if (!nonNegativeInteger(now) || !isLatticeCapacityVisitorId(visitorId)) {
    throw new TypeError("The transformation-capacity claim is invalid.");
  }

  const dayStartedAt = utcDayStart(now);
  let state = storedState === undefined
    ? freshState(dayStartedAt)
    : copyStoredState(storedState);
  let stateChanged = false;

  if (state.dayStartedAt > dayStartedAt) {
    throw new TypeError("The transformation-capacity clock moved backwards.");
  }
  if (state.dayStartedAt < dayStartedAt) {
    state = freshState(dayStartedAt);
    stateChanged = true;
  }

  const excess = previousQualificationExcess(storedQualificationExcess, dayStartedAt);
  const total = state.acceptedTransformations + excess;
  if (excess > 0 && (total > LATTICE_TRANSFORMATIONS_PER_UTC_DAY
    || !Object.values(state.visitorTransformations).includes(LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY))) {
    throw new TypeError("The qualification admission count is inconsistent with the daily state.");
  }
  if (total === LATTICE_TRANSFORMATIONS_PER_UTC_DAY) {
    return capacityDecision(state, stateChanged, operatorEnded === true ? null : "global-day", now);
  }
  const visitorCount = state.visitorTransformations[visitorId] ?? 0;
  if (visitorCount >= LATTICE_TRANSFORMATIONS_PER_VISITOR_UTC_DAY) {
    if (operatorEnded !== true) return capacityDecision(state, stateChanged, "visitor-day", now);
    // Charge the remaining ordinary global allowance without changing the v1
    // visitor record. Once that allowance is spent, open admissions need no storage.
    return Object.freeze({
      ...capacityDecision(state, stateChanged, null, now),
      qualificationExcess: Object.freeze({ dayStartedAt, count: excess + 1 }),
    });
  }

  state.acceptedTransformations += 1;
  state.visitorTransformations[visitorId] = visitorCount + 1;
  return capacityDecision(state, true, null, now);
}
