import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {
  LATTICE_SERVICE_EVENTS_MIME,
  LATTICE_SERVICE_PHASES,
  LATTICE_SERVICE_PHASE_LIMIT,
} from "../app/resume/lattice/serviceTelemetry.js";

import {
  REMOTE_CAPABILITIES,
  NetworkPolicyError,
  capabilityFetch,
} from "../app/privacy/networkCapabilities.js";
import {
  LATTICE_API_PATH,
  LATTICE_BROWSER_QUOTA_LOCK_NAME,
  LATTICE_RESPONSE_BYTE_LIMIT,
  LATTICE_VISITOR_SESSION_ACCEPT,
  LatticeRemoteError,
  makeLatticeRequest,
  requestRemoteLattice,
} from "../app/resume/lattice/remoteRequest.js";

const ORIGIN = "https://hah.dev";
const words = (count) => Array.from({ length: count }, (_, index) => `word${index}`).join(" ");
const result = Object.freeze({
  version: "text-to-lattice.v7",
  status: "translated",
  text: "A returned result.",
  wordCount: 3,
  primaryLayer: "experiential",
  layerId: "experiential",
  layerLabel: "Experiential layer",
  layersUsed: ["experiential"],
  passageCount: 1,
  revisedPassageCount: 1,
  retainedPassageCount: 0,
  batchCount: 1,
  verificationPasses: 1,
  findings: [],
  questions: [],
});

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function visitorSessionResponse(headers = {}) {
  return new Response(null, { status: 204, headers });
}

function afterVisitorSession(transform) {
  return async (url, init) => init.headers.Accept === LATTICE_VISITOR_SESSION_ACCEPT
    ? visitorSessionResponse()
    : transform(url, init);
}

async function withBrowserWindow(windowValue, operation) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: windowValue,
  });
  try {
    return await operation();
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else delete globalThis.window;
  }
}

test("long browsers advertise the extended wait only on the content submission", async () => {
  const receipt = await requestRemoteLattice(words(500), {
    baseOrigin: ORIGIN, timeoutMs: 2_100_000,
    fetchImpl: async (_url, init) => {
      if (!init.body) { assert.equal(init.headers.Prefer, undefined); return visitorSessionResponse(); }
      assert.equal(init.headers.Prefer, "wait=1800");
      return jsonResponse({ schema_version: 1, result });
    },
  });
  assert.equal(receipt.status, "translated");
  for (const [text, timeoutMs] of [[words(499), 1_200_001], [words(500), 2_100_001]]) {
    await assert.rejects(requestRemoteLattice(text, { baseOrigin: ORIGIN, timeoutMs,
      fetchImpl: () => assert.fail("An excessive wait must stop before the network") }),
      error => error.code === "invalid_request");
  }
});

test("fixed cors mode sends setup and content only to the canonical browser route under one lock", async () => {
  let held = false;
  let lockCalls = 0;
  const calls = [];
  const lockManager = {
    async query() { return { held: [], pending: [] }; },
    async request(name, options, callback) {
      assert.equal(name, LATTICE_BROWSER_QUOTA_LOCK_NAME);
      assert.equal(options.mode, "exclusive");
      assert.equal(held, false);
      lockCalls += 1;
      held = true;
      try { return await callback(); } finally { held = false; }
    },
  };
  await withBrowserWindow({ location: { origin: ORIGIN }, navigator: { locks: lockManager } }, async () => {
    const returned = await requestRemoteLattice("Source", {
      fetchImpl: async (url, init) => {
        assert.equal(held, true);
        assert.equal(url.href, `${ORIGIN}${LATTICE_API_PATH}`);
        assert.equal(init.method, "POST");
        assert.equal(init.mode, "cors");
        assert.equal(init.credentials, "same-origin");
        assert.equal(init.redirect, "error");
        assert.equal(init.cache, "no-store");
        assert.equal(init.keepalive, false);
        assert.equal(init.referrer, "");
        assert.equal(init.referrerPolicy, "same-origin");
        assert.ok(init.signal instanceof AbortSignal);
        calls.push(init);
        if (calls.length === 1) {
          assert.deepEqual(init.headers, { Accept: LATTICE_VISITOR_SESSION_ACCEPT });
          assert.equal(Object.hasOwn(init, "body"), false);
          return streamedVisitorSessionResponse(new ReadableStream({ start(controller) { controller.close(); } }));
        }
        assert.equal(init.signal, calls[0].signal);
        assert.deepEqual(init.headers, { Accept: "application/json", "Content-Type": "application/json", "X-Lattice-Processing-Notice": "qwen-parasail-coreweave-v1", "X-Lattice-Review-Passes": "3;v=2" });
        assert.deepEqual(JSON.parse(init.body), makeLatticeRequest("Source"));
        return jsonResponse({ result, schema_version: 1 });
      },
    });
    assert.equal(returned.text, result.text);
  });
  assert.equal(calls.length, 2);
  assert.equal(lockCalls, 1);
  assert.equal(held, false);
});

test("fixed cors mode refuses destination, origin, redirect and mode overrides before fetch", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return visitorSessionResponse(); };
  const valid = { method: "POST", headers: { Accept: LATTICE_VISITOR_SESSION_ACCEPT }, mode: "cors" };
  await withBrowserWindow({ location: { origin: ORIGIN } }, async () => {
    for (const path of ["https://other.example/api/lattice", `${ORIGIN}${LATTICE_API_PATH}`, "//hah.dev/api/lattice", "/api/lattice?x=1", "/api/lattice#x", "/api/%6cattice", "/api/lattice/../other"]) {
      await assert.rejects(capabilityFetch("text-to-lattice", path, valid, { fetchImpl }), NetworkPolicyError);
    }
    for (const baseOrigin of ["https://other.example", "http://hah.dev", "https://preview.hah.dev", `${ORIGIN}/`]) {
      await assert.rejects(capabilityFetch("text-to-lattice", LATTICE_API_PATH, valid, { baseOrigin, fetchImpl }), NetworkPolicyError);
    }
    for (const override of [
      { mode: "same-origin" }, { mode: "no-cors" }, { mode: "navigate" }, { mode: "CORS" }, { mode: null },
      { redirect: "follow" }, { redirect: "manual" }, { credentials: "include" }, { credentials: "omit" },
      { referrer: `${ORIGIN}/resume/` }, { referrerPolicy: "no-referrer" },
      { headers: { ...valid.headers, Origin: ORIGIN } },
      { headers: { ...valid.headers, Referer: `${ORIGIN}/resume/` } },
      { headers: { ...valid.headers, Cookie: "ambient=1" } },
    ]) {
      await assert.rejects(capabilityFetch("text-to-lattice", LATTICE_API_PATH, { ...valid, ...override }, { fetchImpl }), NetworkPolicyError);
    }
  });
  for (const browserOrigin of ["http://localhost:3000", "https://preview.hah.dev", "https://other.example", "null"]) {
    await withBrowserWindow({ location: { origin: browserOrigin } }, async () => {
      for (const baseOrigin of [undefined, ORIGIN]) {
        await assert.rejects(capabilityFetch("text-to-lattice", LATTICE_API_PATH, valid, { baseOrigin, fetchImpl }), NetworkPolicyError);
      }
    });
  }
  assert.equal(calls, 0);
  await withBrowserWindow({ location: { origin: ORIGIN } }, async () => {
    await capabilityFetch("text-to-lattice", LATTICE_API_PATH, valid, { fetchImpl });
  });
  assert.equal(calls, 1, "the same otherwise-valid cors envelope reaches only its exact fixed route");
});

