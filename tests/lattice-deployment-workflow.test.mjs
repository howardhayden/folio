import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import { verifyTextToLatticeSecretBindings } from "../scripts/verify-text-to-lattice-secret-bindings.mjs";
import {
  RETIRED_TEXT_TO_LATTICE_SURFACES,
  TEXT_TO_LATTICE_ROUTE_INVENTORY,
  verifyTextToLatticeRouteInventory,
} from "../scripts/verify-text-to-lattice-route-inventory.mjs";
import { verifyTextToLatticeServices } from "../scripts/verify-text-to-lattice-services.mjs";
import {
  installSecretPlan,
  secretBootstrapPlan,
} from "../scripts/bootstrap-text-to-lattice-secrets.mjs";
import {
  confirmApiSecretInventory,
  installTextToLatticeApiSecretPlan,
  publishedHeldVersion,
  textToLatticeApiSecretBootstrapPlan,
} from "../scripts/bootstrap-text-to-lattice-api-secrets.mjs";
import {
  verifyTextToLatticeHeldPages,
} from "../scripts/verify-text-to-lattice-held-pages.mjs";
import {
  TEXT_TO_LATTICE_QUALIFICATION_CLEANUP_LEAD_MS,
  TEXT_TO_LATTICE_QUALIFICATION_WINDOW_MS,
  planTextToLatticeQualificationWindow,
  validateTextToLatticeQualificationOperation,
  waitForTextToLatticeQualificationCleanup,
} from "../scripts/plan-text-to-lattice-qualification-window.mjs";
import {
  TEXT_TO_LATTICE_DOCUMENT_POLICY,
  applyTextToLatticeDocumentPolicy,
} from "../workers/text-to-lattice-response-policy/worker.js";
import {
  CLOUDFLARE_DEMONSTRATION_SITE_KEY,
  CLOUDFLARE_DEMONSTRATION_TOKEN,
} from "../workers/text-to-lattice-lease/demonstrationProfile.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflowPath = resolve(root, ".github/workflows/pages.yml");

