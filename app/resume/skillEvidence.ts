import { skillStacks } from "../data.ts";
import { projects } from "./projects.js";

export type ResumeProject = (typeof projects)[number];
type Proof = { project: ResumeProject; artifact?: string; note?: string };

/** Match only to a named work sample or to a technology listed in the original record. */
const evidence = new Map<string, Proof[]>();
const skills = skillStacks.flatMap(stack => [
  ...stack.items,
  ...stack.sections.flatMap(section => section.items),
]);

function link(projectId: string, artifact: string | undefined, note: string, labels: string[]) {
  const project = projects.find(item => item.id === projectId);
  if (!project) throw new Error(`Missing project ${projectId}`);
  if (artifact && !project.resources.some(item => "cardLabel" in item && item.cardLabel === artifact)) {
    throw new Error(`Missing resource ${artifact} for ${projectId}`);
  }
  for (const label of labels) {
    if (!skills.includes(label)) throw new Error(`Missing skill ${label}`);
    evidence.set(label, [...(evidence.get(label) ?? []), { project, artifact, note }]);
  }
}

link("lattice", "Security Model", "Trace where a visitor’s text can travel and which controls apply at each handoff.", [
  "Threat Modeling", "Content Security Policy (CSP)", "Risk Assessment", "Data Governance",
]);
link("lattice", "Security Model", "See how the API checks a shared daily allowance before contacting either model.", [
  "API Rate Limiting", "Cloudflare Durable Objects",
]);
link("lattice", undefined, "The API uses a SQLite-backed Durable Object to coordinate the daily quota.", ["SQLite"]);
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
link("lattice", undefined, "Use the pen to open Text to Lattice, then select Network map.", ["Network Diagrams"]);

link("chorus", "CSD Matrix", "See which assumptions shape the simulation of collective belief.", ["Multi-Agent Systems"]);
link("chorus", "Concept Map", "Trace how influence moves between actors and affects the next scenario.", [
  "Service and Ecosystem Mapping", "State Modeling",
]);
link("chorus", undefined, "The browser replays a night from its starting scenario and the choices you made, in order.", [
  "Local-First Architecture", "Deterministic Simulation",
]);
link("chorus", undefined, "Tests compare the WebAssembly simulation with a TypeScript reference, including restored saves and rejected actions.", [
  "Regression Testing", "Input and Import Validation",
]);
link("fog-of-sea", undefined, "The browser resolves each turn locally and can save a campaign on the same device.", [
  "Local-First Architecture",
]);
link("fog-of-sea", undefined, "Browser tests check the tactical view under different lighting conditions.", ["Regression Testing"]);
link("fog-of-sea", "Systems Atlas", "Explore how a player’s decisions change the simulation under uncertainty.", [
  "State Modeling", "Deterministic Simulation", "Architecture and Design Documentation",
]);
link("fog-of-sea", "Systems Atlas", "See how tactical information reaches the player during play.", [
  "Interaction Design", "Accessibility Engineering",
]);
link("in-keeping", "Technical Report", "Follow a local record through revisions, custody changes and recovery.", [
  "Local-First Architecture", "Data Governance", "Incident Response and Continuity Planning",
]);
link("chromebook-management", undefined, "Open Read More to trace how an overdue device moves from lock to return and verification.", [
  "State Modeling", "Business Process Modeling (BPMN) and Flowcharts",
]);
link("lms-reimplementation-proposal", "Record", "See how the revised MUDEC proposal addressed costs, stakeholders and long-term impact.", [
  "Proposal Development",
]);
link("ux-optimization-case-study", undefined, "Open Read More for the library study’s interviews, card sorting and usability tests.", [
  "Interaction Design", "Information Architecture",
]);
link("evenward", "Studio", "Try the movement and attention exercises in the studio.", ["Interaction Design"]);

for (const skill of skills) {
  const matches = projects.filter(project => project.technologies.some(value => value === skill));
  if (matches.length) evidence.set(skill, [
    ...(evidence.get(skill) ?? []),
    ...matches.map(project => ({ project })),
  ]);
}

export function skillId(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/-$/u, "");
}

export function skillFromId(id: string) {
  return skills.find(label => skillId(label) === id && evidence.has(label));
}

export function proofFor(skill: string) {
  return evidence.get(skill);
}