test("fixed cors setup keeps redirect error and never retries a refused redirect transport", async () => {
  const calls = [];
  await assert.rejects(requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    fetchImpl: async (url, init) => {
      calls.push({ url: url.href, mode: init.mode, redirect: init.redirect });
      throw new TypeError("synthetic redirect refusal");
    },
  }), (error) => error.code === "visitor_session_required" && error.retryable === false);
  assert.deepEqual(calls, [{ url: `${ORIGIN}${LATTICE_API_PATH}`, mode: "cors", redirect: "error" }]);
});

test("the production capability manifest contains one purpose-bound content route", () => {
  assert.deepEqual(REMOTE_CAPABILITIES, {
    textToLattice: {
      id: "text-to-lattice",
      allowedOrigin: "https://hah.dev",
      route: "/api/lattice",
      method: "POST",
      trigger: "explicit-user-submit",
      sameOriginOnly: true,
      transmitsUserContent: true,
      transmittedFields: ["text", "requested_mode", "schema_version"],
      retainedByApplication: false,
      credentialMode: "same-origin",
      browserOwnedCookie: {
        name: "__Secure-hah-lattice-api-visitor",
        path: "/api/lattice",
        purpose: "per-browser-utc-day-request-limit",
        httpOnly: true,
        containsUserContent: false,
        expiresAtNextUtcDay: true,
      },
      visitorSessionSetup: {
        accept: "application/vnd.hah.text-to-lattice-visitor-session.v1+json",
        sameRoute: true,
        transmitsUserContent: false,
        hasBody: false,
        hasContentType: false,
      },
      automaticRetry: false,
      alternateProviderFallback: false,
    },
  });
});

test("capabilityFetch fails closed for undeclared capabilities, origins, methods, paths, and query injection", async () => {
  const fetchImpl = () => assert.fail("denied requests must not reach fetch");
  const denied = [
    ["unknown", LATTICE_API_PATH, { method: "POST" }],
    ["text-to-lattice", "https://provider.example/transform", { method: "POST" }],
    ["text-to-lattice", `${ORIGIN}/api/lattice`, { method: "POST" }],
    ["text-to-lattice", "//hah.dev/api/lattice", { method: "POST" }],
    ["text-to-lattice", LATTICE_API_PATH, { method: "GET" }],
    ["text-to-lattice", LATTICE_API_PATH, { method: 1 }],
    ["text-to-lattice", "/api/other", { method: "POST" }],
    ["text-to-lattice", "/api/%6cattice", { method: "POST" }],
    ["text-to-lattice", "/api/lattice?target=https://provider.example", { method: "POST" }],
    ["text-to-lattice", "/api/lattice#other", { method: "POST" }],
  ];
  for (const [capability, path, init] of denied) {
    await assert.rejects(
      capabilityFetch(capability, path, init, { baseOrigin: ORIGIN, fetchImpl }),
      NetworkPolicyError,
    );
  }

  const validRequest = {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Source", requested_mode: "auto", schema_version: 1 }),
  };
  for (const baseOrigin of [
    "http://localhost:3000",
    "https://preview.hah.dev",
    "https://hah.dev/",
    "not an origin",
  ]) {
    await assert.rejects(
      capabilityFetch("text-to-lattice", LATTICE_API_PATH, validRequest, { baseOrigin, fetchImpl }),
      NetworkPolicyError,
    );
  }
});

test("capabilityFetch fixes an exact browser-owned origin and allows only its same-origin quota cookie context", async () => {
  let observed;
  await capabilityFetch("text-to-lattice", LATTICE_API_PATH, {
    method: "post",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Source", requested_mode: "auto", schema_version: 1 }),
  }, {
    baseOrigin: ORIGIN,
    fetchImpl: async (url, init) => {
      observed = { url: url.href, init };
      return jsonResponse({});
    },
  });
  assert.equal(observed.url, `${ORIGIN}/api/lattice`);
  assert.equal(observed.init.method, "POST");
  assert.equal(observed.init.credentials, "same-origin");
  assert.equal(observed.init.cache, "no-store");
  assert.equal(observed.init.redirect, "error");
  assert.equal(observed.init.keepalive, false);
  assert.equal(observed.init.mode, "cors");
  assert.equal(observed.init.referrer, "");
  assert.equal(observed.init.referrerPolicy, "same-origin");
  assert.deepEqual(observed.init.headers, {
    "X-Lattice-Processing-Notice": "qwen-parasail-coreweave-v1", "X-Lattice-Review-Passes": "3;v=2",
    Accept: "application/json",
    "Content-Type": "application/json",
  });
  assert.equal(Object.prototype.hasOwnProperty.call(observed.init.headers, "Origin"), false);

  for (const init of [
    { method: "POST", credentials: "include" },
    { method: "POST", credentials: "omit" },
    { method: "POST", cache: "force-cache" },
    { method: "POST", redirect: "follow" },
    { method: "POST", keepalive: true },
    { method: "POST", mode: "same-origin" },
    { method: "POST", referrer: "https://hah.dev/resume/" },
    { method: "POST", referrerPolicy: "no-referrer" },
  ]) {
    await assert.rejects(
      capabilityFetch("text-to-lattice", LATTICE_API_PATH, init, {
        baseOrigin: ORIGIN,
        fetchImpl: () => assert.fail("invalid transport options must fail before fetch"),
      }),
      NetworkPolicyError,
    );
  }
});