function workflowJob(workflow, name) {
  const block = new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z][a-z_-]*:\\n|$)`, "u")
    .exec(workflow)?.[1];
  assert.ok(block, `The actual workflow must contain ${name}.`);
  return block;
}

function workflowStep(job, name) {
  const marker = `      - name: ${name}\n`;
  const start = job.indexOf(marker);
  assert.ok(start >= 0, `The actual workflow must contain ${name}.`);
  const end = job.indexOf("\n      - ", start + marker.length);
  return job.slice(start, end < 0 ? undefined : end);
}

function workflowJobGuard(workflow, name, context) {
  const block = workflowJob(workflow, name);
  const guard = /^ {4}if: (.+)(?:\n|$)/mu.exec(block);
  assert.ok(guard, `${name} must have an explicit job guard.`);
  const expression = guard[1] === ">-"
    ? block.slice(guard.index + guard[0].length).split("\n")
      .filter((line, index, lines) => line.startsWith("      ")
        && lines.slice(0, index).every((prior) => prior.startsWith("      ")))
      .map((line) => line.trim()).join(" ")
    : guard[1];
  // Evaluate the workflow's actual finite boolean expressions, not a parallel
  // reimplementation of its routing. Fixture values use GitHub's typed inputs.
  const normalized = expression.replaceAll("needs.publication-boundary", "needs['publication-boundary']");
  if (!/\b(?:always|success|failure|cancelled)\(/u.test(expression)
    && workflowJobNeeds(workflow, name).some((need) => context.needs[need].result !== "success")) {
    return false;
  }
  return runInNewContext(`Boolean(${normalized})`, {
    ...context,
    always: () => true,
    contains: (collection, value) => collection.includes(value),
    fromJSON: JSON.parse,
  }, { timeout: 100 });
}

function workflowJobNeeds(workflow, name) {
  const block = workflowJob(workflow, name);
  const line = /^ {4}needs:(.*)$/mu.exec(block);
  assert.ok(line, `${name} must declare its dependencies.`);
  const inline = line[1].trim();
  if (inline) return inline.replace(/^\[|\]$/gu, "").split(",").map((value) => value.trim());
  const rest = block.slice(line.index + line[0].length + 1);
  return /^(?: {6}- [^\n]+\n)+/u.exec(rest)?.[0].trim().split("\n")
    .map((value) => value.trim().slice(2)) ?? [];
}

function workflowGuardContext({
  phase = "qualification-pending",
  restore = false,
  activate = false,
  deployServices = false,
  visitorMode = false,
  event = "workflow_dispatch",
  ref = "refs/heads/main",
  results = {},
} = {}) {
  const inputs = {
    restore_text_to_lattice_qualification: restore,
    activate_text_to_lattice_qualification: activate,
    deploy_text_to_lattice_services: deployServices,
    use_visitor_mode_for_g06: visitorMode,
  };
  let boundaryResult = ref === "refs/heads/main" ? "success" : "skipped";
  try {
    validateTextToLatticeQualificationOperation({
      LATTICE_OPERATION_EVENT: event,
      LATTICE_OPERATION_REF: ref,
      LATTICE_OPERATION_PHASE: phase,
      LATTICE_RESTORE_QUALIFICATION: String(restore),
      LATTICE_ACTIVATE_QUALIFICATION: String(activate),
      LATTICE_DEPLOY_SERVICES: String(deployServices),
      LATTICE_G06_VISITOR_MODE: String(visitorMode),
      GITHUB_RUN_ATTEMPT: "1",
    });
  } catch {
    boundaryResult = "failure";
  }
  const names = ["publication-boundary", "build", "build_qualification_rollback", "deploy_held",
    "deploy_text_to_lattice_services", "deploy", "wait_for_text_to_lattice_qualification_expiry",
    "restore_text_to_lattice_qualification_api", "expire_text_to_lattice_qualification_api", "enforce_text_to_lattice_held_api"];
  const needs = Object.fromEntries(names.map((name) => [name, {
    result: results[name] ?? (name === "publication-boundary" ? boundaryResult : "skipped"),
    outputs: {},
  }]));
  needs["publication-boundary"].outputs.release_phase = phase;
  needs.build_qualification_rollback.outputs = {
    held_pages_artifact_id: "123", held_pages_artifact_sha256: "a".repeat(64),
  };
  needs.deploy_text_to_lattice_services.outputs.qualification_cleanup_at = "2026-09-14T17:24:00.000Z";
  for (const name of ["restore_text_to_lattice_qualification_api", "expire_text_to_lattice_qualification_api", "enforce_text_to_lattice_held_api"]) {
    needs[name].outputs = { rollback_authorized: "true", held_api_verified: "true" };
  }
  return { github: { ref, event_name: event, event: { head_commit: { message: "" } } }, inputs, needs };
}
const mainConnectSources = [
  "'self'",
  "https://huggingface.co",
  "https://*.huggingface.co",
  "https://*.hf.co",
  "https://raw.githubusercontent.com",
];
const mainResourceDirectives = [
  ["connect-src", mainConnectSources],
  ["style-src", ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"]],
  ["font-src", ["'self'", "https://fonts.gstatic.com"]],
  ["img-src", ["'self'", "data:"]],
  ["worker-src", ["'self'"]],
  ["object-src", ["'none'"]],
  ["base-uri", ["'self'"]],
  ["form-action", ["'self'"]],
];
const mainPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "frame-src https://verify.hah.dev",
  ...mainResourceDirectives.map(([name, values]) => `${name} ${values.join(" ")}`),
].join("; ");
const mainPageUrls = new Set([
  "https://hah.dev/",
  "https://hah.dev/index.html",
  "https://hah.dev/resume/",
  "https://hah.dev/resume/index.html",
]);

const frameHeaders = {
  "Cache-Control": "no-store, max-age=0, no-transform",
  "Content-Security-Policy": "default-src 'none'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src data: https://challenges.cloudflare.com; frame-ancestors https://hah.dev; base-uri 'none'; form-action 'none'; object-src 'none'",
  "Cross-Origin-Resource-Policy": "same-site",
  "Origin-Agent-Cluster": "?1",
  "Permissions-Policy": "camera=(), document-domain=(), geolocation=(), microphone=(), payment=(), usb=()",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, nosnippet",
};

const leaseHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const typedLeaseAccept = "application/vnd.hah.text-to-lattice-lease.v1+json, application/json";
const typedChallenge = Object.freeze({
  protocol: "hah-text-to-lattice-lease",
  version: 1,
  type: "attestation-challenge",
  allowed: false,
});
const fixtureLeaseToken = `l1.${"A".repeat(32)}.1893456000000.${"B".repeat(43)}`;

const frameSources = new Map([
  ["https://verify.hah.dev/turnstile/", {
    path: "workers/text-to-lattice-attestation-frame/public/turnstile/index.html",
    contentType: "text/html; charset=utf-8",
  }],
  ["https://verify.hah.dev/turnstile/bridge.js", {
    path: "workers/text-to-lattice-attestation-frame/public/turnstile/bridge.js",
    contentType: "application/javascript; charset=utf-8",
  }],
  ["https://verify.hah.dev/turnstile/styles.css", {
    path: "workers/text-to-lattice-attestation-frame/public/turnstile/styles.css",
    contentType: "text/css; charset=utf-8",
  }],
]);

function jsonResponse(status, value, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

function fixtureFetch({
  mainPolicy: responseMainPolicy = mainPolicy,
  mutateMainHeaders = (headers) => headers,
  mutateFrameHeaders = (headers) => headers,
  mutateFrameSource = (source) => source,
  observeRequest = () => {},
} = {}) {
  return async (input, init = {}) => {
    const url = `${input}`;
    observeRequest(url, init);
    const frame = frameSources.get(url);
    if (frame) {
      const source = mutateFrameSource(await readFile(resolve(root, frame.path)), url);
      return new Response(source, {
        status: 200,
        headers: {
          ...mutateFrameHeaders({ ...frameHeaders }),
          "Content-Type": frame.contentType,
        },
      });
    }
    if (mainPageUrls.has(url)) {
      return new Response("resume", {
        status: 200,
        headers: mutateMainHeaders({
          "Cache-Control": "public, max-age=60, no-transform",
          "Content-Security-Policy": responseMainPolicy,
          "Permissions-Policy": "camera=(), document-domain=()",
        }, url),
      });
    }
    if (url !== "https://hah.dev/api/text-to-lattice/lease") {
      throw new Error("Unexpected fixture URL.");
    }

    const requestHeaders = new Headers(init.headers);
    if ((init.method ?? "GET") === "GET") {
      return new Response(null, {
        status: 405,
        headers: { ...leaseHeaders, Allow: "POST, PATCH, DELETE" },
      });
    }
    if (requestHeaders.get("Origin") !== "https://hah.dev") {
      return jsonResponse(403, {
        allowed: false,
        code: "same-origin-empty-request-required",
      }, leaseHeaders);
    }
    if (!requestHeaders.has("Cookie")) {
      return jsonResponse(requestHeaders.get("Accept") === typedLeaseAccept ? 200 : 428, {
        ...typedChallenge,
        code: "visitor-cookie-required",
        attestationSiteKey: CLOUDFLARE_DEMONSTRATION_SITE_KEY,
      }, {
        ...leaseHeaders,
        "Set-Cookie": "__Secure-hah-lattice-visitor=v1.fixture.signature; Max-Age=86400; Path=/api/text-to-lattice; Secure; HttpOnly; SameSite=Strict",
      });
    }
    if (
      init.method === "DELETE"
      && requestHeaders.get("Authorization") === `Bearer ${fixtureLeaseToken}`
    ) {
      return new Response(null, { status: 204, headers: leaseHeaders });
    }
    if (requestHeaders.get("X-Lattice-Attestation") === CLOUDFLARE_DEMONSTRATION_TOKEN) {
      return jsonResponse(200, {
        allowed: true,
        leaseToken: fixtureLeaseToken,
        expiresAt: 1893456000000,
        maximumExpiresAt: 1893456300000,
      }, leaseHeaders);
    }
    if (requestHeaders.has("X-Lattice-Attestation")) {
      return jsonResponse(403, {
        allowed: false,
        code: "attestation-rejected",
      }, leaseHeaders);
    }
    return jsonResponse(requestHeaders.get("Accept") === typedLeaseAccept ? 200 : 428, {
      ...typedChallenge,
      code: "attestation-required",
      attestationSiteKey: CLOUDFLARE_DEMONSTRATION_SITE_KEY,
    }, leaseHeaders);
  };
}

test("the Pages graph branches explicitly across held, qualification, and qualified phases", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /workflow_dispatch:[\s\S]*?deploy_text_to_lattice_services:[\s\S]*?type: boolean/u);
  assert.match(workflow, /activate_text_to_lattice_qualification:[\s\S]*?type: boolean/u);
  assert.match(
    workflow,
    /release_phase: \$\{\{ steps\.release-state\.outputs\.release_phase \}\}/u,
  );
  assert.match(
    workflow,
    /qualified_source_set_sha256: \$\{\{ steps\.release-state\.outputs\.qualified_source_set_sha256 \}\}/u,
  );
  assert.match(
    workflow,
    /release_phase == 'held' &&[\s\S]*?needs\.deploy_held\.result == 'success'[\s\S]*?github\.event_name == 'push' &&[\s\S]*?contains\(github\.event\.head_commit\.message, '\[deploy-text-to-lattice-services\]'\)[\s\S]*?github\.event_name == 'workflow_dispatch' &&[\s\S]*?inputs\.deploy_text_to_lattice_services == true[\s\S]*?release_phase == 'qualification-pending' &&[\s\S]*?github\.event_name == 'workflow_dispatch' &&[\s\S]*?inputs\.activate_text_to_lattice_qualification == true[\s\S]*?release_phase == 'qualified'/u,
  );
  const service = workflowJob(workflow, "deploy_text_to_lattice_services");
  // The single additional push predicate only restricts the staged release.
  // Keep the held service opt-in as the only positive push trigger.
  const tokenizerGuard = "      (\n        !(github.event_name == 'push' && github.repository == 'howardhayden/folio'"
    + " && github.ref == 'refs/heads/main' && github.event.before == '" + tokenizerBase
    + "' && contains(github.event.head_commit.message, '[lattice-long-prose]')) ||\n        (\n"
    + "          needs.publication-boundary.outputs.tokenizer_verified == 'success' &&";
  assert.ok(service.includes(tokenizerGuard));
  assert.equal([...service.replace(tokenizerGuard, "").matchAll(/github\.event_name == 'push'/gu)].length, 1);
  assert.match(workflow, /workers\/text-to-lattice-api\/wrangler\.jsonc/u);
  assert.match(
    workflow,
    /verify-text-to-lattice-secret-bindings\.mjs[\s\S]*?secret-bindings\.json/u,
  );
  assert.doesNotMatch(workflow, /--require-official-test-profile|--allow-official-test-keys/u);
  assert.doesNotMatch(workflow, /Deploy isolated verification frame|Deploy lease Worker|bootstrap-text-to-lattice-secrets|verify-text-to-lattice-services/u);
  assert.match(workflow, /\n  deploy_held:\n[\s\S]*?Deploy held Pages[\s\S]*?verify-text-to-lattice-held-pages\.mjs/u);
  assert.match(workflow, /\n  deploy:\n[\s\S]*?release_phase == 'qualified'[\s\S]*?activate_text_to_lattice_qualification == true/u);
  assert.match(workflow, /\n  enforce_text_to_lattice_held_api:\n[\s\S]*?Deploy held Text to Lattice API disposition/u);
  assert.match(
    workflow,
    /needs: \[publication-boundary, build, build_qualification_rollback, deploy_text_to_lattice_services\]/u,
  );
  assert.doesNotMatch(workflow, /^concurrency:/mu);
  assert.match(
    workflow,
    /deploy_text_to_lattice_services:[\s\S]*?concurrency:\s*\n\s*group: text-to-lattice-services\s*\n\s*cancel-in-progress: false/u,
  );
  assert.match(
    workflow,
    /deploy_held:[\s\S]*?concurrency:\s*\n\s*group: pages\s*\n\s*cancel-in-progress: false/u,
  );
  assert.match(
    workflow,
    /\n  deploy:\n[\s\S]*?concurrency:\s*\n\s*group: pages\s*\n\s*cancel-in-progress: false/u,
  );
});

test("deployment tooling and every action reference are immutable", async () => {
  const [workflow, packageSource, lockSource] = await Promise.all([
    readFile(workflowPath, "utf8"),
    readFile(resolve(root, "workers/package.json"), "utf8"),
    readFile(resolve(root, "workers/package-lock.json"), "utf8"),
  ]);
  const workerPackage = JSON.parse(packageSource);
  const workerLock = JSON.parse(lockSource);
  assert.equal(workerPackage.type, "module");
  assert.equal(workerPackage.devDependencies.wrangler, "4.143.1");
  assert.equal(workerLock.packages[""].devDependencies.wrangler, "4.143.1");
  assert.equal(workerLock.packages["node_modules/wrangler"].version, "4.143.1");
  assert.doesNotMatch(workflow, /\bnpx\b|cloudflare\/wrangler-action/iu);
  const actionReferences = [...workflow.matchAll(/^\s*- uses:\s*(\S+)/gmu)].map((match) => match[1]);
  assert.ok(actionReferences.length > 0);
  for (const reference of actionReferences) {
    assert.match(reference, /^[^@\s]+@[0-9a-f]{40}$/u);
  }
});

test("Cloudflare credentials remain protected and narrowly exposed", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /environment:\s*\n\s*name: text-to-lattice-production/u);
  assert.match(workflow, /CLOUDFLARE_ACCOUNT_ID: \$\{\{ vars\.CLOUDFLARE_ACCOUNT_ID \}\}/u);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_TEXT_TO_LATTICE_DEPLOY_TOKEN \}\}/u);
  assert.deepEqual(
    [...workflow.matchAll(/secrets\.([A-Z0-9_]+)/gu)].map((match) => match[1]).filter((value, index, all) => all.indexOf(value) === index),
    ["CLOUDFLARE_TEXT_TO_LATTICE_DEPLOY_TOKEN"],
  );
  for (const runtimeSecret of [
    "LEASE_CREDENTIAL_SECRET",
    "TURNSTILE_SECRET_KEY",
    "TURNSTILE_SITE_KEY",
    "VISITOR_COOKIE_SECRET",
  ]) {
    assert.doesNotMatch(workflow, new RegExp(runtimeSecret, "u"));
  }
});

test("the pinned Wrangler secret inventory uses its supported JSON flag", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /wrangler secret list --format json/u);
  assert.doesNotMatch(workflow, /wrangler secret list --json/u);
});

test("the service graph proves held publication, qualifies reversibly, and restores held on every failure boundary", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const heldPagesDeploy = workflow.indexOf("Deploy held Pages");
  const heldPagesVerify = workflow.indexOf("Verify the live public Pages artifact is held");
  const heldPreflight = workflow.indexOf("Verify live Pages is held before preactivation service mutation");
  const heldBootstrap = workflow.indexOf("Bootstrap held Text to Lattice API surface");
  const bindingInspect = workflow.indexOf("Inspect Text to Lattice API encrypted binding names before bootstrap");
  const secretBootstrap = workflow.indexOf("Preserve provider credential and bootstrap only a missing visitor-cookie secret");
  const bindingFinal = workflow.indexOf("Inspect final Text to Lattice API encrypted binding names");
  const bindingRequire = workflow.indexOf("Require the exact provider and visitor-cookie encrypted bindings");
  const apiDeploy = workflow.indexOf("Deploy bounded Text to Lattice API");
  const policyDeploy = workflow.indexOf("Deploy résumé response policy");
  const deploymentInspect = workflow.indexOf("Inspect deployed Worker versions");
  const preactivationRoutes = workflow.indexOf("Verify reversible preactivation route ownership");
  const activeVersionRead = workflow.indexOf("read-text-to-lattice-active-version.mjs --inspect-deployed", deploymentInspect);
  const activeVersionInspect = workflow.indexOf("wrangler versions view");
  const admissionEnvironment = workflow.indexOf("Verify deployed admission environment before live probes");
  const liveProbe = workflow.indexOf("Verify deployed Text to Lattice API boundary");
  const postLiveDeployment = workflow.indexOf("Inspect API deployment after live verification");
  const retirement = workflow.indexOf("Retire exact legacy entry surfaces only after qualification");
  const finalRoutes = workflow.indexOf("Verify exact active and retired Text to Lattice routes");
  const evidenceAssembly = workflow.indexOf("Assemble sanitized Text to Lattice deployment evidence");
  const postServiceGuard = workflow.indexOf("Require current main after service verification");
  const successfulRestoration = workflow.indexOf("Return successfully qualified held API to held mode");
  const rollback = workflow.indexOf("Roll back Text to Lattice API to held mode");
  const artifactUpload = workflow.indexOf("Retain sanitized Text to Lattice deployment evidence");
  const pagesDeploy = workflow.indexOf("Deploy interactive Pages");
  const heldEnforcementStart = workflow.indexOf("\n  enforce_text_to_lattice_held_api:\n");
  const heldEnforcement = workflow.slice(heldEnforcementStart);
  const apiDeployStep = workflow.slice(apiDeploy, policyDeploy);
  const policyDeployStep = workflow.slice(policyDeploy, deploymentInspect);
  const retirementStep = workflow.slice(retirement, finalRoutes);
  assert.ok(heldPagesDeploy > 0 && heldPagesDeploy < heldPagesVerify);
  assert.ok(heldPagesVerify < heldPreflight && heldPreflight < heldBootstrap);
  assert.ok(heldBootstrap < bindingInspect);
  assert.ok(bindingInspect < secretBootstrap);
  assert.ok(secretBootstrap < bindingFinal && bindingFinal < bindingRequire);
  assert.ok(bindingRequire < apiDeploy);
  assert.ok(apiDeploy < policyDeploy);
  assert.ok(policyDeploy < deploymentInspect);
  assert.ok(deploymentInspect < activeVersionRead);
  assert.ok(activeVersionRead < activeVersionInspect);
  assert.ok(activeVersionInspect < admissionEnvironment && admissionEnvironment < preactivationRoutes);
  assert.ok(preactivationRoutes < liveProbe);
  assert.ok(policyDeploy < liveProbe);
  assert.ok(liveProbe < postLiveDeployment && postLiveDeployment < retirement,
    "capture the post-live deployment before retirement or evidence assembly");
  assert.ok(retirement < finalRoutes && finalRoutes < evidenceAssembly);
  assert.ok(evidenceAssembly < postServiceGuard);
  assert.ok(postServiceGuard < successfulRestoration && successfulRestoration < rollback);
  assert.ok(rollback < artifactUpload);
  assert.ok(policyDeploy < pagesDeploy);
  assert.match(workflow, /needs\.deploy_held\.result == 'success'/u);
  assert.match(
    workflow,
    /needs: \[publication-boundary, build, build_qualification_rollback, deploy_held\]/u,
  );
  assert.match(workflow, /verify-text-to-lattice-held-pages\.mjs/u);
  assert.match(workflow, /bootstrap-text-to-lattice-api-secrets\.mjs/u);
  assert.match(workflow, /node scripts\/verify-text-to-lattice-api-production\.mjs/u);
  assert.match(
    apiDeployStep,
    /if \[\[ "\$RELEASE_PHASE" != "qualified" \]\]; then[\s\S]*?--var "LATTICE_QUALIFICATION_EXPIRES_AT:\$QUALIFICATION_EXPIRES_AT"[\s\S]*?else[\s\S]*?wrangler deploy \\\n\s+--config workers\/text-to-lattice-api\/wrangler\.jsonc/u,
  );
  assert.equal(
    (apiDeployStep.match(/LATTICE_QUALIFICATION_EXPIRES_AT:/gu) ?? []).length,
    1,
    "qualified deployment must omit the expiring qualification binding",
  );
  assert.match(
    policyDeployStep,
    /if: \$\{\{ needs\.publication-boundary\.outputs\.release_phase != 'qualified' \}\}[\s\S]*?wrangler deploy/u,
  );
  assert.match(
    retirementStep,
    /if: \$\{\{ needs\.publication-boundary\.outputs\.release_phase == 'qualified' \}\}[\s\S]*?retire-text-to-lattice-legacy-surfaces\.mjs[\s\S]*?--apply[\s\S]*?retirement\.json/u,
  );
  assert.equal(workflow.match(/--apply/gu)?.length, 1);
  assert.match(workflow, /wrangler versions view "\$API_VERSION_ID" --json/u);
  assert.match(workflow, /--api-version[\s\S]*?text-to-lattice-api-version\.raw\.json/u);
  const admissionEnvironmentStep = workflow.slice(admissionEnvironment, preactivationRoutes);
  const liveProbeStep = workflow.slice(liveProbe, postLiveDeployment);
  const postLiveDeploymentStep = workflow.slice(postLiveDeployment, retirement);
  assert.match(liveProbeStep, /LATTICE_REQUIRE_ADMISSION_EVIDENCE: \$\{\{ needs\.publication-boundary\.outputs\.release_phase != 'qualified' \}\}/u);
  assert.match(admissionEnvironmentStep, /--inspect-api-environment/u);
  assert.match(admissionEnvironmentStep, /--api-deployment "\$RUNNER_TEMP\/text-to-lattice-api-deployment\.raw\.json"/u);
  assert.match(admissionEnvironmentStep, /--api-version "\$RUNNER_TEMP\/text-to-lattice-api-version\.raw\.json"/u);
  assert.match(admissionEnvironmentStep, /--output "\$RUNNER_TEMP\/text-to-lattice-deployment-evidence\/api-environment-before\.json"/u);
  assert.match(admissionEnvironmentStep, /if \[\[ "\$RELEASE_PHASE" != "qualified" \]\]; then[\s\S]*?--qualification-expires-at/u);
  assert.match(postLiveDeploymentStep, /CLOUDFLARE_ACCOUNT_ID:[\s\S]*?CLOUDFLARE_API_TOKEN:/u);
  assert.match(postLiveDeploymentStep, /--expected-deployment "\$RUNNER_TEMP\/text-to-lattice-api-deploy\.jsonl"[\s\S]*?--expected-upload "\$RUNNER_TEMP\/long-prose-upload\.jsonl"[\s\S]*?read-text-to-lattice-active-version\.mjs --inspect-deployed[\s\S]*?"\$\{EXPECTED\[@\]\}"[\s\S]*?--config workers\/text-to-lattice-api\/wrangler\.jsonc[\s\S]*?text-to-lattice-api-deployment-after\.raw\.json/u);
  assert.match(postLiveDeploymentStep, /wrangler versions view "\$API_VERSION_ID" --json/u);
  assert.match(postLiveDeploymentStep, /--api-version "\$RUNNER_TEMP\/text-to-lattice-api-version-after\.raw\.json"/u);
  assert.match(postLiveDeploymentStep, /--inspect-api-environment/u);
  assert.match(postLiveDeploymentStep, /--output "\$RUNNER_TEMP\/text-to-lattice-deployment-evidence\/api-environment-after\.json"/u);
  for (const step of [admissionEnvironmentStep, postLiveDeploymentStep]) {
    assert.match(step, /CLOUDFLARE_ACCOUNT_ID:[\s\S]*?CLOUDFLARE_API_TOKEN:/u);
    assert.match(step, /--qualified-source-set-sha256 "\$\{\{ needs\.build\.outputs\.qualified_source_set_sha256 \}\}"/u);
  }
  assert.doesNotMatch(postLiveDeploymentStep, /if:.*always\(/u);
  const assemblyStep = workflow.slice(evidenceAssembly, postServiceGuard);
  assert.match(assemblyStep, /--api-environment-before "\$RUNNER_TEMP\/text-to-lattice-deployment-evidence\/api-environment-before\.json"/u);
  assert.match(assemblyStep, /--api-environment-after "\$RUNNER_TEMP\/text-to-lattice-deployment-evidence\/api-environment-after\.json"/u);
  assert.match(assemblyStep, /--api-deployment-after "\$RUNNER_TEMP\/text-to-lattice-api-deployment-after\.raw\.json"/u);
  assert.match(workflow, /node scripts\/build-text-to-lattice-deployment-evidence\.mjs/u);
  assert.match(workflow, /pages_artifact_id: \$\{\{ steps\.pages-artifact\.outputs\.artifact_id \}\}/u);
  assert.match(workflow, /site_artifact_sha256: \$\{\{ steps\.site-artifact\.outputs\.sha256 \}\}/u);
  assert.match(
    workflow,
    /qualified_source_set_sha256: \$\{\{ steps\.verified-source-state\.outputs\.qualified_source_set_sha256 \}\}/u,
  );
  assert.match(workflow, /hash-regular-file-sha256\.mjs[\s\S]*?"\$RUNNER_TEMP\/artifact\.tar"[\s\S]*?--github-output/u);
  assert.match(workflow, /actions: read[\s\S]*?resolve-github-actions-job-id\.mjs[\s\S]*?--job-name[\s\S]*?"Qualify or verify Text to Lattice services"/u);
  assert.match(workflow, /--service-job-id[\s\S]*?"\$\{\{ steps\.service-job\.outputs\.service_job_id \}\}"/u);
  assert.match(workflow, /--pages-artifact-id[\s\S]*?"\$\{\{ needs\.build\.outputs\.pages_artifact_id \}\}"/u);
  assert.match(workflow, /--site-artifact-sha256[\s\S]*?"\$\{\{ needs\.build\.outputs\.site_artifact_sha256 \}\}"/u);
  assert.match(workflow, /--qualified-source-set-sha256[\s\S]*?"\$\{\{ needs\.build\.outputs\.qualified_source_set_sha256 \}\}"/u);
  assert.match(workflow, /workers\/text-to-lattice-api\/held\.js/u);
  assert.match(workflow, /node scripts\/verify-text-to-lattice-held-api\.mjs/u);
  assert.match(
    workflow,
    /Return successfully qualified held API to held mode[\s\S]*?if: \$\{\{ success\(\) && needs\.publication-boundary\.outputs\.release_phase == 'held' \}\}[\s\S]*?workers\/text-to-lattice-api\/held\.js/u,
  );
  assert.match(
    workflow,
    /Require current main before failure rollback[\s\S]*?id: current-main-before-failure-rollback[\s\S]*?if: \$\{\{ failure\(\) \|\| cancelled\(\) \}\}[\s\S]*?run: node scripts\/verify-current-main-sha\.mjs[\s\S]*?Roll back Text to Lattice API to held mode[\s\S]*?\(failure\(\) \|\| cancelled\(\)\) &&[\s\S]*?steps\.current-main-before-failure-rollback\.outcome == 'success'/u,
  );
  assert.match(
    workflow,
    /if: \$\{\{ \(failure\(\) \|\| cancelled\(\)\) && steps\.held-api-rollback\.outcome == 'success' \}\}/u,
  );
  assert.doesNotMatch(workflow, /steps\.deploy-lattice-api\.outputs\.attempted == 'true'/u);
  assert.match(workflow, /enforce_text_to_lattice_held_api:[\s\S]*?needs\.deploy\.result != 'success'[\s\S]*?Require current main immediately before held API enforcement[\s\S]*?Deploy held Text to Lattice API disposition/u);
  assert.match(
    heldEnforcement,
    /Verify live held Pages before routine API enforcement[\s\S]*?continue-on-error: true[\s\S]*?needs\.deploy_held\.result == 'success'[\s\S]*?release_phase == 'qualification-pending' &&[\s\S]*?needs\.deploy_text_to_lattice_services\.result == 'skipped'[\s\S]*?verify-text-to-lattice-held-pages\.mjs/u,
  );
  assert.match(
    heldEnforcement,
    /sole Cloudflare mutation below is the emergency fail-closed API shutdown/u,
  );
  assert.equal((heldEnforcement.match(/wrangler deploy(?:\s|$)/gmu) ?? []).length, 1,
    "publication failure cleanup may only shut down the API");
  assert.match(heldEnforcement, /wrangler deploy[\s\S]*?workers\/text-to-lattice-api\/held\.js/u);
  assert.doesNotMatch(heldEnforcement, /secret bulk|retire-text-to-lattice-legacy-surfaces\.mjs|--apply/u);
  assert.match(workflow, /if: \$\{\{ always\(\) \}\}[\s\S]*?actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/u);
  assert.doesNotMatch(workflow, /text-to-lattice-attestation-frame\/wrangler\.jsonc|text-to-lattice-lease\/wrangler\.jsonc/u);
});

test("deployment evidence receives one source identity recomputed after full release verification", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const publicationStart = workflow.indexOf("\n  publication-boundary:\n");
  const buildStart = workflow.indexOf("\n  build:\n", publicationStart);
  const serviceStart = workflow.indexOf("\n  deploy_text_to_lattice_services:\n", buildStart);
  const deployStart = workflow.indexOf("\n  deploy:\n", serviceStart);
  const publication = workflow.slice(publicationStart, buildStart);
  const build = workflow.slice(buildStart, serviceStart);
  const service = workflow.slice(serviceStart, deployStart);

  assert.match(
    publication,
    /qualified_source_set_sha256: \$\{\{ steps\.release-state\.outputs\.qualified_source_set_sha256 \}\}[\s\S]*?id: release-state[\s\S]*?read-text-to-lattice-release-state\.mjs/u,
  );
  assert.match(
    build,
    /qualified_source_set_sha256: \$\{\{ steps\.verified-source-state\.outputs\.qualified_source_set_sha256 \}\}/u,
  );
  const fullReleaseVerification = build.indexOf("run: npm run release:lattice:verify:site");
  const verifiedSourceExport = build.indexOf("id: verified-source-state");
  const artifactUpload = build.indexOf("- name: Upload Pages artifact");
  assert.ok(
    fullReleaseVerification >= 0
      && verifiedSourceExport > fullReleaseVerification
      && artifactUpload > verifiedSourceExport,
    "the build may export its digest only after full source/site verification and before artifact upload",
  );
  assert.match(
    service,
    /Require one fully verified candidate source identity[\s\S]*?BUILD_SOURCE_SHA256: \$\{\{ needs\.build\.outputs\.qualified_source_set_sha256 \}\}[\s\S]*?PUBLICATION_SOURCE_SHA256: \$\{\{ needs\.publication-boundary\.outputs\.qualified_source_set_sha256 \}\}[\s\S]*?BUILD_SOURCE_SHA256 !== process\.env\.PUBLICATION_SOURCE_SHA256/u,
  );
  assert.ok(
    service.indexOf("Require one fully verified candidate source identity")
      < service.indexOf("Install pinned Worker deployment tooling"),
    "source-identity disagreement must stop before any deployment tooling or Cloudflare mutation",
  );
  assert.match(
    service,
    /--qualified-source-set-sha256 "\$\{\{ needs\.build\.outputs\.qualified_source_set_sha256 \}\}"/u,
  );
});

test("qualification activation is evidence-bound and cleans up API before held Pages", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const rollbackStart = workflow.indexOf("\n  build_qualification_rollback:\n");
  const serviceStart = workflow.indexOf("\n  deploy_text_to_lattice_services:\n");
  const activePagesStart = workflow.indexOf("\n  deploy:\n", serviceStart);
  const waitStart = workflow.indexOf("\n  wait_for_text_to_lattice_qualification_expiry:\n", activePagesStart);
  const apiCleanupStart = workflow.indexOf("\n  expire_text_to_lattice_qualification_api:\n", waitStart);
  const pagesCleanupStart = workflow.indexOf("\n  expire_text_to_lattice_qualification_pages:\n", apiCleanupStart);
  const enforcementStart = workflow.indexOf("\n  enforce_text_to_lattice_held_api:\n", pagesCleanupStart);
  assert.ok(
    rollbackStart > 0 && serviceStart > rollbackStart && activePagesStart > serviceStart
      && waitStart > activePagesStart && apiCleanupStart > waitStart
      && pagesCleanupStart > apiCleanupStart && enforcementStart > pagesCleanupStart,
  );

  const rollback = workflow.slice(rollbackStart, serviceStart);
  const service = workflow.slice(serviceStart, activePagesStart);
  const activePages = workflow.slice(activePagesStart, waitStart);
  const waitJob = workflow.slice(waitStart, apiCleanupStart);
  const apiCleanup = workflow.slice(apiCleanupStart, pagesCleanupStart);
  const pagesCleanup = workflow.slice(pagesCleanupStart, enforcementStart);
  const enforcement = workflow.slice(enforcementStart);

  assert.match(rollback, /github\.event_name == 'workflow_dispatch'[\s\S]*?inputs\.activate_text_to_lattice_qualification == true/u);
  assert.match(rollback, /fetch-depth: 2[\s\S]*?git worktree add --detach[\s\S]*?"\$GITHUB_SHA\^"/u);
  assert.match(rollback, /ROLLBACK_RELEASE_PHASE !== "held"[\s\S]*?ROLLBACK_PUBLIC_CLIENT_STATUS !== "held"/u);
  assert.match(rollback, /working-directory: \$\{\{ runner\.temp \}\}\/text-to-lattice-held-rollback-source[\s\S]*?npm run build:pages/u);
  assert.match(rollback, /Require current main before held rollback artifact upload[\s\S]*?Upload verified held Pages rollback artifact/u);
  assert.match(rollback, /name: text-to-lattice-held-rollback-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/u);

  assert.match(service, /release_phase == 'qualification-pending'[\s\S]*?needs\.build_qualification_rollback\.result == 'success'[\s\S]*?outputs\.held_pages_artifact_id != ''[\s\S]*?outputs\.held_pages_artifact_sha256 != ''[\s\S]*?inputs\.activate_text_to_lattice_qualification == true/u);
  assert.match(service, /Establish the absolute bounded active-service expiry[\s\S]*?release_phase != 'qualified'[\s\S]*?Require current main before active API deployment[\s\S]*?Deploy bounded Text to Lattice API/u);
  assert.match(service, /if \[\[ "\$RELEASE_PHASE" != "qualified" \]\]; then[\s\S]*?--var "LATTICE_QUALIFICATION_EXPIRES_AT:\$QUALIFICATION_EXPIRES_AT"/u);
  assert.match(service, /if \[\[ "\$RELEASE_PHASE" != "qualified" \]\]; then[\s\S]*?--qualification-expires-at "\$QUALIFICATION_EXPIRES_AT"/u);
  assert.match(service, /Retire exact legacy entry surfaces only after qualification[\s\S]*?release_phase == 'qualified'/u);
  assert.match(activePages, /needs\.build_qualification_rollback\.result == 'success'[\s\S]*?outputs\.held_pages_artifact_id != ''[\s\S]*?outputs\.held_pages_artifact_sha256 != ''[\s\S]*?inputs\.activate_text_to_lattice_qualification == true/u);

  assert.doesNotMatch(waitJob, /^\s*environment:|^\s*concurrency:/mu);
  assert.match(waitJob, /plan-text-to-lattice-qualification-window\.mjs[\s\S]*?--wait-until[\s\S]*?qualification_cleanup_at/u);
  assert.match(apiCleanup, /contains\(fromJSON\('\["success", "failure", "cancelled"\]'\), needs\.wait_for_text_to_lattice_qualification_expiry\.result\)/u);
  assert.match(apiCleanup, /Require current main before bounded qualification API shutdown[\s\S]*?Deploy held API at the bounded qualification cleanup point[\s\S]*?workers\/text-to-lattice-api\/held\.js[\s\S]*?verify-text-to-lattice-held-api\.mjs/u);
  assert.doesNotMatch(apiCleanup, /actions\/deploy-pages@|retire-text-to-lattice-legacy-surfaces\.mjs|--apply/u);
  assert.match(pagesCleanup, /outputs\.held_pages_artifact_id != ''[\s\S]*?outputs\.held_pages_artifact_sha256 != ''[\s\S]*?needs\.expire_text_to_lattice_qualification_api\.outputs\.held_api_verified == 'true'/u);
  assert.match(pagesCleanup, /Require current main before bounded qualification Pages rollback[\s\S]*?actions\/deploy-pages@[\s\S]*?artifact_name: text-to-lattice-held-rollback-[\s\S]*?verify-text-to-lattice-held-pages\.mjs/u);
  assert.doesNotMatch(pagesCleanup, /wrangler deploy|retire-text-to-lattice-legacy-surfaces\.mjs|--apply/u);
  assert.match(enforcement, /needs\.publication-boundary\.result != 'success'/u);
  assert.match(enforcement, /needs\.deploy\.result != 'success'/u);
});

test("immediate rollback routes only held API and parent-artifact work before proved Pages restoration", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const context = workflowGuardContext({ restore: true });
  assert.deepEqual(workflowJobNeeds(workflow, "restore_text_to_lattice_qualification_api"), ["publication-boundary"]);
  for (const result of ["skipped", "failure", "cancelled"]) {
    context.needs.build_qualification_rollback.result = result;
    assert.equal(workflowJobGuard(workflow, "restore_text_to_lattice_qualification_api", context), true);
    assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), false);
  }
  for (const name of ["build", "deploy_held", "deploy_text_to_lattice_services", "deploy",
    "wait_for_text_to_lattice_qualification_expiry", "expire_text_to_lattice_qualification_api"]) {
    assert.equal(workflowJobGuard(workflow, name, context), false, name);
  }
  assert.equal(workflowJobGuard(workflow, "build_qualification_rollback", context), true);
  context.needs.build_qualification_rollback.result = "success";
  context.needs.restore_text_to_lattice_qualification_api.result = "success";
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), true);
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), false);
  for (const field of ["held_pages_artifact_id", "held_pages_artifact_sha256"]) {
    const original = context.needs.build_qualification_rollback.outputs[field];
    context.needs.build_qualification_rollback.outputs[field] = "";
    assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), false, field);
    context.needs.build_qualification_rollback.outputs[field] = original;
  }
  for (const field of ["rollback_authorized", "held_api_verified"]) {
    context.needs.restore_text_to_lattice_qualification_api.outputs[field] = "false";
    assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), false, field);
    context.needs.restore_text_to_lattice_qualification_api.outputs[field] = "true";
  }
  context.needs.restore_text_to_lattice_qualification_api.result = "failure";
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), true);
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), false);
});

test("mixed, wrong-phase, and wrong-event restore operations cannot open active paths or restore Pages", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const candidates = [{ activate: true }, { deployServices: true }, { activate: true, deployServices: true },
    { phase: "held" }, { phase: "qualified" }, { event: "push" }, { ref: "refs/heads/other" }];
  for (const options of candidates) {
    const context = workflowGuardContext({ restore: true, ...options });
    for (const name of ["build", "build_qualification_rollback", "restore_text_to_lattice_qualification_api",
      "deploy_held", "deploy_text_to_lattice_services", "deploy", "wait_for_text_to_lattice_qualification_expiry",
      "expire_text_to_lattice_qualification_api", "expire_text_to_lattice_qualification_pages"]) {
      assert.equal(workflowJobGuard(workflow, name, context), false, `${name}: ${JSON.stringify(options)}`);
    }
    assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context),
      context.github.ref === "refs/heads/main", "invalid publication retains only current-main fail-closed enforcement");
  }
});

test("ordinary qualification activation preserves its build, service, deployment, and timed cleanup routes", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const context = workflowGuardContext({ activate: true, results: {
    build: "success", build_qualification_rollback: "success", deploy_text_to_lattice_services: "success", deploy: "success",
  } });
  for (const name of ["build", "build_qualification_rollback", "deploy_text_to_lattice_services", "deploy",
    "wait_for_text_to_lattice_qualification_expiry"]) {
    assert.equal(workflowJobGuard(workflow, name, context), true, name);
  }
  assert.equal(workflowJobGuard(workflow, "restore_text_to_lattice_qualification_api", context), false);
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), false);
  for (const result of ["success", "failure", "cancelled", "skipped"]) {
    context.needs.wait_for_text_to_lattice_qualification_expiry.result = result;
    assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_api", context), result !== "skipped", result);
  }
  context.needs.wait_for_text_to_lattice_qualification_expiry.result = "cancelled";
  context.needs.deploy_text_to_lattice_services.result = "failure";
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_api", context), false);
  context.needs.deploy_text_to_lattice_services.result = "success";
  context.needs.deploy.result = "failure";
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_api", context), false);
  context.needs.deploy.result = "success";
  context.needs.expire_text_to_lattice_qualification_api.result = "success";
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), true);
  context.needs.expire_text_to_lattice_qualification_api.outputs.held_api_verified = "false";
  assert.equal(workflowJobGuard(workflow, "expire_text_to_lattice_qualification_pages", context), false);
});

test("operator-ended G06 activation completes without a timer or scheduled restoration", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const service = workflowJob(workflow, "deploy_text_to_lattice_services");
  const expiry = workflowStep(service, "Establish the absolute bounded active-service expiry");
  assert.match(expiry, /release_phase != 'qualified' && inputs\.use_visitor_mode_for_g06 != true/u);
  const context = workflowGuardContext({ activate: true, visitorMode: true, results: {
    build: "success", build_qualification_rollback: "success", deploy_text_to_lattice_services: "success", deploy: "success",
  } });
  for (const name of ["build", "build_qualification_rollback", "deploy_text_to_lattice_services", "deploy"]) {
    assert.equal(workflowJobGuard(workflow, name, context), true, name);
  }
  // Even stale cleanup outputs or an unexpected prior success cannot select a timer.
  context.needs.wait_for_text_to_lattice_qualification_expiry.result = "success";
  context.needs.expire_text_to_lattice_qualification_api.result = "success";
  for (const name of ["wait_for_text_to_lattice_qualification_expiry", "expire_text_to_lattice_qualification_api",
    "expire_text_to_lattice_qualification_pages", "restore_text_to_lattice_qualification_api", "enforce_text_to_lattice_held_api"]) {
    assert.equal(workflowJobGuard(workflow, name, context), false, name);
  }
  assert.match(service, /LATTICE_REQUIRE_ADMISSION_EVIDENCE: \$\{\{ needs\.publication-boundary\.outputs\.release_phase != 'qualified' \}\}/u);
  assert.match(service, /LATTICE_CANARY_REQUEST_MODE: \$\{\{ inputs\.use_visitor_mode_for_g06 && 'auto' \|\| 'operative' \}\}/u);
});

test("operator-ended activation failure restores authenticated held Pages only after verified API enforcement", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const pagesJob = "expire_text_to_lattice_qualification_pages";
  const enforcementJob = "enforce_text_to_lattice_held_api";
  assert.ok(workflowJobNeeds(workflow, pagesJob).includes(enforcementJob));
  for (const failed of ["deploy_text_to_lattice_services", "deploy"]) {
    for (const result of ["failure", "cancelled"]) {
      const context = workflowGuardContext({ activate: true, visitorMode: true, results: {
        build: "success", build_qualification_rollback: "success", deploy_text_to_lattice_services: "success", deploy: "success",
        [failed]: result,
      } });
      assert.equal(workflowJobGuard(workflow, enforcementJob, context), true);
      assert.equal(workflowJobGuard(workflow, pagesJob, context), false, "API proof has not completed");
      context.needs[enforcementJob].result = "success";
      assert.equal(workflowJobGuard(workflow, pagesJob, context), true);
      for (const field of ["rollback_authorized", "held_api_verified"]) {
        context.needs[enforcementJob].outputs[field] = "false";
        assert.equal(workflowJobGuard(workflow, pagesJob, context), false, field);
        context.needs[enforcementJob].outputs[field] = "true";
      }
      for (const field of ["held_pages_artifact_id", "held_pages_artifact_sha256"]) {
        const saved = context.needs.build_qualification_rollback.outputs[field];
        context.needs.build_qualification_rollback.outputs[field] = "";
        assert.equal(workflowJobGuard(workflow, pagesJob, context), false, field);
        context.needs.build_qualification_rollback.outputs[field] = saved;
      }
      for (const apiResult of ["failure", "cancelled", "skipped"]) {
        context.needs[enforcementJob].result = apiResult;
        assert.equal(workflowJobGuard(workflow, pagesJob, context), false, apiResult);
      }
      context.needs[enforcementJob].result = "success";
      context.inputs.use_visitor_mode_for_g06 = false;
      assert.equal(workflowJobGuard(workflow, pagesJob, context), false, "no change to legacy failure routing");
    }
  }
  const enforcement = workflowJob(workflow, enforcementJob);
  assert.match(enforcement, /rollback_authorized: \$\{\{ steps\.current-main-before-enforced-api\.outcome == 'success' \}\}/u);
  assert.match(enforcement, /held_api_verified: \$\{\{ steps\.enforced-held-api-verification\.outcome == 'success' \}\}/u);
  assert.match(enforcement, /id: current-main-before-enforced-api[\s\S]*?verify-current-main-sha\.mjs[\s\S]*?workers\/text-to-lattice-api\/held\.js[\s\S]*?id: enforced-held-api-verification[\s\S]*?verify-text-to-lattice-held-api\.mjs/u);
  assert.doesNotMatch(enforcement, /LATTICE_QUALIFICATION_MODE|LATTICE_QUALIFICATION_EXPIRES_AT|CANARY_REQUEST_MODE/u);
});

test("the complete deployment job dependency graph remains acyclic", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const names = [...workflow.slice(workflow.indexOf("\njobs:\n")).matchAll(/^ {2}([a-z][a-z_-]*):$/gmu)].map((match) => match[1]);
  const visited = new Set();
  function visit(name, ancestors = new Set()) {
    assert.ok(names.includes(name), `Unknown job ${name}`);
    assert.ok(!ancestors.has(name), `Dependency cycle at ${name}`);
    if (visited.has(name)) return;
    const job = workflowJob(workflow, name);
    for (const dependency of /^ {4}needs:/mu.test(job) ? workflowJobNeeds(workflow, name) : []) {
      visit(dependency, new Set([...ancestors, name]));
    }
    visited.add(name);
  }
  for (const name of names) visit(name);
});

test("actual deployment and all evidence shell invocations pass exclusive qualification arguments", async (context) => {
  const workflow = await readFile(workflowPath, "utf8");
  const service = workflowJob(workflow, "deploy_text_to_lattice_services");
  const scratch = await mkdtemp(resolve(tmpdir(), "lattice-workflow-mode-"));
  context.after(() => rm(scratch, { recursive: true, force: true }));
  const stepNames = ["Deploy bounded Text to Lattice API", "Verify deployed admission environment before live probes",
    "Inspect API deployment after live verification", "Assemble sanitized Text to Lattice deployment evidence"];
  assert.equal((service.match(/node scripts\/build-text-to-lattice-deployment-evidence\.mjs/gu) ?? []).length, 3,
    "every environment prereq and final index call is exercised");
  for (const [phase, visitorMode, expected] of [
    ["qualification-pending", "true", "operator-ended"],
    ["qualification-pending", "false", "timed"],
    ["held", "false", "timed"],
    ["qualified", "false", "production"],
  ]) {
    for (const [index, name] of stepNames.entries()) {
      const step = workflowStep(service, name);
      assert.ok(step.includes("LATTICE_G06_VISITOR_MODE: ${{ inputs.use_visitor_mode_for_g06 }}"));
      const actualShell = step.split("        run: |\n")[1];
      assert.ok(actualShell, name);
      // Execute the real branching/argv with inert command substitutes only.
      // No executable from the checkout or any deployment endpoint is invoked.
      const script = actualShell.replace(/^ {10}/gmu, "")
        .replaceAll("./workers/node_modules/.bin/wrangler", "recordWrangler")
        .replace(/\$\{\{[^}]+\}\}/gu, "fixture-identity");
      const callsPath = resolve(scratch, `${phase}-${visitorMode}-${index}.calls`);
      execFileSync("bash", ["-e", "-o", "pipefail", "-c", `
        record() { printf '%s\\0' "$@" >> "$CALLS"; printf '\\0' >> "$CALLS"; }
        recordWrangler() { record wrangler "$@"; }
        node() { record node "$@"; if [[ "$1" == scripts/read-text-to-lattice-active-version.mjs ]]; then printf 'fixture-version'; fi; }
        ${script}
      `], { cwd: scratch, env: { PATH: process.env.PATH, CALLS: callsPath, RUNNER_TEMP: scratch,
        RELEASE_PHASE: phase, LATTICE_G06_VISITOR_MODE: visitorMode,
        QUALIFICATION_EXPIRES_AT: "2026-09-14T17:30:00.000Z" }, timeout: 5000 });
      const calls = (await readFile(callsPath, "utf8")).split("\0\0").filter(Boolean).map((row) => row.split("\0"));
      const selected = index === 0 ? calls.filter((row) => row[0] === "wrangler")
        : calls.filter((row) => row[1] === "scripts/build-text-to-lattice-deployment-evidence.mjs");
      assert.equal(selected.length, 1, `${phase}/${name}: one actual operation`);
      const args = selected[0];
      if (index === 0) {
        const vars = args.flatMap((value, i) => value === "--var" ? [args[i + 1]] : []);
        assert.deepEqual(vars, expected === "operator-ended" ? ["LATTICE_QUALIFICATION_MODE:operator-ended"]
          : expected === "timed" ? ["LATTICE_QUALIFICATION_EXPIRES_AT:2026-09-14T17:30:00.000Z"] : []);
      } else {
        assert.equal(args.includes("--qualification-mode"), expected === "operator-ended");
        assert.equal(args.includes("--qualification-expires-at"), expected === "timed");
        if (expected === "operator-ended") assert.equal(args[args.indexOf("--qualification-mode") + 1], "operator-ended");
        if (expected === "timed") assert.equal(args[args.indexOf("--qualification-expires-at") + 1], "2026-09-14T17:30:00.000Z");
      }
    }
  }
});

test("ordinary held and qualified publication guards retain their existing routes", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const held = workflowGuardContext({ phase: "held", results: { build: "success", deploy_held: "success" } });
  assert.equal(workflowJobGuard(workflow, "deploy_held", held), true);
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", held), true);
  assert.equal(workflowJobGuard(workflow, "deploy_text_to_lattice_services", held), false);
  held.inputs.deploy_text_to_lattice_services = true;
  assert.equal(workflowJobGuard(workflow, "deploy_text_to_lattice_services", held), true);
  const qualified = workflowGuardContext({ phase: "qualified", results: { build: "success", deploy_text_to_lattice_services: "success" } });
  assert.equal(workflowJobGuard(workflow, "deploy_text_to_lattice_services", qualified), true);
  assert.equal(workflowJobGuard(workflow, "deploy", qualified), true);
  assert.equal(workflowJobGuard(workflow, "restore_text_to_lattice_qualification_api", qualified), false);
  assert.equal(workflowJobGuard(workflow, "wait_for_text_to_lattice_qualification_expiry", qualified), false);
});

test("manual and timed rollback retain current-main mutation guards and bounded sanitized receipts", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const boundary = workflowJob(workflow, "publication-boundary");
  assert.match(boundary, /LATTICE_RESTORE_QUALIFICATION: \$\{\{ inputs\.restore_text_to_lattice_qualification \}\}/u);
  assert.match(boundary, /plan-text-to-lattice-qualification-window\.mjs --validate-operation/u);
  const manual = workflowJob(workflow, "restore_text_to_lattice_qualification_api");
  assert.match(manual, /Require current main before immediate qualification API shutdown[\s\S]*?verify-current-main-sha\.mjs[\s\S]*?Immediately deploy held qualification API[\s\S]*?workers\/text-to-lattice-api\/held\.js[\s\S]*?verify-text-to-lattice-held-api\.mjs/u);
  assert.equal((manual.match(/wrangler deploy(?:\s|$)/gu) ?? []).length, 1);
  assert.doesNotMatch(manual, /build:pages|node --test|LATTICE_QUALIFICATION_EXPIRES_AT|--qualification-expires-at|actions\/deploy-pages@/u);
  assert.match(manual, /text-to-lattice-qualification-restore-api-[\s\S]*?include-hidden-files: false[\s\S]*?retention-days: 7/u);
  const pages = workflowJob(workflow, "expire_text_to_lattice_qualification_pages");
  assert.match(pages, /Require current main before bounded qualification Pages rollback[\s\S]*?verify-current-main-sha\.mjs[\s\S]*?actions\/deploy-pages@/u);
  assert.match(pages, /Retain verified qualification Pages restoration evidence[\s\S]*?steps\.restored-held-pages-verification\.outcome == 'success'[\s\S]*?held-pages\.json[\s\S]*?if-no-files-found: error[\s\S]*?retention-days: 7/u);
});

test("the visitor-mode canary opt-in belongs only to an original manual G06 activation", async () => {
  const workflow = await readFile(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  assert.match(workflow, /use_visitor_mode_for_g06:\n[^\n]+\n +required: false\n +default: false\n +type: boolean/u);
  assert.ok(workflow.includes("LATTICE_G06_VISITOR_MODE: ${{ inputs.use_visitor_mode_for_g06 }}"));
  assert.ok(workflow.includes("LATTICE_CANARY_REQUEST_MODE: ${{ inputs.use_visitor_mode_for_g06 && 'auto' || 'operative' }}"));
  const activation = { LATTICE_G06_VISITOR_MODE: "true", LATTICE_ACTIVATE_QUALIFICATION: "true",
    LATTICE_OPERATION_EVENT: "workflow_dispatch", LATTICE_OPERATION_REF: "refs/heads/main",
    LATTICE_OPERATION_PHASE: "qualification-pending", GITHUB_RUN_ATTEMPT: "1" };
  assert.equal(validateTextToLatticeQualificationOperation(activation), "ordinary");
  for (const [field, values] of Object.entries({
    LATTICE_OPERATION_EVENT: ["push"], LATTICE_OPERATION_REF: ["refs/heads/other"],
    LATTICE_OPERATION_PHASE: ["held", "qualified"], LATTICE_ACTIVATE_QUALIFICATION: ["false"],
    LATTICE_RESTORE_QUALIFICATION: ["true"], LATTICE_DEPLOY_SERVICES: ["true"], GITHUB_RUN_ATTEMPT: ["2"],
  })) {
    for (const value of values) assert.throws(() => validateTextToLatticeQualificationOperation({ ...activation, [field]: value }), /original G06 activation/u);
  }
});

test("qualification operation validation accepts only exact exclusive restore flags and boundary", () => {
  const base = { LATTICE_OPERATION_EVENT: "workflow_dispatch", LATTICE_OPERATION_REF: "refs/heads/main",
    LATTICE_OPERATION_PHASE: "qualification-pending", LATTICE_RESTORE_QUALIFICATION: "true",
    LATTICE_ACTIVATE_QUALIFICATION: "false", LATTICE_DEPLOY_SERVICES: "false" };
  assert.equal(validateTextToLatticeQualificationOperation(base), "rollback");
  assert.equal(validateTextToLatticeQualificationOperation({}), "ordinary");
  for (const field of ["LATTICE_RESTORE_QUALIFICATION", "LATTICE_ACTIVATE_QUALIFICATION", "LATTICE_DEPLOY_SERVICES"]) {
    for (const value of [true, 1, "TRUE", "true\n", " true", "false\u2028", "0"]) {
      assert.throws(() => validateTextToLatticeQualificationOperation({ ...base, [field]: value }), /flag is invalid/u);
    }
  }
  for (const [field, values] of Object.entries({ LATTICE_OPERATION_EVENT: ["push", "workflow_dispatch\n"],
    LATTICE_OPERATION_REF: ["refs/heads/other", "refs/heads/main\n"], LATTICE_OPERATION_PHASE: ["held", "qualified", "qualification-pending\n"],
    LATTICE_ACTIVATE_QUALIFICATION: ["true"], LATTICE_DEPLOY_SERVICES: ["true"] })) {
    for (const value of values) assert.throws(() => validateTextToLatticeQualificationOperation({ ...base, [field]: value }), /exclusive dispatch/u);
  }
  for (const value of [null, undefined, [], "true"]) assert.throws(() => validateTextToLatticeQualificationOperation(value), /environment is invalid/u);
});

test("qualification wait refuses noncanonical timestamps without waiting", async () => {
  let called = false;
  for (const value of ["2026-09-14T17:24:00.000Z\n", "2026-09-14T17:24:00.000Z\r\n", "2026-09-14T17:24:00.000Z\u2028", "2026-02-30T17:24:00.000Z", "2026-09-14T17:24:00Z", "not-a-date"]) {
    await assert.rejects(waitForTextToLatticeQualificationCleanup(value, {
      now: () => new Date("2026-09-14T17:00:00.000Z"), wait: async () => { called = true; },
    }), /timestamp.*invalid/u);
  }
  assert.equal(called, false);
});

test("the qualification window is absolute, bounded, and schedules cleanup with safety lead", async () => {
  const origin = new Date("2026-09-14T17:00:00.000Z");
  const plan = planTextToLatticeQualificationWindow({ now: () => origin });
  assert.deepEqual(plan, {
    qualificationPlannedAt: "2026-09-14T17:00:00.000Z",
    qualificationExpiresAt: "2026-09-14T17:30:00.000Z",
    qualificationCleanupAt: "2026-09-14T17:24:00.000Z",
  });
  assert.equal(
    new Date(plan.qualificationExpiresAt).valueOf() - origin.valueOf(),
    TEXT_TO_LATTICE_QUALIFICATION_WINDOW_MS,
  );
  assert.equal(
    new Date(plan.qualificationExpiresAt).valueOf()
      - new Date(plan.qualificationCleanupAt).valueOf(),
    TEXT_TO_LATTICE_QUALIFICATION_CLEANUP_LEAD_MS,
  );

  const waits = [];
  assert.equal(await waitForTextToLatticeQualificationCleanup(
    plan.qualificationCleanupAt,
    {
      now: () => new Date("2026-09-14T17:20:00.000Z"),
      wait: async (milliseconds) => { waits.push(milliseconds); },
    },
  ), 4 * 60 * 1000);
  assert.deepEqual(waits, [4 * 60 * 1000]);
  await assert.rejects(
    waitForTextToLatticeQualificationCleanup("2026-09-14T18:00:00.000Z", {
      now: () => origin,
      wait: async () => {},
    }),
    /exceeds the bounded qualification window/u,
  );
});

test("pull requests run the full validation boundary without production credentials or deployment", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /pull_request:\s*\n\s*branches: \[main\]/u);
  const start = workflow.indexOf("  pull-request-validation:");
  const end = workflow.indexOf("\n  publication-boundary:", start);
  assert.ok(start > 0 && end > start);
  const validation = workflow.slice(start, end);
  for (const command of [
    "npm ci --ignore-scripts",
    "tests/lattice-network-capability.test.mjs",
    "tests/lattice-network-governance.test.mjs",
    "tests/lattice-api-worker.test.mjs",
    "tests/lattice-production-api-verifier.test.mjs",
    "npm run lint",
    "npm run typecheck",
    "npm test",
    "npm run release:lattice:verify:site",
  ]) assert.ok(validation.includes(command), command);
  assert.doesNotMatch(validation, /CLOUDFLARE|secrets\.|environment:|wrangler deploy|deploy-pages|upload-pages-artifact/u);
  assert.match(validation, /permissions:\s*\n\s*contents: read/u);
});

test("live held-Pages preflight proves the public held module and excludes the interactive surface", async () => {
  const requests = [];
  const evidence = await verifyTextToLatticeHeldPages({
    attempts: 1,
    now: () => new Date("2026-09-14T16:30:00.000Z"),
    async fetchImpl(url, init) {
      requests.push({ url, init });
      return new Response([
        "<!doctype html><html><head>",
        '<link rel="modulepreload" href="/_next/static/chunks/ResumeProjectsHeld-Abc_123.js">',
        "</head><body>",
        "Text to Lattice remains held while deployment and end-to-end privacy evidence for the remote-provider candidate are incomplete.",
        "</body></html>",
      ].join(""), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://hah.dev/resume/");
  assert.equal(requests[0].init.credentials, "omit");
  assert.equal(requests[0].init.redirect, "error");
  assert.deepEqual(evidence, {
    format: "TEXT_TO_LATTICE_HELD_PAGES_EVIDENCE",
    schemaVersion: 1,
    verifiedAt: "2026-09-14T16:30:00.000Z",
    url: "https://hah.dev/resume/",
    httpStatus: 200,
    responseBytes: evidence.responseBytes,
    attemptCount: 1,
    heldCopyPresent: true,
    heldModulePresent: true,
    interactiveSurfaceAbsent: true,
    responseBodyRetained: false,
  });
  assert.ok(evidence.responseBytes > 0);
});

test("live held-Pages preflight settles propagation but never accepts an interactive module", async () => {
  let attempts = 0;
  let waits = 0;
  const heldDocument = [
    '<link rel="modulepreload" href="/_next/static/chunks/ResumeProjectsHeld-final.js">',
    "Text to Lattice remains held while deployment and end-to-end privacy evidence for the remote-provider candidate are incomplete.",
  ].join("");
  const evidence = await verifyTextToLatticeHeldPages({
    attempts: 2,
    intervalMs: 0,
    wait: async () => { waits += 1; },
    async fetchImpl() {
      attempts += 1;
      return new Response(attempts === 1
        ? '<link rel="modulepreload" href="/_next/static/chunks/ResumeProjects-active.js"><button aria-label="Use Text to Lattice">Use</button>'
        : heldDocument, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  });
  assert.equal(evidence.attemptCount, 2);
  assert.equal(waits, 1);

  await assert.rejects(verifyTextToLatticeHeldPages({
    attempts: 1,
    async fetchImpl() {
      return new Response(`${heldDocument}<div id="lattice-demo-dialog"></div>`, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  }), /interactive Text to Lattice surface remains/u);
});

test("live held-Pages preflight bounds an undeclared streaming response", async () => {
  const chunk = new Uint8Array(1024 * 1024 + 1);
  await assert.rejects(verifyTextToLatticeHeldPages({
    attempts: 1,
    async fetchImpl() {
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(chunk);
          controller.enqueue(chunk);
          controller.close();
        },
      }), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  }), /résumé document exceeded its response-size boundary/u);
});

test("the exact-route edge policy and in-document fallback avoid a portfolio-wide Worker route", async () => {
  const original = new Response("resume", {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Origin": "github-pages" },
  });
  const protectedResponse = applyTextToLatticeDocumentPolicy(original, "/resume/");
  assert.notEqual(protectedResponse, original);
  assert.equal(protectedResponse.status, 200);
  assert.equal(protectedResponse.headers.get("X-Origin"), "github-pages");
  assert.equal(
    protectedResponse.headers.get("Content-Security-Policy"),
    TEXT_TO_LATTICE_DOCUMENT_POLICY["Content-Security-Policy"],
  );
  assert.equal(protectedResponse.headers.get("Permissions-Policy"), "document-domain=()");
  assert.equal(protectedResponse.headers.get("Cache-Control"), "no-transform");
  assert.equal(await protectedResponse.text(), "resume");

  const asset = new Response("asset", { headers: { "Content-Type": "text/css" } });
  assert.equal(applyTextToLatticeDocumentPolicy(asset, "/assets/site.css"), asset);

  const [config, workflow, layout] = await Promise.all([
    readFile(resolve(root, "workers/text-to-lattice-response-policy/wrangler.jsonc"), "utf8"),
    readFile(workflowPath, "utf8"),
    readFile(resolve(root, "app/layout.tsx"), "utf8"),
  ]);
  const parsed = JSON.parse(config);
  assert.equal(parsed.workers_dev, false);
  assert.equal(parsed.preview_urls, false);
  assert.equal(parsed.send_metrics, false);
  assert.deepEqual(parsed.routes, [
    { pattern: "hah.dev/", zone_name: "hah.dev" },
    { pattern: "hah.dev/index.html", zone_name: "hah.dev" },
    { pattern: "hah.dev/resume/", zone_name: "hah.dev" },
    { pattern: "hah.dev/resume/index.html", zone_name: "hah.dev" },
  ]);
  assert.ok(parsed.routes.every(({ pattern }) => !pattern.endsWith("*")));
  assert.match(layout, /project\.id === "lattice" && String\(project\.interactiveRelease\) === "enabled"/u);
  assert.match(layout, /httpEquiv="Content-Security-Policy"/u);
  assert.match(layout, /TEXT_TO_LATTICE_DOCUMENT_POLICY\["Content-Security-Policy"\]/u);
  assert.match(workflow, /wrangler deploy[\s\S]*?workers\/text-to-lattice-response-policy\/wrangler\.jsonc/u);
});

test("secret bootstrap preserves complete bindings and atomically supplies an absent testing profile", () => {
  const exact = [
    { name: "VISITOR_COOKIE_SECRET", type: "secret_text" },
    { name: "LEASE_CREDENTIAL_SECRET", type: "secret_text" },
    { name: "TURNSTILE_SECRET_KEY", type: "secret_text" },
    { name: "TURNSTILE_SITE_KEY", type: "secret_text" },
  ];
  assert.deepEqual(
    secretBootstrapPlan(exact, { requireOfficialTestProfile: false }),
    [],
  );
  assert.throws(
    () => secretBootstrapPlan([], { requireOfficialTestProfile: false }),
    /official testing profile was not explicitly required/u,
  );
  assert.throws(
    () => secretBootstrapPlan([{ name: "TURNSTILE_SITE_KEY" }], { requireOfficialTestProfile: false }),
    /Turnstile bindings are incomplete/u,
  );
  assert.throws(
    () => secretBootstrapPlan([{ name: "UNREVIEWED_SECRET" }], { requireOfficialTestProfile: true }),
    /Unexpected encrypted binding/u,
  );
  for (const malformed of [null, {}, [], { name: "" }]) {
    assert.throws(
      () => secretBootstrapPlan([malformed], { requireOfficialTestProfile: true }),
      /malformed secret-name inventory entry/u,
    );
  }
  assert.throws(
    () => secretBootstrapPlan([
      { name: "VISITOR_COOKIE_SECRET" },
      { name: "VISITOR_COOKIE_SECRET" },
    ], { requireOfficialTestProfile: true }),
    /duplicate encrypted binding VISITOR_COOKIE_SECRET/u,
  );

  const plan = secretBootstrapPlan([], { requireOfficialTestProfile: true });
  assert.deepEqual(plan.map(({ name }) => name).sort(), exact.map(({ name }) => name).sort());
  assert.equal(plan.filter(({ source }) => source === "generated-private").length, 2);
  assert.equal(plan.filter(({ source }) => source === "cloudflare-official-test").length, 2);
  assert.ok(plan.every(({ value }) => value.length >= 22));
  assert.equal(new Set(plan.map(({ value }) => value)).size, plan.length);

  const preservedCompletePair = secretBootstrapPlan(exact, {
    requireOfficialTestProfile: true,
  });
  assert.deepEqual(preservedCompletePair, []);

  assert.throws(
    () => secretBootstrapPlan([
      { name: "VISITOR_COOKIE_SECRET" },
      { name: "LEASE_CREDENTIAL_SECRET" },
      { name: "TURNSTILE_SITE_KEY" },
    ], { requireOfficialTestProfile: true }),
    /Turnstile bindings are incomplete/u,
  );
});

test("secret bootstrap installs the complete missing set in one Wrangler bulk request", () => {
  const plan = [
    { name: "VISITOR_COOKIE_SECRET", source: "generated-private", value: "visitor-value" },
    { name: "LEASE_CREDENTIAL_SECRET", source: "generated-private", value: "lease-value" },
    { name: "TURNSTILE_SECRET_KEY", source: "cloudflare-official-test", value: "turnstile-secret" },
    { name: "TURNSTILE_SITE_KEY", source: "cloudflare-official-test", value: "turnstile-site" },
  ];
  const calls = [];
  installSecretPlan(plan, {
    wranglerPath: "/pinned/wrangler",
    configPath: "workers/text-to-lattice-lease/wrangler.jsonc",
    env: { CLOUDFLARE_ACCOUNT_ID: "account" },
    spawn: (...argumentsList) => {
      calls.push(argumentsList);
      return { status: 0 };
    },
  });

  assert.equal(calls.length, 1);
  const [command, argumentsList, options] = calls[0];
  assert.equal(command, "/pinned/wrangler");
  assert.deepEqual(argumentsList, [
    "secret",
    "bulk",
    "--config",
    "workers/text-to-lattice-lease/wrangler.jsonc",
  ]);
  assert.deepEqual(JSON.parse(options.input), Object.fromEntries(
    plan.map(({ name, value }) => [name, value]),
  ));
  assert.deepEqual(options.env, { CLOUDFLARE_ACCOUNT_ID: "account" });
  assert.deepEqual(options.stdio, ["pipe", "inherit", "inherit"]);
  assert.doesNotMatch(argumentsList.join(" "), /visitor-value|lease-value|turnstile/u);
});

test("secret bootstrap refuses an ambiguous bulk plan before invoking Wrangler", () => {
  let calls = 0;
  const options = {
    wranglerPath: "/pinned/wrangler",
    configPath: "workers/text-to-lattice-lease/wrangler.jsonc",
    spawn: () => {
      calls += 1;
      return { status: 0 };
    },
  };

  assert.throws(
    () => installSecretPlan([
      { name: "VISITOR_COOKIE_SECRET", value: "first" },
      { name: "VISITOR_COOKIE_SECRET", value: "second" },
    ], options),
    /duplicate binding VISITOR_COOKIE_SECRET/u,
  );
  assert.throws(
    () => installSecretPlan([{ name: "UNREVIEWED_SECRET", value: "value" }], options),
    /unexpected encrypted binding/u,
  );
  assert.equal(calls, 0);
});

test("API secret bootstrap preserves the provider credential and generates only a missing visitor secret", () => {
  let randomCalls = 0;
  const randomBytesImpl = (length) => {
    randomCalls += 1;
    assert.equal(length, 48);
    return new Uint8Array(48).fill(7);
  };
  assert.throws(
    () => textToLatticeApiSecretBootstrapPlan([], { randomBytesImpl }),
    /HF_TOKEN must be provisioned/u,
  );
  assert.equal(randomCalls, 0, "missing provider authority must fail before generating another secret");

  const plan = textToLatticeApiSecretBootstrapPlan([
    { name: "HF_TOKEN", type: "secret_text" },
  ], { randomBytesImpl });
  assert.equal(randomCalls, 1);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].name, "VISITOR_COOKIE_SECRET");
  assert.equal(plan[0].source, "generated-private");
  assert.ok(plan[0].value.length >= 64);
  assert.deepEqual(textToLatticeApiSecretBootstrapPlan([
    { name: "HF_TOKEN", type: "secret_text" },
    { name: "VISITOR_COOKIE_SECRET", type: "secret_text" },
  ], { randomBytesImpl }), []);
  assert.equal(randomCalls, 1, "complete bindings must remain byte-opaque and unchanged");
  assert.throws(
    () => textToLatticeApiSecretBootstrapPlan([
      { name: "HF_TOKEN", type: "secret_text" },
      { name: "UNREVIEWED_SECRET", type: "secret_text" },
    ], { randomBytesImpl }),
    /Unexpected encrypted binding/u,
  );
  assert.throws(
    () => textToLatticeApiSecretBootstrapPlan([
      { name: "HF_TOKEN", type: "plain_text" },
    ], { randomBytesImpl }),
    /malformed encrypted-binding inventory/u,
  );
});

test("bootstrap waits for both encrypted names when the script listing lags the published version", async () => {
  const provider = { name: "HF_TOKEN", type: "secret_text" };
  const visitor = { name: "VISITOR_COOKIE_SECRET", type: "secret_text" };
  const id = "00000000-0000-4000-8000-000000000046";
  const output = { type: "deploy", version: 1, worker_name: "hahdev-text-to-lattice-api", version_id: id };
  const line = JSON.stringify(output);
  assert.equal(publishedHeldVersion(line + "\n"), id);
  assert.throws(() => publishedHeldVersion(line + "\n" + line), /exactly one version/u);
  assert.throws(() => publishedHeldVersion(JSON.stringify({ ...output, worker_name: "different-worker" })), /exactly one version/u);
  assert.throws(() => publishedHeldVersion(JSON.stringify({ ...output, version_id: [id] })), /exactly one version/u);
  const snapshots = [[visitor], [provider, visitor]];
  const waits = [];
  const options = {
    publishedVersion: () => id,
    readVersion: requested => {
      assert.equal(requested, id);
      return { id, resources: { bindings: [provider, visitor] } };
    },
    readInventory: () => snapshots.shift(),
    wait: ms => waits.push(ms),
  };
  const ready = await confirmApiSecretInventory([], options);
  assert.deepEqual(textToLatticeApiSecretBootstrapPlan(ready), []);
  assert.deepEqual(waits, [1000, 3000]);
  assert.equal(await confirmApiSecretInventory(ready, {}), ready);
  await assert.rejects(confirmApiSecretInventory([provider], {
    ...options, readInventory: () => [provider],
  }), /did not converge/u);
  assert.deepEqual(waits.slice(2), [1000, 3000, 6000]);
  await assert.rejects(confirmApiSecretInventory([], {
    ...options, readVersion: () => ({ id, resources: { bindings: [visitor] } }),
  }), /HF_TOKEN must be provisioned/u);
  await assert.rejects(confirmApiSecretInventory([], {
    ...options, readVersion: () => ({ id: "different-version", resources: { bindings: [provider, visitor] } }),
  }), /did not match/u);
  await assert.rejects(confirmApiSecretInventory([], {
    ...options, readInventory: () => [provider, { name: "EXTRA", type: "secret_text" }],
  }), /Unexpected encrypted binding/u);
});

test("only a corroborated missing visitor secret in the active held version can reach the installer", async () => {
  const providerOnly = [{ name: "HF_TOKEN", type: "secret_text" }];
  const complete = [...providerOnly, { name: "VISITOR_COOKIE_SECRET", type: "secret_text" }];
  const options = {
    publishedVersion: () => "held-version",
    readVersion: id => ({ id, resources: { bindings: providerOnly } }),
    readInventory: () => providerOnly,
    readActiveVersion: () => "held-version",
    wait: () => {},
  };
  assert.deepEqual(await confirmApiSecretInventory([], options), providerOnly);
  await assert.rejects(confirmApiSecretInventory(providerOnly, {
    ...options, readActiveVersion: () => "changed-version",
  }), /changed before visitor-cookie/u);
  await assert.rejects(confirmApiSecretInventory([], {
    ...options, readVersion: id => ({ id, resources: { bindings: [...providerOnly, null] } }),
  }), /did not match/u);
  const final = { readInventory: () => complete, wait: () => {} };
  assert.deepEqual(await confirmApiSecretInventory(providerOnly, final), complete);
  await assert.rejects(confirmApiSecretInventory([], { ...final, readInventory: () => providerOnly }), /did not converge/u);
});

test("the deployment passes Wrangler's version record into bootstrap and retains an independently verified final inventory", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /WRANGLER_OUTPUT_FILE_PATH: \$\{\{ runner\.temp \}\}\/text-to-lattice-held-deploy\.jsonl/u);
  assert.match(workflow, /--held-deployment "\$RUNNER_TEMP\/text-to-lattice-held-deploy\.jsonl"/u);
  assert.match(workflow, /--read-final-inventory[\s\S]*?--config workers\/text-to-lattice-api\/wrangler\.jsonc[\s\S]*?text-to-lattice-api-secret-bindings\.raw\.json[\s\S]*?node scripts\/verify-text-to-lattice-secret-bindings\.mjs/u);
});

test("API secret bootstrap installs one generated visitor secret without exposing or replacing HF_TOKEN", () => {
  const calls = [];
  installTextToLatticeApiSecretPlan([{
    name: "VISITOR_COOKIE_SECRET",
    source: "generated-private",
    value: "v".repeat(64),
  }], {
    wranglerPath: "/pinned/wrangler",
    configPath: "workers/text-to-lattice-api/wrangler.jsonc",
    env: { CLOUDFLARE_ACCOUNT_ID: "account" },
    spawn: (...argumentsList) => {
      calls.push(argumentsList);
      return { status: 0 };
    },
  });
  assert.equal(calls.length, 1);
  const [command, argumentsList, options] = calls[0];
  assert.equal(command, "/pinned/wrangler");
  assert.deepEqual(argumentsList, [
    "secret",
    "put",
    "VISITOR_COOKIE_SECRET",
    "--config",
    "workers/text-to-lattice-api/wrangler.jsonc",
  ]);
  assert.equal(options.input, `${"v".repeat(64)}\n`);
  assert.doesNotMatch(options.input, /HF_TOKEN/u);
  assert.doesNotMatch(argumentsList.join(" "), /HF_TOKEN|v{8}/u);
  let refusedCalls = 0;
  assert.throws(() => installTextToLatticeApiSecretPlan([{
    name: "HF_TOKEN",
    source: "generated-private",
    value: "x".repeat(64),
  }], {
    wranglerPath: "/pinned/wrangler",
    configPath: "workers/text-to-lattice-api/wrangler.jsonc",
    spawn: () => {
      refusedCalls += 1;
      return { status: 0 };
    },
  }), /only one generated visitor-cookie signing binding/u);
  assert.equal(refusedCalls, 0);
});

test("encrypted binding inspection accepts exactly the provider and visitor-cookie credentials", () => {
  const exact = [
    { name: "HF_TOKEN", type: "secret_text" },
    { name: "VISITOR_COOKIE_SECRET", type: "secret_text" },
  ];
  assert.deepEqual(
    verifyTextToLatticeSecretBindings(exact),
    {
      format: "TEXT_TO_LATTICE_SECRET_BINDING_EVIDENCE",
      schemaVersion: 1,
      worker: "hahdev-text-to-lattice-api",
      bindings: exact,
      valuesRead: false,
    },
  );
  assert.throws(
    () => verifyTextToLatticeSecretBindings([]),
    /exactly the HF_TOKEN and VISITOR_COOKIE_SECRET encrypted bindings/u,
  );
  assert.throws(
    () => verifyTextToLatticeSecretBindings([...exact, { name: "UNREVIEWED_SECRET", type: "secret_text" }]),
    /exactly the HF_TOKEN and VISITOR_COOKIE_SECRET encrypted bindings/u,
  );
  assert.throws(
    () => verifyTextToLatticeSecretBindings([{ name: "HF_TOKEN", type: "plain_text" }]),
    /exactly the HF_TOKEN and VISITOR_COOKIE_SECRET encrypted bindings/u,
  );
  assert.throws(
    () => verifyTextToLatticeSecretBindings([null]),
    /malformed secret-name inventory entry/u,
  );
});

test("protected route inspection records exact active and held-retirement inventories", async () => {
  const zoneId = "a".repeat(32);
  const accountId = "d".repeat(32);
  const requested = [];
  const evidence = await verifyTextToLatticeRouteInventory({
    accountId,
    apiToken: "protected-route-read-token",
    async fetchImpl(url, init) {
      requested.push({ url, init });
      if (url.includes("/zones?")) {
        return jsonResponse(200, {
          success: true,
          result: [{ id: zoneId, name: "hah.dev", status: "active" }],
        });
      }
      if (url.includes("/workers/domains")) {
        return jsonResponse(200, {
          success: true,
          result: [{
            hostname: "verify.hah.dev",
            service: "hahdev-text-to-lattice-attestation-frame",
            environment: "production",
          }],
        });
      }
      const result = Object.entries(TEXT_TO_LATTICE_ROUTE_INVENTORY).flatMap(
        ([script, patterns]) => patterns.map((pattern) => ({ pattern, script })),
      );
      result.push({
        pattern: RETIRED_TEXT_TO_LATTICE_SURFACES["hahdev-text-to-lattice-lease"].routes[0],
        script: "hahdev-text-to-lattice-lease",
      });
      result.push({ pattern: "hah.dev/unrelated-exclusion*" });
      return jsonResponse(200, {
        success: true,
        result,
      });
    },
  });
  assert.equal(requested.length, 3);
  assert.match(requested[0].url, /\/zones\?name=hah\.dev&status=active&per_page=50$/u);
  assert.ok(requested.some(({ url }) => url === `https://api.cloudflare.com/client/v4/zones/${zoneId}/workers/routes`));
  assert.ok(requested.some(({ url }) => url === `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/domains`));
  assert.ok(requested.every(({ init }) => init.headers.Authorization === "Bearer protected-route-read-token"));
  assert.ok(requested.every(({ init }) => init.credentials === "omit" && init.redirect === "error"));
  assert.equal(evidence.releasePhase, "held");
  assert.deepEqual(evidence.active.map(({ script }) => script).sort(), Object.keys(TEXT_TO_LATTICE_ROUTE_INVENTORY).sort());
  assert.ok(evidence.retired.every(({ requiredDisposition }) => requiredDisposition === "remove-only-after-successful-qualification"));
  assert.ok(evidence.retired.every(({ status }) => status === "retirement-required"));
  assert.equal(evidence.unrelatedRouteCount, 1);
});

