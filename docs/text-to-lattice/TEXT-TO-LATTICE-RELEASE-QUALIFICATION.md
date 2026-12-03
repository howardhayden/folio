# Text to Lattice release qualification — qualified

Text to Lattice is live for non-sensitive prose up to 700 words. On release 944, an independent reviewer compared the entire eight-paragraph result in regular Firefox with a 696-word source. It made all three planned edits and preserved all 24 details in the review checklist. [Firefox result](https://github.com/howardhayden/folio/pull/326#issuecomment-7331303660) · [How writers can check their own revisions](https://hah.dev/documentation/text-to-lattice/reviewing-a-revision.html).

## What decided the release

Text to Lattice is live for non-sensitive passages up to 700 words. On November 28, 2026, the original regular Firefox session displayed a translated result for a 697-word passage in 4 minutes 12 seconds. The service used 31 provider calls, including the final check that certified the complete translation. [Firefox release evidence](https://github.com/howardhayden/folio/pull/294)

For that November 28 benchmark, the protected release check passed in 9.756 seconds with zero findings. At 18:47 UTC, Cloudflare confirmed that the tested Worker served 100% of production traffic. The [release register](TEXT-TO-LATTICE-RELEASE-REGISTER.json) records the exact elapsed time and counts under `latestProductionResult`. [Deployment 850](https://github.com/howardhayden/folio/actions/runs/46176746167)

Earlier windows exposed two different failure modes. An unavailable provider could stop a request before review. When a draft changed meaning or failed certification, the service withheld it. Those outcomes justified an explicit refusal in the interface and a check on the actual visitor path.

Both browsers completed that path on the same deployment. Safari returned a translation and focused the output 18 ms after response completion. Brave found the wording already suitable for its context and focused it 52 ms after response completion. Each sent one content-free setup request and one request containing the passage. After a hard reload, each showed an empty input and output. The earlier backend qualification and fourteen Firefox input checks stand.

The site owner accepted the original browser evidence after a file-by-file comparison with the release candidate. Those observations cover visitor submission, privacy and result clearing. The November 28 Firefox result covers the long-passage planner and its extended deadlines. The fingerprints, original traces and approved differences are in the appendix.

## Operating decision

An earlier version left a repeated instruction in place. Release 944 corrected the repetition, clarified a duty and its prerequisite, and kept a decision distinct from the evidence that could reopen it. The reviewer found no new grammar errors, repeated claims, or changes in meaning in this result. [Independent comparison](https://github.com/howardhayden/folio/pull/326#issuecomment-7331303660) · [Production deployment](https://github.com/howardhayden/folio/actions/runs/46776116066).

The editorial fit correction addresses three missed edits in a 696-word Firefox test. The standard Qwen route stopped accepting requests. The approved Parasail backup completed the short diagnostic with the same independent review. [Deployment and Firefox verification](https://github.com/howardhayden/folio/pull/324).

For short automatic multipart requests, the reviewer must account for each meaning unit, including a sentence reviewed on its own. The service preserves exact wording when every passage in a group qualifies for retention. When a requested rewrite still copies the source, it targets the copied sentences and submits the revised group for fresh review. It reuses the existing meaning graph only when the reviewer accounted for every unit and copied wording is the sole defect. The planner identifies the document type by name and groups the actions and deadlines in practical notices before unrelated background. A live Firefox check previously demonstrated cross-paragraph ordering and also exposed the earlier withholding behavior. [Production observations](https://github.com/howardhayden/folio/pull/310#issuecomment-7299312953).

For ordinary prose, Text to Lattice can now bring related ideas together across paragraphs. It uses a different reading order only when an independent comparison finds a material benefit and preserves the original meaning. When order carries chronology, voice, a prerequisite or an exception, that relationship takes priority. [Document organization policy](https://github.com/howardhayden/folio/blob/main/docs/lattice-resume-demo-requirements.md#automatic-organization-by-document-purpose).

Independent review of the 692-, 698- and 699-word translations scored them 40/40, 39.5/40, 40/40, respectively. All eight paragraphs and each ending were checked. No broken sentence, repeated proposition or consequential change in meaning was found. Minor changes in scope or specificity remain a reason to read the output alongside the original. [Production Firefox results](https://github.com/howardhayden/folio/pull/308#issuecomment-7277586351).

The long-passage reviewer now compares local wording changes with the complete sentences. An isolated reproduction returned a translation that left a pronoun ambiguous and lost a physical detail. The writer now favors explicit participants, and the reviewer checks whether the rewrite preserves the relationship the source actually states. [Live Firefox follow-up](https://github.com/howardhayden/folio/pull/301).

A production Firefox check found that a completed translation could break a sentence or repeat a clause. One source of broken structure was a work-unit boundary inside a noun phrase. The planner now prefers nearby clause boundaries, and the writer and reviewer check each edit in its full sentence.

The host also checks for newly introduced malformed result clauses and duplicated source wording. A correction still has to pass independent review and document certification. [Production test outcomes](https://github.com/howardhayden/folio/pull/300).

In staging, the 698-word narrative in 41 short paragraphs passed whole-document certification with zero findings in 5 minutes 47 seconds. It used 31 of the 50 available outbound calls. A separate 688-word narrative passed certification and rendered in a staged Brave browser test in 5 minutes 29 seconds, also with zero findings. Each changed group returns to independent review before the complete draft can be released.

The planner preserves the long-job allowance when it groups paragraphs and can recast one clause in each short passage while preserving its surrounding text. Standard jobs allow 32 logical calls. Qualifying long jobs allow 64 at the application level, subject to the deployed limit of 50 outbound provider calls per job. [Test results and rollout](https://github.com/howardhayden/folio/pull/299).

**The site owner accepts intermittent refusals and imperfect wording for this demonstrator.** Use a non-sensitive passage you are entitled to share, then compare the result with your original before relying on it. Typing stays local until you confirm external processing. Hugging Face routes the passage through OpenRouter to DeepInfra for drafting and CoreWeave for review. hah.dev keeps no copy of your passage or result. The external services apply their own processing and retention terms.

**The owner limits the work a visitor can initiate.** Ordinary production admits 30 transformations globally per UTC day and 3 per cooperating browser cookie jar per UTC day. The application allows up to 32 provider calls for a standard request and 64 for a qualifying long request. The approved application ceiling across 30 qualifying admissions is 1,920 calls. The deployed edge permits 50 outbound calls per long job, or up to 1,500 across the 30 ordinary admissions. The November 23 usage reset allowed additional work on that date. A later service check took 8.49 seconds and five calls, with an estimated token cost of about $0.0062 for that passage. The budget limits work, and the bill depends on actual tokens and rates.

**The maintainer withdraws the converter if consent, privacy, admission or result clearing fails.** A routine upstream refusal ends the individual request. The maintainer verifies both the API and public page when restoring held service and reassesses the affected behavior before publication resumes.

<details>
<summary>Earlier production checks and planner revisions</summary>

The November 23 production check accepted the original passage in 10.563 seconds. The protected Pages publication delivered that build. [Service check](https://github.com/howardhayden/folio/actions/runs/45255468630) · [Publication receipt](https://github.com/howardhayden/folio/actions/runs/45259201772) · [Evidence by claim](https://hah.dev/documentation/text-to-lattice/evidence.html)

The protected service check passed in 8.792 seconds. Two full submissions on the same build in regular Firefox were withheld. The first cleared the document checks and six of nine groups. The second cleared seven of ten groups after a group split. The independent reviewer repeatedly returned an overall verdict inconsistent with the meaning it recorded. The second result also moved a distinctive word across source lines. The prior Worker resumed all traffic. [Service check](https://github.com/howardhayden/folio/actions/runs/46173694708) · [Firefox outcomes](https://github.com/howardhayden/folio/pull/293)

For larger review groups, the reviewer now names its verdict and judges each commitment as preserved, missing or unaccounted. When a distinctive word moves, the planner can try another wording the writer already supplied for that exact draft. The selected wording must reduce the document finding, pass its independent review and earn document certification.

A preceding regular Firefox run on the 50-call deployment consumed its last call during reverification. The reviewer returned four revised group acceptances before the next review stopped, and the stable Worker resumed all traffic. The corrected transport can carry two separately keyed group reviews in one request to the independent reviewer. Each group retains its complete evidence, verdict and correction path. Final certification still covers the assembled document. [Production check](https://github.com/howardhayden/folio/actions/runs/46132849054) · [Full Firefox outcome](https://github.com/howardhayden/folio/pull/280)

The November 28 production check passed in 13.246 seconds. The full 697-word Firefox submission reached reverification in 6 minutes 50 seconds, when Cloudflare refused outbound call 51. The stable Worker resumed all traffic. The revised planner budgets for 50 outbound calls and can draft two groups in one response. Each group still needs its own independent review and the assembled result still needs certification. That release still needed a full result in the original Firefox tab. [Production check](https://github.com/howardhayden/folio/actions/runs/46130052119) · [Firefox outcome](https://github.com/howardhayden/folio/pull/279)

The full regular Firefox submission reached its second independent review. Six of nine groups passed after 43 of 48 calls. Four passages still lacked meaning coverage, and the host found four copies in the final assembly. A second submission used all 48 calls while rechecking the revised groups. The stable Worker resumed all traffic after each run. The extended client reserves up to 64 calls for qualifying long jobs and can revise and independently review the remaining groups a third time before certification. Older open clients retain their two-pass limit. [Production smoke](https://github.com/howardhayden/folio/actions/runs/46123881852) · [Firefox outcome](https://github.com/howardhayden/folio/pull/277)

The extended planner passed its ordinary production check. The first full Firefox run on that release stopped during a group recheck on the 51st attempted provider call. A second full Firefox submission reached the 15-minute server deadline during reanalysis after 46 attempted calls. The incumbent resumed service after both checks. Qualifying long requests now have 30 minutes on the Worker and 35 minutes in the browser, measured from the original start. Compact long-job drafts now propose alternative wordings in the initial generation call. The host checks for copied prose and missing coverage before asking the independent reviewer to assess the draft. The complete document still needs certification. [Production smoke](https://github.com/howardhayden/folio/actions/runs/46126588568) · [Regular Firefox results](https://github.com/howardhayden/folio/pull/278)

An already-open tab with the Parasail disclosure keeps Parasail for its entire request. New tabs use DeepInfra for generation and CoreWeave for independent review and certification.

The November 26 update gives requests of at least 500 words and seven planned batches up to 48 provider calls. Other requests receive 32. The Worker ignores Cloudflare’s clearance cookie and requires the signed application cookie for every admission.

The [November 26 production rollout](https://github.com/howardhayden/folio/actions/runs/45897490003) translated the synthetic long document in 350 seconds. A subsequent regular Firefox submission passed cookie setup and reached verification, where it exhausted the 48-call budget. The planner keeps an even workload intact. When an earlier group differs from the heaviest by at least 72 words, it redistributes whole passages before the first model call. This reserves capacity for corrections and certification. [Two later staged checks](https://github.com/howardhayden/folio/actions/runs/45903597957) withheld their candidates after the earlier planner subdivided an even workload. The incumbent continued serving. The [staged check](https://github.com/howardhayden/folio/actions/runs/45901490748) reached document certification and returned the original synthetic passage as suitable in 11 groups. Its release assertion still allowed only ten. The corrected assertion checks the minimum calls for all groups and certification against the approved 48-call budget.

The preceding planner completed its production smoke. In regular Firefox, a 697-word request used 45 of 48 calls and reached independent re-verification. The service withheld the draft before document certification. The preceding stable API resumed all traffic. On the corrected planner, a long job that needs a fresh draft receives the passage-specific review findings on the substance of the rewrite and its fit to the selected register. Acceptance requires a fresh review, document certification and a visible result on the full Firefox check.

For jobs eligible for 48 calls, the planner reserves one evidence position per meaning unit when the group has enough slots for every source record. The model classifies each unit and can cite shared evidence or add further units. Tighter groups keep the existing fitted format. The independent reviewer checks those assignments and the final document must pass certification. An instrumented long job on the preceding release found seven incomplete coverage maps and expanded eleven planned groups to fifteen reviews. Its result and the ordinary production smoke are separate from the full-length Firefox acceptance check.

Two ordinary Firefox attempts on the previous planner reached the 48-call ceiling, one during verification and one during drafting. The prior Worker was restored. A qualifying long job now uses the original text as a draft when the analyzer supplies complete conformance evidence for every passage in a group. Independent review must still approve every passage, and the whole document must earn its certificate. Groups that need any rewrite still use the generator. The deciding live test uses regular Firefox and records only its outcome and counts.

The November 25 update fits long prose to the 32-call limit before admission. The Worker allows 15 minutes and the browser waits up to 20 minutes, including setup and delivery. A source that exceeds the planning budget can be split at a paragraph or sentence. A lost connection ends the request and requires an explicit new submission. [The first staged long-input check](https://github.com/howardhayden/folio/actions/runs/45561028682) reported an analysis timeout after 305 seconds. The previous version continued serving. The revised analysis limit is five minutes per call inside the same 15-minute request deadline. [The next check](https://github.com/howardhayden/folio/actions/runs/45563307328) lost its connection during analysis after 245 seconds. The visitor stream now sends one JSON whitespace byte every 15 seconds while writable, so a quiet model phase can keep the connection active. Only provider progress changes the displayed phase.

## One-off capacity decision

The owner approved one application usage reset followed by one additional ordinary deployment. At 19:56:38 UTC on November 23, the application’s ordinary count changed from 30 to 0 and qualification excess remained at 0. A separate readback found both usage keys absent and the charged-day alarm cleared.

This one-off reset permits up to 30 further global admissions before the next UTC-day reset, with the ordinary three-per-cooperating-cookie-jar limit in the reset ledger. Earlier usage and any provider charges remain separate from the reset. The November 23 reset used the 30/3 admission rules and the then-current 32-call request bound. Actual tokens and rates determine the bill.

Each ordinary publication must pass its own production service check before interactive Pages are published. For the November 23 documentation update, the owner approved publishing reviewed editorial changes against the successful production check and the deployed converter and Worker source. The accepted Safari and Brave traces and the dated Firefox checks retain their existing scopes. The exact reset operation and original evidence are recorded in the appendix.

The November 24 Network map publication carries the original converter results forward under the owner’s one-time decision. The map traces an example without submitting a passage. [Desktop and mobile navigation checks](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/nov24-network-map-ui.json) cover the changed modal.

</details>

## Evidence appendix

The machine register binds the release candidate and the original browser deployment separately. It records the decision rule as consequence × plausibility × lifecycle value.

**Qualification date:** 2026-11-23

**Reviewed baseline:** `b211964213cd49e8335a73bcbebce3221c3a6bc2`

**Machine authority:** [`TEXT-TO-LATTICE-RELEASE-REGISTER.json`](TEXT-TO-LATTICE-RELEASE-REGISTER.json)

**Qualified source-set SHA-256:** `b7292f3cec2a6e7e5c640b29be030bf2b0eb1069272b02335c21f0c11d3cae10`

**Artifact-set projection SHA-256:** `0e6767c605c1acde72b6b3513dc90e430723d8388b47169015a11e7b64403c00`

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

These are the register’s current capability values, including the exact request schema, selected model identifiers, server-only `HF_TOKEN` and `VISITOR_COOKIE_SECRET` binding names, `__Secure-hah-lattice-api-visitor` cookie boundary, provider timeouts and output limits. Secret values and cookie values are not evidence fields.

- The qualified service accepts POST requests at `/api/lattice`, with schema version 1 and fields `text`, `requested_mode` and `schema_version`. Available modes are `auto`, `operative` and `experiential`.
- Both stages use https://router.huggingface.co/v1/chat/completions. The selected backup generation model is `Qwen/Qwen3-235B-A22B-Instruct-2507:parasail`. Review and certification use `meta-llama/Llama-3.3-70B-Instruct:coreweave`. The runtime revision is `provider-managed-not-byte-pinned`.
- For standard jobs the Worker has 15 minutes per request. A qualifying long job with the updated client has 30 minutes on the Worker and 35 minutes in the browser. For standard jobs the browser allows 20 minutes from submission through receipt of the complete result. Stage deadlines are 300,000 ms for analysis, 180,000 ms for verification and 120,000 ms for drafting, repair and certification.
- Requested output tokens per call are 2,048 for analysis and verification, 800 for drafting and repair, and 520 for certification. At the long-job ceiling, the maximum requested output is 131,072 tokens per admission, 393,216 per cooperating cookie jar per UTC day and 3,932,160 globally per UTC day.
- Application handling is recorded as “no application storage, raw-content logs, cache, queue, or analytics for source, prompts, candidates, raw provider bodies, or results”.
- Hugging Face, OpenRouter, Parasail and CoreWeave process submitted text after confirmation. Parasail retains serverless inputs and outputs through response delivery and may keep masked operational metadata. OpenRouter can retain metadata and can retain content for safety or legal reasons. The routed account’s optional CoreWeave tracing setting is unknown.

### Current-to-captured source comparison

The expanded guide navigation uses the converter and both Worker implementations deployed in release 951. The maintenance workflow verifies the API with its ordinary release check before publishing Pages.

Submission, consent and result clearing retain their earlier browser evidence. Long-passage writing and review require fresh production Firefox results.

Submission, consent and result clearing retain their earlier browser evidence. Long-passage writing and review require fresh production Firefox results.

Submission, consent and result clearing retain their earlier browser evidence. Long-passage writing and review require fresh production Firefox results.

Submission, consent and result clearing retain their earlier browser evidence. Sentence planning, output checks and repair require fresh Firefox results.

The follow-up keeps the same submission, privacy and result-clearing paths. Source differences cover scoped server repair, its regressions and the protected release check.

The November 29 planner preserves long-job eligibility when it packs dense paragraphs. The earlier Safari and Brave captures still cover visitor submission, privacy and result clearing. New work-group and capacity checks exercise the changed planner.

The preceding portfolio publication changed the Chromebook Management diagram label. Its Text to Lattice Worker, converter and browser submission code matched the preceding production release.

The earlier documentation publication moved dated provider wording into the release register. Its Worker, converter and browser submission code matched its preceding production release.

The owner carried forward the original Safari and Brave observations for submission, privacy and result clearing. Separate regression tests cover long-job selection, the 32-, 48- and 64-call limits, and clearance-cookie handling in setup and admission. The workflow stages the candidate at zero percent, then switches traffic to it for the ordinary production check. The full passage in regular Firefox met the long-job acceptance criterion on release 850. Consecutive failures trigger restoration of the preceding live Worker. Only aggregate results are recorded. The résumé search update uses the existing browser and service evidence. Compared with Pages release 852, nine qualified files changed for résumé skills, search behavior, publication checks and tests. In that résumé search update, the converter and both Workers matched release 850 byte for byte.

The current fingerprint is `b7292f3cec2a6e7e5c640b29be030bf2b0eb1069272b02335c21f0c11d3cae10`. The captured fingerprint is `0b3cd95947daa3a53ef731745c95dbaa3d0514799333087462d657e356f4faaa`. The [digest comparison](https://github.com/howardhayden/folio/blob/main/docs/release-evidence/text-to-lattice/dec03-writing-kinds-source-digests.json) covers all 267 paths. It lists 68 differences and contains file names and hashes.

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

The [final ordinary attempt](https://github.com/howardhayden/folio/actions/runs/45220488480) returned HTTP 429 at 16:52 UTC. The workflow verified the held API at 16:52:37 and again at 16:53:06 UTC. Interactive Pages publication was skipped. The ordinary error identifies a rate limit. Several layers can return that response.

**Technical history:** The exact preceding dossier is preserved at repository path `../release-evidence/text-to-lattice/qualification-history-2026-11-23.md` and can be read in the [immutable original dossier at b211964213cd49e8335a73bcbebce3221c3a6bc2](https://github.com/howardhayden/folio/blob/b211964213cd49e8335a73bcbebce3221c3a6bc2/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md). Its 708,796 bytes have SHA-256 `097d59a7779e108788e7d489a6f8123ae03dd92f3909792dc79ae4818a9e7593`. That archive retains the prior run logs and history links, earlier decisions and provider selections, backend #501 and Firefox #479 records, and the historical inactive WebLLM and lease appendix. Those dated records remain historical evidence, not active routes or new observations.

The [previous machine register](https://github.com/howardhayden/folio/blob/b211964213cd49e8335a73bcbebce3221c3a6bc2/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json) preserves the complete pre-release decision history.

**Prior operational station:** The [qualification account after run #740](https://github.com/howardhayden/folio/blob/f4c24f15050278ae6e94de4ac31e6576fc9d345b/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md) and [its machine register](https://github.com/howardhayden/folio/blob/f4c24f15050278ae6e94de4ac31e6576fc9d345b/docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json) preserve that dated public hold and then-current decision. The original 429 remains a rate refusal with an unidentified originating layer. At least 32 authenticated earlier admissions support daily exhaustion only under continuity of the same stored ledger.

**Completed application usage reset:** Operation `text-to-lattice-ordinary-usage-2026-11-23-after-740` was applied at `2026-11-23T19:56:38.482Z` to namespace `1427646ecd3a43a6aa4fdf21a419675b`, singleton `text-to-lattice-transformation-budget-v1`. The ordinary count changed from 30 to 0 and qualification excess remained at 0. The separate post-operation readback matched the receipt’s after-state, with both usage keys absent and alarm `null`. The exact aggregate receipt is retained at repository path `docs/release-evidence/text-to-lattice/application-usage-reset-2026-11-23.json` (624 bytes, SHA-256 `038c8986a3eeec5d44f3ad08d1119a9134449e98d6b6ae13351712ead6db2a04`) and in the machine register’s publication decision.

**November 23 production receipt:** Follow [PR #249](https://github.com/howardhayden/folio/pull/249) for the ordinary production run and verification of the public project page, converter, qualification dossier and machine register. The workflow publishes the interactive page only after its ordinary production request succeeds.

<details>
<summary>Current processing disclosure and dated provider history</summary>

Hugging Face, OpenRouter, Parasail and CoreWeave process submitted text after confirmation. Parasail retains serverless inputs and outputs through response delivery and may keep masked operational metadata. OpenRouter can retain metadata and can retain content for safety or legal reasons. The routed account’s optional CoreWeave tracing setting is unknown. Previous Venice disclosure follows verbatim as dated history. Hugging Face, OpenRouter, Venice and CoreWeave process submitted text after confirmation. Venice and potentially a compute partner handle generation. Venice describes different privacy tiers. The tier and compute partner for this Hugging Face route are unverified. Venice’s terms allow content monitoring under its privacy policy. OpenRouter metadata, prompt categorization and applicable safety or legal retention remain disclosed. Hugging Face route settings are unknown. CoreWeave’s default serverless zero-retention statement does not establish this route’s tracing setting. External-provider retention is not guaranteed by hah.dev. Previous Parasail disclosure follows verbatim as dated history. Hugging Face, OpenRouter, Parasail and CoreWeave process submitted text after confirmation. Parasail’s serverless service retains inputs and outputs through generation and delivery. It may inspect masked usage metadata for service or support. It does not train on visitor content without explicit agreement. OpenRouter metadata, prompt categorization and applicable safety or legal retention remain disclosed. Hugging Face route settings are unknown. CoreWeave’s default serverless zero-retention statement does not establish this route’s tracing setting. External-provider retention is not guaranteed by hah.dev. Previous standard-generation disclosure follows verbatim as dated history. Hugging Face routes both models through OpenRouter. DeepInfra serves Qwen generation and CoreWeave serves Llama verification and certification. OpenRouter metadata, prompt categorization and applicable safety or legal retention remain disclosed; its Hugging Face route settings are unknown. DeepInfra ordinary deletion has temporary caching, support, legal and elected-feature exceptions. CoreWeave describes zero data retention by default for serverless inference. Optional tracing can record requests. The tracing setting for this route is unknown. External-provider retention, deletion and processing behavior are not guaranteed by hah.dev.

</details>