test("capabilityFetch permits only the declared bodyless visitor-session setup on the content route", async () => {
  let observed;
  await capabilityFetch("text-to-lattice", LATTICE_API_PATH, {
    method: "POST",
    headers: { Accept: LATTICE_VISITOR_SESSION_ACCEPT },
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    keepalive: false,
    mode: "cors",
    referrer: "",
    referrerPolicy: "same-origin",
  }, {
    baseOrigin: ORIGIN,
    fetchImpl: async (url, init) => {
      observed = { url: url.href, init };
      return visitorSessionResponse();
    },
  });

  assert.equal(observed.url, `${ORIGIN}${LATTICE_API_PATH}`);
  assert.equal(observed.init.method, "POST");
  assert.deepEqual(observed.init.headers, { Accept: LATTICE_VISITOR_SESSION_ACCEPT });
  assert.equal(Object.prototype.hasOwnProperty.call(observed.init, "body"), false);
  assert.equal(observed.init.credentials, "same-origin");
  assert.equal(observed.init.cache, "no-store");
  assert.equal(observed.init.redirect, "error");
  assert.equal(observed.init.keepalive, false);
  assert.equal(observed.init.mode, "cors");
  assert.equal(observed.init.referrer, "");
  assert.equal(observed.init.referrerPolicy, "same-origin");

  for (const init of [
    {
      method: "POST",
      headers: { Accept: LATTICE_VISITOR_SESSION_ACCEPT },
      body: "",
    },
    {
      method: "POST",
      headers: {
        Accept: LATTICE_VISITOR_SESSION_ACCEPT,
        "Content-Type": "application/json",
      },
    },
    {
      method: "POST",
      headers: { Accept: `${LATTICE_VISITOR_SESSION_ACCEPT}, application/json` },
    },
  ]) {
    await assert.rejects(
      capabilityFetch("text-to-lattice", LATTICE_API_PATH, init, {
        baseOrigin: ORIGIN,
        fetchImpl: () => assert.fail("invalid setup must fail before fetch"),
      }),
      NetworkPolicyError,
    );
  }
});

test("capabilityFetch rejects undeclared headers, fields, and request-init channels", async () => {
  const base = {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Source", requested_mode: "auto", schema_version: 1 }),
  };
  for (const mutation of [
    { ...base, headers: { ...base.headers, Authorization: "Bearer ambient" } },
    { ...base, headers: { "Content-Type": "application/json" } },
    { ...base, headers: { ...base.headers, Origin: ORIGIN } },
    { ...base, headers: { ...base.headers, Cookie: "ambient=1" } },
    { ...base, headers: { ...base.headers, "Content-Type": "application/json; charset=utf-8" } },
    { ...base, body: JSON.stringify({ text: "Source", requested_mode: "auto", schema_version: 1, analytics_id: "x" }) },
    { ...base, body: JSON.stringify({ text: "Source", requested_mode: "auto" }) },
    { ...base, body: JSON.stringify({ text: 1, requested_mode: "auto", schema_version: 1 }) },
    { ...base, body: JSON.stringify({ text: "Source", requested_mode: "interpretive", schema_version: 1 }) },
    { ...base, keepalive: true },
    { ...base, referrer: "https://hah.dev/resume/" },
    { ...base, integrity: "sha256-undeclared" },
  ]) {
    await assert.rejects(
      capabilityFetch("text-to-lattice", LATTICE_API_PATH, mutation, {
        baseOrigin: ORIGIN,
        fetchImpl: () => assert.fail("invalid context must fail before fetch"),
      }),
      NetworkPolicyError,
    );
  }
});

test("the request constructor emits only the three allowed fields and enforces modes", () => {
  assert.deepEqual(makeLatticeRequest("  Source words.  "), {
    text: "  Source words.  ",
    requested_mode: "auto",
    schema_version: 1,
  });
  assert.deepEqual(Object.keys(makeLatticeRequest("Source", "operative")), [
    "text", "requested_mode", "schema_version",
  ]);
  assert.deepEqual(makeLatticeRequest("Source", "experiential"), {
    text: "Source",
    requested_mode: "experiential",
    schema_version: 1,
  });
  assert.throws(() => makeLatticeRequest("Source", "interpretive"), LatticeRemoteError);
  assert.throws(() => makeLatticeRequest("   "), /at least one word/u);
});

test("700 words pass and 701 words fail before any network transmission", async () => {
  assert.equal(makeLatticeRequest(words(700)).text, words(700));
  let calls = 0;
  await assert.rejects(
    requestRemoteLattice(words(701), {
      baseOrigin: ORIGIN,
      fetchImpl: async () => { calls += 1; return jsonResponse({ result, schema_version: 1 }); },
    }),
    /accepts up to 700 words/u,
  );
  assert.equal(calls, 0);
});

