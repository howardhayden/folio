import { SITE_ORIGIN } from "../content/siteContent.js";
import { skillStacks } from "../data.ts";
import { CHORUS_SOURCE as chorus, projects } from "./projects.js";
import { resumeDetails } from "./resumeDetails.js";

export type ResumeProject = (typeof projects)[number];
type Source = { url: string; title: string };
export type Proof = { project: ResumeProject; artifact?: string; note?: string; source?: Source };

/** Match only to a named work sample or to a technology listed in the original record. */
const evidence = new Map<string, Proof[]>();
export const skills = skillStacks.flatMap(stack => [
  ...stack.items,
  ...stack.sections.flatMap(section => section.items),
]);

function link(projectId: string, artifact: string | undefined, note: string, labels: string[], source?: Source) {
  const project = projects.find(item => item.id === projectId);
  if (!project) throw new Error(`Missing project ${projectId}`);
  if (artifact && source) throw new Error(`Ambiguous destination for ${projectId}`);
  const proof = { project, artifact, note, source };
  proofURL(proof); // Fail fast if a named artifact is absent.

  for (const label of labels) {
    if (!skills.includes(label)) throw new Error(`Missing skill ${label}`);
    if (evidence.get(label)?.some(entry => entry.project === project)) throw new Error(`Duplicate proof for ${label} in ${projectId}`);
    evidence.set(label, [...(evidence.get(label) ?? []), proof]);
  }
}

// A supporting passage can be more specific than the general project card.
// Repository links target the revisions checked for these examples.
const sea = "https://github.com/howardhayden/fogofsea/blob/060cdef46f75314e38a7a1cc04a1f7889f7a4c12/";
const folio = "https://github.com/howardhayden/folio/blob/3ffde86e86d63badba60fee3d5c2ae9fb791237b/";
const edge = folio + "workers/text-to-lattice-api/";
const seaEngine = { url: sea + "README.md#rust-and-webassembly", title: "Engine notes" };
const chorusEngine = { url: chorus + "README.md#repository-map", title: "Replay components" };

link("lattice", "Security Model", "Trace where a visitor’s text can travel and which controls apply at each handoff.", [
  "Threat Modeling", "Content Security Policy (CSP)", "Risk Assessment", "Data Governance",
]);
link("lattice", "Security Model", "See how the API checks a shared daily allowance before contacting either model.", [
  "API Rate Limiting", "Cloudflare Durable Objects",
]);
link("lattice", undefined, "The API uses a SQLite-backed Durable Object to coordinate the daily quota.", ["SQLite"], {
  url: "/projects/lattice/#text-to-lattice-api-technologies", title: "API technologies",
});
link("lattice", "Security Model", "See how the service handles malformed requests and unexpected model responses.", [
  "Input and Import Validation", "Schema Design and Validation", "Adversarial Testing",
]);
link("lattice", "Service Blueprint", "Follow a passage from the writer’s consent through drafting, review and delivery.", [
  "Service and Ecosystem Mapping", "API Integration and Boundary Design", "Architecture and Design Documentation",
]);
link("lattice", "Release Qualification", "Inspect the event stream that carries progress and the final result to the browser.", [
  "Streaming HTTP APIs (NDJSON)",
]);
link("lattice", "Release Qualification", "Compare the deployment record with browser tests and independent reviews of the output.", [
  "Release and Change Management", "Regression Testing", "GitHub Actions", "Continuous Integration & Deployment (CI/CD)",
]);
link("lattice", "Writing and engineering guides", "Follow the writer’s guide from entering a passage to checking the proposed revision.", [
  "Technical Guides and User Manuals",
]);
link("lattice", "Concept and Ecosystem Map", "Trace each claim to the meaning the revised passage must preserve.", [
  "Requirements Engineering and Traceability", "Interactive and Exportable Documentation",
]);
link("lattice", undefined, "Follow an API request from the browser to the services that process it.", ["Network Diagrams"], {
  url: "/projects/lattice/#cloudflare-edge", title: "Network map and text guide",
});
link("lattice", undefined, "The API Worker routes requests to the quota ledger before calling a provider.", ["Cloudflare Workers", "Wrangler"], {
  url: edge + "wrangler.jsonc#L9-L38", title: "Worker bindings",
});
link("lattice", undefined, "The JavaScript Worker verifies the request and checks capacity before it submits text.", ["JavaScript"], {
  url: edge + "worker.js", title: "Request handler",
});

