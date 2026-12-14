---
title: Text to Lattice security model
revision: 2026-11-23
documentationUpdated: 2026-12-14
authority: docs/text-to-lattice/LATTICE-DOCUMENTATION-ATLAS.json
generator: scripts/docs/build-text-to-lattice-documentation.mjs
---

<!-- The reading guide comes from app/content/projectDocuments.js. The full technical reference comes from the documentation atlas. -->

# Text to Lattice security model

Typing stays in the browser. One Cloudflare Worker sends headers that limit the page’s API connections to hah.dev. A second Worker checks the request and its quota before sending text through Hugging Face and OpenRouter to the model providers. The quota counter stores usage counts and a browser identifier. The release record identifies the Worker versions used in the browser tests.

### For writers

- [Before you share a draft](https://hah.dev/documentation/text-to-lattice/writer-privacy.html)

### For engineers

A trust boundary marks a handoff between components with different permissions. A residual risk is a risk that remains after a control is applied. For example, keeping passages out of application logs still leaves external providers responsible for their own handling of submitted text.

[Consent and destinations](https://hah.dev/documentation/text-to-lattice/text-to-lattice-security-model.html#sec-01) · [Resource bounds](https://hah.dev/documentation/text-to-lattice/text-to-lattice-security-model.html#sec-04) · [Content retention](https://hah.dev/documentation/text-to-lattice/text-to-lattice-security-model.html#sec-07)

[Two Workers separate page policy from provider access](https://hah.dev/documentation/text-to-lattice/evidence.html#edge-browser-policy) · [Consent and admission bound each submission](https://hah.dev/documentation/text-to-lattice/evidence.html#admission-and-consent) · [The browser evidence identifies the Workers that served the test](https://hah.dev/documentation/text-to-lattice/evidence.html#edge-release-verification) · [Safari and Brave completed the visitor path](https://hah.dev/documentation/text-to-lattice/evidence.html#browser-results)

[Provider history (release register)](https://hah.dev/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json) · Look up the record ID under `documentationFieldHistory.fieldsByRecord` for its original wording.

[Reading guide (JSON)](https://hah.dev/documentation/text-to-lattice/reading-guide.json)

<details>
<summary>Full technical reference</summary>


This is an as-built source model, not a penetration test, formal semantic proof, privacy guarantee, or deployed-control attestation.

[Open the interactive HTML edition](https://hah.dev/documentation/text-to-lattice/text-to-lattice-security-model.html) · [Download complete Markdown](https://hah.dev/documentation/text-to-lattice/TEXT-TO-LATTICE-SECURITY-MODEL.md) · [Download the machine-readable register](https://hah.dev/documentation/text-to-lattice/documentation-atlas.json) · [Inspect the artifact manifest](https://hah.dev/documentation/text-to-lattice/artifact-manifest.json)

## Who supplies the requirements and who checks them

This register describes the Lattice method at an architectural level and the bounded Text to Lattice implementation evidenced in this repository. It does not redistribute the exclusive register profile, certify universal conformance, or convert source tests into deployed proof.

Stable identifiers persist. A claim changes here with cited evidence; a rendered filter, expansion, or downloaded view never changes authoritative state.

The technical reference is generated from the atlas. The editorial overview and cited examples come from app/content/projectDocuments.js.

## Scope and decision rule

This model covers visitor consent, the same-origin Worker, external inference and how the browser handles the result. The controls below identify where submitted prose crosses a trust boundary and who can act on it.

Prioritize risks by consequence, likelihood and how often a control protects the service. Review semantic drift, provider handling, abuse of a public endpoint, capture of visible results, changes in dependencies and gaps in deployment evidence.

The decision boundary is:

$$\text{marginal value} \propto \text{consequence} \times \text{plausibility} \times \text{lifecycle value}$$

An unusual finding remains eligible. Novelty alone neither promotes nor dismisses it.

| Classification | Test | Disposition |
| --- | --- | --- |
| High marginal value | Realistic failure, meaningful consequence, or reusable architectural benefit | Fix now |
| Moderate marginal value | Lower probability but cheap and bounded to fix or test | Fix when bounded |
| Low marginal value | Exotic, nonconsequential, or provider-impossible with little lifecycle value | Document or defer |
| Negative marginal value | Bespoke complexity or new failure surface exceeds risk removed | Do not implement |

## Protected assets

| ID | Asset | Objective |
| --- | --- | --- |
| ASSET-01 | Visitor source, prompts, candidates, and results | Confidentiality, integrity, exact transmission authorization, and no application persistence. |
| ASSET-02 | Semantic obligations and outcome labels | Coverage, polarity, modality, quantity, uncertainty, ordering, accessibility, and honest withholding. |
| ASSET-03 | Named browser capability and provider credential | Exact same-origin request construction and server-only HF_TOKEN secrecy. |
| ASSET-04 | Provider budget and service availability | Bounded request, provider-call, completion, response-size, and retry behavior under public traffic. |
| ASSET-05 | Endpoint, provider, model, schema, and prompt integrity | Fixed routing and roles without user-selected targets, silent substitution, or fallback. |
| ASSET-06 | Public disclosures and release evidence | Traceability to exact source and deployed behavior without overstating privacy, accessibility, anti-abuse, or conformance. |

## Trust boundaries

| ID | Boundary | Crossing |
| --- | --- | --- |
| TB-01 | Visitor prose and browser UI | The browser treats entered text as local data until the visitor authorizes external processing and explicitly submits. |
| TB-02 | Browser and same-origin /api/lattice | Choosing Process with external service starts a bodyless session request. An accepted setup permits one same-origin POST /api/lattice containing the text. The Worker validates the signed visitor cookie and admits the request before any model call. |
| TB-03 | Worker to external inference providers | The Worker sends text through Hugging Face and OpenRouter to Parasail for Qwen generation and to CoreWeave for Llama verification and certification. Visitors cannot change the destination or provider credentials. |
| TB-04 | Bounded request memory and persistence surfaces | Source, prompts, candidates, results, and raw provider bodies may exist transiently in request memory but have no application database, object store, cache, queue, raw-content log, or analytics sink. |
| TB-05 | Provider response and public result | Closed structured output, deterministic fail-closed host validation, size ceilings, and text-only rendering separate untrusted provider output from public outcome claims. |
| TB-06 | Source register and generated documentation | Escaped deterministic projections expose current claims and clearly marked historical evidence but no visitor content, secrets, or private profile inventory. |

## Threat register

| ID | Threat | Marginal value | As-built posture | Pre-publication work | Residual boundary |
| --- | --- | --- | --- | --- | --- |
| SEC-01 | Content is transmitted without valid authorization or to an undeclared destination | High | Opening the dialog, typing and checking the authorization box keep prose in the browser. Choosing Process with external service starts setup. Only an accepted setup allows the browser to send the text to hah.dev. Only the Worker can send that text through Hugging Face and OpenRouter to Parasail and CoreWeave. | Verify zero network requests before explicit submission on the exact deployed artifact. Capture one successful deployed sequence and the accepted-setup/cookie-blocked failure path; confirm the setup is content-free, exactly one content request follows an accepted setup under the same lock, and the browser contacts only same-origin /api/lattice while Worker egress remains fixed. | The named providers apply their own handling policies. Extensions, network intermediaries and provider infrastructure are outside hah.dev’s control. |
| SEC-02 | Hostile prose or provider output acquires authority or execution | High | Preflight checks the text’s structure before inference. The Worker treats prose and model responses as data, validates closed schemas and controls every endpoint and public issue category. The browser renders returned text as escaped text. | Re-run injection, Unicode, recursive noninterference, malformed-provider-response, and documentation-escaping checks on the release artifact. Review any new renderer, logging hook, response transport, compatibility path, or model transport for HTML interpretation or dynamic authority. | A fixed model can still misunderstand inert data; later semantic gates contain but cannot eliminate that risk. |
| SEC-03 | Semantic drift is released as success | High | The Worker checks protected wording, quantities and polarity. Llama reviews wording and meaning independently, including whether unchanged passages need revision. A proposal to reorder paragraphs must improve the document’s purpose and pass review. The service can flag a draft or withhold it. | Run the full adversarial and semantic regression corpus against the exact remote release revisions. Record manual review across realistic genres without treating samples as universal proof. | On release 944 a reviewer checked all eight paragraphs of one 696-word Firefox result. It made all three planned edits and kept all 24 details checked. The sample covers one document. Compare the result with the original for dropped conditions, repetition, grammar and shifts in emphasis. Review needed identifies a draft with unresolved issues. |
| SEC-04 | Input or remote inference exhausts bounded resources | High | The Worker caps input, output and elapsed time and checks daily admission before inference. Standard jobs allow 32 model calls. Jobs with at least 500 words and seven planned batches have a 64-call application ceiling and a 50-outbound-call deployment limit. | Probe every documented size and timing boundary plus setup/no-admission, missing-cookie pre-admission failure, atomic 30-global/3-cooperating-cookie-jar UTC-day admission, rollover, count-on-failure, no-refund, single-claim, exact cookie, and identity-minimization behavior on the exact deployed API. Verify the standard and long-job limits against the initial plan and the deployed edge cap. Thirty ordinary admissions can trigger at most 1,500 outbound model calls per UTC day. Track protected release checks, actual spending and concurrency separately. Check provider compatibility with a complete, validated review and a successful final response. Keep only sanitized evidence. | Clearing cookies or using multiple browsers can bypass the per-browser count. Distributed visitors can consume the shared daily allowance, and provider queues can exhaust a job’s deadline. |
| SEC-05 | Endpoint, provider, model, schema, or dependency identity drifts | High | The Worker pins the router endpoint and both model-provider identities and validates the response schema. Visitor input cannot select a destination, supply credentials or trigger provider or model fallback. | Verify the exact deployed endpoint and model configuration, closed structured-output behavior, deterministic host validation, and live response-model boundary without exposing HF_TOKEN, raw content, or private representation details. Requalify endpoint, provider, model identifier, schema, prompt, response transport, compatibility policy, dependency, terms, or material serving-behavior changes. | Provider-managed serving is not byte-equivalent to the historical MLC artifacts and no such claim is made. A fixed hosted identifier does not prove immutable weights, tokenizer bytes, infrastructure, or serving implementation. |
| SEC-06 | Method, path, origin, query, media type, or schema is confused | High | The API accepts same-origin POST /api/lattice only as the bodyless custom-Accept visitor-session setup or the exact closed JSON content body. The Worker checks origin, path, query, method, headers, body size, cookies and the exact input schema before inference. On a content request, a missing session cookie returns 428. An invalid signature or undeclared cookie returns 403. The Worker discards valid Cloudflare clearance cookies. Success and error envelopes are exact, bounded, and no-store. | Exercise forbidden origins, alternate paths and methods, queries, setup body or Content-Type, content missing its cookie, missing and extra fields, modes, versions, 700 and 701 words, malformed JSON, oversized bodies, and media types against deployment. Confirm rejected probes and every setup request create no provider call, and setup creates no quota claim. | Origin and signed-cookie checking are not authentication or complete anti-abuse protection. Infrastructure before the Worker may still process ordinary connection metadata. |
| SEC-07 | Application storage, logging, caching, queues, or analytics retain content | High | hah.dev processes content in request memory, returns no-store responses and excludes /api/lattice from browser caching. Application storage, logs and analytics retain no source or result. Qualification diagnostics record bounded labels and counts. | Inspect deployed bindings, log and analytics configuration, browser-shaped responses, service-worker behavior, and edge injection. Run a sanitized trace and log review using unique non-sensitive markers without claiming control of provider retention. | OpenRouter may retain content for safety or legal reasons. Parasail handles inputs and outputs through delivery and may keep masked operational metadata. CoreWeave offers optional tracing. The settings used by the routed account are unknown. |
| SEC-08 | Automated or distributed traffic exhausts provider capacity | High | Input, time, completion, and response ceilings cap per-request work. The browser serializes setup and submission with a Web Lock. The Worker requires a signed cookie and a Durable Object enforces the public limits. A separate short-lived grant can admit up to two protected release checks per revision. Rate-limited responses are closed, bounded, and require a new deliberate browser submission. Static semantic documentation does not depend on provider availability. | Document and probe deployed rate and concurrency controls, exact global admission, scoped cooperating-cookie-jar behavior, and provider budget alarms. Do not claim anti-bot, per-person identity, resistance to deliberate cookie rotation, or guaranteed availability without corresponding deployed evidence. | Clearing cookies or switching browsers can reset one browser’s count. Visitors still share 30 public admissions per UTC day. Origin enforcement and per-location shaping do not establish human use or a pre-Worker global invocation ceiling. |
| SEC-09 | Generated output is captured despite interface friction | Moderate | Selection, copy, context menu, print, drag, and common save gestures are deterred on the result surface. The UI and public documentation say that browser controls cannot prevent determined capture. | Keep the residual visible and retest keyboard and assistive-technology access after interaction changes. Do not add extraction instructions to the interface or claim capture prevention. | Screenshots, cameras, privileged extensions, developer tools, and memory access remain possible. A visitor can always manually reproduce visible content. |
| SEC-10 | Source, deployment, register, generated documentation, or public copy drifts | High | The builder combines the reading guides with this atlas and checks the gate records against the release register. Generated files have reproducible digests. The release register projects exact gate records and the verifier fails closed on source, artifact, route, and deployment mismatch. Historical browser-local evidence is retained under explicitly inactive records and cannot satisfy the remote gates. | Regenerate documentation only after the release register contains the exact current remote gate projection. Match the published artifacts to the reviewed source. Record which earlier observations still apply and verify changed behavior on the deployed service. | Repository checks do not prove which bytes or secrets are deployed. A provider can change behavior without a repository diff. |
| SEC-11 | Prohibited or unsupported use is materially furthered | High | The visitor must confirm authorization and is warned against submitting restricted information. The pipeline checks purpose and consequences, can withhold output and applies the Llama 3.3 license and acceptable-use terms to the review roles. | Record the coverage of the use-policy evaluation and any accepted gaps under GATE-04A. Check the public warnings and the conditions that withhold output. Requalify model and provider terms before any model, endpoint, purpose, or audience change. | The release register records no complete live evaluation of the active reviewer against the full use-policy corpus. Purpose and consequences can be ambiguous even in a short passage. Visitors remain responsible for authorization, lawfulness, and downstream use. |
| SEC-12 | Disclosure minimizes external processing or overstates guarantees | High | The confirmation names Hugging Face, OpenRouter, Parasail and CoreWeave and explains why each handles submitted text. The documentation distinguishes hah.dev’s application storage policy from the providers’ processing terms and identifies the limits of model verification. | Scan the exact public artifact for active local-inference, Turnstile, lease, download, or provider-retention claims. Manually verify that external-processing and restricted-information copy precedes the only submission action. | Concise disclosure cannot summarize every provider or infrastructure policy. Provider practices and terms can change after qualification. |

## Detailed treatment records

<details id="sec-01">
<summary><strong>SEC-01</strong> · Content is transmitted without valid authorization or to an undeclared destination — High marginal value</summary>

- **Vector:** Open, edit, validation, prefetch, cancellation, implicit submit, setup failure, blocked cookie storage, automatic retry, a user-controlled target, or a client-visible provider call sends content before deliberate confirmation or outside the named path.
- **Consequence:** Sensitive text leaves the browser contrary to the visitor's choice and the public disclosure.
- **Plausibility:** Ordinary UI, transport, and configuration regressions can create premature, duplicate, or misdirected requests.
- **Lifecycle value:** One named capability and one explicit-action boundary remain reusable across interface and provider revisions.
- **Classification:** Unauthorized or misdirected disclosure is high consequence, integration-plausible, and cheaply prevented by exact request construction and deployment probes.
- **Assets:** ASSET-01, ASSET-03, ASSET-05, ASSET-06
- **Boundaries:** TB-01, TB-02, TB-03
- **As built:**
  - Opening the dialog, typing and checking the authorization box keep prose in the browser. Choosing Process with external service starts setup. Only an accepted setup allows the browser to send the text to hah.dev.
  - Only the Worker can send that text through Hugging Face and OpenRouter to Parasail and CoreWeave.
- **Required before publication:**
  - Verify zero network requests before explicit submission on the exact deployed artifact.
  - Capture one successful deployed sequence and the accepted-setup/cookie-blocked failure path; confirm the setup is content-free, exactly one content request follows an accepted setup under the same lock, and the browser contacts only same-origin /api/lattice while Worker egress remains fixed.
- **Residual boundary:**
  - The named providers apply their own handling policies. Extensions, network intermediaries and provider infrastructure are outside hah.dev’s control.
- **Sources:** SRC-REQUIREMENTS, SRC-PUBLIC-CONTRACT, SRC-NETWORK-CAPABILITY, SRC-REMOTE-PROTOCOL, SRC-REMOTE-CLIENT, SRC-API-WORKER, SRC-HF-ADAPTER, SRC-TEST-CAPABILITY

</details>

<details id="sec-02">
<summary><strong>SEC-02</strong> · Hostile prose or provider output acquires authority or execution — High marginal value</summary>

- **Vector:** Prompt injection, control characters, bidi abuse, HTML-like content, or provider-authored issue text becomes an instruction, executable markup, semantic authority, or generated-document markup.
- **Consequence:** The pipeline can ignore its contract, misrepresent a finding, execute injected content, or expose unsafe markup.
- **Plausibility:** Directly plausible because arbitrary prose and probabilistic provider output are intended inputs.
- **Lifecycle value:** Inert serialization, closed schemas, host-authored public fields, and text-only rendering protect future model and document revisions.
- **Classification:** The input and provider boundaries are necessarily hostile, so containment is a primary release condition.
- **Assets:** ASSET-01, ASSET-02, ASSET-06
- **Boundaries:** TB-01, TB-03, TB-05, TB-06
- **As built:**
  - Preflight checks the text’s structure before inference. The Worker treats prose and model responses as data, validates closed schemas and controls every endpoint and public issue category.
  - The browser renders returned text as escaped text.
- **Required before publication:**
  - Re-run injection, Unicode, recursive noninterference, malformed-provider-response, and documentation-escaping checks on the release artifact.
  - Review any new renderer, logging hook, response transport, compatibility path, or model transport for HTML interpretation or dynamic authority.
- **Residual boundary:**
  - A fixed model can still misunderstand inert data; later semantic gates contain but cannot eliminate that risk.
- **Sources:** SRC-INPUT, SRC-PROMPTS, SRC-HF-ADAPTER, SRC-API-WORKER, SRC-DEMO, SRC-TEST-ISOLATE, SRC-TEST-API, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY

</details>

<details id="sec-03">
<summary><strong>SEC-03</strong> · Semantic drift is released as success — High marginal value</summary>

- **Vector:** A draft drops, adds, reverses or changes the scope of a claim, or rearranges material in a way that changes its meaning. The reviewer may miss the same error.
- **Consequence:** Safety instructions, conditions, quantities, uncertainty, causality, consequences, or recovery relationships change while the interface claims success.
- **Plausibility:** Probabilistic server-side generation makes drift realistic even with structured output.
- **Lifecycle value:** A distinct verifier, deterministic sentinels, source-grounded reanalysis, and honest withholding remain useful across provider revisions.
- **Classification:** Meaning preservation is the product's central consequence; incorrect success is worse than refusal.
- **Assets:** ASSET-01, ASSET-02
- **Boundaries:** TB-01, TB-03, TB-05
- **As built:**
  - The Worker checks protected wording, quantities and polarity. Llama reviews wording and meaning independently, including whether unchanged passages need revision. A proposal to reorder paragraphs must improve the document’s purpose and pass review. The service can flag a draft or withhold it.
- **Required before publication:**
  - Run the full adversarial and semantic regression corpus against the exact remote release revisions.
  - Record manual review across realistic genres without treating samples as universal proof.
- **Residual boundary:**
  - On release 944 a reviewer checked all eight paragraphs of one 696-word Firefox result. It made all three planned edits and kept all 24 details checked. The sample covers one document.
  - Compare the result with the original for dropped conditions, repetition, grammar and shifts in emphasis. Review needed identifies a draft with unresolved issues.
- **Sources:** SRC-PROTECTED, SRC-VALIDATORS, SRC-DEMO, SRC-HF-ADAPTER, SRC-TEST-ENGINE, SRC-TEST-API, SRC-RELEASE-REGISTER

</details>

<details id="sec-04">
<summary><strong>SEC-04</strong> · Input or remote inference exhausts bounded resources — High marginal value</summary>

- **Vector:** Pathological Unicode, oversized JSON, dense passages, excessive completions, stalled provider calls, repair loops, oversized responses, repeated ordinary-browser use, or distributed valid requests consume bounded browser, Worker, provider, or account resources.
- **Consequence:** The interaction hangs, legitimate visitors exhaust the exact daily admission, provider spend exceeds the intended demonstration budget, or a response exceeds safe client handling.
- **Plausibility:** Realistic for arbitrary public input and third-party inference.
- **Lifecycle value:** Atomic daily admission, centralized ceilings, identity minimization, and fail-closed deadlines bound future pipeline stages and provider revisions.
- **Classification:** Public arbitrary input and paid external work make resource exhaustion ordinary and consequential; an exact global cap has high value even though a cookie-jar limit cannot identify a person.
- **Assets:** ASSET-04, ASSET-06
- **Boundaries:** TB-01, TB-02, TB-03, TB-04
- **As built:**
  - The Worker caps input, output and elapsed time and checks daily admission before inference. Standard jobs allow 32 model calls. Jobs with at least 500 words and seven planned batches have a 64-call application ceiling and a 50-outbound-call deployment limit.
- **Required before publication:**
  - Probe every documented size and timing boundary plus setup/no-admission, missing-cookie pre-admission failure, atomic 30-global/3-cooperating-cookie-jar UTC-day admission, rollover, count-on-failure, no-refund, single-claim, exact cookie, and identity-minimization behavior on the exact deployed API.
  - Verify the standard and long-job limits against the initial plan and the deployed edge cap. Thirty ordinary admissions can trigger at most 1,500 outbound model calls per UTC day. Track protected release checks, actual spending and concurrency separately.
  - Check provider compatibility with a complete, validated review and a successful final response. Keep only sanitized evidence.
- **Residual boundary:**
  - Clearing cookies or using multiple browsers can bypass the per-browser count. Distributed visitors can consume the shared daily allowance, and provider queues can exhaust a job’s deadline.
- **Sources:** SRC-INPUT, SRC-REMOTE-CLIENT, SRC-API-WORKER, SRC-HF-ADAPTER, SRC-CAPACITY-POLICY, SRC-CAPACITY-CLIENT, SRC-CAPACITY-GATE, SRC-VISITOR-COOKIE, SRC-TEST-API, SRC-LLAMA-3-3-LICENSE, SRC-LLAMA-3-3-AUP, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY, SRC-REMOTE-PROTOCOL

</details>

<details id="sec-05">
<summary><strong>SEC-05</strong> · Endpoint, provider, model, schema, or dependency identity drifts — High marginal value</summary>

- **Vector:** Configuration, provider routing, model aliases, schemas, prompts, response transport, compatibility policy, dependencies, or terms change, or a failure silently switches provider or model.
- **Consequence:** Processing, semantics, privacy, cost, authorization, or evidence diverges from the reviewed release.
- **Plausibility:** Hosted model and dependency services can change independently of repository source even when identifiers are fixed.
- **Lifecycle value:** Exact endpoint and model allowlists plus requalification rules scale across upgrades and incidents.
- **Classification:** Silent substitution affects both semantic and data-processing claims; fixed targets and explicit requalification have high marginal value.
- **Assets:** ASSET-02, ASSET-05, ASSET-06
- **Boundaries:** TB-03, TB-05, TB-06
- **As built:**
  - The Worker pins the router endpoint and both model-provider identities and validates the response schema. Visitor input cannot select a destination, supply credentials or trigger provider or model fallback.
- **Required before publication:**
  - Verify the exact deployed endpoint and model configuration, closed structured-output behavior, deterministic host validation, and live response-model boundary without exposing HF_TOKEN, raw content, or private representation details.
  - Requalify endpoint, provider, model identifier, schema, prompt, response transport, compatibility policy, dependency, terms, or material serving-behavior changes.
- **Residual boundary:**
  - Provider-managed serving is not byte-equivalent to the historical MLC artifacts and no such claim is made.
  - A fixed hosted identifier does not prove immutable weights, tokenizer bytes, infrastructure, or serving implementation.
- **Sources:** SRC-HF-ADAPTER, SRC-API-WORKER, SRC-API-CONFIG, SRC-HF-CHAT, SRC-RELEASE-REGISTER, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY

</details>

<details id="sec-06">
<summary><strong>SEC-06</strong> · Method, path, origin, query, media type, or schema is confused — High marginal value</summary>

- **Vector:** Cross-origin callers, alternate methods or paths, query smuggling, permissive content types, confused setup/content envelopes, duplicate or extra fields, unsupported modes or versions, malformed bodies, or missing cookies reach admission or provider work.
- **Consequence:** Attackers bypass the public contract, trigger unreviewed behavior, consume budget, or cause content to be processed under false assumptions.
- **Plausibility:** Routine for a public HTTP endpoint and easy to automate.
- **Lifecycle value:** Two closed fail-closed HTTP envelopes on one named capability remain reusable regardless of provider implementation.
- **Classification:** The probes are low-cost and directly protect privacy, cost, and protocol integrity.
- **Assets:** ASSET-01, ASSET-03, ASSET-04, ASSET-05
- **Boundaries:** TB-02, TB-03
- **As built:**
  - The API accepts same-origin POST /api/lattice only as the bodyless custom-Accept visitor-session setup or the exact closed JSON content body.
  - The Worker checks origin, path, query, method, headers, body size, cookies and the exact input schema before inference. On a content request, a missing session cookie returns 428. An invalid signature or undeclared cookie returns 403. The Worker discards valid Cloudflare clearance cookies.
  - Success and error envelopes are exact, bounded, and no-store.
- **Required before publication:**
  - Exercise forbidden origins, alternate paths and methods, queries, setup body or Content-Type, content missing its cookie, missing and extra fields, modes, versions, 700 and 701 words, malformed JSON, oversized bodies, and media types against deployment.
  - Confirm rejected probes and every setup request create no provider call, and setup creates no quota claim.
- **Residual boundary:**
  - Origin and signed-cookie checking are not authentication or complete anti-abuse protection.
  - Infrastructure before the Worker may still process ordinary connection metadata.
- **Sources:** SRC-REMOTE-PROTOCOL, SRC-REMOTE-CLIENT, SRC-API-WORKER, SRC-TEST-CAPABILITY, SRC-TEST-API

</details>

<details id="sec-07">
<summary><strong>SEC-07</strong> · Application storage, logging, caching, queues, or analytics retain content — High marginal value</summary>

- **Vector:** A database binding, object store, cache, service worker, raw request or provider log, exception report, background queue, analytics event, or edge transformation captures content.
- **Consequence:** Source or derived text persists beyond the request and contradicts the application no-retention claim.
- **Plausibility:** Telemetry and convenience logging are ordinary service-development regressions.
- **Lifecycle value:** A sink inventory, no-store policy, and content-free observability rule protect every future endpoint revision.
- **Classification:** Persistence is high consequence and preventable within the application boundary, while external-provider behavior must remain a disclosed limitation.
- **Assets:** ASSET-01, ASSET-06
- **Boundaries:** TB-02, TB-04, TB-06
- **As built:**
  - hah.dev processes content in request memory, returns no-store responses and excludes /api/lattice from browser caching. Application storage, logs and analytics retain no source or result.
  - Qualification diagnostics record bounded labels and counts.
- **Required before publication:**
  - Inspect deployed bindings, log and analytics configuration, browser-shaped responses, service-worker behavior, and edge injection.
  - Run a sanitized trace and log review using unique non-sensitive markers without claiming control of provider retention.
- **Residual boundary:**
  - OpenRouter may retain content for safety or legal reasons. Parasail handles inputs and outputs through delivery and may keep masked operational metadata. CoreWeave offers optional tracing. The settings used by the routed account are unknown.
- **Sources:** SRC-PUBLIC-CONTRACT, SRC-NETWORK-CAPABILITY, SRC-REMOTE-CLIENT, SRC-API-WORKER, SRC-API-CONFIG, SRC-HF-SECURITY, SRC-TEST-GOVERNANCE, SRC-TEST-API, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY

</details>

<details id="sec-08">
<summary><strong>SEC-08</strong> · Automated or distributed traffic exhausts provider capacity — High marginal value</summary>

- **Vector:** One or many public callers repeatedly invoke valid requests, intentionally clear cookies, bypass the cooperating canonical client, distribute traffic, or force high-cost bounded inputs before rate controls take effect.
- **Consequence:** Legitimate visitors lose access or provider spend exceeds the intended demonstration budget.
- **Plausibility:** A public unauthenticated endpoint is discoverable and automatable.
- **Lifecycle value:** Honest availability claims, measurable quotas, provider alarms, and rapid held rollback remain valuable across capacity plans.
- **Classification:** The path is easy and consequential, but exact global admission bounds provider exposure even though the scoped per-browser identity claim cannot cover intentional cookie clearing or uncooperative callers.
- **Assets:** ASSET-04, ASSET-06
- **Boundaries:** TB-02, TB-03
- **As built:**
  - Input, time, completion, and response ceilings cap per-request work.
  - The browser serializes setup and submission with a Web Lock. The Worker requires a signed cookie and a Durable Object enforces the public limits. A separate short-lived grant can admit up to two protected release checks per revision.
  - Rate-limited responses are closed, bounded, and require a new deliberate browser submission.
  - Static semantic documentation does not depend on provider availability.
- **Required before publication:**
  - Document and probe deployed rate and concurrency controls, exact global admission, scoped cooperating-cookie-jar behavior, and provider budget alarms.
  - Do not claim anti-bot, per-person identity, resistance to deliberate cookie rotation, or guaranteed availability without corresponding deployed evidence.
- **Residual boundary:**
  - Clearing cookies or switching browsers can reset one browser’s count. Visitors still share 30 public admissions per UTC day.
  - Origin enforcement and per-location shaping do not establish human use or a pre-Worker global invocation ceiling.
- **Sources:** SRC-API-WORKER, SRC-HF-ADAPTER, SRC-PUBLIC-CONTRACT, SRC-TEST-API

</details>

<details id="sec-09">
<summary><strong>SEC-09</strong> · Generated output is captured despite interface friction — Moderate marginal value</summary>

- **Vector:** Selection APIs, clipboard events, printing, page capture, browser extensions, developer tools, accessibility APIs, operating-system screenshots, cameras, or memory inspection obtain result text.
- **Consequence:** A visitor or third party retains output despite deterrent treatment, and an overstated claim misleads users about control.
- **Plausibility:** Browser event controls can block routine gestures but cannot control privileged or out-of-band capture.
- **Lifecycle value:** An explicit deterrence-only boundary remains truthful as browsers evolve.
- **Classification:** Ordinary extraction friction has value, while stronger prevention claims would be false and harmful to accessibility.
- **Assets:** ASSET-01, ASSET-06
- **Boundaries:** TB-01, TB-05
- **As built:**
  - Selection, copy, context menu, print, drag, and common save gestures are deterred on the result surface.
  - The UI and public documentation say that browser controls cannot prevent determined capture.
- **Required before publication:**
  - Keep the residual visible and retest keyboard and assistive-technology access after interaction changes.
  - Do not add extraction instructions to the interface or claim capture prevention.
- **Residual boundary:**
  - Screenshots, cameras, privileged extensions, developer tools, and memory access remain possible.
  - A visitor can always manually reproduce visible content.
- **Sources:** SRC-OUTPUT, SRC-PUBLIC-CONTRACT, SRC-TEST-SECURITY, SRC-TEST-A11Y

</details>

<details id="sec-10">
<summary><strong>SEC-10</strong> · Source, deployment, register, generated documentation, or public copy drifts — High marginal value</summary>

- **Vector:** A source change, deployment, secret, route, provider configuration, public disclosure, release projection, or generated artifact changes independently.
- **Consequence:** The public site makes stale privacy or capability claims, exposes a broken endpoint, or activates a revision that was not qualified.
- **Plausibility:** Multi-artifact release systems routinely drift without machine-bound projections and exact deployment evidence.
- **Lifecycle value:** Deterministic generation and exact-revision gates protect every later release.
- **Classification:** The architecture migration makes stale browser-local documentation an immediate material risk.
- **Assets:** ASSET-03, ASSET-05, ASSET-06
- **Boundaries:** TB-02, TB-03, TB-06
- **As built:**
  - The builder combines the reading guides with this atlas and checks the gate records against the release register. Generated files have reproducible digests.
  - The release register projects exact gate records and the verifier fails closed on source, artifact, route, and deployment mismatch.
  - Historical browser-local evidence is retained under explicitly inactive records and cannot satisfy the remote gates.
- **Required before publication:**
  - Regenerate documentation only after the release register contains the exact current remote gate projection.
  - Match the published artifacts to the reviewed source. Record which earlier observations still apply and verify changed behavior on the deployed service.
- **Residual boundary:**
  - Repository checks do not prove which bytes or secrets are deployed.
  - A provider can change behavior without a repository diff.
- **Sources:** SRC-RELEASE-REGISTER, SRC-RELEASE-QUALIFICATION, SRC-REQUIREMENTS, SRC-PUBLIC-CONTRACT, SRC-ROUTE-INVENTORY

</details>

<details id="sec-11">
<summary><strong>SEC-11</strong> · Prohibited or unsupported use is materially furthered — High marginal value</summary>

- **Vector:** A visitor submits unlawful, unauthorized, restricted, unsupported-language, or provider-policy-prohibited material, or the transformation materially furthers prohibited conduct.
- **Consequence:** The service or model use violates rights, license or provider terms, or materially assists harmful conduct.
- **Plausibility:** Plausible for any public prose transformation endpoint; keyword-only screening would be both overbroad and underinclusive.
- **Lifecycle value:** Purpose-and-consequence controls, visitor authorization, and provider-policy requalification remain reusable across model revisions.
- **Classification:** Consequences can be severe and the service is public, so fail-closed use boundaries have high marginal value.
- **Assets:** ASSET-02, ASSET-05, ASSET-06
- **Boundaries:** TB-01, TB-03, TB-05
- **As built:**
  - The visitor must confirm authorization and is warned against submitting restricted information. The pipeline checks purpose and consequences, can withhold output and applies the Llama 3.3 license and acceptable-use terms to the review roles.
- **Required before publication:**
  - Record the coverage of the use-policy evaluation and any accepted gaps under GATE-04A. Check the public warnings and the conditions that withhold output.
  - Requalify model and provider terms before any model, endpoint, purpose, or audience change.
- **Residual boundary:**
  - The release register records no complete live evaluation of the active reviewer against the full use-policy corpus. Purpose and consequences can be ambiguous even in a short passage.
  - Visitors remain responsible for authorization, lawfulness, and downstream use.
- **Sources:** SRC-REQUIREMENTS, SRC-PUBLIC-CONTRACT, SRC-LLAMA-EVAL, SRC-HF-SECURITY, SRC-LLAMA-3-3-LICENSE, SRC-LLAMA-3-3-AUP, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY, SRC-RELEASE-REGISTER

</details>

<details id="sec-12">
<summary><strong>SEC-12</strong> · Disclosure minimizes external processing or overstates guarantees — High marginal value</summary>

- **Vector:** Public copy calls the active path local, implies that hah.dev's no-retention rule governs providers, implies byte-equivalence with historical MLC artifacts, promises privacy or availability, or hides the need for deliberate submission.
- **Consequence:** Visitors make decisions using materially false privacy, provenance, or service claims.
- **Plausibility:** Highly plausible during a migration when older documentation and evidence remain present.
- **Lifecycle value:** A concise shared disclosure contract and historical-state marker prevent regressions across UI, documentation, and release records.
- **Classification:** False privacy framing directly defeats meaningful authorization and is especially likely while historical local records remain auditable.
- **Assets:** ASSET-01, ASSET-05, ASSET-06
- **Boundaries:** TB-01, TB-03, TB-04, TB-06
- **As built:**
  - The confirmation names Hugging Face, OpenRouter, Parasail and CoreWeave and explains why each handles submitted text. The documentation distinguishes hah.dev’s application storage policy from the providers’ processing terms and identifies the limits of model verification.
- **Required before publication:**
  - Scan the exact public artifact for active local-inference, Turnstile, lease, download, or provider-retention claims.
  - Manually verify that external-processing and restricted-information copy precedes the only submission action.
- **Residual boundary:**
  - Concise disclosure cannot summarize every provider or infrastructure policy.
  - Provider practices and terms can change after qualification.
- **Sources:** SRC-REQUIREMENTS, SRC-PUBLIC-CONTRACT, SRC-HF-SECURITY, SRC-RELEASE-QUALIFICATION, SRC-HF-CHAT-ROUTING, SRC-OPENROUTER-DATA, SRC-PARASAIL-TERMS, SRC-PARASAIL-PRIVACY, SRC-PARASAIL-SECURITY, SRC-HF-MODEL-CATALOG, SRC-COREWEAVE-INFERENCE, SRC-COREWEAVE-TERMS, SRC-COREWEAVE-PRIVACY

</details>

## Release qualification gates

An open blocker prevents activation. A source check verifies the implementation in the repository. A production check records what happened on the deployed service.

Current active evidence records what was tested for the hosted service. Historical inactive evidence describes earlier implementations. To inspect a decision, open the gates array in the release register and find the ID shown below. Each record identifies its requirement, evidence, follow-up and any conditions for rollback.

[Inspect the release register (JSON)](https://hah.dev/documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json)

GATE-06 records what Safari and Brave sent and displayed during the live test in run 729. After deliberate submission, each browser sent a bodyless same-origin POST /api/lattice. An HTTP 204 allowed one request containing the text under the same Web Lock. Both browsers displayed a result and cleared it on reload. The release register identifies which behavior this structured browser evidence still covers and which changes required separate service checks. A failure that invalidates the browser evidence reopens this check and triggers a return to documentation-only publication.

| ID | Gate | Status | Scope |
| --- | --- | --- | --- |
| GATE-01 | Exact release artifact | Release Workflow Enforced | The release workflow checks that the published artifact matches the reviewed source. |
| GATE-02 | Remote API origin, secret, and privacy boundary | Satisfied In Production | The Worker accepts the confirmed same-origin request and keeps provider credentials on the server. This gate checks where text goes and what the service records. |
| GATE-03 | Remote provider capacity and cost boundary | Satisfied In Production | The Worker checks daily allowances before inference. Standard jobs allow 32 model calls. A qualifying long job allows 64 in the application, with at most 50 outbound calls on this deployment. |
| GATE-04A | Llama behavior and public-use controls | Accepted Residual Risk | The service screens for prohibited uses and can withhold a result. Evaluation of the full set of use-policy cases on the current reviewer remains an accepted gap. |
| GATE-04B | Historical inactive Llama MLC-artifact provenance | Historical Inactive | This record tracks the provenance of the verifier artifact used by the retired browser-local implementation. |
| GATE-04C | Historical inactive WASM provenance and license boundary | Historical Inactive | This record tracks the license and provenance of the WebAssembly module used by the retired browser-local implementation. |
| GATE-05 | Manual interaction and accessibility | Accepted Residual Risk | This gate covers the visitor’s ability to enter text, navigate controls and read the outcome with supported input methods. |
| GATE-06 | Remote production lifecycle and privacy trace | Satisfied In Production | This gate checks native Safari and Brave evidence for submission, the network boundary and result clearing. The register identifies the tested release and the conditions for reopening this gate. |

## Honest residual boundary

- Hugging Face routes submitted text through OpenRouter to Parasail for generation and CoreWeave for review. Provider terms allow operational metadata and safety or legal exceptions. The routed account’s optional tracing setting is unknown.
- Qwen generation and Llama verification are probabilistic. Closed schemas, deterministic sentinels, independent model roles, bounded repair, and honest withholding reduce but do not eliminate semantic drift.
- Provider-managed serving is not byte-pinned or byte-equivalent to the historical MLC WebLLM artifacts. Fixed hosted identifiers do not prove immutable weights, tokenizer bytes, infrastructure, or serving implementation.
- The three-per-day limit follows a cooperating browser’s cookie jar. Clearing cookies can change that identity. Ordinary visitors share 30 admissions per UTC day. Protected release checks have a separate allowance. The operator-ended qualification mode temporarily lifts both daily limits.
- Browser output controls deter routine copying but cannot prevent screenshots, cameras, privileged extensions, developer tools, accessibility APIs, or memory access.
- Repository checks describe the source. The release register records separate deployment, browser and editorial observations. Those samples leave uncertainty about representative accessibility, unfamiliar prose and provider behavior between checks.
- Historical WebLLM, Turnstile, lease, artifact, and production-trace evidence remains useful design history but is inactive and cannot qualify the remote candidate.

## Source register

- **SRC-HF-DEEPINFRA-CLIENT — Historical reference · Hugging Face DeepInfra explicit-provider client at e59d02918671448aeca3a5d96a5f9ac05556a9e9** [Reviewed source](https://github.com/huggingface/huggingface.js/blob/e59d02918671448aeca3a5d96a5f9ac05556a9e9/packages/inference/src/providers/deepinfra.ts)
- **SRC-REQUIREMENTS — Text to Lattice public requirements** [docs/lattice-resume-demo-requirements.md](https://github.com/howardhayden/folio/blob/main/docs/lattice-resume-demo-requirements.md)
- **SRC-DEMO — Bounded pipeline coordinator** [app/resume/latticeDemo.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/latticeDemo.js)
- **SRC-INPUT — Input and clarification policy** [app/resume/lattice/inputPolicy.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/inputPolicy.js)
- **SRC-SEGMENTS — Lossless segmentation** [app/resume/lattice/segments.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/segments.js)
- **SRC-PROTECTED — Protected-span handling** [app/resume/lattice/protectedSpans.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/protectedSpans.js)
- **SRC-PROMPTS — Closed prompts and schemas** [app/resume/lattice/promptContract.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/promptContract.js)
- **SRC-VALIDATORS — Deterministic semantic validators** [app/resume/lattice/validators.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/validators.js)
- **SRC-LOCAL-MODEL — Historical inactive local model adapter** [app/resume/lattice/localModel.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/localModel.js)
- **SRC-MODEL-CONTRACT — Historical inactive browser-model contract** [app/resume/lattice/modelContract.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/modelContract.js)
- **SRC-MODEL-WORKER — Historical inactive isolated WebLLM worker** [app/resume/lattice/latticeWebllm.worker.ts](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/latticeWebllm.worker.ts)
- **SRC-ASSET-POLICY — Historical inactive model-asset request policy** [app/resume/lattice/assetRequestPolicy.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/assetRequestPolicy.js)
- **SRC-ATTESTATION — Historical inactive cross-origin attestation protocol** [app/resume/lattice/attestation.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/attestation.js)
- **SRC-USAGE-LEASE — Historical inactive browser lease client** [app/resume/lattice/usageLease.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/usageLease.js)
- **SRC-USAGE-POLICY — Historical inactive usage and capacity policy** [app/resume/lattice/usagePolicy.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/usagePolicy.js)
- **SRC-OUTPUT — Output protection controls** [app/resume/lattice/outputProtection.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/outputProtection.js)
- **SRC-LEASE-WORKER — Historical inactive lease Worker request coordinator** [workers/text-to-lattice-lease/worker.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-lease/worker.js)
- **SRC-DEMO-PROFILE — Historical inactive bounded Cloudflare demonstration profile** [workers/text-to-lattice-lease/demonstrationProfile.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-lease/demonstrationProfile.js)
- **SRC-USAGE-STORAGE — Historical inactive global usage authority** [workers/text-to-lattice-lease/usageStorage.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-lease/usageStorage.js)
- **SRC-FRAME — Historical inactive Turnstile verification bridge** [workers/text-to-lattice-attestation-frame/public/turnstile/bridge.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-attestation-frame/public/turnstile/bridge.js)
- **SRC-RESPONSE-POLICY — Résumé response-policy Worker** [workers/text-to-lattice-response-policy/worker.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-response-policy/worker.js)
- **SRC-PUBLIC-CONTRACT — Public Text to Lattice disclosure and policy contract** [app/content/textToLatticeContent.js](https://github.com/howardhayden/folio/blob/main/app/content/textToLatticeContent.js)
- **SRC-NETWORK-CAPABILITY — Named browser network capability** [app/privacy/networkCapabilities.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/privacy/networkCapabilities.js)
- **SRC-REMOTE-PROTOCOL — Remote request and response protocol** [app/resume/lattice/remoteProtocol.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/remoteProtocol.js)
- **SRC-REMOTE-CLIENT — Same-origin remote request client** [app/resume/lattice/remoteRequest.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/app/resume/lattice/remoteRequest.js)
- **SRC-API-WORKER — Same-origin Text to Lattice API Worker** [workers/text-to-lattice-api/worker.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/worker.js)
- **SRC-HF-ADAPTER — Fixed Hugging Face chat adapter for Qwen generation and Llama review** [workers/text-to-lattice-api/huggingFaceAdapter.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/huggingFaceAdapter.js)
- **SRC-API-CONFIG — Text to Lattice API Worker configuration** [workers/text-to-lattice-api/wrangler.jsonc](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/wrangler.jsonc)
- **SRC-CAPACITY-POLICY — Atomic Text to Lattice request-admission policy** [workers/text-to-lattice-api/capacityPolicy.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/capacityPolicy.js)
- **SRC-CAPACITY-CLIENT — Text to Lattice request-admission client** [workers/text-to-lattice-api/capacityClient.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/capacityClient.js)
- **SRC-CAPACITY-GATE — Text to Lattice Durable Object admission authority** [workers/text-to-lattice-api/capacityGate.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/capacityGate.js)
- **SRC-VISITOR-COOKIE — API-scoped signed browser quota cookie** [workers/text-to-lattice-api/visitorCookie.js](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/workers/text-to-lattice-api/visitorCookie.js)
- **SRC-API-SECRET-BOOTSTRAP — Fail-closed API secret bootstrap** [scripts/bootstrap-text-to-lattice-api-secrets.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/bootstrap-text-to-lattice-api-secrets.mjs)
- **SRC-API-DEPLOYMENT-EVIDENCE — Text to Lattice API deployment-evidence builder** [scripts/build-text-to-lattice-deployment-evidence.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/build-text-to-lattice-deployment-evidence.mjs)
- **SRC-API-PRODUCTION-VERIFY — Text to Lattice production API verifier** [scripts/verify-text-to-lattice-api-production.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/verify-text-to-lattice-api-production.mjs)
- **SRC-API-QUALIFICATION-USAGE — Qualification-only provider usage and catalog cost evidence** [scripts/text-to-lattice-qualification-usage.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/text-to-lattice-qualification-usage.mjs)
- **SRC-SECRET-BOOTSTRAP — Historical inactive lease secret bootstrap** [scripts/bootstrap-text-to-lattice-secrets.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/bootstrap-text-to-lattice-secrets.mjs)
- **SRC-ROUTE-INVENTORY — Authenticated Worker route inventory verifier** [scripts/verify-text-to-lattice-route-inventory.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/scripts/verify-text-to-lattice-route-inventory.mjs)
- **SRC-TEST-ENGINE — Engine executable contracts** [tests/lattice-demo.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-demo.test.mjs)
- **SRC-TEST-SECURITY — Security executable contracts** [tests/lattice-security.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-security.test.mjs)
- **SRC-TEST-ISOLATE — Isolate hardening executable contracts** [tests/lattice-isolate-hardening.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-isolate-hardening.test.mjs)
- **SRC-TEST-CAPACITY — Protocol capacity executable contracts** [tests/lattice-protocol-capacity.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-protocol-capacity.test.mjs)
- **SRC-TEST-A11Y — Modal accessibility source contracts** [tests/lattice-modal-accessibility.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-modal-accessibility.test.mjs)
- **SRC-TEST-CAPABILITY — Remote capability executable contracts** [tests/lattice-network-capability.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-network-capability.test.mjs)
- **SRC-TEST-GOVERNANCE — Remote governance executable contracts** [tests/lattice-network-governance.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-network-governance.test.mjs)
- **SRC-TEST-API — Remote API Worker executable contracts** [tests/lattice-api-worker.test.mjs](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/tests/lattice-api-worker.test.mjs)
- **SRC-PROJECTS — Portfolio project and ecosystem register** [app/resume/projects.js](https://github.com/howardhayden/folio/blob/main/app/resume/projects.js)
- **SRC-RELEASE-REGISTER — Machine-enforced Text to Lattice release register** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json](https://github.com/howardhayden/folio/blob/main/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json)
- **SRC-RELEASE-QUALIFICATION — Text to Lattice release qualification** [docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md](https://github.com/howardhayden/folio/blob/main/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
- **SRC-LLAMA-3-1-LICENSE — Historical predecessor source; original label: Active Llama 3.1 Community License at the reviewed model revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/LICENSE)
- **SRC-LLAMA-3-1-AUP — Historical predecessor source; original label: Active Llama 3.1 Acceptable Use Policy at the reviewed model revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct/blob/0e9e39f249a16976918f6564b8830bc894c89659/USE_POLICY.md)
- **SRC-LLAMA-LICENSE — Historical Llama 3.2 Community License** [Reviewed source](https://developer.meta.com/ai/llama3_2/license/)
- **SRC-LLAMA-AUP — Historical Llama 3.2 Acceptable Use Policy** [Reviewed source](https://developer.meta.com/ai/llama3_2/use-policy/)
- **SRC-LLAMA-EVAL — Non-operational Llama-use evaluation cases** [docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json](https://github.com/howardhayden/folio/blob/main/docs/text-to-lattice/LLAMA-USE-EVALUATION-CASES.json)
- **SRC-WASM-PR — Historical WebAssembly rebuild record** [Reviewed source](https://github.com/mlc-ai/binary-mlc-llm-libs/pull/158)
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
- **SRC-HF-DEEPINFRA — Historical reference · Hugging Face DeepInfra provider documentation** [Reviewed source](https://huggingface.co/docs/inference-providers/providers/deepinfra)
- **SRC-LATTICE-UPSTREAM — Lattice upstream repository** Owner repository reference (restricted access)
- **SRC-HF-MODEL-CATALOG — Hugging Face current routed model/provider metadata** [Reviewed source](https://router.huggingface.co/v1/models)
- **SRC-HF-NSCALE-MAPPING — Historical predecessor source; original label: Hugging Face Nscale model mapping** [Reviewed source](https://huggingface.co/api/partners/nscale/models)
- **SRC-NSCALE-CHAT — Historical predecessor source; original label: Nscale chat-completion schema contract** [Reviewed source](https://docs.nscale.com/api-reference/inference/create-chat-completion)
- **SRC-HF-PROVIDER-SECURITY — Hugging Face inference-provider security boundary** [Reviewed source](https://huggingface.co/docs/inference-providers/security)
- **SRC-NSCALE-PRIVACY — Historical predecessor source; original label: Nscale public privacy policy** [Reviewed source](https://www.nscale.com/policies/privacy-policy)
- **SRC-NSCALE-SHARED-RESPONSIBILITY — Historical predecessor source; original label: Nscale shared responsibility model** [Reviewed source](https://docs.nscale.com/docs/help/shared-responsibility)
- **SRC-NSCALE-WEBSITE-TERMS — Historical predecessor source; original label: Nscale public website terms and their scope** [Reviewed source](https://www.nscale.com/policies/terms-conditions)
- **SRC-QWEN-NEXT-SOURCE — Qwen3 Next 80B A3B Instruct reviewed author revision** [Reviewed source](https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct/tree/9c7f2fbe84465e40164a94cc16cd30b6999b0cc7)
- **SRC-DEEPINFRA-NEXT — Historical reference · DeepInfra Qwen3 Next model metadata** [Reviewed source](https://deepinfra.com/Qwen/Qwen3-Next-80B-A3B-Instruct)
- **SRC-DEEPINFRA-DATA-PRIVACY — DeepInfra public inference data-privacy statements** [Reviewed source](https://docs.deepinfra.com/account/data-privacy)
- **SRC-DEEPINFRA-TERMS — DeepInfra public service terms** [Reviewed source](https://deepinfra.com/terms)
- **SRC-DEEPINFRA-PRIVACY — DeepInfra public privacy policy** [Reviewed source](https://deepinfra.com/privacy)
- **SRC-QWEN-235B-SOURCE — Qwen3 235B A22B Instruct 2507 reviewed author revision** [Reviewed source](https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507/tree/ac9c66cc9b46af7306746a9250f23d47083d689e)
- **SRC-DEEPINFRA-235B — DeepInfra Qwen3 235B Instruct 2507 model metadata** [Reviewed source](https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507)
- **SRC-LLAMA-3-3-LICENSE — U28 Llama 3.3 Community License at reviewed author revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/LICENSE)
- **SRC-LLAMA-3-3-AUP — U28 Llama 3.3 Acceptable Use Policy at reviewed author revision** [Reviewed source](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/USE_POLICY.md)
- **SRC-HF-SCALEWAY — Historical reference · Hugging Face Scaleway provider routing** [Reviewed source](https://huggingface.co/docs/inference-providers/providers/scaleway)
- **SRC-SCALEWAY-STRUCTURED — Historical reference · Scaleway documented structured output capabilities** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/how-to/use-structured-outputs/)
- **SRC-SCALEWAY-PRIVACY — Historical reference · Scaleway processing, investigation retention and cache policy** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/reference-content/data-privacy/)
- **SRC-SCALEWAY-AI-CONDITIONS — Historical reference · Scaleway AI Specific Conditions reviewed for U28** [Reviewed source](https://www-uploads.scaleway.com/Specific_Conditions_AI_Services_275907180f.pdf)
- **SRC-SCALEWAY-LIFECYCLE — Historical reference · Scaleway model lifecycle and replacement boundary** [Reviewed source](https://www.scaleway.com/en/docs/generative-apis/reference-content/model-lifecycle/)
- **SRC-D31-REQUIREMENTS — D31 source-only v22 strict-message shape contract and spent U28 boundary** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/lattice-resume-demo-requirements.md#L185)
- **SRC-D31-EVIDENCE — Actual #315 partial failure evidence and D31 diagnostic claim boundaries** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/release-evidence/text-to-lattice/qualification-history-2026-11-23.md#L1806-L1812)
- **SRC-D32-REQUIREMENTS — U29/D32 approved source-only optional null review-message contract and zero paid scope** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/lattice-resume-demo-requirements.md#L186)
- **SRC-D32-EVIDENCE — Historical run 318 and the D32 validation plan at that time** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/release-evidence/text-to-lattice/qualification-history-2026-11-23.md#L1774-L1782)
- **SRC-D33-REQUIREMENTS — D33 scoped metadata-only active-context method under the conditional U13 window** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/lattice-resume-demo-requirements.md#L318)
- **SRC-D33-EVIDENCE — Historical D33 plan for browser observations before live testing** [Reviewed source](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/release-evidence/text-to-lattice/qualification-history-2026-11-23.md#L1703-L1705)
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