test("text existence, typing, and paste do not invoke transport; explicit request invokes setup then one content POST", async () => {
  let input = "";
  const calls = [];
  input = "typed";
  input += " pasted";
  assert.equal(calls.length, 0);

  const returned = await requestRemoteLattice(input, {
    baseOrigin: ORIGIN,
    fetchImpl: async (url, init) => {
      calls.push({ url: url.href, init });
      assert.equal(url.href, `${ORIGIN}/api/lattice`);
      assert.equal(init.method, "POST");
      assert.equal(init.credentials, "same-origin");
      if (calls.length === 1) {
        assert.deepEqual(init.headers, { Accept: LATTICE_VISITOR_SESSION_ACCEPT });
        assert.equal(Object.prototype.hasOwnProperty.call(init, "body"), false);
        assert.equal(Object.prototype.hasOwnProperty.call(init.headers, "Content-Type"), false);
        return visitorSessionResponse();
      }
      assert.deepEqual(JSON.parse(init.body), {
        text: "typed pasted",
        requested_mode: "auto",
        schema_version: 1,
      });
      return jsonResponse({ result, schema_version: 1 });
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(returned.text, result.text);
});

test("an origin-wide browser lock serializes concurrent submissions through the first cookie lifecycle", async () => {
  const lockCalls = [];
  let lockTail = Promise.resolve();
  const lockManager = {
    async query() {
      return { held: [], pending: [] };
    },
    request(name, options, callback) {
      lockCalls.push({ name, options });
      const turn = lockTail.then(() => callback({ name, mode: "exclusive" }));
      lockTail = turn.catch(() => {});
      return turn;
    },
  };
  let releaseFirstBody;
  const firstBodyReady = new Promise((resolve) => { releaseFirstBody = resolve; });
  let announceFirstFetch;
  const firstFetchStarted = new Promise((resolve) => { announceFirstFetch = resolve; });
  let firstContentLifecycleComplete = false;
  const transmitted = [];

  await withBrowserWindow({
    location: { origin: ORIGIN },
    navigator: { locks: lockManager },
  }, async () => {
    const fetchImpl = async (url, init) => {
      const setup = init.headers.Accept === LATTICE_VISITOR_SESSION_ACCEPT;
      transmitted.push({
        url: url.href,
        operation: setup ? "visitor-session-setup" : "content",
        body: setup ? null : JSON.parse(init.body),
      });
      if (setup) {
        assert.equal(Object.prototype.hasOwnProperty.call(init, "body"), false);
        assert.equal(Object.prototype.hasOwnProperty.call(init.headers, "Content-Type"), false);
        if (transmitted.length > 2) assert.equal(firstContentLifecycleComplete, true);
        return visitorSessionResponse();
      }
      if (transmitted.filter(({ operation }) => operation === "content").length === 1) {
        announceFirstFetch();
        return new Response(new ReadableStream({
          async start(controller) {
            await firstBodyReady;
            firstContentLifecycleComplete = true;
            controller.enqueue(new TextEncoder().encode(JSON.stringify({ result, schema_version: 1 })));
            controller.close();
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      assert.equal(firstContentLifecycleComplete, true);
      return jsonResponse({ result, schema_version: 1 });
    };

    const first = requestRemoteLattice("First source", { fetchImpl });
    await firstFetchStarted;
    const second = requestRemoteLattice("Second source", { fetchImpl });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(transmitted.length, 2);

    releaseFirstBody();
    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult.text, result.text);
    assert.equal(secondResult.text, result.text);
  });

  assert.equal(lockCalls.length, 2);
  assert.ok(lockCalls.every(({ name }) => name === LATTICE_BROWSER_QUOTA_LOCK_NAME));
  assert.ok(lockCalls.every(({ options }) => options.mode === "exclusive"
    && options.signal instanceof AbortSignal));
  assert.deepEqual(transmitted, [
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      operation: "visitor-session-setup",
      body: null,
    },
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      operation: "content",
      body: { text: "First source", requested_mode: "auto", schema_version: 1 },
    },
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      operation: "visitor-session-setup",
      body: null,
    },
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      operation: "content",
      body: { text: "Second source", requested_mode: "auto", schema_version: 1 },
    },
  ]);
});

test("a browser without a conforming quota lock manager fails before transmitting content", async () => {
  let calls = 0;
  await withBrowserWindow({
    location: { origin: ORIGIN },
    navigator: {},
  }, async () => {
    await assert.rejects(
      requestRemoteLattice("Never transmitted", {
        fetchImpl: async () => {
          calls += 1;
          return jsonResponse({ result, schema_version: 1 });
        },
      }),
      (error) => error instanceof LatticeRemoteError
        && error.code === "network_failure",
    );
  });
  assert.equal(calls, 0);
});

test("visitor-session setup failure sends no content request and is bounded for the interface", async () => {
  const requests = [];
  await assert.rejects(
    requestRemoteLattice("Must remain local", {
      baseOrigin: ORIGIN,
      fetchImpl: async (url, init) => {
        requests.push({ url: url.href, init });
        return jsonResponse({ error: "internal_error" }, 500);
      },
    }),
    (error) => error instanceof LatticeRemoteError
      && error.code === "visitor_session_required"
      && error.status === 500
      && error.retryable === false,
  );
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, `${ORIGIN}${LATTICE_API_PATH}`);
  assert.deepEqual(requests[0].init.headers, { Accept: LATTICE_VISITOR_SESSION_ACCEPT });
  assert.equal(Object.prototype.hasOwnProperty.call(requests[0].init, "body"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(requests[0].init.headers, "Content-Type"), false);
});

test("a closed empty setup stream reaches EOF before the single content request", async () => {
  const calls = [];
  const setup = {
    status: 204,
    headers: new Headers(),
    body: new ReadableStream({ start(controller) { controller.close(); } }),
    text: async () => { throw new Error("setup text fallback must not run"); },
  };
  assert.notEqual(setup.body, null, "network responses can expose a non-null empty stream");
  const returned = await requestRemoteLattice("Synthetic source", {
    baseOrigin: ORIGIN,
    fetchImpl: async (url, init) => {
      calls.push({ url: url.href, init });
      return calls.length === 1 ? setup : jsonResponse({ result, schema_version: 1 });
    },
  });
  assert.equal(returned.text, result.text);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].init.headers, { Accept: LATTICE_VISITOR_SESSION_ACCEPT });
  assert.equal(Object.hasOwn(calls[0].init, "body"), false);
  assert.equal(Object.hasOwn(calls[1].init, "body"), true);
  assert.equal(calls[0].init.signal, calls[1].init.signal);
  assert.equal(setup.body.locked, false);
});

function streamedVisitorSessionResponse(body) {
  return {
    status: 204,
    headers: new Headers(),
    body,
    text: async () => { throw new Error("setup text fallback must not run"); },
  };
}

function trackedSetupReader(read, cancel = () => {}) {
  const state = { reads: 0, canceled: 0, released: 0 };
  const reader = {
    read() { state.reads += 1; return read(); },
    cancel() { state.canceled += 1; return cancel(); },
    releaseLock() { state.released += 1; },
  };
  return { state, reader, body: { getReader: () => reader } };
}

test("setup drain holds the same browser lock and sends no content before empty EOF", async () => {
  let tail = Promise.resolve();
  const locks = {
    query: async () => ({ held: [], pending: [] }),
    request(_name, _options, callback) {
      const turn = tail.then(callback);
      tail = turn.catch(() => {});
      return turn;
    },
  };
  let closeSetup;
  let setupStarted;
  const started = new Promise((resolve) => { setupStarted = resolve; });
  const setupBody = new ReadableStream({ start(controller) { closeSetup = () => controller.close(); } });
  const calls = [];
  await withBrowserWindow({ location: { origin: ORIGIN }, navigator: { locks } }, async () => {
    const fetchImpl = async (_url, init) => {
      calls.push(init);
      if (calls.length === 1) { setupStarted(); return streamedVisitorSessionResponse(setupBody); }
      return init.headers.Accept === LATTICE_VISITOR_SESSION_ACCEPT
        ? visitorSessionResponse() : jsonResponse({ result, schema_version: 1 });
    };
    const first = requestRemoteLattice("First source", { fetchImpl });
    await started;
    const second = requestRemoteLattice("Second source", { fetchImpl });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(calls.length, 1, "neither content nor the second setup precedes first EOF");
    closeSetup();
    await Promise.all([first, second]);
  });
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(({ headers }) => headers.Accept), [
    LATTICE_VISITOR_SESSION_ACCEPT, "application/json", LATTICE_VISITOR_SESSION_ACCEPT, "application/json",
  ]);
  assert.equal(calls[0].signal, calls[1].signal);
  assert.equal(setupBody.locked, false);
});

test("zero-size setup chunks require actual EOF and retain one content request", async () => {
  let reads = 0;
  const tracked = trackedSetupReader(async () => ++reads <= 3
    ? { done: false, value: new Uint8Array(0) } : { done: true, value: undefined });
  let calls = 0;
  const returned = await requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    fetchImpl: async () => ++calls === 1
      ? streamedVisitorSessionResponse(tracked.body) : jsonResponse({ result, schema_version: 1 }),
  });
  assert.equal(returned.text, result.text);
  assert.equal(calls, 2);
  assert.deepEqual(tracked.state, { reads: 4, canceled: 0, released: 1 });
});

