---
title: Text to Lattice service blueprint
revision: 2026-11-23
authority: docs/text-to-lattice/LATTICE-DOCUMENTATION-ATLAS.json
generator: scripts/docs/build-text-to-lattice-documentation.mjs
---

<!-- The reading guide comes from app/content/projectDocuments.js. The full technical reference comes from the documentation atlas. -->

# Text to Lattice service blueprint

Follow one submission from consent to a terminal result. Qwen drafts, server code checks protected details, and Llama compares the candidate with the source. A repair must pass review on its own wording. The reader receives a checked rewrite, a checked original, a labeled review draft, or an explanation that the text was withheld.

[Admission](https://hah.dev/documentation/text-to-lattice/text-to-lattice-service-blueprint.html#bp-04) · [Drafting and checks](https://hah.dev/documentation/text-to-lattice/text-to-lattice-service-blueprint.html#bp-06) · [Review and outcome](https://hah.dev/documentation/text-to-lattice/text-to-lattice-service-blueprint.html#bp-07)

[Separate drafting from acceptance](https://hah.dev/documentation/text-to-lattice/evidence.html#service-path) · [A copied draft and an accepted original have different outcomes](https://hah.dev/documentation/text-to-lattice/evidence.html#repair-and-outcomes) · [The terminal follows real server work](https://hah.dev/documentation/text-to-lattice/evidence.html#server-progress) · [Safari and Brave completed the visitor path](https://hah.dev/documentation/text-to-lattice/evidence.html#browser-results)

[Provider history (release register)](https://hah.dev/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json) · Look up the record ID under `documentationFieldHistory.fieldsByRecord` for its original wording.

[Reading guide (JSON)](https://hah.dev/documentation/text-to-lattice/reading-guide.json)

<details>
<summary>Full technical reference</summary>


A visitor converts authorized prose into one bounded Lattice outcome through the disclosed remote capability.

[Open the interactive HTML edition](https://hah.dev/documentation/text-to-lattice/text-to-lattice-service-blueprint.html) · [Download complete Markdown](https://hah.dev/documentation/text-to-lattice/TEXT-TO-LATTICE-SERVICE-BLUEPRINT.md) · [Download the machine-readable register](https://hah.dev/documentation/text-to-lattice/documentation-atlas.json) · [Inspect the artifact manifest](https://hah.dev/documentation/text-to-lattice/artifact-manifest.json)

## Authority and claim boundary

This register describes the Lattice method at an architectural level and the bounded Text to Lattice implementation evidenced in this repository. It does not redistribute the exclusive register profile, certify universal conformance, or convert source tests into deployed proof.

Stable identifiers persist. A claim changes here with cited evidence; a rendered filter, expansion, or downloaded view never changes authoritative state.

The technical reference is generated from the atlas. The editorial overview and cited examples come from app/content/projectDocuments.js.

## Scenario contract

- **Actor:** A visitor using a secure, JavaScript-capable browser who is authorized to send the submitted text to the disclosed external service.
- **Goal:** Receive a bounded checked result, a review-marked material draft, an unable-to-attempt outcome with no transformed text, or a finite machine-readable error after one deliberate external-processing submission.
- **Method:** Follow one confirmed submission from the browser to the Worker, through generation and independent review, and back to the visitor. The Worker allows 15 minutes for standard jobs and 30 minutes for qualifying long jobs. The browser allows another five minutes for setup and delivery.

## Lines

| ID | Line | Between | Accountability meaning |
| --- | --- | --- | --- |
| BP-LINE-01 | Line of interaction | Visitor action and frontstage | What the visitor directly authorizes, acts upon, cancels, and receives. |
| BP-LINE-02 | Line of visibility | Frontstage and backstage client/server | The interface discloses external processing and bounded outcomes; prompts, provider calls, validation, and repair remain implementation details. |
| BP-LINE-03 | Line of trust and network | Browser, same-origin API, and external provider | The browser sends prose only to the same-origin API after confirmation. The API Worker holds HF_TOKEN and sends bounded requests through Hugging Face and OpenRouter to the selected inference providers. |
| BP-LINE-04 | Line of accountability | As-built evidence and release claims | Source and tests support repository claims; current remote deployment, live-provider behavior, provider retention, and manual exercises require separate evidence. |

## Complete blueprint

| Stage | Visitor action | Frontstage | Backstage client/server | Support/network | Evidence/recovery | Data crossing boundary |
| --- | --- | --- | --- | --- | --- | --- |
| **BP-01 · Read the boundary** | Opens Text to Lattice and reads the purpose, limits, external-processing warning, restricted-information warning, and canonical documentation link. | The dialog names the same-origin API, external service, fixed model roles, application no-retention rule, provider limitation, and finite outcomes before accepting a submission. | The interface resolves the named lattice.remote capability and local input prerequisites without contacting /api/lattice. | No transformation request or provider call occurs on open, edit, validation failure, dismissal, or cancellation before submission. | Unsupported capability yields a precise unavailable state while the semantic documentation remains available. | No submitted prose crosses a network boundary. |
| **BP-02 · Compose and preflight** | Enters one to 700 Unicode-aware words and chooses a supported requested mode. | The shared counter and concise inline validation expose only actionable limits. | The browser validates Unicode structure, 12,000 code units, 65,536 request bytes, passage and work-group ceilings, the requested mode, and schema version before enabling submission. | The same-origin API and provider remain untouched during editing and failed preflight. | The source stays editable; rejection is local, bounded, and does not truncate or relabel text. | Source and structural findings remain in the browser document. |
| **BP-03 · Authorize external processing** | Reviews the warning and deliberately chooses Process with external service, or chooses Cancel. | The confirmation tells visitors that their text leaves hah.dev. It names Hugging Face, OpenRouter, DeepInfra and CoreWeave and explains that the providers handle the text under their own policies. | Only the explicit submission action acquires the origin-wide browser Web Lock and creates the content-free setup plus exact content request; there is no implicit submit, prefetch, or background send, and no automatic retry. | No setup or content request exists unless the visitor confirms. | Cancel and pre-submit dismissal preserve local work without transmission. | Authorization precedes the content-free setup and the single content-bearing browser request for this attempt. |
| **BP-04 · Establish session, submit, and admit** | Waits after the deliberate submission or cancels the client wait. | A finite working state is announced without promising success; a cookie, quota, or service failure requires another deliberate submission. | Under an origin-wide Web Lock the browser establishes a session using a bodyless request with the application/vnd.hah.text-to-lattice-visitor-session.v1+json media type, then sends one content-bearing POST /api/lattice. A missing or invalid signed session returns 428 visitor_session_required before inference. Atomic admission allows 30 accepted transformations globally per UTC day and 3 per cooperating canonical client with an ordinary persistent browser cookie jar per UTC day. | The Worker reads only the signed __Secure-hah-lattice-api-visitor cookie for admission and discards cf_clearance. Setup uses no transformation quota. Once admitted, an attempt counts even if the browser disconnects or a provider fails. | A transport or non-204 setup failure prevents the content request and consumes no transformation quota. If a 204 setup's cookie is blocked or dropped, the Worker rejects the one content request before admission or provider work. Cancellation aborts the client wait but does not refund an admitted attempt; rate limit, timeout, invalid request, and service failures terminate without an automatic retry. Evidence retains only value-free cookie metadata. | The setup contains no submitted text. Only the content request places submitted text in bounded API request memory. HF_TOKEN and VISITOR_COOKIE_SECRET remain server-only; quota state contains only the current-day aggregate and bounded opaque visitor counts, never IP address, browser fingerprint, submitted content, or result; and no provider address or credential enters either browser request. |
| **BP-05 · Analyze with fixed generator** | Receives progress semantics only; cannot select a provider, URL, model, prompt, header, or credential. | The progress bar and diagram show the phase reported by the Worker. Switching views keeps the same request running. | The Worker asks Qwen to identify source relationships and protected wording. It validates the analysis against the source and a closed schema, with clarification questions required to be empty. | Hugging Face routes Qwen/Qwen3-235B-A22B-Instruct-2507:deepinfra through OpenRouter to DeepInfra. Analysis calls have a 300-second ceiling within the job deadline. | Malformed, oversized, hostile, unavailable, or length-limited upstream output fails closed or receives only bounded same-model schema correction within the overall pipeline budget. A length finish is never prefix-parsed, silently completed, or automatically retried. | The Worker sends the source and bounded analysis instructions over the disclosed inference route. The browser connects only to hah.dev, and the provider credential stays on the Worker. |
| **BP-06 · Draft and deterministically check** | Waits for the bounded pipeline; no clarification question is presented. | The service does not solicit follow-up prose or silently broaden the requested mode. | The fixed Qwen generator drafts a material candidate while deterministic checks enforce source coverage, protected spans, semantic polarity, quantities, modality, uncertainty, and bounded work and repair ceilings. | Schema correction and repair may call the same fixed generator within the declared completion budget, never as transport retry or provider/model fallback. | Rejected candidates and provider-authored issue prose cannot become new semantic authority. | Only bounded pipeline prompts and candidate records exist in request memory and provider processing; the application defines no persistent content sink. |
| **BP-07 · Verify and classify** | Waits for one terminal outcome. | The eventual label distinguishes translated, conformant-for-context, review-required, unable-to-attempt, and finite request errors. | An independent Llama model compares the draft with the source and checks the final candidate. The Worker validates both verdicts and withholds text that fails the release checks. | Hugging Face routes meta-llama/Llama-3.3-70B-Instruct:coreweave through OpenRouter to CoreWeave. Verification allows 180 seconds per call and certification allows 120, within the same job deadline. | Malformed, ambiguous, incomplete, or non-success responses including length finishes fail closed. Contract objects with undeclared fields fail closed. A verifier failure cannot be relabeled as success, prefix-parsed, automatically retried, or redirected to a provider or model fallback. | Verification prompts and candidate text cross the external-provider boundary in bounded request memory. |
| **BP-08 · Return, retain locally, or start over** | Reads, copies, closes, starts over, or deliberately submits a later attempt. | The browser renders only the validated closed response, protects output interaction without claiming capture prevention, and exposes accurate retry timing without initiating it. | The client validates the complete JSON envelope, or waits for a valid terminal plus EOF when streaming. Closing the dialog leaves the request running. Cancel stops the client wait. | API responses carry no-store; hah.dev defines no application database, object storage, cache, queue, raw-content log, or analytics event for content. | A new attempt requires a new explicit action. Repository checks do not prove live provider behavior or external-provider retention. | Bounded result or error returns to the browser; application request memory is released, while external-provider handling remains governed by its own policies. |

## Failure and recovery register

<details id="bp-01">
<summary><strong>BP-01</strong> · Read the boundary</summary>

- **Failure:** The browser cannot satisfy the secure-context, JavaScript, segmentation, or named-capability requirement.
- **Recovery:** Read the method and limitation record or use a compatible browser; no text was transmitted.
- **Network boundary:** No submitted prose crosses a network boundary.

</details>

<details id="bp-02">
<summary><strong>BP-02</strong> · Compose and preflight</summary>

- **Failure:** Input exceeds a published boundary or contains unsafe structure.
- **Recovery:** Revise the source locally; no remote work began.
- **Network boundary:** Source and structural findings remain in the browser document.

</details>

<details id="bp-03">
<summary><strong>BP-03</strong> · Authorize external processing</summary>

- **Failure:** Authorization is absent, stale, or the component unmounts.
- **Recovery:** Remain local and require a fresh deliberate action for any later attempt.
- **Network boundary:** Authorization precedes the content-free setup and the single content-bearing browser request for this attempt.

</details>

<details id="bp-04">
<summary><strong>BP-04</strong> · Establish session, submit, and admit</summary>

- **Failure:** Setup transport or response fails, the signed cookie is blocked, dropped, or invalid, the content request is invalid, the global or scoped browser-cookie-jar UTC-day quota is exhausted, the admission authority or service fails closed, the client wait is canceled, the request times out, or the same-origin API is unreachable.
- **Recovery:** Return a bounded error; setup or cookie-storage failure sends no content to the provider, any retry requires a new deliberate submission, and an admitted attempt remains counted without refund.
- **Network boundary:** The setup contains no submitted text. Only the content request places submitted text in bounded API request memory. HF_TOKEN and VISITOR_COOKIE_SECRET remain server-only; quota state contains only the current-day aggregate and bounded opaque visitor counts, never IP address, browser fingerprint, submitted content, or result; and no provider address or credential enters either browser request.

</details>

<details id="bp-05">
<summary><strong>BP-05</strong> · Analyze with fixed generator</summary>

- **Failure:** The fixed generator times out, fails, or cannot produce an admissible closed record within budget.
- **Recovery:** Terminate with a bounded error or unable-to-attempt outcome; do not switch provider or model.
- **Network boundary:** The Worker sends the source and bounded analysis instructions over the disclosed inference route. The browser connects only to hah.dev, and the provider credential stays on the Worker.

</details>

<details id="bp-06">
<summary><strong>BP-06</strong> · Draft and deterministically check</summary>

- **Failure:** No candidate clears the protected gates within the finite budget.
- **Recovery:** Return unable-to-attempt with no transformed text or a bounded machine error.
- **Network boundary:** Only bounded pipeline prompts and candidate records exist in request memory and provider processing; the application defines no persistent content sink.

</details>

<details id="bp-07">
<summary><strong>BP-07</strong> · Verify and classify</summary>

- **Failure:** The candidate fails a semantic gate, the provider violates the closed structured-output contract, the completion ends at its bounded output limit, or deterministic host validation rejects the result.
- **Recovery:** Bounded same-model repair may occur within policy; otherwise return review-required, unable-to-attempt, or a finite error as the closed protocol permits.
- **Network boundary:** Verification prompts and candidate text cross the external-provider boundary in bounded request memory.

</details>

<details id="bp-08">
<summary><strong>BP-08</strong> · Return, retain locally, or start over</summary>

- **Failure:** The response is malformed, too large or interrupted, or the visitor explicitly cancels the request.
- **Recovery:** Show a bounded error or preserve valid terminal state; never auto-retry or route content elsewhere.
- **Network boundary:** Bounded result or error returns to the browser; application request memory is released, while external-provider handling remains governed by its own policies.

</details>

## Lifecycle ownership

External providers are dependencies, not assumed accountable owners. Accountability remains assigned to a Lattice or hah.dev maintainer, the site owner, or the visitor at each handoff.

| ID | Surface | Accountable owner | Responsibility | Handoff evidence |
| --- | --- | --- | --- | --- |
| OWN-01 | Lattice contract | Lattice maintainer | Govern the method, licensed profile boundary, version, and authorized conformance claims. | A cited upstream revision, applicable license terms, and an explicit public claim boundary. |
| OWN-02 | hah.dev client | Portfolio implementation maintainer | Keep input bounds, explicit external-processing consent, the origin-wide Web Lock across content-free visitor-session setup and exactly one content request, exact request construction, accessibility, cancellation, and public outcome behavior aligned with the requirements. | Exact source revision, named capability and shared-lock tests, modal lifecycle tests, and built static artifact inspection. |
| OWN-03 | Same-origin Text to Lattice API | hah.dev service operator | Validate method, path, origin, the two closed media envelopes, schema, modes, content limits, and the only permitted browser-owned quota cookie; establish or preserve that cookie without admission or provider work; reject missing-cookie content before both; keep HF_TOKEN and VISITOR_COOKIE_SECRET server-only; atomically enforce 30 accepted transformations globally per UTC day and 3 per cooperating canonical client with an ordinary persistent browser cookie jar per UTC day without IP, fingerprint, or content identity; state intentional cookie clearing and uncooperative callers outside the per-browser claim while keeping the global bound exact; count admitted failures without refund or an in-pipeline shared quota recheck; and return bounded no-store responses. These daily admission limits apply in standard deployment. The operator-ended browser qualification lifts both. | Reviewed Worker revision, exact route, secret, Durable Object, rate-shaper, and cookie inventory; setup/no-admission and missing-cookie pre-admission tests; instrumented admission tests; bounded live probes; value-free Set-Cookie metadata; and staged service checks. The application allows 32 calls per standard job and 64 per qualifying long job. This deployment reserves against the edge limit of 50, for at most 1,500 outbound calls from 30 ordinary admissions. |
| OWN-04 | External inference routing | Text to Lattice release maintainer | Pin the Hugging Face endpoint and the generator and reviewer identities. Review provider terms and require deterministic host checks before releasing a result. | Exact endpoint and model identities; server-only secret proof; adapter allowlist, bounded structured-output, and host-validation tests; provider terms review; and bounded live-provider evidence. |
| OWN-05 | Application data lifecycle | hah.dev service operator | Define no application storage, raw-content logging, cache, queue, or analytics sink for source, prompts, candidates, results, or raw provider bodies; keep content only in bounded request memory. | Static sink scan, binding inventory, no-store response capture, log configuration review, and an explicit provider-policy limitation. |
| OWN-06 | Static Pages, response policy, and documentation export | Portfolio documentation maintainer | Publish concise external-processing semantics, deterministic projections, working links, escaped register content, matching integrity metadata, and a browser policy that permits only the named same-origin capability. | Documentation drift check, SHA-256 manifest, generated-page inspection, route tests, and live CSP and Permissions-Policy captures. |
| OWN-07 | Exact-revision release approval | Site owner | Accept or reject residuals and approve only the exact source, configuration, artifacts, provider controls, and current remote deployment evidence reviewed. | A dated gate record naming the revision and artifact digests, with GATE-02 and GATE-06 satisfied by current remote evidence rather than historical browser-local evidence. |
| OWN-08 | Visitor authorization and information choice | Visitor | Use text they are authorized to process, avoid restricted information, deliberately choose Process with external service, and decide whether disclosed external-provider residuals are acceptable. | Visible purpose, transmission, restricted-information, provider, retention-boundary, outcome, and residual disclosures before submission. |

## Binding data-flow rule

After explicit confirmation, one origin-wide Web Lock spans a bodyless same-origin `POST /api/lattice` visitor-session setup and, after its accepted 204, exactly one content-bearing `POST /api/lattice` with `{text, requested_mode, schema_version: 1}`. Setup carries no content and makes no quota claim or provider call. A transport or non-204 setup response prevents the content request; if the accepted setup's HttpOnly cookie is blocked or dropped, the Worker rejects the single content request as `428 visitor_session_required` before admission or provider work, so setup or cookie-storage failure never sends content to the provider. The Worker uses server-created prompts with the fixed DeepInfra-served Qwen generator and CoreWeave-served Llama verifier through Hugging Face and OpenRouter, then returns one validated bounded result or machine-readable error. The canonical client opts into a content-free phase stream on that same content request; default JSON callers remain supported. Only actual closed engine phase names precede the existing strict terminal result or error. The stream is capped at 128 phase frames plus one terminal and 262144 total UTF-8 bytes, including framing, with 512 bytes reserved for a bounded error. One valid terminal and EOF are required before a result is returned. HTTP 200 alone is not transformation success. The existing deadline, qualification expiry, cancellation and Web Lock span complete processing; there is no extra request, retry, reconnect, polling or completion-percentage claim. `HF_TOKEN` remains server-only; hah.dev defines no application storage, raw-content log, cache, queue, or analytics sink for content, performs no automatic retry, and has no alternate provider or model fallback. External-provider processing and retention remain governed by provider policies. Hugging Face routes generation through OpenRouter to DeepInfra and review through OpenRouter to CoreWeave. OpenRouter records metadata, describes anonymous prompt categorization and can retain content for safety or legal purposes. Its HF-specific settings are unknown. DeepInfra describes deletion of ordinary inputs and outputs after inference, with temporary caching, authorized support, legal and operational exceptions. CoreWeave describes zero data retention by default for serverless inference. Optional tracing can record requests. The tracing setting for this route is unknown. External-provider retention, deletion and processing behavior are not guaranteed by hah.dev.

Repository tests support the as-built rows. They do not establish that the remote API, encrypted secret binding, provider behavior, response policy, application nonretention boundary, or canonical-browser lifecycle is deployed or observed in production.

## Source register

- **SRC-HF-DEEPINFRA-CLIENT — Hugging Face DeepInfra explicit-provider client at e59d02918671448aeca3a5d96a5f9ac05556a9e9** [Reviewed source](https://github.com/huggingface/huggingface.js/blob/e59d02918671448aeca3a5d96a5f9ac05556a9e9/packages/inference/src/providers/deepinfra.ts)
- **SRC-REQUIREMENTS — Text to Lattice public requirements** [docs/lattice-resume-demo-requirements.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/lattice-resume-demo-requirements.md)
- **SRC-DEMO — Bounded pipeline coordinator** [app/resume/latticeDemo.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/latticeDemo.js)
- **SRC-INPUT — Input and clarification policy** [app/resume/lattice/inputPolicy.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/inputPolicy.js)
- **SRC-SEGMENTS — Lossless segmentation** [app/resume/lattice/segments.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/segments.js)
- **SRC-PROTECTED — Protected-span handling** [app/resume/lattice/protectedSpans.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/protectedSpans.js)
- **SRC-PROMPTS — Closed prompts and schemas** [app/resume/lattice/promptContract.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/promptContract.js)
- **SRC-VALIDATORS — Deterministic semantic validators** [app/resume/lattice/validators.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/validators.js)
- **SRC-LOCAL-MODEL — Historical inactive local model adapter** [app/resume/lattice/localModel.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/localModel.js)
- **SRC-MODEL-CONTRACT — Historical inactive browser-model contract** [app/resume/lattice/modelContract.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/modelContract.js)
- **SRC-MODEL-WORKER — Historical inactive isolated WebLLM worker** [app/resume/lattice/latticeWebllm.worker.ts](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/latticeWebllm.worker.ts)
- **SRC-ASSET-POLICY — Historical inactive model-asset request policy** [app/resume/lattice/assetRequestPolicy.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/assetRequestPolicy.js)
- **SRC-ATTESTATION — Historical inactive cross-origin attestation protocol** [app/resume/lattice/attestation.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/attestation.js)
- **SRC-USAGE-LEASE — Historical inactive browser lease client** [app/resume/lattice/usageLease.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/usageLease.js)
- **SRC-USAGE-POLICY — Historical inactive usage and capacity policy** [app/resume/lattice/usagePolicy.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/usagePolicy.js)
- **SRC-OUTPUT — Output protection controls** [app/resume/lattice/outputProtection.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/outputProtection.js)
- **SRC-LEASE-WORKER — Historical inactive lease Worker request coordinator** [workers/text-to-lattice-lease/worker.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-lease/worker.js)
- **SRC-DEMO-PROFILE — Historical inactive bounded Cloudflare demonstration profile** [workers/text-to-lattice-lease/demonstrationProfile.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-lease/demonstrationProfile.js)
- **SRC-USAGE-STORAGE — Historical inactive global usage authority** [workers/text-to-lattice-lease/usageStorage.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-lease/usageStorage.js)
- **SRC-FRAME — Historical inactive Turnstile verification bridge** [workers/text-to-lattice-attestation-frame/public/turnstile/bridge.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-attestation-frame/public/turnstile/bridge.js)
- **SRC-RESPONSE-POLICY — Résumé response-policy Worker** [workers/text-to-lattice-response-policy/worker.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-response-policy/worker.js)
- **SRC-PUBLIC-CONTRACT — Public Text to Lattice disclosure and policy contract** [app/content/textToLatticeContent.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/content/textToLatticeContent.js)
- **SRC-NETWORK-CAPABILITY — Named browser network capability** [app/privacy/networkCapabilities.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/privacy/networkCapabilities.js)
- **SRC-REMOTE-PROTOCOL — Remote request and response protocol** [app/resume/lattice/remoteProtocol.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/remoteProtocol.js)
- **SRC-REMOTE-CLIENT — Same-origin remote request client** [app/resume/lattice/remoteRequest.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/lattice/remoteRequest.js)
- **SRC-API-WORKER — Same-origin Text to Lattice API Worker** [workers/text-to-lattice-api/worker.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/worker.js)
- **SRC-HF-ADAPTER — Fixed Hugging Face chat adapter for Qwen generation and Llama review** [workers/text-to-lattice-api/huggingFaceAdapter.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/huggingFaceAdapter.js)
- **SRC-API-CONFIG — Text to Lattice API Worker configuration** [workers/text-to-lattice-api/wrangler.jsonc](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/wrangler.jsonc)
- **SRC-CAPACITY-POLICY — Atomic Text to Lattice request-admission policy** [workers/text-to-lattice-api/capacityPolicy.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/capacityPolicy.js)
- **SRC-CAPACITY-CLIENT — Text to Lattice request-admission client** [workers/text-to-lattice-api/capacityClient.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/capacityClient.js)
- **SRC-CAPACITY-GATE — Text to Lattice Durable Object admission authority** [workers/text-to-lattice-api/capacityGate.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/capacityGate.js)
- **SRC-VISITOR-COOKIE — API-scoped signed browser quota cookie** [workers/text-to-lattice-api/visitorCookie.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/workers/text-to-lattice-api/visitorCookie.js)
- **SRC-API-SECRET-BOOTSTRAP — Fail-closed API secret bootstrap** [scripts/bootstrap-text-to-lattice-api-secrets.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/bootstrap-text-to-lattice-api-secrets.mjs)
- **SRC-API-DEPLOYMENT-EVIDENCE — Text to Lattice API deployment-evidence builder** [scripts/build-text-to-lattice-deployment-evidence.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/build-text-to-lattice-deployment-evidence.mjs)
- **SRC-API-PRODUCTION-VERIFY — Text to Lattice production API verifier** [scripts/verify-text-to-lattice-api-production.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/verify-text-to-lattice-api-production.mjs)
- **SRC-API-QUALIFICATION-USAGE — Qualification-only provider usage and catalog cost evidence** [scripts/text-to-lattice-qualification-usage.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/text-to-lattice-qualification-usage.mjs)
- **SRC-SECRET-BOOTSTRAP — Historical inactive lease secret bootstrap** [scripts/bootstrap-text-to-lattice-secrets.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/bootstrap-text-to-lattice-secrets.mjs)
- **SRC-ROUTE-INVENTORY — Authenticated Worker route inventory verifier** [scripts/verify-text-to-lattice-route-inventory.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/scripts/verify-text-to-lattice-route-inventory.mjs)
- **SRC-TEST-ENGINE — Engine executable contracts** [tests/lattice-demo.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-demo.test.mjs)
- **SRC-TEST-SECURITY — Security executable contracts** [tests/lattice-security.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-security.test.mjs)
- **SRC-TEST-ISOLATE — Isolate hardening executable contracts** [tests/lattice-isolate-hardening.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-isolate-hardening.test.mjs)
- **SRC-TEST-CAPACITY — Protocol capacity executable contracts** [tests/lattice-protocol-capacity.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-protocol-capacity.test.mjs)
- **SRC-TEST-A11Y — Modal accessibility source contracts** [tests/lattice-modal-accessibility.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-modal-accessibility.test.mjs)
- **SRC-TEST-CAPABILITY — Remote capability executable contracts** [tests/lattice-network-capability.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-network-capability.test.mjs)
- **SRC-TEST-GOVERNANCE — Remote governance executable contracts** [tests/lattice-network-governance.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-network-governance.test.mjs)
- **SRC-TEST-API — Remote API Worker executable contracts** [tests/lattice-api-worker.test.mjs](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/tests/lattice-api-worker.test.mjs)
- **SRC-PROJECTS — Portfolio project and ecosystem register** [app/resume/projects.js](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/app/resume/projects.js)
- **SRC-RELEASE-REGISTER — Machine-enforced Text to Lattice release register** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json)
- **SRC-RELEASE-QUALIFICATION — Text to Lattice release qualification** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
- **SRC-LLAMA-3-1-LICENSE — Historical predecessor source; original label: Active Llama 3.1 Community License at the reviewed model revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/LICENSE)
- **SRC-LLAMA-3-1-AUP — Historical predecessor source; original label: Active Llama 3.1 Acceptable Use Policy at the reviewed model revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/USE_POLICY.md)
- **SRC-LLAMA-LICENSE — Historical Llama 3.2 Community License** [Reviewed source](https://developer.meta.com/ai/llama3_2/license/)
- **SRC-LLAMA-AUP — Historical Llama 3.2 Acceptable Use Policy** [Reviewed source](https://developer.meta.com/ai/llama3_2/use-policy/)
- **SRC-LLAMA-EVAL — Non-operational Llama-use evaluation cases** [docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json)
- **SRC-WASM-PR — Upstream current-WASM rebuild record** [Reviewed source](https://github.com/mlc-ai/binary-mlc-llm-libs/pull/158)
- **SRC-LAT-README — Lattice README at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-ARCH — Lattice architecture at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-REQ — Lattice requirements at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-SEMANTIC — Lattice semantic core at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-CONTEXT — Lattice context core at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-PROFILE — Lattice profile compiler at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-ENGINE — Lattice engine at the reviewed revision** Owner repository reference (restricted access)
- **SRC-LAT-ADVERSARIAL — Lattice adversarial executable contracts at the reviewed revision** Owner repository reference (restricted access)
- **SRC-NNG-SKILL — NN/g skill mapping** [Reviewed source](https://www.nngroup.com/articles/skill-mapping/)
- **SRC-NNG-BLUEPRINT — NN/g service blueprint definition** [Reviewed source](https://www.nngroup.com/articles/service-blueprints-definition/)
- **SRC-HF-CHAT — Hugging Face OpenAI-compatible chat-completions API** [Reviewed source](https://huggingface.co/docs/inference-providers/tasks/chat-completion)
- **SRC-HF-STRUCTURED — Hugging Face structured-output guidance** [Reviewed source](https://huggingface.co/docs/inference-providers/guides/structured-output)
- **SRC-HF-SECURITY — Hugging Face security and privacy policy** [Reviewed source](https://huggingface.co/security)
- **SRC-HF-NSCALE — Historical predecessor source; original label: Hugging Face Nscale provider documentation** [Reviewed source](https://huggingface.co/docs/inference-providers/providers/nscale)
- **SRC-HF-DEEPINFRA — Hugging Face DeepInfra provider documentation** [Reviewed source](https://huggingface.co/docs/inference-providers/providers/deepinfra)
- **SRC-LATTICE-UPSTREAM — Lattice upstream repository** Owner repository reference (restricted access)
- **SRC-HF-MODEL-CATALOG — Hugging Face current routed model/provider metadata** [Reviewed source](https://router.huggingface.co/v1/models)
- **SRC-HF-NSCALE-MAPPING — Historical predecessor source; original label: Hugging Face Nscale model mapping** [Reviewed source](https://huggingface.co/api/partners/nscale/models)
- **SRC-NSCALE-CHAT — Historical predecessor source; original label: Nscale chat-completion schema contract** [Reviewed source](https://docs.nscale.com/api-reference/inference/create-chat-completion)
- **SRC-HF-PROVIDER-SECURITY — Hugging Face inference-provider security boundary** [Reviewed source](https://huggingface.co/docs/inference-providers/security)
- **SRC-NSCALE-PRIVACY — Historical predecessor source; original label: Nscale public privacy policy** [Reviewed source](https://www.nscale.com/policies/privacy-policy)
- **SRC-NSCALE-SHARED-RESPONSIBILITY — Historical predecessor source; original label: Nscale shared responsibility model** [Reviewed source](https://docs.nscale.com/docs/help/shared-responsibility)
- **SRC-NSCALE-WEBSITE-TERMS — Historical predecessor source; original label: Nscale public website terms and their scope** [Reviewed source](https://www.nscale.com/policies/terms-conditions)
- **SRC-QWEN-NEXT-SOURCE — Qwen3 Next 80B A3B Instruct reviewed author revision** [Reviewed source](https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct/tree/9c7f2fbe84465e40164a94cc16cd30b6999b0cc7)
- **SRC-DEEPINFRA-NEXT — DeepInfra Qwen3 Next model metadata** [Reviewed source](https://deepinfra.com/Qwen/Qwen3-Next-80B-A3B-Instruct)
- **SRC-DEEPINFRA-DATA-PRIVACY — DeepInfra public inference data-privacy statements** [Reviewed source](https://docs.deepinfra.com/account/data-privacy)
- **SRC-DEEPINFRA-TERMS — DeepInfra public service terms** [Reviewed source](https://deepinfra.com/terms)
- **SRC-DEEPINFRA-PRIVACY — DeepInfra public privacy policy** [Reviewed source](https://deepinfra.com/privacy)
- **SRC-QWEN-235B-SOURCE — Qwen3 235B A22B Instruct 2507 reviewed author revision** [Reviewed source](https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507/tree/ac9c66cc9b46af7306746a9250f23d47083d689e)
- **SRC-DEEPINFRA-235B — DeepInfra Qwen3 235B Instruct 2507 model metadata** [Reviewed source](https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507)
- **SRC-LLAMA-3-3-LICENSE — U28 Llama 3.3 Community License at reviewed author revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/LICENSE)
- **SRC-LLAMA-3-3-AUP — U28 Llama 3.3 Acceptable Use Policy at reviewed author revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/USE_POLICY.md)
- **SRC-HF-SCALEWAY — Hugging Face Scaleway provider routing** [Reviewed source](https://huggingface.co/docs/inference-providers/providers/scaleway)
- **SRC-SCALEWAY-STRUCTURED — Scaleway documented structured output capabilities** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/how-to/use-structured-outputs/)
- **SRC-SCALEWAY-PRIVACY — Scaleway processing, investigation retention and cache policy** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/reference-content/data-privacy/)
- **SRC-SCALEWAY-AI-CONDITIONS — Scaleway AI Specific Conditions reviewed for U28** [Reviewed source](https://www-uploads.scaleway.com/Specific_Conditions_AI_Services_275907180f.pdf)
- **SRC-SCALEWAY-LIFECYCLE — Scaleway model lifecycle and replacement boundary** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/reference-content/model-lifecycle/)
- **SRC-D31-REQUIREMENTS — D31 source-only v22 strict-message shape contract and spent U28 boundary** [docs/lattice-resume-demo-requirements.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/lattice-resume-demo-requirements.md)
- **SRC-D31-EVIDENCE — Actual #315 partial failure evidence and D31 diagnostic claim boundaries** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
- **SRC-D32-REQUIREMENTS — U29/D32 approved source-only optional null review-message contract and zero paid scope** [docs/lattice-resume-demo-requirements.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/lattice-resume-demo-requirements.md)
- **SRC-D32-EVIDENCE — Actual #318 finite shape, partial failure and held scope; approved D32 validation pending** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
- **SRC-D33-REQUIREMENTS — D33 scoped metadata-only active-context method under the conditional U13 window** [docs/lattice-resume-demo-requirements.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/lattice-resume-demo-requirements.md)
- **SRC-D33-EVIDENCE — Source-only current-context method, exact point-observation limits and pending actual native evidence** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md](https://github.com/howardhayden/folio/blob/784cc7c62f20a073986bae09a174ca688fb6608f/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
- **SRC-HF-OVHCLOUD — Historical OVHcloud route. Hugging Face OVHcloud routed provider integration** [Reviewed source](https://huggingface.co/docs/inference-providers/en/providers/ovhcloud)
- **SRC-OVHCLOUD-TERMS — Historical OVHcloud route. OVHcloud standard AI Endpoints service conditions, Aug26 2026 Appendix10** [Reviewed source](https://contract.eu.ovhapis.com/1.0/pdf/Conditions_particulieres_OVH_Stack-we.pdf)
- **SRC-OVHCLOUD-PRIVACY — Historical OVHcloud route. OVHcloud AI Endpoints published content and billing-data boundary** [Reviewed source](https://www.ovhcloud.com/en/public-cloud/ai-endpoints/)
- **SRC-OVHCLOUD-CONDUCT — Historical OVHcloud route. OVHcloud canonical AI Code of Conduct, Apr28 2025** [Reviewed source](https://contract.eu.ovhapis.com/1.0/pdf/AI_Code-IE.pdf)
- **SRC-OVHCLOUD-LIFECYCLE — Historical OVHcloud route. OVHcloud AI Endpoints troubleshooting and lifecycle** [Reviewed source](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-troubleshooting)
- **SRC-OVHCLOUD-STRUCTURED — Historical OVHcloud route. OVHcloud structured-output documented subset and ordering** [Reviewed source](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-structured-output)
- **SRC-HF-CHAT-ROUTING — Hugging Face language-model routing through OpenRouter** [Reviewed source](https://huggingface.co/docs/inference-providers/en/providers)
- **SRC-OPENROUTER-DATA — OpenRouter processing, screening and retention** [Reviewed source](https://openrouter.ai/docs/guides/privacy/data-collection)
- **SRC-COREWEAVE-INFERENCE — CoreWeave serverless inference retention and optional tracing** [Reviewed source](https://www.coreweave.com/products/coreweave-forge/serverless-inference)
- **SRC-COREWEAVE-TERMS — CoreWeave service terms** [Reviewed source](https://docs.coreweave.com/policies/terms-of-service)
- **SRC-COREWEAVE-PRIVACY — CoreWeave privacy policy** [Reviewed source](https://docs.coreweave.com/policies/terms-of-service/privacy-policy)
- **SRC-PARASAIL-TERMS — Parasail terms of service** [Reviewed source](https://www.parasail.io/legal/terms-of-service)
- **SRC-PARASAIL-PRIVACY — Parasail privacy policy** [Reviewed source](https://www.parasail.io/legal/privacy-policy)
- **SRC-PARASAIL-SECURITY — Parasail serverless security and account management** [Reviewed source](https://docs.parasail.io/parasail-docs/security-and-account-management/overview)
- **SRC-VENICE-PRIVACY-OVERVIEW — Venice privacy tiers overview** [Reviewed source](https://venice.ai/privacy)
- **SRC-VENICE-PRIVACY-POLICY — Venice privacy policy** [Reviewed source](https://venice.ai/legal/privacy-policy)
- **SRC-VENICE-TERMS — Venice terms of service** [Reviewed source](https://venice.ai/legal/tos)

## Terms and provenance

Authored documentation follows the hah.dev portfolio-content terms. The generator and executable documentation shell retain the applicable source-component terms. The separately licensed Relational Systems Register profile is not reproduced.

</details>