test("protected route inspection preserves legacy surfaces for qualification and requires retirement once qualified", async () => {
  const zoneId = "e".repeat(32);
  const fixture = async (url) => {
    if (url.includes("/zones?")) {
      return jsonResponse(200, {
        success: true,
        result: [{ id: zoneId, name: "hah.dev", status: "active" }],
      });
    }
    if (url.includes("/workers/domains")) {
      return jsonResponse(200, {
        success: true,
        result: [{
          hostname: "verify.hah.dev",
          service: "hahdev-text-to-lattice-attestation-frame",
        }],
      });
    }
    return jsonResponse(200, {
      success: true,
      result: [
        ...Object.entries(TEXT_TO_LATTICE_ROUTE_INVENTORY).flatMap(
          ([script, patterns]) => patterns.map((pattern) => ({ pattern, script })),
        ),
        {
          pattern: RETIRED_TEXT_TO_LATTICE_SURFACES["hahdev-text-to-lattice-lease"].routes[0],
          script: "hahdev-text-to-lattice-lease",
        },
      ],
    });
  };
  const pending = await verifyTextToLatticeRouteInventory({
    accountId: "f".repeat(32),
    apiToken: "protected-route-read-token",
    releasePhase: "qualification-pending",
    fetchImpl: fixture,
  });
  assert.ok(pending.retired.every(({ status }) => status === "retirement-required"));

  await assert.rejects(verifyTextToLatticeRouteInventory({
    accountId: "f".repeat(32),
    apiToken: "protected-route-read-token",
    releasePhase: "qualified",
    fetchImpl: fixture,
  }), /must be detached before qualified release/u);
});