test("empty setup byte views are accepted structurally across realms", async () => {
  const empty = vm.runInNewContext("new Uint8Array(0)");
  assert.equal(empty instanceof Uint8Array, false);
  let reads = 0;
  const tracked = trackedSetupReader(async () => ++reads === 1
    ? { done: false, value: empty } : { done: true });
  let calls = 0;
  const returned = await requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    fetchImpl: async () => ++calls === 1
      ? streamedVisitorSessionResponse(tracked.body) : jsonResponse({ result, schema_version: 1 }),
  });
  assert.equal(returned.text, result.text);
  assert.equal(calls, 2);
  assert.deepEqual(tracked.state, { reads: 2, canceled: 0, released: 1 });
});

test("first nonzero setup chunk is refused immediately without a second read or content", async () => {
  for (const cancel of [() => {}, () => { throw new Error("cleanup failure"); }, () => new Promise(() => {})]) {
    const tracked = trackedSetupReader(async () => ({ done: false, value: new Uint8Array([0]) }), cancel);
    let calls = 0;
    await assert.rejects(requestRemoteLattice("Source", {
      baseOrigin: ORIGIN, timeoutMs: 25,
      fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(tracked.body); },
    }), (error) => error.code === "visitor_session_required" && error.status === 204 && error.retryable === false);
    assert.equal(calls, 1);
    assert.deepEqual(tracked.state, { reads: 1, canceled: 1, released: 1 });
  }
});

test("malformed setup chunks and EOF payloads cannot masquerade as an empty body", async () => {
  const disguised = new Uint8Array([1]);
  Object.defineProperty(disguised, "byteLength", { value: 0 });
  const parts = [
    null, {}, { done: "true" }, { done: 1 },
    { done: false }, { done: false, value: { byteLength: 0 } },
    { done: false, value: new DataView(new ArrayBuffer(0)) },
    { done: false, value: disguised },
    { done: true, value: new Uint8Array([1]) },
    { done: true, value: new Uint8Array(0) },
  ];
  for (const part of parts) {
    const tracked = trackedSetupReader(async () => part);
    let calls = 0;
    await assert.rejects(requestRemoteLattice("Source", {
      baseOrigin: ORIGIN,
      fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(tracked.body); },
    }), (error) => error.code === "visitor_session_required" && error.retryable === false);
    assert.equal(calls, 1);
    assert.deepEqual(tracked.state, { reads: 1, canceled: 1, released: 1 });
  }
});

test("missing, locked, throwing and malformed setup readers fail before content", async () => {
  let canceled = 0;
  const locked = new ReadableStream();
  const existingReader = locked.getReader();
  const bodies = [undefined, {}, { cancel() { canceled += 1; }, getReader() { throw new Error("unavailable"); } },
    { getReader: () => ({ cancel() {}, releaseLock() {} }) }, locked];
  for (const body of bodies) {
    let calls = 0;
    await assert.rejects(requestRemoteLattice("Source", {
      baseOrigin: ORIGIN,
      fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(body); },
    }), (error) => error.code === "visitor_session_required");
    assert.equal(calls, 1);
  }
  existingReader.releaseLock();
  await locked.cancel();
  assert.equal(canceled, 1);
});

test("a rejected setup read remains a closed setup failure and releases its reader", async () => {
  const tracked = trackedSetupReader(async () => { throw new Error("private transport detail"); });
  let calls = 0;
  await assert.rejects(requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(tracked.body); },
  }), (error) => error.code === "visitor_session_required" && error.message === "visitor_session_required");
  assert.equal(calls, 1);
  assert.deepEqual(tracked.state, { reads: 1, canceled: 1, released: 1 });
});

test("caller abort and setup deadline bound pending reads and never await cancellation", async () => {
  for (const callerAbort of [true, false]) {
    const controller = new AbortController();
    let lateRead;
    const tracked = trackedSetupReader(() => {
      if (callerAbort) queueMicrotask(() => controller.abort());
      return new Promise((resolve) => { lateRead = resolve; });
    }, () => new Promise(() => {}));
    let calls = 0;
    const states = [];
    await assert.rejects(requestRemoteLattice("Source", {
      baseOrigin: ORIGIN, signal: controller.signal, timeoutMs: 10,
      onState: (state) => states.push(state),
      fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(tracked.body); },
    }), (error) => callerAbort ? error.name === "AbortError"
      : error.code === "visitor_session_required" && error.retryable === false);
    assert.equal(calls, 1);
    assert.deepEqual(tracked.state, { reads: 1, canceled: 1, released: 1 });
    lateRead({ done: true, value: undefined });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls, 1);
    assert.deepEqual(states, ["validating", "submitting"]);
  }
});

test("an abort during reader acquisition prevents invoking read at all", async () => {
  const controller = new AbortController();
  const tracked = trackedSetupReader(async () => ({ done: true }));
  let calls = 0;
  await assert.rejects(requestRemoteLattice("Source", {
    baseOrigin: ORIGIN, signal: controller.signal,
    fetchImpl: async () => {
      calls += 1;
      return streamedVisitorSessionResponse({ getReader() { controller.abort(); return tracked.reader; } });
    },
  }), (error) => error.name === "AbortError");
  assert.equal(calls, 1);
  assert.deepEqual(tracked.state, { reads: 0, canceled: 1, released: 1 });
});

test("infinite immediately resolving empty chunks cannot starve the setup deadline", async () => {
  let taskRan = false;
  const task = setTimeout(() => { taskRan = true; }, 0);
  const tracked = trackedSetupReader(async () => ({ done: false, value: new Uint8Array(0) }));
  let calls = 0;
  await assert.rejects(requestRemoteLattice("Source", {
    baseOrigin: ORIGIN, timeoutMs: 10,
    fetchImpl: async () => { calls += 1; return streamedVisitorSessionResponse(tracked.body); },
  }), (error) => error.code === "visitor_session_required" && error.retryable === false);
  clearTimeout(task);
  assert.equal(taskRan, true);
  assert.ok(tracked.state.reads >= 1);
  assert.equal(tracked.state.canceled, 1);
  assert.equal(tracked.state.released, 1);
  assert.equal(calls, 1);
});

test("a missing setup cookie is rejected once before provider processing without duplicating content", async () => {
  const requests = [];
  await assert.rejects(
    requestRemoteLattice("One content request", {
      baseOrigin: ORIGIN,
      fetchImpl: async (url, init) => {
        requests.push({
          url: url.href,
          accept: init.headers.Accept,
          body: Object.prototype.hasOwnProperty.call(init, "body") ? init.body : null,
        });
        if (requests.length === 1) return visitorSessionResponse();
        return jsonResponse({ error: "visitor_session_required" }, 428);
      },
    }),
    (error) => error instanceof LatticeRemoteError
      && error.code === "visitor_session_required"
      && error.status === 428
      && error.retryable === false,
  );
  assert.deepEqual(requests, [
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      accept: LATTICE_VISITOR_SESSION_ACCEPT,
      body: null,
    },
    {
      url: `${ORIGIN}${LATTICE_API_PATH}`,
      accept: "application/json",
      body: JSON.stringify({
        text: "One content request",
        requested_mode: "auto",
        schema_version: 1,
      }),
    },
  ]);
});