link("chorus", undefined, "In a local macOS check, VoiceOver announced a reply and its cost. Closing Night review returned focus to its opener.", ["Accessibility Engineering"], {
  url: chorus + "docs/VOICEOVER-CHECK.md", title: "Keyboard and VoiceOver checks",
});
link("chorus", "CSD Matrix", "See which assumptions shape the simulation of collective belief.", ["Multi-Agent Systems"]);
link("chorus", "Concept Map", "Trace how a correction travels between rooms while the original evidence stays fixed.", [
  "Service and Ecosystem Mapping", "State Modeling",
]);
link("chorus", undefined, "Rust replays the night in WebAssembly from the original scenario and your sequence of choices.", [
  "Local-First Architecture", "Deterministic Simulation",
], chorusEngine);
link("chorus", undefined, "Tests compare Rust running in WebAssembly with a TypeScript reference, including restored saves and rejected actions.", [
  "Regression Testing", "Input and Import Validation",
], { url: chorus + "README.md#verify", title: "Replay checks" });
link("fog-of-sea", undefined, "Rust resolves each turn in WebAssembly. You can undo the last turn or save the campaign in your browser.", [
  "Local-First Architecture",
], seaEngine);
link("fog-of-sea", undefined, "Playwright checks keyboard navigation, reduced motion and reflow on desktop and mobile.", ["Regression Testing", "Playwright"], {
  url: sea + "README.md#local-development", title: "Browser checks",
});
link("fog-of-sea", "Systems Atlas", "Replay a turn with one order changed. The Rust engine in WebAssembly holds the starting conditions fixed.", [
  "State Modeling", "Deterministic Simulation", "Architecture and Design Documentation",
]);
link("fog-of-sea", "Systems Atlas", "The tactical plot shows which contacts your crew detected after the Rust engine resolved your orders in WebAssembly.", [
  "Interaction Design", "Accessibility Engineering",
]);
link("in-keeping", "Staff guide", "Follow a sample article from a catalog search to a failed redirect. Save the next action and ask a colleague to reopen the case.", [
  "Technical Guides and User Manuals",
]);
link("in-keeping", "Rooms guide", "The host creates an invitation and checks a private reply. The guest reviews a separate copy before saving it.", ["Interaction Design"]);
link("in-keeping", "Conflicting edits", "When two desks change the same field, staff compare both values. Independent changes can merge without that decision.", [
  "Data Synchronization and Conflict Resolution", "State Modeling",
]);
link("in-keeping", "Record history", "A record ID filters the history down to the changes that affected it, including removal and restoration.", ["Information Architecture"]);
link("in-keeping", "Large catalog review", "A worker indexes the catalog locally. Staff filter the results and send only the selected rows to import review.", [
  "Catalog Data Validation", "Web Workers",
]);
link("in-keeping", "Room encryption", "Compare direct WebRTC pairing with hosted Rooms. A separate session key protects each guest’s updates.", ["WebRTC", "Web Crypto API"]);
link("in-keeping", "Relay limits", "Only the room transport worker can open a secure socket. The page and the catalog worker have no network permission.", [
  "WebSockets", "Content Security Policy (CSP)",
]);
link("in-keeping", "Rooms deployment", "A Durable Object pairs the two ends of each connection and forwards encrypted updates in memory.", ["Cloudflare Durable Objects"]);
link("in-keeping", "Sharing safeguards", "An invitation proves possession of a link. The host must still verify the person returning the reply.", ["Threat Modeling"]);
link("in-keeping", "Browser handoff tests", "Three browser engines take turns hosting. The test rejects a reused reply and checks that a saved guest edit reaches the other desks.", [
  "Playwright", "Regression Testing", "Adversarial Testing",
]);
link("in-keeping", "Assistive technology checks", "After two fixes, VoiceOver read the full date and announced when a room closed. Separate axe-core scans checked the Team panel at two widths.", [
  "VoiceOver", "axe-core",
]);
link("in-keeping", "Technical Report", "Compare the staff report’s custody notes with the limited information allowed in a public notice.", ["Data Governance"]);
link("in-keeping", "Save and recovery sequence", "Trace one save through the checks that keep a stale browser tab from overwriting a newer revision.", [
  "Local-First Architecture", "IndexedDB",
]);
link("in-keeping", "Storage fault injection", "Tests damage a saved workspace and check that recovery creates a separate copy without changing the original bytes.", [
  "Failure-Mode and Recovery Testing",
]);
link("in-keeping", "Recovery decision tree", "A save failed. The first question is whether the working copy is still open. That determines what the operator can rescue.", [
  "Standard Operating Procedures and Recovery Runbooks",
]);
link("in-keeping", "Incident response", "Follow an incident from the first severity call to the evidence needed to close it.", [
  "Incident Response and Continuity Planning",
]);
link("in-keeping", "ArchivesSpace crosswalk", "See how the CSV preserves parent records and why it leaves the destination resource URI blank for the receiving archive.", [
  "Metadata Crosswalks and Interoperability",
]);
link("in-keeping", "Workspace data model", "A workspace keeps a chain of revisions and identifies one as active. Trace how each record belongs to a saved snapshot.", [
  "Entity-Relationship Modeling", "Schema Design and Validation",
]);
link("in-keeping", "Import sequence", "Follow a file from local selection through quarantine to the decision that can create a revision.", [
  "Data-Flow Diagrams", "Input and Import Validation",
]);
link("in-keeping", "Release checks", "The workflow installs locked dependencies, runs the release checks and validates a CycloneDX inventory tied to the commit.", [
  "Software Bill of Materials (SBOM)", "GitHub Actions", "npm", "Node.js",
]);
link("in-keeping", "CodeQL workflow", "Inspect the workflow that analyzes JavaScript and TypeScript on pull requests, on main and weekly.", ["CodeQL"]);
link("in-keeping", "Build script", "The Bash script limits how long each Vite build can run and validates the packaged output.", ["Bash", "Vite"]);
link("in-keeping", "Browser components", "See which TypeScript modules handle the React workspace, import review and local saves.", ["React", "TypeScript"]);
link("in-keeping", "Production topology", "The main site serves static files. Compare its binding-free configuration with the separate Worker that handles optional Rooms connections.", ["Cloudflare Workers", "Wrangler"]);
link("in-keeping", "Focus and keyboard behavior", "Closing the import panel restores focus to the Import button. Changing views moves focus to the main region.", ["Accessibility Engineering"]);
link("chromebook-management", undefined, "Trace the workflow for a late return. A locked Chromebook must be unlocked before the wipe can be verified.", [
  "State Modeling", "Business Process Modeling (BPMN) and Flowcharts",
]);
link("lms-reimplementation-proposal", "Proposal summary", "I won approval for a previously rejected MUDEC proposal by revising how it accounted for costs, stakeholders and long-term impacts. The proposal is internal.", [
  "Proposal Development",
]);
link("ux-optimization-case-study", undefined, "I compared how library users grouped links in card sorting with how they navigated the site in usability tests.", [
  "Interaction Design", "Information Architecture",
]);
link("ux-optimization-case-study", undefined, "The library studies used R and Python for Bayesian forecasting and multivariate analysis.", ["R", "Python"]);
link("comparative-database-design-and-data-analytics", undefined, "I logged changes to a MySQL data warehouse in Git as I developed, documented and tested it.", ["MySQL", "Git"]);
link("comparative-database-design-and-data-analytics", undefined, "Across several courses, I designed, scripted and tuned databases using SQL, MongoDB, ArangoDB and Neo4j.", [
  "SQL", "MongoDB", "ArangoDB", "Neo4j",
]);
link("evenward", "Studio", "Try the movement and attention exercises in the studio.", ["Interaction Design"]);