test("protected route inspection rejects a retired target whose owner changed", async () => {
  const zoneId = "9".repeat(32);
  await assert.rejects(verifyTextToLatticeRouteInventory({
    accountId: "8".repeat(32),
    apiToken: "protected-route-read-token",
    async fetchImpl(url) {
      if (url.includes("/zones?")) {
        return jsonResponse(200, {
          success: true,
          result: [{ id: zoneId, name: "hah.dev", status: "active" }],
        });
      }
      if (url.includes("/workers/domains")) {
        return jsonResponse(200, {
          success: true,
          result: [{ hostname: "verify.hah.dev", service: "unreviewed-worker" }],
        });
      }
      return jsonResponse(200, {
        success: true,
        result: Object.entries(TEXT_TO_LATTICE_ROUTE_INVENTORY).flatMap(
          ([script, patterns]) => patterns.map((pattern) => ({ pattern, script })),
        ),
      });
    },
  }), /not owned by hahdev-text-to-lattice-attestation-frame/u);
});

test("protected route inspection rejects a stale portfolio-wide response-policy route", async () => {
  const zoneId = "b".repeat(32);
  await assert.rejects(
    verifyTextToLatticeRouteInventory({
      accountId: "1".repeat(32),
      apiToken: "protected-route-read-token",
      async fetchImpl(url) {
        if (url.includes("/zones?")) {
          return jsonResponse(200, {
            success: true,
            result: [{ id: zoneId, name: "hah.dev", status: "active" }],
          });
        }
        if (url.includes("/workers/domains")) {
          return jsonResponse(200, { success: true, result: [] });
        }
        const result = Object.entries(TEXT_TO_LATTICE_ROUTE_INVENTORY).flatMap(
          ([script, patterns]) => patterns.map((pattern) => ({ pattern, script })),
        );
        result.push({
          pattern: "hah.dev/*",
          script: "hahdev-text-to-lattice-response-policy",
        });
        return jsonResponse(200, {
          success: true,
          result,
        });
      },
    }),
    /response-policy does not own exactly its declared Cloudflare route inventory/u,
  );
});

