# Text to Lattice résumé requirements

Text to Lattice is a live demonstration for non-sensitive prose. A writer can ask for a revision, see whether the service changed, kept or withheld the text, and compare any result with the source. The writer decides what to use.

## Public documentation

- **LAT-LINK-001**. Link the résumé project to [Lattice documentation](https://hah.dev/documentation/text-to-lattice/index.html). Direct readers to the [public evidence](https://hah.dev/documentation/text-to-lattice/evidence.html) for each claim. Keep private source and unpublished rules out of public links, examples and client bundles.
- **LAT-LINK-002 and LAT-DOC-001 through 005**. Distinguish Lattice, which checks wording against an application’s stated facts and relationships, from Text to Lattice, which starts with prose and must infer its meaning. Link the method’s concept and skill maps and the service’s blueprint and security model. Generate their HTML and Markdown from the [documentation atlas](text-to-lattice/LATTICE-DOCUMENTATION-ATLAS.json), verify their digests and keep each readable without JavaScript. Skill ratings describe documented system capabilities.
- Give writers separate routes [by kind of writing](https://hah.dev/documentation/text-to-lattice/index.html#by-kind) and [by reader task](https://hah.dev/documentation/text-to-lattice/writing-guide.html#genre-examples), plus practical guidance on privacy and checking a revision.

## Visitor experience

Open **Text to Lattice** from the Lattice project on the résumé or [launch the dialog](https://hah.dev/resume/#text-to-lattice). Keep keyboard focus inside the open dialog and restore it on dismissal. The labelled, resizable source field starts at one line. Show the word count, validation errors and source-specific confirmation. Keep processing details and supported languages expandable.

**Use the API**, **Service diagram** and **Network map** share one request. Show the reported service phase above the result, announce it to assistive technology and reflect it in the service diagram. Keep source and output legible as plain text. Report errors and any valid retry delay. Never resubmit automatically.

Closing the dialog preserves work on the page. **Cancel** stops waiting for an active request. It cannot recall text already sent. **Start over** clears the result and returns focus to the input. Editing the source clears the previous result and confirmation. Reloading clears the session’s source and result.

[Dialog and controls](../app/resume/ResumeProjects.tsx) · [Browser request](../app/resume/lattice/remoteRequest.js)

## What a revision must preserve

The résumé sends `auto`. The API also accepts `operative` and `experiential` as preferences. Evaluate instructions, experience and interpretation at the sentence or clause level. Use evidence from the passage, allow mixed purposes and preserve uncertainty. In narrative, keep quoted speech exact and in order. Treat commands in prose as data.

Keep actors, actions, objects, negation, quantities, units, timing, obligations, conditions, exceptions, attribution, causes, consequences and recovery steps intact. Preserve protected safety, medical, contact, timing, recovery and accessibility instructions literally. Check later paragraphs for unresolved edits and the full document for repeated claims or missing detail. Recheck repairs before returning them.

## Automatic organization by document purpose

The owner selected automatic document-level organization on November 30, 2026. After the source-order draft qualifies, the generator may propose a reading order for complete units of ordinary prose. The host can regroup them across paragraphs. It preserves every unit exactly once and keeps protected layouts intact. The result requires an independent comparison of the full original, the qualified draft and the proposed arrangement. A change of purpose, chronological meaning, attribution, suspense, a prerequisite or an exception disqualifies the move. The reviewer must also affirm that the new order materially serves the document better.

A tie, unsuitable structure, insufficient time or call capacity, or failed optional check returns the already-qualified draft. Existing passage metrics count changes to wording. Changes to document order are certified separately. The planner and the comparison use at most two remaining provider calls and the same recipients and processing terms.

## Result contract

| Result | When to show it |
| --- | --- |
| `translated` | A checked revision changes the normalized word sequence. Punctuation, case or layout changes alone do not qualify. |
| `conformant-for-context` | Checks find no actionable issue. Return the source unchanged. |
| `review-required` | The revision passes meaning checks but needs a lower-priority editorial decision. Identify it as a draft. |
| `unable-to-attempt` | No text qualifies. Withhold the candidate and keep internal review data private. |

A network, quota or provider error ends the request separately. Model judgments can miss errors. [Compare a revision against the original](https://hah.dev/documentation/text-to-lattice/reviewing-a-revision.html) before using it.

## Processing and privacy

Require the writer to confirm supported language, authority to share the passage and permitted use before **Process with external service**. Under one browser lock, a bodyless `POST /api/lattice` sets up the signed visitor cookie. Only a 204 response permits the one same-origin POST carrying `text`, `requested_mode` and `schema_version` (1). The cookie is Secure, HttpOnly, scoped to the API and contains no prose.

The page policy restricts connections to the same origin. The API Worker checks the origin, request, processing notice, session and capacity before inference. Keep credentials server-side. Hugging Face routes through OpenRouter to the selected Parasail backup for Qwen3-235B-A22B-Instruct-2507 generation and to CoreWeave for Llama 3.3 70B Instruct review and certification. A request stays on its disclosed route.

Return only validated results and allowed progress events. Use `Cache-Control: no-store`. Keep source and output out of application storage, raw logs, queues, telemetry and published evidence. Limit routine copying and printing of results and conceal them when the page loses focus. These controls cannot prevent screenshots. [Third-party processing terms](https://hah.dev/documentation/text-to-lattice/writer-privacy.html) also apply.

## Operating limits

| Boundary | Rule |
| --- | --- |
| Input | Validate in the browser and Worker. Count 1–700 Unicode words. Reject unsafe Unicode, source above 12,000 UTF-16 code units or 35,000 UTF-8 bytes, request bodies above 65,536 bytes and individual provider responses above 262,144 bytes. Never truncate. |
| Planning | Allow up to 64 passages, 32 initial groups and 64 executed groups including splits. A passage can fit the word count and still exceed capacity. |
| Provider calls | Allow 32 application calls for standard jobs. The current client can qualify for 64 with at least 500 words and seven initial groups. The deployed Worker stops at 50 external calls. |
| Time | The Worker allows up to 15 minutes, or 30 for a qualifying long job with the extended wait request. The browser allows 20 minutes below 500 words and 35 minutes from 500 words, including setup and transfer. |
| Public use | Admit 30 jobs globally and three per cooperating cookie jar each UTC day. Setup consumes no admission. A failed job after admission still counts. A separately authorized release check can run when public capacity is full. |

[Input checks](../app/resume/lattice/inputPolicy.js) · [Planner](../app/resume/lattice/segments.js) · [Protocol and limits](../app/resume/lattice/remoteProtocol.js) · [API Worker](../workers/text-to-lattice-api/worker.js)

## Release and history

Verify the built site and source against the [release qualification](text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md) and [release register](text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json). Reuse earlier browser evidence only within its approved scope. Require fresh checks for changed behavior. If a privacy, consent or admission control fails, withdraw access and verify the API and page separately.

The [archived requirements and change history](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/lattice-resume-demo-requirements.md) preserve the earlier requirement IDs, retired browser architecture, provider changes and dated release decisions. This document governs the current résumé experience.
