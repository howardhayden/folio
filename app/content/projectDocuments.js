import {
  LATTICE_EDGE_EXTERNAL_CALL_LIMIT,
  LATTICE_LONG_JOB_POLICY,
  LATTICE_PROVIDER_CALL_LIMIT,
} from "../resume/lattice/remoteProtocol.js";

export const PROJECT_DOCUMENTS_VERSION = "hah-portfolio-project-documents.v3";
export const PROJECT_DOCUMENTS_UPDATED = "2026-12-14";

const documentationRoot = "https://hah.dev/documentation/text-to-lattice/";

export const projectDocuments = Object.freeze([
  Object.freeze({
    id: "lattice-concept-map",
    artifactId: "DOC-CONCEPT",
    projectId: "lattice",
    scope: "method-and-ecosystem",
    label: "Lattice Concept and Ecosystem Map",
    title: "Lattice concept and ecosystem map",
    htmlUrl: `${documentationRoot}lattice-concept-map.html`,
    markdownUrl: `${documentationRoot}LATTICE-CONCEPT-MAP.md`,
    htmlMediaType: "text/html",
    markdownMediaType: "text/markdown",
  }),
  Object.freeze({
    id: "lattice-skill-map",
    artifactId: "DOC-SKILL",
    projectId: "lattice",
    scope: "method",
    label: "Lattice System Skill Map",
    title: "Lattice system skill map",
    htmlUrl: `${documentationRoot}lattice-skill-map.html`,
    markdownUrl: `${documentationRoot}LATTICE-SKILL-MAP.md`,
    htmlMediaType: "text/html",
    markdownMediaType: "text/markdown",
  }),
  Object.freeze({
    id: "text-to-lattice-service-blueprint",
    artifactId: "DOC-BLUEPRINT",
    projectId: "lattice",
    scope: "wrapper",
    label: "Text to Lattice Service Blueprint",
    title: "Text to Lattice service blueprint",
    htmlUrl: `${documentationRoot}text-to-lattice-service-blueprint.html`,
    markdownUrl: `${documentationRoot}TEXT-TO-LATTICE-SERVICE-BLUEPRINT.md`,
    htmlMediaType: "text/html",
    markdownMediaType: "text/markdown",
  }),
  Object.freeze({
    id: "text-to-lattice-security-model",
    artifactId: "DOC-SECURITY",
    projectId: "lattice",
    scope: "wrapper",
    label: "Text to Lattice Security Model",
    title: "Text to Lattice security model",
    htmlUrl: `${documentationRoot}text-to-lattice-security-model.html`,
    markdownUrl: `${documentationRoot}TEXT-TO-LATTICE-SECURITY-MODEL.md`,
    htmlMediaType: "text/html",
    markdownMediaType: "text/markdown",
  }),
]);

export function documentsForProject(projectId) {
  return projectDocuments.filter((document) => document.projectId === projectId);
}

const serviceSource = "https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/";
const captureDirectory = documentationRoot + "browser-evidence/ttl-browser-20261123T143941Z-a495af12/";
const browserBundle = captureDirectory + "TEXT-TO-LATTICE-BROWSER-EVIDENCE";

const edgeArchitecture = {
  anchor: "cloudflare-edge",
  title: "Security, cost and verification at the Cloudflare edge",
  claims: [
    {
      id: "edge-browser-policy", title: "Where the browser can send text",
      summary: "One Cloudflare Worker adds security headers on the four addresses that serve the résumé. Its headers restrict browser API connections to hah.dev and keep other sites from embedding the résumé. Only the separate API Worker holds the provider credential.",
    },
    {
      id: "admission-and-consent", title: "When a submission can use paid model calls",
      summary: "The API Worker checks the origin, signed quota cookie, request format and size. Requests arriving at different edge locations share one transactional quota ledger, so two cannot both spend the last daily admission. Tests recorded zero provider calls when admission was denied or the quota ledger was unavailable.",
    },
    {
      id: "service-path", title: "Which results reach the reader",
      summary: "The server checks proposed wording against the source for changed obligations. The API Worker also checks the fields and byte size of the final result. A rewrite that drops a required condition can be withheld even when the provider returned well-formed data.",
    },
    {
      id: "edge-release-verification", title: "How the tested deployment is identified",
      summary: "Release checks read route ownership and API bindings from Cloudflare. The Safari and Brave evidence identifies the tested Pages build and the version of each Worker assigned 100% of its traffic at qualification.",
    },
  ],
};