test("protected route inspection rejects malformed route records", async () => {
  const zoneId = "c".repeat(32);
  const exact = Object.entries(TEXT_TO_LATTICE_ROUTE_INVENTORY).flatMap(
    ([script, patterns]) => patterns.map((pattern) => ({ pattern, script })),
  );
  await assert.rejects(verifyTextToLatticeRouteInventory({
    accountId: "2".repeat(32),
    apiToken: "protected-route-read-token",
    async fetchImpl(url) {
      if (url.includes("/zones?")) {
        return jsonResponse(200, {
          success: true,
          result: [{ id: zoneId, name: "hah.dev", status: "active" }],
        });
      }
      if (url.includes("/workers/domains")) {
        return jsonResponse(200, { success: true, result: [] });
      }
      return jsonResponse(200, {
        success: true,
        result: [...exact, { pattern: null, script: "unrelated-worker" }],
      });
    },
  }), /malformed entry/u);
});

test("live qualification accepts the exact public route, cookie, and header contracts", async () => {
  let invalidAttestationRequest = null;
  let demonstrationAcquisitionRequest = null;
  let demonstrationReleaseRequest = null;
  const requestedMainPages = new Set();
  await verifyTextToLatticeServices({
    fetchImpl: fixtureFetch({
      observeRequest(url, init) {
        if (mainPageUrls.has(url)) requestedMainPages.add(url);
        const headers = new Headers(init.headers);
        if (headers.get("X-Lattice-Attestation") === "qualification-intentionally-invalid") {
          invalidAttestationRequest = { url, init, headers };
        } else if (headers.get("X-Lattice-Attestation") === CLOUDFLARE_DEMONSTRATION_TOKEN) {
          demonstrationAcquisitionRequest = { url, init, headers };
        } else if (init.method === "DELETE") {
          demonstrationReleaseRequest = { url, init, headers };
        }
      },
    }),
    retryDelay: async () => {},
  });
  assert.equal(invalidAttestationRequest?.url, "https://hah.dev/api/text-to-lattice/lease");
  assert.equal(invalidAttestationRequest?.init.method, "POST");
  assert.equal(invalidAttestationRequest?.init.body, undefined);
  assert.equal(invalidAttestationRequest?.headers.get("Origin"), "https://hah.dev");
  assert.equal(invalidAttestationRequest?.headers.get("Sec-Fetch-Site"), "same-origin");
  assert.equal(invalidAttestationRequest?.headers.get("Sec-Fetch-Mode"), "cors");
  assert.equal(invalidAttestationRequest?.headers.get("Sec-Fetch-Dest"), "empty");
  assert.match(invalidAttestationRequest?.headers.get("Cookie") ?? "", /^__Secure-hah-lattice-visitor=/u);
  assert.match(
    invalidAttestationRequest?.headers.get("X-Lattice-Attestation") ?? "",
    /^qualification-intentionally-invalid$/u,
  );
  assert.equal(demonstrationAcquisitionRequest?.url, "https://hah.dev/api/text-to-lattice/lease");
  assert.equal(demonstrationAcquisitionRequest?.init.method, "POST");
  assert.equal(demonstrationAcquisitionRequest?.init.body, undefined);
  assert.equal(demonstrationAcquisitionRequest?.headers.get("Sec-Fetch-Site"), "same-origin");
  assert.equal(demonstrationAcquisitionRequest?.headers.get("Sec-Fetch-Mode"), "cors");
  assert.equal(demonstrationAcquisitionRequest?.headers.get("Sec-Fetch-Dest"), "empty");
  assert.equal(
    demonstrationAcquisitionRequest?.headers.get("X-Lattice-Attestation"),
    CLOUDFLARE_DEMONSTRATION_TOKEN,
  );
  assert.equal(demonstrationReleaseRequest?.url, "https://hah.dev/api/text-to-lattice/lease");
  assert.equal(demonstrationReleaseRequest?.init.method, "DELETE");
  assert.equal(demonstrationReleaseRequest?.init.body, undefined);
  assert.equal(demonstrationReleaseRequest?.headers.get("Sec-Fetch-Site"), "same-origin");
  assert.equal(demonstrationReleaseRequest?.headers.get("Sec-Fetch-Mode"), "cors");
  assert.equal(demonstrationReleaseRequest?.headers.get("Sec-Fetch-Dest"), "empty");
  assert.equal(
    demonstrationReleaseRequest?.headers.get("Authorization"),
    `Bearer ${fixtureLeaseToken}`,
  );
  assert.deepEqual(requestedMainPages, mainPageUrls);
});

test("live qualification uses browser-shaped requests and rejects edge analytics injection", async () => {
  const navigationHeaders = [];
  await verifyTextToLatticeServices({
    fetchImpl: fixtureFetch({
      observeRequest(url, init) {
        if (mainPageUrls.has(url) || url === "https://verify.hah.dev/turnstile/") {
          navigationHeaders.push(new Headers(init.headers));
        }
      },
    }),
    retryDelay: async () => {},
  });
  assert.ok(navigationHeaders.length >= mainPageUrls.size + 1);
  assert.ok(navigationHeaders.every((headers) => headers.get("User-Agent")?.includes("Safari")));
  assert.ok(navigationHeaders.every((headers) => headers.get("Accept")?.includes("text/html")));
  assert.equal(navigationHeaders.filter((headers) => headers.get("Sec-Fetch-Dest") === "iframe").length, 1);
  assert.equal(navigationHeaders.find((headers) => headers.get("Sec-Fetch-Dest") === "iframe")?.get("Sec-Fetch-Site"), "same-site");

  const baseFetch = fixtureFetch();
  await assert.rejects(verifyTextToLatticeServices({
    async fetchImpl(input, init) {
      const response = await baseFetch(input, init);
      if (`${input}` !== "https://hah.dev/resume/") return response;
      return new Response(`${await response.text()}<script data-cf-beacon src="https://static.cloudflareinsights.com/beacon.min.js"></script>`, {
        status: response.status,
        headers: response.headers,
      });
    },
    retryDelay: async () => {},
  }), /injected analytics beacon/u);
});

test("live qualification rejects a credential profile that advertises another site key", async () => {
  const fetchImpl = fixtureFetch();
  await assert.rejects(
    verifyTextToLatticeServices({
      async fetchImpl(input, init) {
        const response = await fetchImpl(input, init);
        if (`${input}` !== "https://hah.dev/api/text-to-lattice/lease" || response.status !== 200) {
          return response;
        }
        const value = await response.json();
        if (value?.type !== "attestation-challenge") {
          return jsonResponse(200, value, Object.fromEntries(response.headers));
        }
        return jsonResponse(200, {
          ...value,
          attestationSiteKey: "0x4AAAA-production-profile",
        }, Object.fromEntries(response.headers));
      },
      retryDelay: async () => {},
    }),
    /does not expose the declared demonstration profile/u,
  );
});

test("live qualification rejects drift in the closed typed HTTP 200 challenge", async () => {
  const scenarios = [
    ["protocol", (value) => ({ ...value, protocol: "another-protocol" })],
    ["version", (value) => ({ ...value, version: 2 })],
    ["type", (value) => ({ ...value, type: "lease-grant" })],
    ["key set", (value) => ({ ...value, unexpected: true })],
  ];
  for (const [label, mutate] of scenarios) {
    const fetchImpl = fixtureFetch();
    await assert.rejects(
      verifyTextToLatticeServices({
        async fetchImpl(input, init) {
          const response = await fetchImpl(input, init);
          const headers = new Headers(init?.headers);
          if (
            `${input}` !== "https://hah.dev/api/text-to-lattice/lease"
            || response.status !== 200
            || headers.get("Accept") !== typedLeaseAccept
          ) return response;
          const value = await response.json();
          if (value?.type !== "attestation-challenge") {
            return jsonResponse(200, value, Object.fromEntries(response.headers));
          }
          return jsonResponse(200, mutate(value), Object.fromEntries(response.headers));
        },
        retryDelay: async () => {},
      }),
      /malformed or unsupported typed challenge/u,
      label,
    );
  }
});

test("live qualification attempts cleanup when an acquired lease has malformed lifecycle metadata", async () => {
  const fetchFixture = fixtureFetch();
  let releaseAttempted = false;
  await assert.rejects(
    verifyTextToLatticeServices({
      async fetchImpl(input, init = {}) {
        const headers = new Headers(init.headers);
        if (init.method === "DELETE") releaseAttempted = true;
        const response = await fetchFixture(input, init);
        if (headers.get("X-Lattice-Attestation") !== CLOUDFLARE_DEMONSTRATION_TOKEN) {
          return response;
        }
        return jsonResponse(200, {
          allowed: true,
          leaseToken: fixtureLeaseToken,
          expiresAt: "malformed",
          maximumExpiresAt: 1893456300000,
        }, leaseHeaders);
      },
      retryDelay: async () => {},
    }),
    /invalid lifecycle/u,
  );
  assert.equal(releaseAttempted, true);
});

test("live qualification attempts cleanup when an acquired lease has malformed headers", async () => {
  const fetchFixture = fixtureFetch();
  let releaseAttempted = false;
  await assert.rejects(
    verifyTextToLatticeServices({
      async fetchImpl(input, init = {}) {
        const headers = new Headers(init.headers);
        if (init.method === "DELETE") releaseAttempted = true;
        const response = await fetchFixture(input, init);
        if (headers.get("X-Lattice-Attestation") !== CLOUDFLARE_DEMONSTRATION_TOKEN) {
          return response;
        }
        const malformedHeaders = { ...leaseHeaders };
        delete malformedHeaders["Content-Security-Policy"];
        return jsonResponse(200, {
          allowed: true,
          leaseToken: fixtureLeaseToken,
          expiresAt: 1893456000000,
          maximumExpiresAt: 1893456300000,
        }, malformedHeaders);
      },
      retryDelay: async () => {},
    }),
    /omits content-security-policy/u,
  );
  assert.equal(releaseAttempted, true);
});

test("live qualification never replays an ambiguous demonstration acquisition", async () => {
  const fetchFixture = fixtureFetch();
  let acquisitionAttempts = 0;
  await assert.rejects(
    verifyTextToLatticeServices({
      async fetchImpl(input, init = {}) {
        const headers = new Headers(init.headers);
        if (headers.get("X-Lattice-Attestation") === CLOUDFLARE_DEMONSTRATION_TOKEN) {
          acquisitionAttempts += 1;
          return jsonResponse(503, {
            allowed: false,
            code: "usage-gate-unavailable",
          }, leaseHeaders);
        }
        return fetchFixture(input, init);
      },
      retryDelay: async () => {},
    }),
    /demonstration-profile acquisition probe did not settle/u,
  );
  assert.equal(acquisitionAttempts, 1);
});