test("remote lifecycle exposes validating, submitting, processing, and success", async () => {
  const states = [];
  await requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    onState: (state) => states.push(state),
    fetchImpl: afterVisitorSession(async () => jsonResponse({ result, schema_version: 1 })),
  });
  assert.deepEqual(states, ["validating", "submitting", "processing", "success"]);
});

test("the response boundary is structural across realms and accepts the declared JSON charset", async () => {
  const response = {
    status: 200,
    headers: new Headers({ "Content-Type": "application/json; charset=UTF-8" }),
    body: null,
    text: async () => JSON.stringify({ result, schema_version: 1 }),
  };
  const returned = await requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    fetchImpl: afterVisitorSession(async () => response),
  });
  assert.equal(returned.text, result.text);
});

test("remote errors retain a bounded machine-readable taxonomy", async () => {
  for (const [status, payload, expected, retryable] of [
    [400, { error: "invalid_request" }, "invalid_request", false],
    [428, { error: "visitor_session_required" }, "visitor_session_required", false],
    [413, { error: "input_too_large" }, "input_too_large", false],
    [429, { error: "rate_limited", retry_after_seconds: 17 }, "rate_limited", true],
    [504, { error: "upstream_timeout" }, "upstream_timeout", true],
    [502, { error: "upstream_unavailable" }, "upstream_unavailable", true],
    [503, { error: "upstream_unavailable" }, "upstream_unavailable", true],
    [502, { error: "malformed_upstream_response" }, "malformed_upstream_response", false],
    [500, { error: "internal_error" }, "internal_error", false],
    [415, { error: "unsupported_media_type" }, "unsupported_media_type", false],
  ]) {
    let calls = 0;
    await assert.rejects(
      requestRemoteLattice("Source", {
        baseOrigin: ORIGIN,
        fetchImpl: afterVisitorSession(async () => {
          calls += 1;
          return jsonResponse(payload, status, { "Retry-After": "99" });
        }),
      }),
      (error) => {
        assert.equal(error.code, expected);
        assert.equal(error.retryable, retryable);
        if (expected === "rate_limited") assert.equal(error.retryAfterSeconds, 17);
        return true;
      },
    );
    assert.equal(calls, 1, `${payload.error} content must not be retried automatically`);
  }
});

test("HTML, malformed JSON, wrong envelopes, statuses, and oversized bodies fail closed", async () => {
  const oversized = "x".repeat(LATTICE_RESPONSE_BYTE_LIMIT + 1);
  const responses = [
    new Response("<html>failure</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    new Response("{}", { status: 502, headers: { "Content-Type": "application/jsonp" } }),
    new Response("{", { status: 200, headers: { "Content-Type": "application/json" } }),
    jsonResponse({ error: "unknown_internal_detail" }, 500),
    jsonResponse({ error: "internal_error", detail: "private" }, 500),
    jsonResponse({ error: "upstream_unavailable", retry_after_seconds: 17 }, 502),
    jsonResponse({ result, schema_version: 1 }, 201),
    jsonResponse({ result }),
    jsonResponse({ result: { ...result, wordCount: -1 }, schema_version: 1 }),
    jsonResponse({ result: { ...result, extra: true }, schema_version: 1 }),
    jsonResponse({ result: { ...result, version: "text-to-lattice.remote.v1" }, schema_version: 1 }),
    jsonResponse({ result: { ...result, questions: ["Send more source text."] }, schema_version: 1 }),
    jsonResponse({ result: { ...result, status: "translated", text: null }, schema_version: 1 }),
    jsonResponse({
      result: {
        ...result,
        findings: [{ id: "finding:1", passageId: "passage:1", atomIds: ["atom:1"], message: "detail" }],
      },
      schema_version: 1,
    }),
    new Response(oversized, { status: 200, headers: { "Content-Type": "application/json" } }),
    new Response("{}", {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(LATTICE_RESPONSE_BYTE_LIMIT + 1),
      },
    }),
  ];
  for (const response of responses) {
    await assert.rejects(
      requestRemoteLattice("Source", {
        baseOrigin: ORIGIN,
        fetchImpl: afterVisitorSession(async () => response),
      }),
      (error) => error instanceof LatticeRemoteError && error.code === "invalid_response",
    );
  }
});

test("an already-canceled request never reaches transport", async () => {
  const controller = new AbortController();
  const states = [];
  let calls = 0;
  controller.abort();
  await assert.rejects(
    requestRemoteLattice("Source", {
      baseOrigin: ORIGIN,
      signal: controller.signal,
      onState: (state) => states.push(state),
      fetchImpl: async () => {
        calls += 1;
        return jsonResponse({ result, schema_version: 1 });
      },
    }),
    (error) => error?.name === "AbortError",
  );
  assert.equal(calls, 0);
  assert.deepEqual(states, ["validating"]);
});

test("client timeout settles an uncooperative transport and makes no automatic retry", async () => {
  let calls = 0;
  await assert.rejects(
    requestRemoteLattice("Source", {
      baseOrigin: ORIGIN,
      timeoutMs: 5,
      fetchImpl: afterVisitorSession(async () => {
        calls += 1;
        await new Promise(() => {});
      }),
    }),
    (error) => error instanceof LatticeRemoteError
      && error.code === "client_timeout"
      && error.retryable === true,
  );
  assert.equal(calls, 1);
});

test("caller cancellation and timeout settle stalled response bodies without success", async () => {
  for (const canceledByCaller of [true, false]) {
    const controller = new AbortController();
    const states = [];
    let bodyCanceled = false;
    let pullStarted = false;
    await assert.rejects(
      requestRemoteLattice("Source", {
        baseOrigin: ORIGIN,
        signal: controller.signal,
        timeoutMs: 10,
        onState: (state) => states.push(state),
        fetchImpl: afterVisitorSession(async () => new Response(new ReadableStream({
          pull() {
            if (pullStarted) return;
            pullStarted = true;
            if (canceledByCaller) queueMicrotask(() => controller.abort());
          },
          cancel() {
            bodyCanceled = true;
          },
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })),
      }),
      (error) => canceledByCaller
        ? error?.name === "AbortError"
        : error instanceof LatticeRemoteError && error.code === "client_timeout",
    );
    assert.equal(bodyCanceled, true);
    assert.deepEqual(states, ["validating", "submitting", "processing"]);
  }
});

const phaseFrame = (sequence, phase = "atomizing") => ({ type: "phase", sequence, phase });
const terminalFrame = (sequence, status = 200, body = { result, schema_version: 1 }) => ({
  type: "terminal", sequence, status, body,
});
const eventBytes = (frames) => new TextEncoder().encode(frames.map((frame) => JSON.stringify(frame) + "\n").join(""));
function eventResponse(bytes, headers = {}) {
  return new Response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }), {
    headers: { "Content-Type": `${LATTICE_SERVICE_EVENTS_MIME}; charset=utf-8`, ...headers },
  });
}
const streamRequest = (response, extra = {}) => requestRemoteLattice("Source", {
  baseOrigin: ORIGIN,
  onServicePhase() {},
  fetchImpl: afterVisitorSession(async () => response),
  ...extra,
});