export const latticeApiOverview = "The Text to Lattice API starts with a writer’s prose. One Cloudflare Worker restricts where the browser can send text. A second checks the request and shared quota before paid processing begins. Qwen identifies what the passage says and drafts a rewrite. Llama compares that draft with the source, while server code checks details such as quantities and protected quotations.";

export const latticeProviderCallLimits = `Standard jobs allow up to ${LATTICE_PROVIDER_CALL_LIMIT} logical provider calls. A qualifying long job of at least ${LATTICE_LONG_JOB_POLICY.minimumWords} words and ${LATTICE_LONG_JOB_POLICY.minimumBatches} planned groups allows up to ${LATTICE_LONG_JOB_POLICY.providerCallLimit} at the application level. This deployment can make at most ${LATTICE_EDGE_EXTERNAL_CALL_LIMIT} outbound provider calls per job.`;

export const latticeReadingGuide = {
  updated: PROJECT_DOCUMENTS_UPDATED,
  introduction: "Lattice evaluates proposed wording against a list of claims and relationships supplied by the application that uses it. Text to Lattice starts with ordinary prose. Its interface stays on GitHub Pages, while two Cloudflare edge Workers run on demand to enforce browser policy and decide when to call paid external models. This lets the portfolio operate without a dedicated API server.",
  projectUrl: "https://hah.dev/projects/lattice/",
  documentationUrl: documentationRoot + "index.html",
  evidenceUrl: documentationRoot + "evidence.html",
  jsonUrl: documentationRoot + "reading-guide.json",
  edgeArchitecture,
  writerGuides: [
    {
      id: "writing-guide", title: "Revising a passage with Text to Lattice",
      summary: "Find an example by the kind of writing you do or by what your reader needs to do.",
      htmlUrl: documentationRoot + "writing-guide.html",
      relatedReferences: ["lattice-concept-map.html", "lattice-skill-map.html", "text-to-lattice-service-blueprint.html"],
    },
    {
      id: "reviewing-a-revision", title: "Deciding whether to use a revision",
      summary: "Check a suggested edit against its source and try it where your reader will use it, on the page, on screen or aloud.",
      htmlUrl: documentationRoot + "reviewing-a-revision.html",
      relatedReferences: ["lattice-skill-map.html", "text-to-lattice-service-blueprint.html", "evidence.html", "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md", "TEXT-TO-LATTICE-RELEASE-REGISTER.json", "LLAMA-USE-EVALUATION-CASES.json"],
    },
    {
      id: "writer-privacy", title: "Before you share a draft",
      summary: "Check who can share a passage, who receives it and when an invented example can serve in place of someone else’s material.",
      htmlUrl: documentationRoot + "writer-privacy.html",
      relatedReferences: ["text-to-lattice-security-model.html", "text-to-lattice-service-blueprint.html"],
    },
  ],
  writingKinds: [
    { label: "Academic research and evaluation reports", href: "writing-guide.html#research-reports",
      checks: [{ label: "Check who was counted", href: "reviewing-a-revision.html#check-quotations" }] },
    { label: "Business memos and recommendations", href: "writing-guide.html#business-memos",
      checks: [{ label: "Check whose view is endorsed", href: "reviewing-a-revision.html#check-stance" }] },
    { label: "Captions and translation", href: "writing-guide.html#captions-and-translation",
      checks: [{ label: "Check against the scene or source language", href: "reviewing-a-revision.html#check-medium" }] },
    { label: "Correspondence and customer replies", href: "writing-guide.html#correspondence",
      checks: [{ label: "Check who accepts responsibility", href: "reviewing-a-revision.html#check-stance" }] },
    { label: "Fiction and memoir", href: "writing-guide.html#voice",
      checks: [{ label: "Listen for the speaker’s voice", href: "reviewing-a-revision.html#check-voice" }] },
    { label: "Grant proposals and fundraising", href: "writing-guide.html#grant-proposals",
      checks: [{ label: "Check matching-gift terms", href: "reviewing-a-revision.html#matching-gifts" }] },
    { label: "Journalism and oral history", href: "writing-guide.html#journalism",
      checks: [{ label: "Check quotations and attribution", href: "reviewing-a-revision.html#check-quotations" },
        { label: "Handle interview notes", href: "writer-privacy.html#entrusted-material" }] },
    { label: "Legal briefs and contracts", href: "writing-guide.html#legal-writing",
      checks: [{ label: "Distinguish an allegation from a finding", href: "reviewing-a-revision.html#legal-writing" },
        { label: "Handle client material", href: "writer-privacy.html#legal-writing" }] },
    { label: "Marketing and product descriptions", href: "writing-guide.html#marketing",
      checks: [{ label: "Check offer conditions", href: "reviewing-a-revision.html#check-conditions" }] },
    { label: "Opinion and advocacy", href: "writing-guide.html#opinion",
      checks: [{ label: "Identify the writer’s position", href: "reviewing-a-revision.html#check-stance" }] },
    { label: "Poetry, speeches and scripts", href: "writing-guide.html#performance",
      checks: [{ label: "Read for pauses and repetition", href: "reviewing-a-revision.html#check-voice" }] },
    { label: "Public notices and consent forms", href: "writing-guide.html#public-notices",
      checks: [{ label: "Test the reader’s options", href: "reviewing-a-revision.html#check-conditions" }] },
    { label: "Teaching materials and assessments", href: "writing-guide.html#learning",
      checks: [{ label: "Try the prompt before reading the answer", href: "reviewing-a-revision.html#check-learning" }] },
    { label: "Technical documentation and help text", href: "writing-guide.html#instructions",
      checks: [{ label: "Match an instruction to the screen", href: "writing-guide.html#interface-copy" }] },
  ],
  subjects: [
    {
      id: "lattice-method",
      name: "Lattice method and engine",
      emphasis: ["Preserve what a passage says while changing how it reads.", "Keep required instructions explicit across registers and accessible channels."],
      capabilities: ["Record facts, obligations and their relationships in a structured list called a meaning contract. The integrating application supplies this list.", "Check proposed wording against the contract and rank the options that pass. The decision record, called a derivation receipt, identifies the selected wording."],
      technologies: ["TypeScript engine", "Typed meaning contracts", "Deterministic candidate selection"],
      evidence: ["meaning-contract", "selection"],
    },
    {
      id: "text-to-lattice-api",
      name: "Text to Lattice API",
      emphasis: [
        "Preserve the force of the original. Changing “may” to “must” can alter an obligation even when every name and number survives.",
        "Keep browser access, permission to spend provider capacity and acceptance of a rewrite separate. Each decision has a check the next component can rely on.",
        "Make external processing a deliberate choice. The application keeps passage text out of storage and logs, and bounds the inference work a submission can start.",
      ],
      capabilities: [
        "Check quantities, URLs and protected quotations in code. A separate model reviews obligations and relationships that literal matching can miss.",
        "Send a failed draft back with specific feedback, then check the revised wording again. A document-level review checks across passages when their relationship or the proposed outcome calls for it.",
        "Return a checked rewrite, affirm that the original already fits, label a draft that needs human review, or withhold the text when required checks fail.",
        "Show the server’s current phase in the terminal and diagram. The browser waits for a complete result before displaying output.",
      ],
      technologies: [
        "Two Cloudflare edge Workers handle the résumé’s security headers and API submissions. A SQLite-backed Durable Object coordinates the daily quota across requests.",
        "Hugging Face routes through OpenRouter to Qwen on Parasail for analysis and drafting, and to Llama on CoreWeave for verification and document certification.",
        "A single HTTP response carries numbered, content-free phase updates followed by the final result or an error.",
      ],
      evidence: ["edge-browser-policy", "admission-and-consent", "service-path", "repair-and-outcomes", "server-progress", "edge-release-verification", "browser-results", "production-firefox-prose", "production-publication"],
    },
  ],
  evidence: [
    {
      id: "meaning-contract", subject: "lattice-method", title: "A change of tone can preserve an instruction",
      observation: "In this illustration, “Return the key by Friday” becomes “Please return the key by Friday.” The tone shifts while the action and deadline stay the same. Moving the deadline to Monday would change the instruction. These sentences were written for this guide.",
      kind: "editorial-illustration",
      sources: [{ label: "Public concept map, meaning contract", url: documentationRoot + "lattice-concept-map.html#lat-n-002" }],
    },
    {
      id: "selection", subject: "lattice-method", title: "The caller supplies the meaning to preserve",
      observation: "The integrating application specifies the facts, obligations and relationships that must survive a rewrite. The engine uses those requirements to assess proposed wording and records its choice. The application still decides how to present that choice to its readers.",
      kind: "published-method-documentation",
      sources: [{ label: "Public concept map, decision record", url: documentationRoot + "lattice-concept-map.html#lat-n-017" }, { label: "Public skill map, host responsibilities", url: documentationRoot + "lattice-skill-map.html#lat-sk-10" }],
    },
    {
      id: "edge-browser-policy", subject: "text-to-lattice-api", title: "Two Workers separate page policy from provider access",
      observation: "The response-policy Worker adds the Content Security Policy to the four addresses that serve the résumé. It restricts browser API connections to the same origin and blocks embedding. The API Worker owns the inference route and keeps the provider credential on the server. During qualification, Safari and Brave each sent one request containing the passage to hah.dev.",
      kind: "implementation-and-browser-evidence",
      sources: [{ label: "Cloudflare’s request-driven edge runtime", url: "https://developers.cloudflare.com/workers/reference/how-workers-works/" }, { label: "Response headers and their four document paths", url: serviceSource + "workers/text-to-lattice-response-policy/worker.js#L1-L35" }, { label: "Same-origin connection policy test", url: serviceSource + "tests/lattice-network-governance.test.mjs#L226-L235" }, { label: "Observed browser requests (JSON)", url: browserBundle + ".json" }],
    },
    {
      id: "service-path", subject: "text-to-lattice-api", title: "Separate drafting from acceptance",
      observation: "Qwen analyzes the source and proposes wording. Server code checks protected details such as quantities, URLs and quoted dialogue. Llama compares the passage and candidate for changes in meaning. For ordinary prose, the service can also regroup complete sentences across paragraphs. Llama compares the proposed reading order with the original and the checked draft. The service adopts the new order only if the reviewer judges that it preserves meaning and better serves the document’s purpose.",
      kind: "implementation",
      sources: [{ label: "Document organization and its independent check", url: "https://github.com/howardhayden/folio/blob/main/docs/lattice-resume-demo-requirements.md#automatic-organization-by-document-purpose" }, { label: "Final result and response-size checks", url: serviceSource + "workers/text-to-lattice-api/worker.js#L1182-L1195" }, { label: "Checks on protected details", url: serviceSource + "app/resume/lattice/validators.js#L1101-L1419" }, { label: "Document certification decision", url: serviceSource + "app/resume/latticeDemo.js#L2691-L2717" }, { label: "Service blueprint, review and classification", url: documentationRoot + "text-to-lattice-service-blueprint.html#bp-07" }],
    },
    {
      id: "repair-and-outcomes", subject: "text-to-lattice-api", title: "A copied draft and an accepted original have different outcomes",
      observation: "A repair that merely copies the source fails when a rewrite is required. A separately reviewed original can pass if its wording already fits. A changed draft can be shown for human review when safety and meaning checks pass but issues such as clarity or register remain. A failed required check can leave the reader with no candidate text.",
      kind: "implementation-and-tests",
      sources: [{ label: "Four result states and their conditions", url: serviceSource + "app/resume/latticeDemo.js#L3686-L3730" }, { label: "Rechecking a revised candidate", url: serviceSource + "app/resume/latticeDemo.js#L4862-L4904" }, { label: "Copied repair and real repair compared in tests", url: serviceSource + "tests/lattice-api-worker.test.mjs#L12193-L12209" }, { label: "Retained-original certification test", url: serviceSource + "tests/lattice-demo.test.mjs#L4466-L4519" }],
    },
    {
      id: "server-progress", subject: "text-to-lattice-api", title: "The progress indicator shows which step the server is running",
      observation: "The Worker reports named phases such as drafting, verification and repair over the original request. Phase updates carry no passage text. The browser waits for both the final result and the end of the response. An interrupted response cannot turn a progress indication into an accepted rewrite.",
      kind: "protocol-and-tests",
      sources: [{ label: "Worker phase and terminal records", url: serviceSource + "workers/text-to-lattice-api/worker.js#L1245-L1331" }, { label: "Client completion check", url: serviceSource + "app/resume/lattice/remoteRequest.js#L454-L505" }, { label: "Streaming success, error and cancellation tests", url: serviceSource + "tests/lattice-service-telemetry-worker.test.mjs" }],
    },
    {
      id: "admission-and-consent", subject: "text-to-lattice-api", title: "Consent and admission bound each submission",
      observation: `Typing stays local until the visitor confirms external processing. A shared Cloudflare Durable Object enforces the public daily limits of 30 jobs across the service and three for a browser that retains its quota cookie. The counters reset at midnight UTC. It reserves both allowances in one transaction and stores counts and opaque browser identifiers. ${latticeProviderCallLimits} External providers apply their own processing terms.`,
      kind: "policy-and-implementation",
      sources: [{ label: "Current application and deployment limits", url: documentationRoot + "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md" }, { label: "API contract and processing terms", url: "https://hah.dev/projects/lattice/text-to-lattice/" }, { label: "How the initial plan sets the call and time budgets", url: serviceSource + "workers/text-to-lattice-api/worker.js#L1044-L1065" }, { label: "Effective limit on outbound calls", url: serviceSource + "workers/text-to-lattice-api/worker.js#L1119-L1124" }, { label: "How every edge request reaches the same quota object", url: serviceSource + "workers/text-to-lattice-api/capacityClient.js#L47-L77" }, { label: "Transactional quota ledger", url: serviceSource + "workers/text-to-lattice-api/capacityGate.js#L33-L86" }, { label: "Admission before provider work, including a failed ledger", url: serviceSource + "tests/lattice-api-worker.test.mjs#L10662-L10752" }, { label: "Production admission policy", url: serviceSource + "workers/text-to-lattice-api/capacityPolicy.js" }, { label: "Consent boundary", url: documentationRoot + "text-to-lattice-security-model.html#sec-01" }, { label: "Cloudflare Workers pricing", url: "https://developers.cloudflare.com/workers/platform/pricing/" }],
    },
    {
      id: "edge-release-verification", subject: "text-to-lattice-api", title: "The browser evidence identifies the Workers that served the test",
      observation: "The service deployment checks Cloudflare’s route and custom-domain inventory against the declared routes. Run 729 recorded the API Worker’s secret and quota binding types without reading secret values. The records checked before and after the Safari and Brave captures match on the Pages artifact, the two Worker versions and their traffic assignments.",
      kind: "deployment-verification-and-observation",
      sources: [{ label: "Route ownership check", url: serviceSource + "scripts/verify-text-to-lattice-route-inventory.mjs#L224-L262" }, { label: "Deployment before browser capture (JSON)", url: captureDirectory + "TEXT-TO-LATTICE-DEPLOYMENT-EVIDENCE.before.json" }, { label: "Deployment after browser capture (JSON)", url: captureDirectory + "TEXT-TO-LATTICE-DEPLOYMENT-EVIDENCE.after.json" }, { label: "Version and traffic assignment tests", url: serviceSource + "tests/lattice-deployment-evidence.test.mjs#L429-L462" }],
    },
    {
      id: "browser-results", subject: "text-to-lattice-api", title: "Safari and Brave completed the visitor path",
      observation: "In run 729, Safari returned a translation. Brave found its original passage already suited to the context. Each browser sent one content-bearing request to hah.dev, focused the result, and cleared the input and output on a hard reload. Firefox separately passed 14 input-only checks.",
      kind: "observed-browser-results",
      sources: [{ label: "Sanitized browser observations (JSON)", url: browserBundle + ".json" }, { label: "Safari capture", url: browserBundle + ".safari-webkit.png" }, { label: "Brave capture", url: browserBundle + ".brave-chromium.png" }, { label: "Release qualification, including Firefox scope", url: documentationRoot + "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md" }],
    },
    {
      id: "production-firefox-prose", subject: "text-to-lattice-api", title: "Long passages completed in regular Firefox",
      observation: "On release 944, an independent reader compared the eight paragraphs displayed in regular Firefox with the original 696-word passage. All three intended edits were present and all 24 checked details survived. An earlier test on release 894 returned three passages of 692 to 699 words with some small shifts in meaning. These tests show why a completed request and an editorial comparison answer different questions.",
      kind: "observed-browser-results",
      sources: [{ label: "Release 944 editorial review", url: "https://github.com/howardhayden/folio/pull/326#issuecomment-7331303660" }, { label: "Release 894 editorial review", url: "https://github.com/howardhayden/folio/pull/308#issuecomment-7277586351" }, { label: "Machine-readable release register", url: documentationRoot + "TEXT-TO-LATTICE-RELEASE-REGISTER.json" }],
    },
    {
      id: "production-publication", subject: "text-to-lattice-api", title: "The qualified build reached production",
      observation: "On December 3, release 953 passed its production check. The API returned HTTP 200 and accepted the original wording. The November 23 records document the initial production check and subsequent Pages publication separately.",
      kind: "production-receipt",
      sources: [{ label: "Run 953, December 3 production check", url: "https://github.com/howardhayden/folio/actions/runs/47098836097" }, { label: "Run 744, production service check", url: "https://github.com/howardhayden/folio/actions/runs/45255468630" }, { label: "Pages publication receipt", url: "https://github.com/howardhayden/folio/actions/runs/45259201772" }, { label: "Machine-readable release register", url: documentationRoot + "TEXT-TO-LATTICE-RELEASE-REGISTER.json" }],
    },
  ],
  documents: [
    { id: "lattice-concept-map", terminology: "The caller is the application that supplies the requirements. A typed relation connects two pieces of meaning, for example when collecting a sample must precede sealing it.", subject: "lattice-method", question: "What must a rewrite preserve?", answer: "Lattice takes a meaning contract from the integrating application. Each unit of meaning, called an atom, records a detail the wording must preserve. A request to return a key by Friday has both an action and a deadline. The engine records which proposed wording meets those requirements.", evidence: ["meaning-contract"], sections: [{ id: "lat-n-002", label: "Meaning contract" }, { id: "lat-n-003", label: "Semantic atoms" }, { id: "lat-n-017", label: "Derivation receipt" }] },
    { id: "lattice-skill-map", terminology: "A hard gate rejects wording that fails a required check. Lexicographic selection compares the remaining options by priority, using the next criterion only when higher-priority criteria tie.", subject: "lattice-method", question: "What can the engine decide?", answer: "The integrating application supplies the intended meaning and possible wordings. The engine rejects options that break a required constraint and ranks the remaining options in a fixed order. The skill map identifies what the engine can decide and which decisions still belong to the application or its readers.", evidence: ["selection"], sections: [{ id: "lat-sk-01", label: "Meaning and relations" }, { id: "lat-sk-05", label: "Deterministic selection" }, { id: "lat-sk-10", label: "Host responsibilities" }] },
    { id: "text-to-lattice-service-blueprint", terminology: "Admission is the server’s decision to accept a job under the shared quota. Verification compares a proposed rewrite with its source. Document certification checks the assembled passages together when the service requires a final whole-document review.", subject: "text-to-lattice-api", question: "What happens after I submit?", answer: "The browser sends the passage after consent. The API checks the request and reserves space under its daily limits before contacting a model. Qwen drafts, server code checks protected details, and Llama compares the candidate with the source. A repair must pass review on its own wording. The reader receives a checked rewrite, a checked original, a labeled review draft, or an explanation that the text was withheld.", evidence: ["service-path", "repair-and-outcomes", "server-progress", "browser-results"], sections: [{ id: "bp-04", label: "Admission" }, { id: "bp-06", label: "Drafting and checks" }, { id: "bp-07", label: "Review and outcome" }] },
    { id: "text-to-lattice-security-model", terminology: "A trust boundary marks a handoff between components with different permissions. A residual risk is a risk that remains after a control is applied. For example, keeping passages out of application logs still leaves external providers responsible for their own handling of submitted text.", subject: "text-to-lattice-api", question: "Where does my passage go, and what bounds the risk?", answer: "Typing stays in the browser. One Cloudflare Worker sends headers that limit the page’s API connections to hah.dev. A second Worker checks the request and its quota before sending text through Hugging Face and OpenRouter to the model providers. The quota counter stores usage counts and a browser identifier. The release record identifies the Worker versions used in the browser tests.", evidence: ["edge-browser-policy", "admission-and-consent", "edge-release-verification", "browser-results"], sections: [{ id: "sec-01", label: "Consent and destinations" }, { id: "sec-04", label: "Resource bounds" }, { id: "sec-07", label: "Content retention" }] },
  ],
};