test("live qualification rejects a route that does not reach attestation rejection", async () => {
  const fetchImpl = fixtureFetch();
  await assert.rejects(
    verifyTextToLatticeServices({
      async fetchImpl(input, init) {
        const headers = new Headers(init?.headers);
        if (headers.has("X-Lattice-Attestation")) {
          return jsonResponse(200, {
            ...typedChallenge,
            code: "attestation-required",
            attestationSiteKey: CLOUDFLARE_DEMONSTRATION_SITE_KEY,
          }, leaseHeaders);
        }
        return fetchImpl(input, init);
      },
      retryDelay: async () => {},
    }),
    /invalid-attestation probe returned HTTP 200; expected 403/u,
  );
});

test("frame qualification retries a stale HTTP 200 asset until exact bytes settle", async () => {
  let documentResponses = 0;
  await verifyTextToLatticeServices({
    fetchImpl: fixtureFetch({
      mutateFrameSource(source, url) {
        if (url !== "https://verify.hah.dev/turnstile/") return source;
        documentResponses += 1;
        return documentResponses === 1 ? Buffer.from("stale frame") : source;
      },
    }),
    frameOnly: true,
    retryDelay: async () => {},
  });
  assert.equal(documentResponses, 2);
});

test("each verification-frame asset receives its own propagation window", async () => {
  const verifier = await readFile(
    new URL("../scripts/verify-text-to-lattice-services.mjs", import.meta.url),
    "utf8",
  );
  assert.match(
    verifier,
    /for \(const file of frameFiles\) \{\s*await verifyFrameFile\(fetchImpl, file, retryDelay, Date\.now\(\) \+ 45_000\);\s*\}/u,
  );
  assert.doesNotMatch(verifier, /const deadline = Date\.now\(\) \+ 45_000;\s*for \(const file of frameFiles\)/u);
});

test("main-page qualification rejects script policies that escape the isolated frame", async (context) => {
  const policies = [
    ["challenge origin", mainPolicy.replace("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com")],
    ["HTTPS scheme", mainPolicy.replace("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https:")],
    ["wildcard", mainPolicy.replace("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' *")],
    ["script-src-elem override", `${mainPolicy}; script-src-elem https://challenges.cloudflare.com`],
    ["default-src fallback", "default-src https:; frame-src 'self' https://verify.hah.dev"],
  ];
  for (const [label, mainPolicy] of policies) {
    await context.test(label, async () => {
      await assert.rejects(verifyTextToLatticeServices({
        fetchImpl: fixtureFetch({ mainPolicy }),
        retryDelay: async () => {},
      }));
    });
  }
});

test("main-page qualification requires exact default, frame, and style override boundaries", async (context) => {
  const policies = [
    ["missing default-src", mainPolicy.replace("default-src 'self'; ", "")],
    ["expanded default-src", mainPolicy.replace("default-src 'self'", "default-src 'self' https:")],
    ["missing frame-src", mainPolicy.replace("frame-src https://verify.hah.dev; ", "")],
    ["expanded frame-src", mainPolicy.replace("frame-src https://verify.hah.dev", "frame-src https://verify.hah.dev https:")],
    ["style-src-elem override", `${mainPolicy}; style-src-elem https:`],
    ["style-src-attr override", `${mainPolicy}; style-src-attr 'none'`],
  ];
  for (const [label, policy] of policies) {
    await context.test(label, async () => {
      await assert.rejects(
        verifyTextToLatticeServices({
          fetchImpl: fixtureFetch({ mainPolicy: policy }),
          retryDelay: async () => {},
        }),
      );
    });
  }
});

test("main-page qualification requires every explicit ordinary-use resource directive and token", async (context) => {
  for (const [directive, requiredSources] of mainResourceDirectives) {
    await context.test(`${directive} directive`, async () => {
      const incompletePolicy = mainPolicy
        .split("; ")
        .filter((entry) => !entry.startsWith(`${directive} `))
        .join("; ");
      await assert.rejects(
        verifyTextToLatticeServices({
          fetchImpl: fixtureFetch({ mainPolicy: incompletePolicy }),
          retryDelay: async () => {},
        }),
        new RegExp(`does not match the release ${directive} directive`, "u"),
      );
    });
    for (const requiredSource of requiredSources) {
      await context.test(`${directive} ${requiredSource}`, async () => {
        const completeDirective = `${directive} ${requiredSources.join(" ")}`;
        const incompleteDirective = `${directive} ${requiredSources.filter((source) => source !== requiredSource).join(" ")}`.trim();
        await assert.rejects(
          verifyTextToLatticeServices({
            fetchImpl: fixtureFetch({
              mainPolicy: mainPolicy.replace(completeDirective, incompleteDirective),
            }),
            retryDelay: async () => {},
          }),
          new RegExp(`does not match the release ${directive} directive`, "u"),
        );
      });
    }
  }
});

test("both public résumé routes fail closed on missing or malformed response policies", async (context) => {
  const cases = [
    ["missing CSP", (headers) => {
      const copy = { ...headers };
      delete copy["Content-Security-Policy"];
      return copy;
    }],
    ["malformed CSP", (headers) => ({ ...headers, "Content-Security-Policy": "default-src 'self'" })],
    ["missing Permissions-Policy", (headers) => {
      const copy = { ...headers };
      delete copy["Permissions-Policy"];
      return copy;
    }],
    ["malformed Permissions-Policy", (headers) => ({ ...headers, "Permissions-Policy": "camera=()" })],
    ["duplicate Permissions-Policy directive", (headers) => ({
      ...headers,
      "Permissions-Policy": "camera=(), document-domain=(), document-domain=(self)",
    })],
  ];
  for (const url of mainPageUrls) {
    for (const [label, mutation] of cases) {
      await context.test(`${url} ${label}`, async () => {
        await assert.rejects(verifyTextToLatticeServices({
          fetchImpl: fixtureFetch({
            mutateMainHeaders(headers, requestUrl) {
              return requestUrl === url ? mutation(headers) : headers;
            },
          }),
          retryDelay: async () => {},
        }));
      });
    }
  }
});

test("frame qualification rejects drift in every critical header family", async (context) => {
  const mutations = [
    ["style-src", (headers) => ({
      ...headers,
      "Content-Security-Policy": headers["Content-Security-Policy"].replace("style-src 'self' 'unsafe-inline'", "style-src 'self'"),
    })],
    ["img-src", (headers) => ({
      ...headers,
      "Content-Security-Policy": headers["Content-Security-Policy"].replace("img-src data: https://challenges.cloudflare.com", "img-src data:"),
    })],
    ["form-action", (headers) => ({
      ...headers,
      "Content-Security-Policy": headers["Content-Security-Policy"].replace("; form-action 'none'", ""),
    })],
    ["Origin-Agent-Cluster", (headers) => ({ ...headers, "Origin-Agent-Cluster": "?0" })],
    ["Permissions-Policy", (headers) => ({
      ...headers,
      "Permissions-Policy": headers["Permissions-Policy"].replace(", usb=()", ""),
    })],
    ["X-Robots-Tag", (headers) => ({ ...headers, "X-Robots-Tag": "noindex" })],
  ];

  for (const [label, mutation] of mutations) {
    await context.test(label, async () => {
      await assert.rejects(
        verifyTextToLatticeServices({
          fetchImpl: fixtureFetch({ mutateFrameHeaders: mutation }),
          frameOnly: true,
          retryDelay: async () => {},
        }),
      );
    });
  }
});


test("active deployment selection binds the deploy JSONL before and after unchanged live probes", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const bootstrap = workflow.slice(workflow.indexOf("- name: Bootstrap held Text to Lattice API surface"), workflow.indexOf("- name: Inspect Text to Lattice API encrypted binding names"));
  const deploy = workflow.slice(workflow.indexOf("- name: Deploy bounded Text to Lattice API"), workflow.indexOf("- name: Require current main before response-policy deployment"));
  const before = workflow.slice(workflow.indexOf("- name: Inspect deployed Worker versions"), workflow.indexOf("- name: Verify deployed admission environment before live probes"));
  const after = workflow.slice(workflow.indexOf("- name: Inspect API deployment after live verification"), workflow.indexOf("- name: Require current main before legacy surface retirement"));
  assert.ok(deploy.includes("WRANGLER_OUTPUT_FILE_PATH: ${{ runner.temp }}/text-to-lattice-api-deploy.jsonl"));
  for (const step of [before, after]) {
    assert.ok(step.includes("read-text-to-lattice-active-version.mjs --inspect-deployed"));
    assert.ok(step.includes('--expected-deployment "$RUNNER_TEMP/text-to-lattice-api-deploy.jsonl"'));
    assert.ok(step.includes('--wrangler ./workers/node_modules/.bin/wrangler'));
    assert.ok(step.includes('wrangler versions view "$API_VERSION_ID" --json'));
  }
  assert.ok(before.includes('if [[ "$RELEASE_PHASE" != "qualified" ]]; then'));
  assert.ok(before.includes('--preceding-held-deployment "$RUNNER_TEMP/text-to-lattice-held-deploy.jsonl"'));
  assert.match(bootstrap, /if \[\[ "\$LATTICE_G06_VISITOR_MODE" == "true" \]\]; then[\s\S]*?--capture-incumbent[\s\S]*?--output "\$RUNNER_TEMP\/text-to-lattice-before-bootstrap\.json"\s+fi\s+\.\/workers\/node_modules\/\.bin\/wrangler deploy/u);
  assert.ok(before.includes('SELECTION_ARGUMENTS+=(--pre-bootstrap-incumbent "$RUNNER_TEMP/text-to-lattice-before-bootstrap.json")'));
  assert.ok(!after.includes("--pre-bootstrap-incumbent"));
  assert.ok(before.includes('--output "$RUNNER_TEMP/text-to-lattice-api-deployment.raw.json"'));
  assert.ok(after.includes('--output "$RUNNER_TEMP/text-to-lattice-api-deployment-after.raw.json"'));
  assert.ok(before.includes('--preceding-incumbent "$RUNNER_TEMP/text-to-lattice-api-incumbent.json"'));
  assert.match(deploy, /else\s+node scripts\/read-text-to-lattice-active-version\.mjs --capture-incumbent[\s\S]*?--output "\$RUNNER_TEMP\/text-to-lattice-api-incumbent\.json"\s+\.\/workers\/node_modules\/\.bin\/wrangler deploy/u);
  assert.ok(!after.includes("--preceding-"), "no post-probe settling or provider retry");
});

test("December documentation recovery requires its exact active release and leaves Workers untouched", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  const base = "b1623cd5b06b24b8d7d4b9fc5a40ba6483d6be1f";
  context.github.event.before = base;
  context.github.event.head_commit.message = "Publish documentation [lattice-docs-dec14]";
  const boundary = workflowJob(workflow, "publication-boundary");
  const expression = boundary.match(/DOCS_DEC14: \$\{\{ (.+) \}\}/u)?.[1];
  assert.ok(expression);
  const selected = () => runInNewContext(expression, {
    github: context.github,
    contains: (text, marker) => text.includes(marker),
  }, { timeout: 100 });
  assert.equal(selected(), true);
  assert.ok(boundary.includes("steps.editorial.outputs.selected == 'true' || steps.editorial.outputs.docs_dec14 == 'true'"));
  const constraint = workflowStep(boundary, "Verify the December documentation recovery against its reviewed parent");
  assert.ok(constraint.includes(base) && constraint.includes("dec14-docs-publication-source-digests.json"));
  assert.ok(constraint.includes('git("rev-list", "--parents", "-1", "HEAD")'));
  assert.ok(constraint.includes("!required.delete(path)") && constraint.includes("required.size * 2"));
  assert.ok(boundary.includes("steps.editorial.outputs.long_prose_update == 'true' || steps.editorial.outputs.docs_dec14 == 'true'"));
  const outputs = context.needs["publication-boundary"].outputs;
  outputs.documentation_only = "true";
  outputs.docs_dec14 = "true";
  const deploy = workflowJob(workflow, "deploy");
  const check = "Verify the existing service before publishing the December 14 documentation";
  const smoke = workflowStep(deploy, check);
  assert.ok(smoke.includes("if: needs.publication-boundary.outputs.docs_dec14 == 'true'"));
  assert.ok(smoke.includes("run: node scripts/verify-text-to-lattice-api-production.mjs"));
  assert.ok(smoke.includes('LATTICE_RETRY_MAINTENANCE_SMOKE: "false"'));
  assert.ok(smoke.includes("LATTICE_CANARY_REQUEST_MODE: operative"));
  assert.doesNotMatch(deploy, /continue-on-error|CLOUDFLARE_API_TOKEN|--prepare-release-smoke/u);
  const steps = [check, "Retain the sanitized documentation service receipt",
    "Require current main before deployment", "Deploy interactive Pages"].map((name) => deploy.indexOf(name));
  assert.ok(steps.every((index, position) => index >= 0 && (!position || steps[position - 1] < index)));
  assert.equal(workflowJobGuard(workflow, "deploy_text_to_lattice_services", context), false);
  assert.equal(workflowJobGuard(workflow, "deploy", context), true);
  assert.equal(workflowJobGuard(workflow, "deploy_held", context), false);
  context.needs.build.result = "failure";
  assert.equal(workflowJobGuard(workflow, "deploy", context), false);
  context.needs["publication-boundary"].result = "failure";
  outputs.long_prose_update = "true";
  context.needs.deploy_text_to_lattice_services.outputs = { incumbent_version: "original", candidate_version: "candidate" };
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), false);
  assert.equal(workflowJobGuard(workflow, "restore_long_prose_incumbent", context), false);
  context.github.event.before = "another parent";
  assert.equal(selected(), false);
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), true);
  assert.equal(workflowJobGuard(workflow, "restore_long_prose_incumbent", context), true);
  context.github.event.before = base;
  context.github.event.head_commit.message = "ordinary release";
  assert.equal(selected(), false);
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), true);
});

test("December portfolio recovery only accepts the reviewed parent and nine regular file changes", async () => {
  const boundary = workflowJob(await readFile(workflowPath, "utf8"), "publication-boundary");
  const constraint = workflowStep(boundary, "Verify the December documentation recovery against its reviewed parent");
  assert.ok(constraint.includes("steps.editorial.outputs.portfolio_dec23 == 'true'"));
  assert.ok(constraint.includes("PORTFOLIO_DEC23: ${{ steps.editorial.outputs.portfolio_dec23 }}"));
  const code = constraint.match(/import \{ execFileSync \} from "node:child_process";([\s\S]+)\n +NODE/u)?.[1];
  assert.ok(code);
  const base = "eae833cef3a2652a2d51793d0fe4bc3f93623dc7";
  const head = "a".repeat(40);
  const paths = [
    ".github/workflows/pages.yml",
    "tests/lattice-deployment-workflow.test.mjs",
    "scripts/verify-text-to-lattice-release.mjs",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/artifact-manifest.json",
  ];
  const proof = "docs/release-evidence/text-to-lattice/dec23-portfolio-publication-source-digests.json";
  const diff = paths.map(path => `:100644 100644 abcdef0 abcdef1 M\0${path}\0`).join("")
    + `:000000 100644 0000000 abcdef2 A\0${proof}\0`;
  const verify = (raw, parents = base) => runInNewContext(code, {
    process: { env: { GITHUB_SHA: head, PORTFOLIO_DEC23: "true" } },
    execFileSync(command, args) {
      assert.equal(command, "git");
      if (args[0] === "rev-list") {
        assert.deepEqual([...args], ["rev-list", "--parents", "-1", "HEAD"]);
        return `${head} ${parents}\n`;
      }
      assert.deepEqual([...args], ["diff", "--no-renames", "--raw", "-z", base, "HEAD"]);
      return raw;
    },
  }, { timeout: 100 });
  verify(diff);
  assert.throws(() => verify(diff, `${base} ${head}`), /only parent/u);
  for (const invalid of [
    diff.replace(paths[0], "workers/text-to-lattice-api/worker.js"),
    diff.replace(paths[0], paths[1]), diff.replace("100644 100644", "100644 120000"),
    diff.replace("000000 100644", "100644 100644"), diff.replace(" A\0", " M\0"),
    diff.slice(0, diff.lastIndexOf(":000000")), diff + diff,
  ]) assert.throws(() => verify(invalid), /recovery change|file count/u);
});

test("portfolio Pages requires the qualified build and live receipt and never writes to Workers", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const boundary = workflowJob(workflow, "publication-boundary");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  const { github, needs } = context;
  const base = "eae833cef3a2652a2d51793d0fe4bc3f93623dc7";
  github.event.before = base;
  github.event.head_commit.message = "Publish portfolio [portfolio-pages-dec23]";
  const expression = boundary.match(/PORTFOLIO_DEC23: \$\{\{ (.+) \}\}/u)?.[1];
  assert.ok(expression);
  const selected = () => runInNewContext(expression, { github, contains: (text, marker) => text.includes(marker) }, { timeout: 100 });
  assert.equal(selected(), true);
  assert.ok(boundary.includes('echo "portfolio_dec23=$PORTFOLIO_DEC23" >> "$GITHUB_OUTPUT"'));
  assert.ok(boundary.includes("portfolio_dec23: ${{ steps.editorial.outputs.portfolio_dec23 }}"));
  assert.match(boundary, /documentation_only: .*steps\.editorial\.outputs\.portfolio_dec23 == 'true'/u);
  const phase = workflowStep(boundary, "Require an active release for maintenance");
  assert.ok(phase.includes("steps.editorial.outputs.portfolio_dec23 == 'true'") && phase.includes('test "$PHASE" = qualified'));
  const outputs = needs["publication-boundary"].outputs;
  outputs.documentation_only = "true";
  outputs.portfolio_dec23 = "true";
  const runs = name => workflowJobGuard(workflow, name, context);
  assert.equal(runs("deploy_text_to_lattice_services"), false);
  assert.equal(runs("deploy_held"), false);
  assert.equal(runs("deploy"), true);
  const deploy = workflowJob(workflow, "deploy");
  const names = [
    "Use the reviewed documentation runtime", "Match the verified portfolio build to the qualified source",
    "Install the pinned service-check transport", "Require current main before the documentation service check",
    "Verify the existing service before publishing the December 23 portfolio", "Retain the sanitized portfolio service receipt",
    "Require current main before deployment", "Deploy interactive Pages",
  ];
  const steps = names.map(name => workflowStep(deploy, name));
  for (const [index, step] of steps.entries()) {
    if (index < 6) assert.ok(step.includes("needs.publication-boundary.outputs.portfolio_dec23 == 'true'"));
    if (index) assert.ok(deploy.indexOf(step) > deploy.indexOf(steps[index - 1]));
  }
  assert.ok(steps[1].includes("BUILD_SOURCE_SHA256: ${{ needs.build.outputs.qualified_source_set_sha256 }}"));
  assert.ok(steps[1].includes("PUBLICATION_SOURCE_SHA256: ${{ needs.publication-boundary.outputs.qualified_source_set_sha256 }}"));
  const guard = steps[1].split("run: |")[1].trim();
  const match = (build, publication) => execFileSync("bash", ["-c", guard], {
    env: { BUILD_SOURCE_SHA256: build, PUBLICATION_SOURCE_SHA256: publication },
  });
  match("a".repeat(64), "a".repeat(64));
  assert.throws(() => match("a".repeat(64), "b".repeat(64)));
  assert.throws(() => match("", ""));
  for (const current of [steps[3], steps[6]]) assert.ok(current.includes("run: node scripts/verify-current-main-sha.mjs"));
  const receipt = "${{ runner.temp }}/dec23-portfolio-check/live-boundary.json";
  for (const required of ["LATTICE_API_BASE_URL: https://hah.dev", "LATTICE_API_EVIDENCE_PATH: " + receipt,
    'LATTICE_RETRY_MAINTENANCE_SMOKE: "false"', 'LATTICE_REQUIRE_ADMISSION_EVIDENCE: "false"',
    "LATTICE_CANARY_REQUEST_MODE: operative", "run: node scripts/verify-text-to-lattice-api-production.mjs"]) {
    assert.ok(steps[4].includes(required));
  }
  assert.ok(steps[5].includes("name: dec23-portfolio-live-${{ github.run_id }}-${{ github.run_attempt }}"));
  assert.ok(steps[5].includes("path: " + receipt) && steps[5].includes("if-no-files-found: error"));
  assert.doesNotMatch(deploy, /continue-on-error|CLOUDFLARE_API_TOKEN|--prepare-release-smoke|wrangler/u);
  outputs.release_phase = "held";
  assert.equal(runs("deploy"), false);
  outputs.release_phase = "qualified";
  needs.build.result = "failure";
  assert.equal(runs("deploy"), false);
  needs["publication-boundary"].result = "failure";
  outputs.long_prose_update = "true";
  needs.deploy_text_to_lattice_services.outputs = { incumbent_version: "original", candidate_version: "candidate" };
  assert.equal(runs("enforce_text_to_lattice_held_api"), false);
  assert.equal(runs("restore_long_prose_incumbent"), false);
  github.event.before = "unreviewed";
  assert.equal(selected(), false);
  assert.equal(runs("enforce_text_to_lattice_held_api"), true);
  assert.equal(runs("restore_long_prose_incumbent"), true);
  github.event.before = base;
  github.event_name = "workflow_dispatch";
  assert.equal(selected(), false);
  github.event_name = "push";
  github.event.head_commit.message = "ordinary release";
  assert.equal(selected(), false);
  assert.equal(runs("enforce_text_to_lattice_held_api"), true);
});