link("chorus", undefined, "Rust replays choices across six rooms in WebAssembly. TypeScript checks restored saves against the same rules.", ["Rust", "TypeScript"], chorusEngine);
link("chorus", undefined, "The browser passes the player’s actions to the Rust simulation through wasm-bindgen.", ["wasm-bindgen", "WebAssembly"], {
  url: chorus + "crates/chorus-wasm/src/lib.rs", title: "Replay entry point",
});
link("chorus", undefined, "Cargo installs the matching wasm-bindgen toolchain before the browser build.", ["Cargo"], {
  url: chorus + "README.md#owner-authorized-development", title: "Build requirements",
});
link("chorus", undefined, "The React interface lets players tour 150 illustrated rooms without advancing the clock or changing their saved night.", ["React"], chorusEngine);
link("chorus", undefined, "Vinext runs alongside the Cloudflare plugin in Vite. The configuration names the Worker and its public route.", ["Vinext", "Vite", "Cloudflare Workers"], {
  url: chorus + "vite.config.ts#L23-L46", title: "Vite configuration",
});
link("chorus", undefined, "The package lists Next.js as a dependency and uses Vinext for the production build.", ["Next.js"], {
  url: chorus + "package.json#L9-L61", title: "Build and dependencies",
});
link("fog-of-sea", undefined, "Rust resolves orders and fits ships into formation. TypeScript takes over if the browser lacks WebAssembly SIMD.", ["Rust", "TypeScript"], seaEngine);
link("fog-of-sea", undefined, "The Rust engine uses WebAssembly SIMD to compute waves and surface normals for WebGL.", ["WebAssembly"], seaEngine);
link("fog-of-sea", undefined, "Cargo builds the Rust engine offline from the locked crate.", ["Cargo"], seaEngine);
link("fog-of-sea", undefined, "React handles the controls and local saves. Three.js renders the waves in WebGL.", ["React", "Three.js", "WebGL"], seaEngine);
link("fog-of-sea", undefined, "The aurora shader draws translucent curtains of light that fade into the fog.", ["GLSL"], {
  url: sea + "README.md#what-is-included", title: "Aurora rendering notes",
});
link("fog-of-sea", undefined, "The local launcher runs on Node.js. The Vite build checks the Rust engine first.", ["Vite", "npm", "Node.js"], {
  url: sea + "package.json#L6-L17", title: "Build commands",
});
link("fog-of-sea", undefined, "Wrangler serves the browser build as static assets and routes navigation back to the app.", ["Wrangler", "Cloudflare Workers"], {
  url: sea + "wrangler.jsonc", title: "Asset configuration",
});

