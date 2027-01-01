# Text to Lattice release qualification — qualified

Text to Lattice is live for non-sensitive passages up to 700 words. The main risk is a fluent revision that changes what the writer meant. Compare the draft with the original before using it, especially where a condition, quotation or physical detail matters.

[Open the converter](https://hah.dev/resume/#text-to-lattice) · [Review a revision](https://hah.dev/documentation/text-to-lattice/reviewing-a-revision.html) · [Read the release register](TEXT-TO-LATTICE-RELEASE-REGISTER.json)

## What the evidence shows

**Editing.** On release 944, an independent reviewer compared a 696-word source with the complete eight-paragraph result in regular Firefox. The revision made all three planned edits and retained all 24 details on the checklist. [Read the comparison](https://github.com/howardhayden/folio/pull/326#issuecomment-7331303660).

Independent review of the 692-, 698- and 699-word translations scored them 40/40, 39.5/40, 40/40, respectively. All eight paragraphs and each ending were checked. No broken sentence, repeated proposition or consequential change in meaning was found. Minor changes in scope or specificity remain a reason to read the output alongside the original. [Production Firefox results](https://github.com/howardhayden/folio/pull/308#issuecomment-7277586351).

**Completion time.** On November 28, release 850 returned a 697-word translation in regular Firefox in 251.562 seconds. The service made 31 provider calls including certification. This is one timed example. Complexity and the amount of revision affect how long another passage takes. [Firefox evidence](https://github.com/howardhayden/folio/pull/294) · [Deployment 850](https://github.com/howardhayden/folio/actions/runs/46176746167).

**Submission and clearing.** On November 23, Safari and Brave completed the same hosted test on release 729. Safari returned a translation and focused the output 18 ms after response completion. Brave found the wording already suitable for its context and focused it 52 ms after response completion. Each sent one content-free setup request and one request containing the passage. After a hard reload, each showed an empty input and output. Fourteen separate Firefox checks covered input behavior.

**Service availability.** The [December 3 production check](https://github.com/howardhayden/folio/actions/runs/47098836097) returned HTTP 200 and `conformant-for-context`. That short check establishes that the release could process a request. It did not repeat the editorial comparison. See [main deployments](https://github.com/howardhayden/folio/actions/workflows/pages.yml?query=branch%3Amain) for subsequent checks.

## What visitors authorize

The converter uses automatic mode. It can move material across paragraphs when that better serves the document’s purpose. Check that it preserved cause and effect, attributed each statement correctly and kept exceptions with the rules they qualify. A passage can be returned unchanged, revised, marked for further review or withheld.

Only confirm text you may share with external services. Hugging Face routes through OpenRouter to Parasail for Qwen drafting and CoreWeave for Llama review and certification. Older requests under a DeepInfra disclosure retain that generation route. No request silently switches providers.

The site owner accepts occasional refusals and possible errors in a demonstration that requires human review. If consent, privacy, admission or result clearing fails, withdraw the converter and restore a verified version.

## What limits a request

- The form accepts up to 700 words within 12,000 UTF-16 code units and 35,000 UTF-8 bytes. The complete request must fit 65,536 bytes. The browser allows 20 minutes below 500 words and 35 minutes from 500 words onward, including setup and transfer.
- The Worker normally allows 15 minutes and 32 provider calls. With the current form, a passage of at least 500 words also needs seven or more groups in its initial plan to qualify for 30 minutes and 64 logical calls. The deployed Worker can make at most 50 outbound calls. Later grouping does not change initial eligibility.
- Ordinary admission allows 30 transformations globally per UTC day and 3 per cooperating browser cookie jar per UTC day. A request counts once admitted, even when a provider refuses it. The application budget across 30 qualifying jobs is 1,920 calls, capped at 1,500 outbound calls by deployment limits.
- The protected release check normally draws from ordinary capacity. If the global daily limit is full, its signed session can admit up to two short checks per commit. This exception is unavailable to visitors. Charges depend on provider rates and token usage.

## Evidence appendix

The machine register binds the release candidate and the original browser deployment separately. It records the decision rule as consequence × plausibility × lifecycle value.

**Qualification date:** 2026-11-23

**Reviewed baseline:** `b211964213cd49e8335a73bcbebce3221c3a6bc2`

**Machine authority:** [`TEXT-TO-LATTICE-RELEASE-REGISTER.json`](TEXT-TO-LATTICE-RELEASE-REGISTER.json)

**Qualified source-set SHA-256:** `10f7ddb4137a6e2ec09b4dfc57bf6d1294735d6cd895757ca8d6d1515eddf0d4`

**Artifact-set projection SHA-256:** `ccb1cb15bbf111b801c5fa471d3c9bb0010973ee740b47d7663f1eb781abe477`

| Gate | Status | Marginal value |
| --- | --- | --- |
| GATE-01 · Exact release artifact | Release workflow enforced | High |
| GATE-02 · Remote API origin, secret, and privacy boundary | Satisfied in production | High |
| GATE-03 · Remote provider capacity and cost boundary | Satisfied in production | High |
| GATE-04A · Llama behavior and public-use controls | Accepted residual risk | Moderate |
| GATE-04B · Historical inactive Llama MLC-artifact provenance | Historical inactive | Moderate |
| GATE-04C · Historical inactive WASM provenance and license boundary | Historical inactive | Moderate |
| GATE-05 · Manual interaction and accessibility | Accepted residual risk | Moderate |
| GATE-06 · Remote production lifecycle and privacy trace | Satisfied in production | High |

Accepted structured browser evidence docs/text-to-lattice/browser-evidence/ttl-browser-20261123T143941Z-a495af12/TEXT-TO-LATTICE-BROWSER-EVIDENCE.json, SHA-256 b4ebf4345afe1bd90fdc566140fb0f83c11abf3426fbb597e2610e5d45ce9595, binds supported-browser Safari/WebKit sanitized capture with SHA-256 6eee316114d5caa67cb4d025a83dd45c96601868fbe995e2f38c697fc2872c05 and Brave/Chromium sanitized capture with SHA-256 ff6d4051975dcea7050f8e6a400d965bd67a2d482853f5bb1ca3fc2c4e88b9a7, deployed commit 6166a3f430338331ca3f0336450e500571cbb896, a non-error terminal result, and exactly one content-bearing POST /api/lattice after the bodyless setup per engine.

### Current capability projection

Under the same origin-wide browser Web Lock, a bodyless same-origin `POST /api/lattice` with `Accept: application/vnd.hah.text-to-lattice-visitor-session.v1+json` sets up the visitor session. Setup makes no quota claim or provider call. An HTTP 204 allows exactly one content-bearing request. A missing cookie returns `428 visitor_session_required` before Durable Object admission or provider work. The browser performs no automatic retry and the service has no alternate provider or model fallback. The models are provider-managed and their serving bytes are not byte-pinned. The browser capture used an operator-ended window with a null qualification expiry.

- The qualified service accepts POST requests at `/api/lattice`, with schema version 1 and fields `text`, `requested_mode` and `schema_version`. Available modes are `auto`, `operative` and `experiential`. The form sends `auto`. The Worker keeps `HF_TOKEN` and `VISITOR_COOKIE_SECRET` server-side and uses the signed HttpOnly `__Secure-hah-lattice-api-visitor` cookie. It ignores Cloudflare’s `cf_clearance` for admission. An invalid visitor cookie returns 403.
- The form requests `application/vnd.hah.lattice.events.v1+ndjson` and sends `X-Lattice-Processing-Notice: qwen-parasail-coreweave-v1` and `X-Lattice-Review-Passes: 3;v=2`. From 500 words onward it adds `Prefer: wait=1800`. A successful stream requires a terminal event and a complete end of stream. Clients requesting JSON can still receive one result. The earlier extended review protocol has a separate 48-call ceiling for long jobs.
- All stages use https://router.huggingface.co/v1/chat/completions. The selected backup generation model is `Qwen/Qwen3-235B-A22B-Instruct-2507:parasail`. Review and certification use `meta-llama/Llama-3.3-70B-Instruct:coreweave`. The runtime revision is `provider-managed-not-byte-pinned`.
- Stage deadlines are 300,000 ms for analysis, 180,000 ms for verification and 120,000 ms for drafting, repair and certification.
- Requested output tokens per call are 2,048 for analysis and verification, 800 for drafting and repair, and 520 for certification. At the application ceiling for ordinary long jobs, the maximum requested output is 131,072 tokens per admission, 393,216 per cooperating cookie jar per UTC day and 3,932,160 globally per UTC day.
- Application handling is recorded as “no application storage, raw-content logs, cache, queue, or analytics for source, prompts, candidates, raw provider bodies, or results”.
- Hugging Face, OpenRouter, Parasail and CoreWeave process submitted text after confirmation. Parasail retains serverless inputs and outputs through response delivery and may keep masked operational metadata. OpenRouter can retain metadata and can retain content for safety or legal reasons. The routed account’s optional CoreWeave tracing setting is unknown. External-provider deletion is not guaranteed by hah.dev. [Parasail terms](https://www.parasail.io/legal/terms-of-service) · [OpenRouter privacy](https://openrouter.ai/privacy) · [CoreWeave inference](https://www.coreweave.com/products/coreweave-forge/serverless-inference).

### Current-to-captured source comparison

The December 23 portfolio review covers the revised résumé, the converter’s entry points and dialog transitions, and an offline Terminal export. The owner authorized reuse of the hosted traces for unchanged processing and privacy behavior. The request code, confirmation and output protection handlers, network policy, and Workers match the [December 14 baseline](https://github.com/howardhayden/folio/commit/fe17e7ea67e6e320f5ca034700f44c3ed650b336). The original Safari and Brave recordings describe release 729. Local interface checks and the protected service check have separate scopes.

The [approved portfolio](https://github.com/howardhayden/folio/commit/eae833cef3a2652a2d51793d0fe4bc3f93623dc7) passed the build. [Publication](https://github.com/howardhayden/folio/actions/runs/51401218462) stopped at Cloudflare authentication before a Worker change. The owner authorized a Pages recovery limited to that parent. The workflow checks the nine release files and matches the build to the qualified source. Before publication it requires a successful conversion on the existing service, a saved receipt and a current main branch. It leaves the Workers in place. The [original portfolio comparison](https://github.com/howardhayden/folio/blob/eae833cef3a2652a2d51793d0fe4bc3f93623dc7/docs/release-evidence/text-to-lattice/dec23-portfolio-source-digests.json) remains available.

The [December 23 publication comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec23-portfolio-publication-source-digests.json) retains the 267 paths in the original capture. It records 45 changed files and 29 additions since December 14. That publication fingerprint was `1bf5edcbae182ae46342d5b9e0cc2d1a50d947c442b37b4152c84854a2247691`. The captured fingerprint is `0b3cd95947daa3a53ef731745c95dbaa3d0514799333087462d657e356f4faaa`. The [December 14 comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec14-docs-publication-source-digests.json) remains available.

The owner approved a separate comparison for the forest revision. Its 48 changed files and 37 additions since December 14 include the Rust source, compiled renderer and tests. The comparison retains every original path. The converter, consent and output handlers, privacy controls, network policy and Workers match [the preceding portfolio](https://github.com/howardhayden/folio/commit/fab614fc7767c7ffbc5a7e14e1769cefd65ec7ca). A separate Pages check accepts only the 40 reviewed file changes from that single parent. Publication requires a matching build fingerprint, current main, a successful conversion on the existing service and a saved receipt. The browser recordings still describe release 729. This comparison does not extend the previous Pages recovery or establish a new live conversion. The file digests are in `docs/release-evidence/text-to-lattice/forest-portfolio-source-digests.json` in the source tree.

For the December 24 portfolio, the owner requested publication after updates to page transitions, game links, skills and search. The [source comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec24-portfolio-source-digests.json) covers 49 changed files and 38 additions since December 14. All 267 original paths remain accounted for. The converter, confirmation and output handlers, privacy controls, Workers and network policy match the [published forest revision](https://github.com/howardhayden/folio/commit/111526b253f5bc1a5d5a8422a9baefabaa7b0f58). The existing recordings still describe release 729. The Pages workflow accepts only the 38 reviewed changes from that single parent. It checks the qualified build against current main and requires a successful live conversion and a saved receipt before publication.

### Tokenizer capacity

The owner authorized deployment and limited reuse of the Safari and Brave observations to unchanged submission, privacy and result clearing. The new prompts require fresh capacity tests, a live conversion and rollback protection. The [source comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec24-tokenizer-source-digests.json) accounts for all 305 qualified files in the [published portfolio](https://github.com/howardhayden/folio/commit/556a34af4bda17bb55336112fb9c1cdad00d54af). Eight files changed. Release 729 predates the revised prompts.

Both builds check the original 4,096-token window and the 10,000-byte canary limit using the pinned Qwen and Llama fixtures. The local tests reconstruct the complete source references. The hosted checks preserve the strict schema, output reserves and admission limits. The release requires a staged Worker, a successful live conversion and a deployment receipt. The prior Worker remains available for rollback.

### Portfolio navigation

The [navigation comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec24-navigation-source-digests.json) accounts for all 305 qualified sources in the [published tokenizer release](https://github.com/howardhayden/folio/commit/ea45fc47128f9bff399781b386b58dbccba76524). Eight changed files cover keyboard navigation, search, tests and release verification. The converter, prompts, privacy controls, network policy and Workers retain their published bytes. The browser observations from release 729 remain limited to submission, privacy and result clearing.

The Pages workflow checks the exact file changes against that single parent. It requires a verified build matching current main, a successful conversion on the existing service and a saved receipt. The navigation release leaves the deployed Workers in place.

### Portfolio evidence and navigation

The [portfolio comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec26-evidence-source-digests.json) verifies all 305 files from the [published forest release](https://github.com/howardhayden/folio/commit/3ffde86e86d63badba60fee3d5c2ae9fb791237b) and identifies six new files separately. The 30 edits and six additions cover portfolio copy, résumé search and history, skill references, public exports, tests and release verification. The converter, prompts, privacy controls, network policy and Workers retain their published bytes.

The Pages workflow checks the exact parent and reviewed paths, verifies the current build and saves a receipt for a fresh conversion on the existing service before publication. Release 729 supplies browser evidence only for submission, privacy and result clearing.

### Forest timing

The [forest timing comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec24-cadence-source-digests.json) checks all 305 qualified sources against the [published navigation release](https://github.com/howardhayden/folio/commit/b439840ea92df22fdcdd7cbb9d1a25d7be5965f0). The eight changes cover forest rendering, tests and release verification. The converter, prompts, privacy controls, network policy and Workers retain their published bytes.

The Pages workflow accepts only the reviewed files from that single parent. It checks the build against current main and saves a receipt for a fresh conversion on the existing service before publishing. The browser recordings from release 729 still cover only submission, privacy and result clearing.

### Homepage name

The [homepage comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec30-name-source-digests.json) checks all 311 qualified sources against the [published portfolio](https://github.com/howardhayden/folio/commit/b497249ceb296b7304f94265d7339ac274bcee14). The seven changes cover the heading, its styling, tests and Pages release checks. The converter and Workers are unchanged. Pages still requires a fresh conversion receipt from the existing service.

### License attribution

The [license comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec30-license-source-digests.json) covers all 311 qualified files in the [preceding portfolio release](https://github.com/howardhayden/folio/commit/24c8afba4273760334d486273cdf73e175c2ccaa). The 16 changes update the owner’s name to Hayden Kiley in the current license and notices, align the documentation and tests, and bind the Pages publication to that parent. License terms and historical records remain unchanged.

The converter, privacy controls, network policy and Workers retain their published bytes. The Pages workflow requires a matching build and a fresh conversion receipt from the existing service. The browser observations from release 729 cover submission, privacy and result clearing only.

### Project licenses

The [project license comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/jan01-projects-source-digests.json) covers all 311 files from the [preceding portfolio release](https://github.com/howardhayden/folio/commit/f827b685ff6bffb57b3ad4bb115851f65ba48301). Eight files changed to publish license details, test their presentation and verify the Pages release. The converter, privacy controls and Workers are unchanged.

The browser observations from release 729 apply only to submission, privacy and result clearing. This release requires a fresh live conversion and a saved receipt from the existing service.

### IN KEEPING skills and documentation

The [résumé skills comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/jan01-skills-source-digests.json) covers all 311 files from the [preceding portfolio release](https://github.com/howardhayden/folio/commit/e081cc211681d304b177f70b04655998333f40ea). Fourteen source files changed to connect IN KEEPING skills with supporting documentation, test the résumé and search results, and verify the Pages release. The converter, privacy controls and Workers are unchanged.

The browser observations from release 729 apply only to submission, privacy and result clearing. This release requires a fresh live conversion and a saved receipt from the existing service.

### CHORUS guide and license

The [CHORUS comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/jan01-chorus-source-digests.json) covers all 311 files in the [preceding portfolio release](https://github.com/howardhayden/folio/commit/2df0da6758637a16bfb91679edfa3d2433555463). Thirteen files changed to describe the game, link its guide and license, update résumé search and verify publication. The converter, privacy controls, network policy and Workers are unchanged.

The browser evidence from release 729 covers submission, privacy and result clearing only. The Pages workflow still requires a fresh live conversion and a saved receipt from the existing service.

### Captured identity and five immutable files

| Typed evidence field | Original value |
| --- | --- |
| Capture deployment commit | `6166a3f430338331ca3f0336450e500571cbb896` |
| Capture qualified source-set SHA-256 | `0b3cd95947daa3a53ef731745c95dbaa3d0514799333087462d657e356f4faaa` |
| Capture qualification dossier SHA-256 | `73010ba48731d3cfc8384685249c1ab91c3b246e23eab620e5b95235cdcdcb30` |
| Capture site TAR SHA-256 | `7fd5737cfeef573178daafe5059a363307898d5eacc179927fcc09a7f9fe5385` |
| Capture workflow / attempt | `45188974550` / `1` |
| BEFORE / AFTER checks, UTC | `2026-11-23T14:02:45.044Z` / `2026-11-23T14:26:49.488Z` |

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `TEXT-TO-LATTICE-BROWSER-EVIDENCE.json` | 24,252 | `b4ebf4345afe1bd90fdc566140fb0f83c11abf3426fbb597e2610e5d45ce9595` |
| `TEXT-TO-LATTICE-DEPLOYMENT-EVIDENCE.before.json` | 3,724 | `4033050542df2254a1eef5c63de256dcbd6d6b9b82a123aa5c75cae50151d951` |
| `TEXT-TO-LATTICE-DEPLOYMENT-EVIDENCE.after.json` | 3,724 | `4033050542df2254a1eef5c63de256dcbd6d6b9b82a123aa5c75cae50151d951` |
| `TEXT-TO-LATTICE-BROWSER-EVIDENCE.safari-webkit.png` | 120,502 | `6eee316114d5caa67cb4d025a83dd45c96601868fbe995e2f38c697fc2872c05` |
| `TEXT-TO-LATTICE-BROWSER-EVIDENCE.brave-chromium.png` | 160,901 | `ff6d4051975dcea7050f8e6a400d965bd67a2d482853f5bb1ca3fc2c4e88b9a7` |

[Open the original browser evidence bundle](browser-evidence/ttl-browser-20261123T143941Z-a495af12/TEXT-TO-LATTICE-BROWSER-EVIDENCE.json). Its two screenshots preserve the reviewed image samples. [Inspect the file comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/run-729-source-comparison.json).

### Original runs, dated service evidence and archived history

The Pages workflow resolves the current main branch and requires its exact commit to equal `GITHUB_SHA` at its publication boundaries. An unreadable main ref and a stale workflow commit fail closed. The archive also preserves the earlier production qualification for commit `a9b1db818dc7bb87b5bee16d0e168bf17d130185`. [Historical workflow run](https://github.com/howardhayden/folio/actions/runs/34320931448).

- [Run #729: accepted Safari and Brave pair](https://github.com/howardhayden/folio/actions/runs/45188974550) and [run #730: ordered held restoration](https://github.com/howardhayden/folio/actions/runs/45194346668). The API was verified held at `2026-11-23T14:27:52.607Z`, followed by held Pages at `2026-11-23T14:28:59.464Z`.
- [Run #736: later successful service canary](https://github.com/howardhayden/folio/actions/runs/45213457190) on commit `b211964213cd49e8335a73bcbebce3221c3a6bc2`. Its original `qualification-usage.json` is 2,067 bytes with SHA-256 `0c9acf89a6d41a0570395358748d2b03a3d6ea768313d8b617f9cc7691abe873`. Its `live-boundary.json` SHA-256 is `a4dedb5694d5c070303b974624e3ecc1686da45bbe8e7cf9bab76288e0242112`. Generation used 3,040 prompt and 148 completion tokens. Review used 7,767 prompt and 164 completion tokens. The dated input/output rates in USD per million tokens were 0.135 / 0.825 for generation and 0.71 / 0.71 for review.
- [Run #737: ordered held restoration](https://github.com/howardhayden/folio/actions/runs/45214683657). The original API verification at `2026-11-23T16:17:27.794Z` preceded held Pages verification at `2026-11-23T16:18:59.855Z`. Both jobs succeeded. This closes that qualification opportunity without adding a browser trace.

**Technical history:** The exact preceding dossier is preserved at repository path `../release-evidence/text-to-lattice/qualification-history-2026-11-23.md` and can be read in the [immutable original dossier at b211964213cd49e8335a73bcbebce3221c3a6bc2](https://github.com/howardhayden/folio/blob/b211964213cd49e8335a73bcbebce3221c3a6bc2/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md). Its 708,796 bytes have SHA-256 `097d59a7779e108788e7d489a6f8123ae03dd92f3909792dc79ae4818a9e7593`. That archive retains the prior run logs and history links, earlier decisions and provider selections, backend #501 and Firefox #479 records, and the historical inactive WebLLM and lease appendix. Those dated records remain historical evidence, not active routes or new observations.

[Preceding qualification and dated provider disclosures](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md) · [Register before the December 14 review](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json). The current register separates superseded gate wording under `evidenceAppendix.gateHistory953` from the active requirements.