const forestBase = "fab614fc7767c7ffbc5a7e14e1769cefd65ec7ca";

test("forest Pages requires the qualified enabled push, its sole parent and all 40 exact file modes", async () => {
  const boundary = workflowJob(await readFile(workflowPath, "utf8"), "publication-boundary");
  const step = workflowStep(boundary, "Verify the forest publication against its exact parent");
  assert.ok(step.includes("if: steps.editorial.outputs.forest_pages == 'true'"));
  assert.ok(step.includes("PHASE: ${{ steps.release-state.outputs.release_phase }}"));
  assert.ok(step.includes("CLIENT: ${{ steps.release-state.outputs.public_client_status }}"));
  assert.ok(step.includes("PUSH_HEAD: ${{ github.event.after }}"));
  assert.ok(step.endsWith("node scripts/verify-text-to-lattice-release.mjs --source"));
  const shell = step.split("run: |")[1].split("node --input-type")[0];
  const head = "a".repeat(40);
  const check = (env = {}) => execFileSync("bash", ["-c", shell], {
    env: { PHASE: "qualified", CLIENT: "enabled", PUSH_HEAD: head, GITHUB_SHA: head, ...env },
  });
  check();
  for (const env of [{ PHASE: "held" }, { PHASE: "qualification-pending" }, { CLIENT: "held" }, { PUSH_HEAD: forestBase }])
    assert.throws(() => check(env));

  const code = step.match(/import \{ execFileSync \} from "node:child_process";([\s\S]+)\n +NODE/u)?.[1];
  assert.ok(code);
  const verify = (raw, parents = forestBase) => runInNewContext(code, {
    process: { env: { GITHUB_SHA: head } },
    execFileSync(command, args) {
      assert.equal(command, "git");
      if (args[0] === "rev-list") {
        assert.deepEqual([...args], ["rev-list", "--parents", "-1", "HEAD"]);
        return head + " " + parents + "\n";
      }
      assert.deepEqual([...args], ["diff", "--no-renames", "--raw", "-z", forestBase, "HEAD"]);
      return raw;
    },
  }, { timeout: 100 });
  const added = [
    "app/resume/forest.generated.js", "app/resume/forest.wasm", "app/resume/forestEngine.ts",
    "app/resume/forestGlyphs.ts",
    "docs/release-evidence/text-to-lattice/forest-portfolio-source-digests.json", "rust/forest/lib.rs",
    "scripts/build-forest.mjs", "tests/forest-raster.test.mjs", "tests/forest-text.test.mjs",
  ];
  const modified = [
    ".github/workflows/pages.yml", "app/components/AsciiDrawing.tsx",
    "app/components/DisclosureMotion.tsx", "app/components/terminal-motion.css", "app/data.ts",
    "app/globals.css", "app/projects/[slug]/page.tsx", "app/resume/ForestTimeline.tsx",
    "app/resume/ProjectBrowser.tsx", "app/resume/experienceMap.ts", "app/resume/forest-timeline.css",
    "app/resume/forest.ts", "app/resume/forestPrint.ts", "app/resume/forestType.ts",
    "app/resume/projects.js", "app/resume/resumeSearchOntology.ts", "app/resume/skillEvidence.ts",
    "app/workbench.css", "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/artifact-manifest.json",
    "scripts/verify-text-to-lattice-release.mjs", "tests/lattice-deployment-workflow.test.mjs",
    "tests/lattice-release-boundary.test.mjs", "tests/lines-of-thought.test.mjs",
    "tests/rendered-html.test.mjs", "tests/resume-search.test.mjs", "tests/semantic-layer.test.mjs",
    "tests/shelf-ontology-search.test.mjs",
  ];
  const raw = modified.map(path => ":100644 100644 abcdef0 abcdef1 M\0" + path + "\0").join("")
    + added.map(path => ":000000 100644 0000000 abcdef2 A\0" + path + "\0").join("");
  verify(raw);
  for (const parents of [head, forestBase + " " + head]) assert.throws(() => verify(raw, parents), /only parent/u);
  for (const invalid of [
    raw.replace(modified[0], "workers/text-to-lattice-api/worker.js"),
    raw.replace(modified[1], "app/privacy/networkCapabilities.js"),
    raw.replace(added[0], added[1]), raw.replace(added[0], "app/resume/lattice/remoteRequest.js"),
    raw.replace("100644 100644", "100644 120000"), raw.replace("000000 100644", "000000 100755"),
    raw.replace("000000 100644", "100644 100644"), raw.replace(" A\0", " M\0"),
    raw.slice(0, raw.lastIndexOf(":000000")), raw + raw, raw.slice(0, -1),
  ]) assert.throws(() => verify(invalid), /Unexpected forest change|exactly 40/u);
});

test("the forest push checks the live service before Pages and cannot change Workers on success or failure", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const boundary = workflowJob(workflow, "publication-boundary");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  const { github, needs } = context;
  github.repository = "howardhayden/folio";
  github.event.before = forestBase;
  github.event.head_commit.message = "Publish the forest [forest-pages-v1]";
  const expression = boundary.match(/FOREST_PAGES: \$\{\{ (.+) \}\}/u)?.[1];
  assert.ok(expression);
  const selected = () => runInNewContext(expression, { github, contains: (text, marker) => text.includes(marker) }, { timeout: 100 });
  assert.equal(selected(), true);
  assert.ok(boundary.includes('echo "forest_pages=$FOREST_PAGES" >> "$GITHUB_OUTPUT"'));
  assert.ok(boundary.includes("forest_pages: ${{ steps.editorial.outputs.forest_pages }}"));
  assert.match(boundary, /documentation_only: .*steps\.editorial\.outputs\.forest_pages == 'true'/u);
  const outputs = needs["publication-boundary"].outputs;
  Object.assign(outputs, { documentation_only: "true", forest_pages: "true", public_client_status: "enabled" });
  const runs = name => workflowJobGuard(workflow, name, context);
  const noWrites = () => {
    for (const job of ["deploy_text_to_lattice_services", "deploy_held", "restore_long_prose_incumbent",
      "enforce_text_to_lattice_held_api", "restore_text_to_lattice_qualification_api", "expire_text_to_lattice_qualification_api"])
      assert.equal(runs(job), false, job);
  };
  assert.equal(runs("deploy"), true);
  noWrites();
  for (const [key, bad] of [["public_client_status", "held"], ["release_phase", "held"],
    ["release_phase", "qualification-pending"], ["documentation_only", ""], ["forest_pages", ""]]) {
    const previous = outputs[key];
    outputs[key] = bad;
    assert.equal(runs("deploy"), false);
    noWrites();
    outputs[key] = previous;
  }
  for (const job of ["build", "publication-boundary"]) {
    needs[job].result = "failure";
    assert.equal(runs("deploy"), false);
    noWrites();
    needs[job].result = "success";
  }
  needs.deploy.result = "failure";
  noWrites();
  needs["publication-boundary"].result = "failure";
  needs["publication-boundary"].outputs = { long_prose_update: "true" };
  needs.deploy_text_to_lattice_services.outputs = { incumbent_version: "original", candidate_version: "candidate" };
  noWrites();
  for (const [obj, key, bad] of [[github, "ref", "refs/heads/topic"], [github, "repository", "other/folio"],
    [github.event, "before", "other"], [github.event.head_commit, "message", "ordinary"], [github, "event_name", "workflow_dispatch"]]) {
    const previous = obj[key];
    obj[key] = bad;
    assert.equal(selected(), false);
    if (key !== "ref") assert.equal(runs("enforce_text_to_lattice_held_api"), true);
    obj[key] = previous;
  }

  const deploy = workflowJob(workflow, "deploy");
  const steps = [
    "Use the reviewed documentation runtime", "Match the verified portfolio build to the qualified source",
    "Install the pinned service-check transport", "Require current main before the documentation service check",
    "Verify the existing service before publishing the forest", "Retain the sanitized forest service receipt",
    "Require current main before deployment", "Deploy interactive Pages",
  ].map(name => workflowStep(deploy, name));
  for (const [i, step] of steps.entries()) {
    if (i < 6) assert.ok(step.includes("needs.publication-boundary.outputs.forest_pages == 'true'"));
    if (i) assert.ok(deploy.indexOf(step) > deploy.indexOf(steps[i - 1]));
  }
  const receipt = "${{ runner.temp }}/forest-pages-check/live-boundary.json";
  for (const required of ["LATTICE_API_BASE_URL: https://hah.dev", "LATTICE_API_EVIDENCE_PATH: " + receipt,
    'LATTICE_RETRY_MAINTENANCE_SMOKE: "false"', 'LATTICE_REQUIRE_ADMISSION_EVIDENCE: "false"',
    "LATTICE_CANARY_REQUEST_MODE: operative", "run: node scripts/verify-text-to-lattice-api-production.mjs"])
    assert.ok(steps[4].includes(required));
  assert.ok(steps[5].includes("name: forest-pages-live-${{ github.run_id }}-${{ github.run_attempt }}"));
  assert.ok(steps[5].includes("path: " + receipt) && steps[5].includes("if-no-files-found: error"));
  assert.doesNotMatch(deploy, /continue-on-error|CLOUDFLARE_API_TOKEN|--prepare-release-smoke|wrangler/u);
});

const dec24Base = "111526b253f5bc1a5d5a8422a9baefabaa7b0f58";

test("December 24 Pages requires one published parent and an exact regular-file delta", async () => {
  const boundary = workflowJob(await readFile(workflowPath, "utf8"), "publication-boundary");
  const step = workflowStep(boundary, "Verify the December 24 portfolio against the published forest");
  assert.ok(boundary.includes("fetch-depth: 2"));
  assert.ok(step.includes("if: steps.editorial.outputs.portfolio_dec24 == 'true'"));
  assert.ok(step.includes("PHASE: ${{ steps.release-state.outputs.release_phase }}"));
  assert.ok(step.includes("CLIENT: ${{ steps.release-state.outputs.public_client_status }}"));
  assert.ok(step.includes("PUSH_HEAD: ${{ github.event.after }}"));
  assert.ok(step.endsWith("node scripts/verify-text-to-lattice-release.mjs --source"));
  const shell = step.split("run: |")[1].split("node --input-type")[0];
  const head = "b".repeat(40);
  const check = (env = {}) => execFileSync("bash", ["-c", shell], {
    env: { PHASE: "qualified", CLIENT: "enabled", PUSH_HEAD: head, GITHUB_SHA: head, ...env },
  });
  check();
  for (const env of [{ PHASE: "held" }, { PHASE: "qualification-pending" }, { CLIENT: "held" }, { PUSH_HEAD: dec24Base }])
    assert.throws(() => check(env));
  const code = step.match(/import \{ execFileSync \} from "node:child_process";([\s\S]+)\n +NODE/u)?.[1];
  assert.ok(code);
  const verify = (raw, parents = dec24Base) => runInNewContext(code, {
    process: { env: { GITHUB_SHA: head } },
    execFileSync(command, args) {
      assert.equal(command, "git");
      if (args[0] === "rev-list") {
        assert.deepEqual([...args], ["rev-list", "--parents", "-1", "HEAD"]);
        return head + " " + parents + "\n";
      }
      assert.deepEqual([...args], ["diff", "--no-renames", "--raw", "-z", dec24Base, "HEAD"]);
      return raw;
    },
  }, { timeout: 100 });
  const modified = [
    ".github/workflows/pages.yml", "app/components/DisclosureMotion.tsx", "app/components/PortfolioShell.tsx",
    "app/components/disclosure-motion.css", "app/components/useFog.ts", "app/globals.css",
    "app/projects/[slug]/page.tsx", "app/resume/ForestTimeline.tsx",
    "app/resume/ProjectDescriptionDisclosure.tsx", "app/resume/SkillStacks.tsx",
    "app/resume/forest-timeline.css", "app/resume/forest.generated.js", "app/resume/forest.ts",
    "app/resume/forest.wasm", "app/resume/forestEngine.ts", "app/resume/forestGlyphs.ts",
    "app/resume/projects.js", "app/resume/resumeSearchOntology.ts", "app/resume/skillEvidence.ts",
    "app/shelf/ShelfExplorer.tsx", "app/workbench.css",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/artifact-manifest.json", "rust/forest/lib.rs",
    "scripts/verify-text-to-lattice-release.mjs", "tests/forest-raster.test.mjs",
    "tests/lattice-deployment-workflow.test.mjs", "tests/lattice-release-boundary.test.mjs",
    "tests/rendered-html.test.mjs", "tests/resume-search.test.mjs", "tests/semantic-layer.test.mjs",
    "tests/shelf-ontology-search.test.mjs", "tests/shelf-randomization.test.mjs",
  ];
  const proof = "docs/release-evidence/text-to-lattice/dec24-portfolio-source-digests.json";
  const play = "app/resume/ProjectPlay.tsx";
  const raw = modified.map(path => ":100644 100644 abcdef0 abcdef1 M\0" + path + "\0").join("")
    + [play, proof].map(path => ":000000 100644 0000000 abcdef2 A\0" + path + "\0").join("");
  verify(raw);
  for (const parents of [head, forestBase, dec24Base + " " + head]) assert.throws(() => verify(raw, parents), /only parent/u);
  for (const invalid of [
    raw.replace(modified[0], "workers/text-to-lattice-response-policy/worker.js"),
    raw.replace(modified[1], "app/privacy/networkCapabilities.js"),
    raw.replace(modified[1], modified[2]), raw.replace(modified[2], "app/resume/lattice/outputProtection.js"),
    raw.replace(proof, "docs/release-evidence/text-to-lattice/forest-portfolio-source-digests.json"),
    raw.replace(play, "app/resume/ProjectBrowser.tsx"),
    raw.replace("100644 100644", "100644 120000"), raw.replace("000000 100644", "000000 100755"),
    raw.replace("000000 100644", "100644 100644"), raw.replace(" A\0", " M\0"),
    raw.slice(0, raw.lastIndexOf(":000000")), raw + raw, raw.slice(0, -1),
  ]) assert.throws(() => verify(invalid), /Unexpected December 24 change|exactly 38/u);
});

const navigationBase = "ea45fc47128f9bff399781b386b58dbccba76524";

const cadenceBase = "b439840ea92df22fdcdd7cbb9d1a25d7be5965f0";
const evidenceBase = "3ffde86e86d63badba60fee3d5c2ae9fb791237b";
const licenseBase = "24c8afba4273760334d486273cdf73e175c2ccaa";
const projectsBase = "f827b685ff6bffb57b3ad4bb115851f65ba48301";
const skillsBase = "e081cc211681d304b177f70b04655998333f40ea";
const chorusBase = "2df0da6758637a16bfb91679edfa3d2433555463";
const nameBase = "b497249ceb296b7304f94265d7339ac274bcee14";

for (const [gate, base, marker] of [
  ["portfolio_dec24", dec24Base, "[portfolio-pages-dec24]"],
  ["portfolio_patch", navigationBase, "[portfolio-navigation-dec24]"],
  ["portfolio_patch", cadenceBase, "[portfolio-cadence-dec24]"],
  ["portfolio_patch", evidenceBase, "[portfolio-evidence-dec26]"],
  ["portfolio_patch", nameBase, "[portfolio-name-dec30]"],
  ["portfolio_patch", licenseBase, "[portfolio-license-dec30]"],
  ["portfolio_patch", projectsBase, "[portfolio-projects-jan01]"],
  ["portfolio_patch", skillsBase, "[portfolio-skills-jan01]"],
  ["portfolio_patch", chorusBase, "[portfolio-chorus-jan01]"],
]) test(`${marker} requires its own gate and the existing service receipt without Worker writes`, async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const boundary = workflowJob(workflow, "publication-boundary");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  const { github, needs } = context;
  github.repository = "howardhayden/folio";
  github.event.before = base;
  github.event.head_commit.message = "Publish the portfolio " + marker;
  const selected = key => {
    const expression = boundary.split(key + ": ${{ ")[1].split(" }}")[0];
    return runInNewContext(expression, { github, contains: (text, marker) => text.includes(marker) }, { timeout: 100 });
  };
  const selector = gate.toUpperCase();
  for (const key of ["PORTFOLIO_DEC24", "PORTFOLIO_PATCH", "TOKENIZER_UPDATE"])
    assert.equal(selected(key), key === selector);
  assert.equal(selected("FOREST_PAGES"), false);
  assert.equal(selected("PORTFOLIO_DEC23"), false);
  assert.ok(boundary.includes('echo "' + gate + '=$' + selector + '" >> "$GITHUB_OUTPUT"'));
  assert.ok(boundary.includes(gate + ": ${{ steps.editorial.outputs." + gate + " }}"));
  assert.ok(boundary.split("documentation_only: ")[1].split("\n")[0].includes("steps.editorial.outputs." + gate + " == 'true'"));
  const outputs = needs["publication-boundary"].outputs;
  Object.assign(outputs, { documentation_only: "true", [gate]: "true", public_client_status: "enabled" });
  const patch = gate === "portfolio_patch";
  if (patch) {
    assert.ok(boundary.includes("patch_verified: ${{ steps.patch-guard.outcome }}"));
    outputs.patch_verified = "success";
  }
  const runs = name => workflowJobGuard(workflow, name, context);
  const noWrites = () => {
    for (const job of ["deploy_text_to_lattice_services", "deploy_held", "restore_long_prose_incumbent",
      "enforce_text_to_lattice_held_api", "restore_text_to_lattice_qualification_api", "expire_text_to_lattice_qualification_api"])
      assert.equal(runs(job), false, job);
  };
  assert.equal(runs("deploy"), true);
  noWrites();
  for (const [key, bad] of [["public_client_status", "held"], ["release_phase", "held"],
    ["release_phase", "qualification-pending"], ["documentation_only", ""], [gate, ""],
    ...(patch ? [["patch_verified", "skipped"], ["patch_verified", "failure"]] : [])]) {
    const previous = outputs[key];
    outputs[key] = bad;
    assert.equal(runs("deploy"), false);
    noWrites();
    outputs[key] = previous;
  }
  for (const job of ["build", "publication-boundary"]) {
    needs[job].result = "failure";
    assert.equal(runs("deploy"), false);
    noWrites();
    needs[job].result = "success";
  }
  needs.deploy.result = "failure";
  noWrites();
  needs["publication-boundary"].result = "failure";
  needs["publication-boundary"].outputs = { long_prose_update: "true" };
  needs.deploy_text_to_lattice_services.outputs = { incumbent_version: "original", candidate_version: "candidate" };
  noWrites();
  for (const [obj, key, bad] of [[github, "ref", "refs/heads/topic"], [github, "repository", "other/folio"],
    [github.event, "before", forestBase], [github.event, "before", base === cadenceBase ? navigationBase : cadenceBase],
    [github.event.head_commit, "message", "[forest-pages-v1]"], [github, "event_name", "workflow_dispatch"]]) {
    const previous = obj[key];
    obj[key] = bad;
    assert.equal(selected(selector), false);
    if (key !== "ref") assert.equal(runs("enforce_text_to_lattice_held_api"), true);
    obj[key] = previous;
  }
  const deploy = workflowJob(workflow, "deploy");
  for (const name of ["Use the reviewed documentation runtime", "Match the verified portfolio build to the qualified source",
    "Install the pinned service-check transport", "Require current main before the documentation service check",
    "Verify the existing service before publishing the forest", "Retain the sanitized forest service receipt"]) {
    const step = workflowStep(deploy, name);
    assert.ok(step.includes(" || needs.publication-boundary.outputs." + gate + " == 'true'"));
  }
});