test("service events negotiate only on the existing content request and preserve its body", async () => {
  const calls = [];
  const phases = [];
  const actual = await requestRemoteLattice("Source", {
    baseOrigin: ORIGIN,
    onServicePhase: (phase) => phases.push(phase),
    fetchImpl: async (url, init) => {
      calls.push({ url: url.href, ...init });
      return calls.length === 1 ? visitorSessionResponse()
        : eventResponse(eventBytes([phaseFrame(1), terminalFrame(2)]));
    },
  });
  assert.deepEqual(actual, result);
  assert.deepEqual(phases, ["atomizing"]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.Accept, LATTICE_VISITOR_SESSION_ACCEPT);
  assert.equal(calls[0].body, undefined);
  assert.equal(calls[1].headers.Accept, LATTICE_SERVICE_EVENTS_MIME);
  assert.equal(calls[1].headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(calls[1].body), { text: "Source", requested_mode: "auto", schema_version: 1 });
  for (const call of calls) {
    assert.equal(call.url, `${ORIGIN}/api/lattice`);
    assert.equal(call.credentials, "same-origin");
    assert.equal(call.redirect, "error");
    assert.equal(call.cache, "no-store");
  }
  for (const invalid of [null, true, "phase", {}]) {
    let fetched = false;
    await assert.rejects(requestRemoteLattice("Source", {
      baseOrigin: ORIGIN, onServicePhase: invalid, fetchImpl() { fetched = true; },
    }), (error) => error.code === "invalid_request");
    assert.equal(fetched, false);
  }
});

test("the streamed response discards its unused branch before delivering progress", async () => {
  const response = eventResponse(eventBytes([phaseFrame(1), terminalFrame(2)]));
  const cloneResponse = response.clone.bind(response);
  let unused;
  let copies = 0;
  response.clone = () => {
    copies += 1;
    unused = cloneResponse();
    return unused;
  };
  const progress = [];
  const actual = await streamRequest(response, {
    onServicePhase: (phase) => progress.push([phase, unused?.bodyUsed]),
  });
  assert.deepEqual(actual, result);
  assert.equal(copies, 1);
  assert.deepEqual(progress, [["atomizing", true]]);
  const reader = unused.body.getReader();
  assert.deepEqual(await reader.read(), { value: undefined, done: true });
  reader.releaseLock();
});

test("service phases arrive before terminal, remain closed, and decode across every byte boundary", async () => {
  const phases = [];
  const unicodeResult = { ...result, text: "A returned café 🌊." };
  const frames = [...LATTICE_SERVICE_PHASES.map((phase, index) => phaseFrame(index + 1, phase)),
    terminalFrame(LATTICE_SERVICE_PHASES.length + 1, 200, { result: unicodeResult, schema_version: 1 })];
  const bytes = eventBytes(frames);
  let cursor = 0;
  const response = new Response(new ReadableStream({ pull(controller) {
    if (cursor === bytes.length) controller.close();
    else controller.enqueue(bytes.slice(cursor, ++cursor));
  } }), { headers: { "Content-Type": LATTICE_SERVICE_EVENTS_MIME } });
  assert.deepEqual(await streamRequest(response, { onServicePhase: (phase) => phases.push(phase) }), unicodeResult);
  assert.deepEqual(phases, LATTICE_SERVICE_PHASES);
});

test("phase observation cannot settle a result or release the browser lock before terminal EOF", async () => {
  let stream;
  let held = false;
  const locks = { query: async () => ({ held: [], pending: [] }), request: async (_key, _options, run) => {
    held = true;
    try { return await run(); } finally { held = false; }
  } };
  await withBrowserWindow({ location: { origin: ORIGIN }, navigator: { locks } }, async () => {
    const response = new Response(new ReadableStream({ start(controller) { stream = controller; } }), {
      headers: { "Content-Type": LATTICE_SERVICE_EVENTS_MIME },
    });
    let observed;
    const phaseSeen = new Promise((resolve) => { observed = resolve; });
    let settled = false;
    const pending = streamRequest(response, { onServicePhase(phase) { observed(phase); throw new Error("private observer text"); } });
    void pending.finally(() => { settled = true; });
    stream.enqueue(eventBytes([phaseFrame(1)]));
    assert.equal(await phaseSeen, "atomizing");
    assert.equal(held, true);
    assert.equal(settled, false);
    stream.enqueue(eventBytes([terminalFrame(2)]));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(held, true);
    assert.equal(settled, false);
    stream.close();
    assert.deepEqual(await pending, result);
    assert.equal(held, false);
  });
  assert.deepEqual(await streamRequest(eventResponse(eventBytes([phaseFrame(1), terminalFrame(2)])), {
    onServicePhase: async () => { throw new Error("private rejected observer text"); },
  }), result);
});

test("event stream refuses wrong framing, vocabulary, sequence, terminal shape and status", async () => {
  const cases = [
    [], [phaseFrame(1)], [terminalFrame(2)], [phaseFrame(0), terminalFrame(1)],
    [phaseFrame(1.5), terminalFrame(2)], [phaseFrame("1"), terminalFrame(2)],
    [phaseFrame(1, "secret phase"), terminalFrame(2)],
    [{ ...phaseFrame(1), batchId: "private" }, terminalFrame(2)],
    [{ ...phaseFrame(1), type: "stage" }, terminalFrame(2)],
    [phaseFrame(1), phaseFrame(2), terminalFrame(3)],
    [phaseFrame(1), phaseFrame(3, "generating"), terminalFrame(4)],
    [terminalFrame(1), terminalFrame(2)], [terminalFrame(1), phaseFrame(2)],
    [{ ...terminalFrame(1), extra: true }], [terminalFrame(1, 201)],
    [terminalFrame(1, 200, { result, schema_version: 2 })],
    [terminalFrame(1, 200, { error: "upstream_unavailable" })],
    [terminalFrame(1, 502, { error: "rate_limited" })],
    [terminalFrame(1, 429, { error: "rate_limited", retry_after_seconds: 301 })],
    [terminalFrame(1, 500, { error: "private error" })],
    [terminalFrame(1, 200, { result: { ...result, questions: ["private"] }, schema_version: 1 })],
  ];
  for (const frames of cases) {
    await assert.rejects(streamRequest(eventResponse(eventBytes(frames))), (error) => error.code === "invalid_response");
  }
  const valid = new TextDecoder().decode(eventBytes([terminalFrame(1)]));
  for (const text of ["\n" + valid, valid + "\n", valid.slice(0, -1), valid.replace(/\n/u, "\r\n"), "{bad}\n", "null\n"]) {
    await assert.rejects(streamRequest(eventResponse(new TextEncoder().encode(text))), (error) => error.code === "invalid_response");
  }
  for (const response of [jsonResponse({ result, schema_version: 1 }), eventResponse(eventBytes([terminalFrame(1)]), { "Content-Type": "application/x-ndjson" })]) {
    await assert.rejects(streamRequest(response), (error) => error.code === "invalid_response");
  }
});