for (const skill of skills) {
  const linked = evidence.get(skill) ?? [];
  const matches = projects.filter(project => project.technologies.some(value => value === skill)
    && !linked.some(item => item.project === project));
  if (matches.length) evidence.set(skill, [
    ...linked,
    ...matches.map(project => ({ project })),
  ]);
}

export function skillId(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/-$/u, "");
}

export function skillFromId(id: string) {
  return skills.find(label => skillId(label) === id && evidence.has(label));
}

// A role can document a responsibility even when no project is public.
export function roleProofFor(skill: string) {
  return skill === "Contract Analysis" ? resumeDetails.ohiolink : undefined;
}

// hah.dev has its own implementation evidence outside the project register.
export function siteProofFor(skill: string): Source | undefined {
  return skill === "Bootstrap" ? { title: "hah.dev stylesheet", url: folio + "app/globals.css#L1" } : undefined;
}

export function proofFor(skill: string) {
  return evidence.get(skill);
}

// The browser, static fallback and Terminal all resolve the same supporting item.
export function proofURL({ project, artifact, note, source }: Proof) {
  if (source) return new URL(source.url, SITE_ORIGIN).href;
  if (artifact) {
    const resource = project.resources.find(item => "cardLabel" in item && item.cardLabel === artifact);
    if (!resource) throw new Error(`Missing resource ${artifact} for ${project.id}`);
    return new URL(resource.url, SITE_ORIGIN).href;
  }
  return new URL(project.canonicalPath + (note ? "#summary" : "#technologies"), SITE_ORIGIN).href;
}