test("the reviewed Chromebook diagram publication builds Pages without starting a service or held rollback", async () => {
  const workflow = await readFile(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  context.github.event.before = "9eb7fa49fbe48670ce1c23b84df388715c2ceae3";
  context.github.event.head_commit.message = "Publish Chromebook diagram [chromebook-lms]";
  context.needs["publication-boundary"].outputs.documentation_only = "true";
  assert.equal(workflowJobGuard(workflow, "deploy_text_to_lattice_services", context), false);
  assert.equal(workflowJobGuard(workflow, "deploy", context), true);
  context.needs.build.result = "failure";
  assert.equal(workflowJobGuard(workflow, "deploy", context), false);
  context.needs["publication-boundary"].result = "failure";
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), false);
  context.github.event.before = "another base";
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), true);
});

const tokenizerBase = "556a34af4bda17bb55336112fb9c1cdad00d54af";

for (const [kind, base, name] of [
  ["tokenizer", tokenizerBase, "tokenizer maintenance"],
  ["navigation", navigationBase, "navigation"],
  ["cadence", cadenceBase, "cadence"],
  ["evidence", evidenceBase, "evidence"],
  ["name", nameBase, "name"],
  ["license", licenseBase, "license"],
  ["projects", projectsBase, "projects"],
  ["skills", skillsBase, "skills"],
  ["chorus", chorusBase, "chorus"],
]) test(`${name} requires the exact qualified parent and only the reviewed regular files`, async () => {
  const boundary = workflowJob(await readFile(workflowPath, "utf8"), "publication-boundary");
  const step = workflowStep(boundary, kind === "tokenizer"
    ? "Verify the tokenizer maintenance release against its published parent"
    : "Verify the portfolio patch against its published parent");
  assert.ok(boundary.includes("fetch-depth: 2"));
  if (kind === "tokenizer") {
    assert.ok(boundary.includes("tokenizer_verified: ${{ steps.tokenizer-guard.outcome }}"));
    assert.ok(step.includes("id: tokenizer-guard\n        if: steps.editorial.outputs.tokenizer_update == 'true'"));
    assert.ok(step.includes("MAINTENANCE: ${{ steps.editorial.outputs.long_prose_update }}"));
  } else {
    assert.ok(step.includes("id: patch-guard\n        if: steps.editorial.outputs.portfolio_patch == 'true'"));
    assert.ok(step.includes("PUSH_BASE: ${{ github.event.before }}"));
  }
  assert.ok(step.includes("PHASE: ${{ steps.release-state.outputs.release_phase }}"));
  assert.ok(step.includes("CLIENT: ${{ steps.release-state.outputs.public_client_status }}"));
  assert.ok(step.includes("PUSH_HEAD: ${{ github.event.after }}"));
  assert.ok(step.endsWith("node scripts/verify-text-to-lattice-release.mjs --source"));
  const head = "c".repeat(40);
  const check = (env = {}) => execFileSync("bash", ["-c", step.split("run: |")[1].split("node --input-type")[0]], {
    env: { MAINTENANCE: "true", PHASE: "qualified", CLIENT: "enabled", PUSH_HEAD: head, GITHUB_SHA: head, ...env },
  });
  check();
  if (kind === "tokenizer") assert.throws(() => check({ MAINTENANCE: "false" }));
  for (const env of [{ PHASE: "held" }, { PHASE: "qualification-pending" },
    { CLIENT: "held" }, { PUSH_HEAD: base }]) assert.throws(() => check(env));

  const code = step.match(/import \{ execFileSync \} from "node:child_process";([\s\S]+)\n +NODE/u)[1];
  const verify = (raw, parents = base, before = base) => runInNewContext(code, {
    process: { env: { GITHUB_SHA: head, PUSH_BASE: before } },
    execFileSync(command, args) {
      assert.equal(command, "git");
      if (args[0] === "rev-list") {
        assert.deepEqual([...args], ["rev-list", "--parents", "-1", "HEAD"]);
        return head + " " + parents + "\n";
      }
      assert.deepEqual([...args], ["diff", "--no-renames", "--raw", "-z", base, "HEAD"]);
      return raw;
    },
  }, { timeout: 100 });
  const modified = [
    ".github/workflows/pages.yml", "scripts/verify-text-to-lattice-release.mjs",
    ...(kind === "tokenizer" ? [
      "app/resume/lattice/promptContract.js", "workers/text-to-lattice-api/huggingFaceAdapter.js",
      "tests/build-output-hygiene.test.mjs", "tests/lattice-protocol-capacity.test.mjs",
    ] : kind === "navigation" ? [
      "app/components/PortfolioShell.tsx", "app/components/Workbench.tsx",
      "app/resume/ResumeSearch.tsx", "tests/resume-search.test.mjs",
    ] : kind === "projects" ? [
      "app/projects/[slug]/page.tsx", "app/resume/projects.js",
      "app/semantic/portfolio.js", "tests/semantic-layer.test.mjs",
    ] : kind === "skills" ? [
      "app/data.ts", "app/resume/experienceMap.ts", "app/resume/projects.js",
      "app/resume/resumeSearchOntology.ts", "app/resume/skillEvidence.ts",
      "tests/rendered-html.test.mjs", "tests/resume-search.test.mjs",
      "tests/semantic-layer.test.mjs", "tests/skill-evidence.test.mjs",
      "tests/thought-search.test.mjs",
    ] : kind === "chorus" ? [
      "app/projects/[slug]/page.tsx", "app/resume/experienceMap.ts",
      "app/resume/projects.js", "app/resume/resumeSearchOntology.ts",
      "app/resume/skillEvidence.ts", "tests/rendered-html.test.mjs",
      "tests/resume-search.test.mjs", "tests/semantic-layer.test.mjs",
      "tests/thought-search.test.mjs",
    ] : kind === "license" ? [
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
      "tests/distribution-licensing.test.mjs",
    ] : kind === "cadence" ? [
      "app/resume/forest.ts", "app/resume/forestEngine.ts", "app/resume/forestType.ts", "tests/forest-text.test.mjs",
    ] : kind === "name" ? [
      "app/components/HomeView.tsx", "app/workbench.css", "tests/rendered-html.test.mjs",
    ] : [
      "README.md", "app/components/terminal-motion.css",
      "app/content/siteContent.js", "app/data.ts",
      "app/globals.css", "app/layout.tsx",
      "app/projects/[slug]/page.tsx", "app/resume/ForestTimeline.tsx",
      "app/resume/ProjectBrowser.tsx", "app/resume/ProjectResources.tsx",
      "app/resume/ResumeSearch.tsx", "app/resume/SkillStacks.tsx",
      "app/resume/forest-timeline.css", "app/resume/projectSelection.ts",
      "app/resume/projects.js", "app/resume/resumeSearchOntology.ts",
      "app/resume/skillEvidence.ts", "app/resume/thoughtSearch.ts",
      "app/semantic/portfolio.js", "scripts/terminal/explore.mjs",
      "scripts/terminal/export.mjs", "scripts/terminal/offline.mjs",
      "tests/rendered-html.test.mjs", "tests/resume-search.test.mjs",
      "tests/semantic-layer.test.mjs", "tests/thought-search.test.mjs",
    ]),
    "tests/lattice-deployment-workflow.test.mjs",
    "tests/lattice-release-boundary.test.mjs", "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "public/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "public/documentation/text-to-lattice/artifact-manifest.json",
  ];
  const date = kind === "projects" || kind === "skills" || kind === "chorus" ? "jan01"
    : kind === "name" || kind === "license" ? "dec30" : kind === "evidence" ? "dec26" : "dec24";
  const proof = `docs/release-evidence/text-to-lattice/${date}-${kind}-source-digests.json`;
  const additions = kind === "evidence" ? [
    "app/resume/StaticSkillIndex.tsx", "app/resume/searchReturn.ts",
    "app/resume/timelineLocation.ts", "app/semantic/curation.js",
    "tests/skill-evidence.test.mjs", "tests/timeline-context.test.mjs",
  ] : [];
  const modification = path => ":100644 100644 abcdef0 abcdef1 M\0" + path + "\0";
  const addition = path => ":000000 100644 0000000 abcdef2 A\0" + path + "\0";
  const raw = modified.map(modification).join("") + [...additions, proof].map(addition).join("");
  verify(raw);
  for (const path of additions) {
    assert.throws(() => verify(raw.replace(addition(path), modification(path))), /Unexpected evidence change/u);
    assert.throws(() => verify(raw.replace(path, proof)), /Unexpected evidence change/u);
    assert.throws(() => verify(raw.replace(addition(path), "")), /Incomplete evidence release/u);
  }
  if (kind !== "tokenizer") {
    assert.throws(() => verify(raw, dec24Base, dec24Base), /only parent/u);
    assert.throws(() => verify(raw, base, base === cadenceBase ? navigationBase : cadenceBase), /only parent/u);
  }
  for (const parents of ["", dec24Base, base + " " + head]) assert.throws(() => verify(raw, parents), /only parent/u);
  for (const invalid of [
    raw.replace(modified[1], "app/resume/lattice/outputProtection.js"),
    raw.replace(modified[2], "workers/text-to-lattice-api/wrangler.jsonc"),
    raw.replace(modified[2], modified[1]), raw.replace(proof, "docs/other.json"),
    raw.replace("100644 100644", "100644 120000"), raw.replace("000000 100644", "000000 100755"),
    raw.replace("000000 100644", "100644 100644"), raw.replace(" A\0", " M\0"), raw.replace(" M\0", " D\0"),
    raw.slice(0, raw.lastIndexOf(":000000")), raw + raw, raw.slice(0, -1),
  ]) assert.throws(() => verify(invalid), new RegExp(`Unexpected ${kind} change|Incomplete ${kind} release`, "u"));
});

test("the tokenizer push requires staged maintenance and restores its incumbent on failure", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const boundary = workflowJob(workflow, "publication-boundary");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "success" } });
  const { github, needs } = context;
  github.repository = "howardhayden/folio";
  github.event.before = tokenizerBase;
  github.event.head_commit.message = "Measure all tokenizers [lattice-long-prose]";
  const selected = key => runInNewContext(boundary.split(key + ": ${{ ")[1].split(" }}")[0], {
    github, contains: (text, marker) => text.includes(marker),
  }, { timeout: 100 });
  assert.equal(selected("TOKENIZER_UPDATE"), true);
  for (const key of ["SELECTED", "DOCS_DEC14", "PORTFOLIO_DEC23", "FOREST_PAGES", "PORTFOLIO_DEC24"])
    assert.equal(selected(key), false);
  assert.ok(boundary.includes('echo "tokenizer_update=$TOKENIZER_UPDATE" >> "$GITHUB_OUTPUT"'));
  assert.ok(boundary.includes('if [[ "$TOKENIZER_UPDATE" == "true" ]]; then LONG_PROSE_UPDATE=true; fi\n'
    + '          echo "long_prose_update=$LONG_PROSE_UPDATE" >> "$GITHUB_OUTPUT"'));
  const outputs = needs["publication-boundary"].outputs;
  Object.assign(outputs, { tokenizer_verified: "success", long_prose_update: "true",
    documentation_only: "false", public_client_status: "enabled" });
  const runs = name => workflowJobGuard(workflow, name, context);
  const service = needs.deploy_text_to_lattice_services;
  assert.equal(runs("deploy_text_to_lattice_services"), true);
  assert.equal(runs("deploy"), false);
  service.result = "success";
  assert.equal(runs("deploy"), true);
  for (const field of ["tokenizer_verified", "long_prose_update", "documentation_only", "public_client_status", "release_phase"]) {
    const original = outputs[field];
    for (const invalid of ["", field === "documentation_only" ? "true" : "false"]) {
      outputs[field] = invalid;
      assert.equal(runs("deploy_text_to_lattice_services"), false, field);
      assert.equal(runs("deploy"), false, field);
    }
    outputs[field] = original;
  }
  service.result = "skipped";
  Object.assign(service.outputs, { incumbent_version: "", candidate_version: "" });
  for (const job of ["publication-boundary", "build"]) {
    needs[job].result = "failure";
    assert.equal(runs("deploy_text_to_lattice_services"), false);
    assert.equal(runs("deploy"), false);
    assert.equal(runs("restore_long_prose_incumbent"), false);
    assert.equal(runs("enforce_text_to_lattice_held_api"), false);
    needs[job].result = "success";
  }
  Object.assign(service.outputs, { incumbent_version: "incumbent", candidate_version: "candidate" });
  for (const [result, publication] of [["failure", "skipped"], ["success", "failure"], ["success", "cancelled"], ["success", "success"]]) {
    service.result = result;
    needs.deploy.result = publication;
    assert.equal(runs("restore_long_prose_incumbent"), publication !== "success");
    assert.equal(runs("enforce_text_to_lattice_held_api"), false);
  }
  needs["publication-boundary"].result = "failure";
  for (const [object, field, value] of [[github, "event_name", "workflow_dispatch"], [github, "repository", "other/folio"],
    [github.event, "before", "unreviewed"], [github.event.head_commit, "message", "ordinary release"]]) {
    const original = object[field];
    object[field] = value;
    assert.equal(selected("TOKENIZER_UPDATE"), false);
    assert.equal(runs("enforce_text_to_lattice_held_api"), true);
    object[field] = original;
  }
});

test("long-prose update keeps the active release on build, model or publication failure", async () => {
  const workflow = await readFile(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  const context = workflowGuardContext({ event: "push", phase: "qualified", results: { build: "failure" } });
  context.github.event.head_commit.message = "Fit long prose [lattice-long-prose]";
  for (const parent of ["c2db3959e9d226f90402efe6bc6a8255a3896861", "7ce989ba46c0e14fba91484df04a30992edf0999", "b068fd78156544f33ae7cc30dd54abe7fa5940ee", "114cca95b3cff53c26f4aaf716906baf24c421cc", "b4f64866a372009b51a812b6e548db52a0fc61a4", "ea2c6a8d2957cf7f9484a14c64fe357659a364fe", "a007fb1f0c9a35f56b372903b9aa0765484d641f", "25c139b678202577cdd7c658cb96b09c78b08bcf", "b8e9b7498a682f1833fb2442dd09a105a94c8f81", "80da2a32ceb8f173f9e755f3e0cc9777fafa8b6a", "be50be50fcc11b5501b900923b56d6f9206ce2f1", "bf112745ecddfb2215640aae6eeeb2663fbc0d65", "fb56cd2810349c5d9edb189a53c31741291ee5ca", "02e4c660e8bb45b6d6ed4874dbb0916772779194", "48b4fd8b457aa1632a5ccd35fb0fe46d20dbb1b5", "5e32e234de5bc3dd63d1b06bdda617e3aa498e43", "7719606983897724bfb797ad3f887a0771aadc1d", "379b862f3db55d3418daca0131a2a2bbfa88fb41", "ba68f67937770e12f8b12c790efd96964effc397", "9e1b855bf553f0f53178b33d3ba0d1fa6330e86b", "1a597b7b043484909e94025ebcf5aba3750b3002", "e1454e5daea75dc1659e951f47e419f895c4d7e4", "2b803581f8f1ccb4f879cf798b5276e6c12a3b45", "90b7b205654503bd86d0cbbcd9cb0ed4e929e4ae", "51d438f50435bed2b62d038c0f442f1c81211c2c", "873ac8863f97272f9f0a8850b975dfadc853686a", "46aa34bb1e9587ca026a493fd258ee1c8e22181f", "4be83e0e7af29ba029cf8dbf6010be7aac5a46d2", "fb14e345d5fe27d43f213f28ec77e5f24a8fb7bf", "4d54bd4ce09a7d9b4b10a462d51f6f0064002480", "a616bf69f4f88d1a875de773f68b43fbf2c8c953", "fd547d541c54d42c9c92c421057c3f67a760bbf7", "5f3359e3d929e8a29f8746a6419449a5abc3c4ef", "d679e281a359a0fb43e5ed2b4af70ba9102d4866", "f459f0dbe2bed5cc0a7191e9033f8e8070604541", "5fcba24d67b98ac33e9697ea17336f51f7d52923"]) {
    context.github.event.before = parent;
    for (const outcome of ["success", "failure"]) {
      context.needs["publication-boundary"].result = outcome;
      assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), false);
    }
  }
  context.github.event.before = "unrelated";
  assert.equal(workflowJobGuard(workflow, "enforce_text_to_lattice_held_api", context), true);
  const service = workflow.slice(workflow.indexOf("  deploy_text_to_lattice_services:\n"), workflow.indexOf("\n  deploy:\n"));
  for (const [earlier, later] of [
    ["--capture-incumbent", "wrangler versions upload"], ["wrangler versions upload", "--maintenance-traffic staged"],
    ["--maintenance-traffic staged", "--maintenance-traffic candidate"],
    ["--maintenance-traffic candidate", "Verify deployed Text to Lattice API boundary and response policy"],
  ]) assert.ok(service.indexOf(earlier) >= 0 && service.indexOf(earlier) < service.indexOf(later));
  assert.ok(!service.includes("--long-prose-candidate"));
  assert.ok(service.includes("LATTICE_RETRY_MAINTENANCE_SMOKE: ${{ needs.publication-boundary.outputs.long_prose_update }}"));
  assert.match(service, /id: held-api-rollback[\s\S]*?outputs\.long_prose_update != 'true'/u);
  assert.match(workflow, /restore_long_prose_incumbent:[\s\S]*?needs: \[publication-boundary, deploy_text_to_lattice_services, deploy\][\s\S]*?verify-current-main-sha\.mjs[\s\S]*?--maintenance-traffic incumbent/u);
});

test("the staged release promotes its tested version and restores only its own traffic", async () => {
  const { transitionMaintenanceTraffic } = await import("../scripts/read-text-to-lattice-active-version.mjs");
  const command = await readFile(new URL("../scripts/read-text-to-lattice-active-version.mjs", import.meta.url), "utf8");
  assert.match(command, /"versions", "deploy", \.\.\.split, "--yes", "--config", configPath,\s*"--durable-objects-code-update-mode", "immediate"/u);

  const incumbent = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const candidate = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  let versions = [{ version_id: incumbent, percentage: 100 }];
  const allocations = [];
  const control = { inspect: () => ({ versions }), async deploy(split) {
    allocations.push(split);
    versions = split.map(entry => {
      const [id, percent] = entry.split("@");
      return { version_id: id, percentage: Number.parseInt(percent, 10) };
    });
  } };
  const move = (state) => transitionMaintenanceTraffic(state, incumbent, candidate, control);
  await assert.rejects(move("candidate"), /unexpected traffic transition/u);
  await move("staged");
  await move("incumbent");
  await move("staged");
  await move("candidate");
  await move("incumbent");
  await move("incumbent");
  assert.deepEqual(allocations, [
    [incumbent + "@100%", candidate + "@0%"], [incumbent + "@100%"],
    [incumbent + "@100%", candidate + "@0%"], [candidate + "@100%"], [incumbent + "@100%"],
  ]);
  versions = [{ version_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", percentage: 100 }];
  await assert.rejects(move("incumbent"), /outside this update/u);
  assert.equal(allocations.length, 5);
});