test("phase count permits its exact bound and nonconsecutive repetition, never a129th phase", async () => {
  const phases = Array.from({ length: LATTICE_SERVICE_PHASE_LIMIT }, (_, index) => phaseFrame(index + 1, index % 2 ? "generating" : "atomizing"));
  assert.deepEqual(await streamRequest(eventResponse(eventBytes([...phases, terminalFrame(129)]))), result);
  await assert.rejects(streamRequest(eventResponse(eventBytes([...phases, phaseFrame(129), terminalFrame(130)]))), (error) => error.code === "invalid_response");
});

test("stream errors preserve existing status semantics and use only bounded body retry values", async () => {
  for (const [status, body, code, retry] of [
    [429, { error: "rate_limited", retry_after_seconds: 17 }, "rate_limited", 17],
    [429, { error: "rate_limited" }, "rate_limited", null],
    [504, { error: "upstream_timeout" }, "upstream_timeout", null],
    [503, { error: "upstream_unavailable" }, "upstream_unavailable", null],
  ]) {
    await assert.rejects(streamRequest(eventResponse(eventBytes([terminalFrame(1, status, body)]), { "Retry-After": "99" })), (error) => {
      assert.equal(error.code, code); assert.equal(error.status, status); assert.equal(error.retryAfterSeconds, retry); return true;
    });
  }
  await assert.rejects(streamRequest(jsonResponse({ error: "rate_limited" }, 429, { "Retry-After": "19" })), (error) => error.code === "rate_limited" && error.retryAfterSeconds === 19);
});

test("service stream byte and UTF8 bounds cancel readers without a text fallback", async () => {
  for (const bytes of [new Uint8Array(LATTICE_RESPONSE_BYTE_LIMIT + 1), new Uint8Array([0xc3, 0x28]), new Uint8Array([0xc3])]) {
    await assert.rejects(streamRequest(eventResponse(bytes)), (error) => error.code === "invalid_response");
  }
  await assert.rejects(streamRequest(eventResponse(eventBytes([terminalFrame(1)]), { "Content-Length": String(LATTICE_RESPONSE_BYTE_LIMIT + 1) })), (error) => error.code === "invalid_response");
  for (const part of [null, {}, { done: 1 }, { done: true, value: new Uint8Array() }, { done: false, value: { byteLength: 1 } }, { done: false, value: new Uint16Array([1]) }]) {
    const tracked = trackedSetupReader(async () => part, () => new Promise(() => {}));
    const response = { status: 200, headers: new Headers({ "Content-Type": LATTICE_SERVICE_EVENTS_MIME }), body: tracked.body, text() { throw new Error("forbidden fallback"); } };
    await assert.rejects(streamRequest(response), (error) => error.code === "invalid_response");
    assert.equal(tracked.state.canceled, 1); assert.equal(tracked.state.released, 1);
  }
  let textCalled = false;
  await assert.rejects(streamRequest({ status: 200, headers: new Headers({ "Content-Type": LATTICE_SERVICE_EVENTS_MIME }), body: null, text() { textCalled = true; } }), (error) => error.code === "invalid_response");
  assert.equal(textCalled, false);
});

test("abort or timeout after a phase or terminal never publishes a result and releases the reader", async () => {
  for (const first of [phaseFrame(1), terminalFrame(1)]) {
    for (const callerAbort of [false, true]) {
      const controller = new AbortController();
      let reads = 0;
      const tracked = trackedSetupReader(async () => {
        if (reads++ === 0) return { done: false, value: eventBytes([first]) };
        if (callerAbort) queueMicrotask(() => controller.abort());
        return new Promise(() => {});
      }, () => new Promise(() => {}));
      const response = { status: 200, headers: new Headers({ "Content-Type": LATTICE_SERVICE_EVENTS_MIME }), body: tracked.body, text() { throw new Error("forbidden"); } };
      await assert.rejects(streamRequest(response, { signal: controller.signal, timeoutMs: 20 }), (error) => callerAbort ? error.name === "AbortError" : error.code === "client_timeout");
      assert.equal(tracked.state.canceled, 1); assert.equal(tracked.state.released, 1);
    }
  }
  const tracked = trackedSetupReader(async () => ({ done: false, value: new Uint8Array() }));
  await assert.rejects(streamRequest({ status: 200, headers: new Headers({ "Content-Type": LATTICE_SERVICE_EVENTS_MIME }), body: tracked.body, text() {} }, { timeoutMs: 20 }), (error) => error.code === "client_timeout");
  assert.ok(tracked.state.reads > 0 && tracked.state.reads < 100); assert.equal(tracked.state.released, 1);
  const controller = new AbortController();
  const seen = [];
  await assert.rejects(streamRequest(eventResponse(eventBytes([phaseFrame(1), phaseFrame(2, "generating"), terminalFrame(3)])), {
    signal: controller.signal, onServicePhase(phase) { seen.push(phase); controller.abort(); },
  }), (error) => error.name === "AbortError");
  assert.deepEqual(seen, ["atomizing"]);
});

test("a slow connection can deliver a complete result after the old four-minute deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let stream;
  let sawPhase;
  const phase = new Promise(resolve => { sawPhase = resolve; });
  const response = new Response(new ReadableStream({ start(controller) { stream = controller; } }),
    { headers: { "Content-Type": LATTICE_SERVICE_EVENTS_MIME } });
  const pending = streamRequest(response, { onServicePhase: sawPhase });
  stream.enqueue(eventBytes([phaseFrame(1)]));
  await phase;
  t.mock.timers.tick(16 * 60_000);
  const terminal = eventBytes([terminalFrame(2)]);
  stream.enqueue(terminal.slice(0, 5));
  t.mock.timers.tick(60_000);
  stream.enqueue(terminal.slice(5));
  stream.close();
  assert.deepEqual(await pending, result);
});
