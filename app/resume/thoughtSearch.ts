import { skillStacks } from "../data.ts";
import { normalizeSearchText, searchOntology, type SearchRecord } from "../search/ontologySearch.ts";
import { projects } from "./projects.js";
import { resumeSearchIndex } from "./resumeSearchOntology.ts";
import { proofFor, roleProofFor, type Proof } from "./skillEvidence.ts";
import { shortNames, thoughts, type Thought } from "./thoughts.ts";

export type ResumeResult = { record: SearchRecord; highlightLabel?: string; proof?: Proof };
export type ResumeResults = { hits: readonly ResumeResult[]; line?: Thought };

const records = new Map(resumeSearchIndex.records.map(({ record }) => [record.id, record]));
const projectId = (id: string) => "resume-project-" + id;
const experienceId = (id: string) => id === "miami-university-degree" ? "resume-education-miami-university" : "resume-timeline-" + id;

// Strip conversational framing only for questions. A bare subject, role or
// technical term retains the ontology's original phrasing and punctuation.
const prompt = /^(?:how|what|when|where|who|which|why|can|could|do|does|did|has|have|is|are|was|were|show|find|give|tell|list|examples?|proof|evidence of|i(?:'m| am) looking for)\b/u;
const relations = new Set((
  "about on with use uses used using show shows showed showing demonstrate demonstrates demonstrating demonstrated " +
  "involve involves involved involving cover covers covered covering relate relates related relating " +
  "connect connects connected connecting include includes included including explore explores explored exploring"
).split(" "));
const framing = new Set((
  "a an any are as at be both by can could did do does examples example experience find for from give had has have " +
  "hayden he his how i in is it list me of please project projects role roles " +
  "some tell that the there to was were what when where which who why will you your " +
  "studied study work worked see if through people"
).split(" "));
function isFraming(word: string) {
  return framing.has(word) || relations.has(word);
}

function key(value: string) {
  return normalizeSearchText(value)
    .replace(/\bmodelling\b/gu, "modeling")
    .replace(/'s\b/gu, "")
    .replace(/[- ]+/gu, " ")
    .replace(/\b(?:a|an|and|by|for|of|the|to|with)\b/gu, " ")
    .replace(/\s+/gu, " ").trim();
}

// Inflections of the editorial vocabulary only. Never stem names, skill
// labels, technical symbols or the underlying record search.
const forms: Record<string, string> = {
  claims: "claim", trustworthy: "trust", trusting: "trust", sources: "source", credible: "credibility",
  verify: "verification", verifying: "verification", facts: "fact", checking: "check",
  decisions: "decision", decide: "decision", deciding: "decision", risks: "risk",
  uncertain: "uncertainty", missing: "incomplete", data: "information",
  handoffs: "handoff", handovers: "handover", recover: "recovery", recoverable: "recovery",
  keeping: "keep", systems: "system", records: "record", resilient: "resilience",
  accessible: "access", excluded: "barrier", services: "service", barriers: "barrier", institutions: "institution",
  habits: "habit", learning: "learn", trained: "training", teach: "teaching",
};

function lineWords(value: string) {
  return key(value)
    .replace(/\b(hand|trade) (offs?)\b/gu, "$1$2")
    .replace(/\bknowledge transfer\b/gu, "handoff")
    .replace(/\bverify read\b/gu, "verification")
    .replace(/\b(?:prevent|keep|stop) meaning (?:from )?changing\b|\bpreserv(?:e|ing) meaning\b/gu, "meaning")
    .replace(/\b(?:maintain|maintaining|manage|managing) records\b/gu, "records management")
    .replace(/\brecover(?:ing|y)? (?:from |after )?(?:system )?failures?\b/gu, "recovery")
    .replace(/\bsystems? under pressure\b/gu, "under pressure")
    .replace(/\bhands on\b/gu, "experiential")
    .replace(/\bleft out\b/gu, "excluded")
    .replace(/\bsystems? (?:fails?|failure)\b/gu, "recovery")
    .replace(/\b(?:make|making|deal|handle|handling)\b/gu, " ")
    .split(" ")
    .filter(word => word && !isFraming(word))
    .map(word => Object.hasOwn(forms, word) ? forms[word] : word);
}

const vocabulary = thoughts.map(line => {
  const phrases = [line.title, line.question, ...line.terms].map(lineWords).filter(words => words.length);
  return { line, phrases, words: new Set(phrases.flat()) };
});

function findLine(subject: string) {
  const words = lineWords(subject);
  if (!words.length) return;
  // Require one complete phrase AND account for all other subject words.
  // Never turn a single overlapping word or a tie into a guessed connection.
  const candidates = vocabulary.filter(entry =>
    words.every(word => entry.words.has(word)) &&
    entry.phrases.some(phrase => phrase.every(word => words.includes(word)))
  );
  if (candidates.length === 1) return candidates[0].line;
}

const members = (line: Thought) => [...line.projectIds.map(projectId), ...line.experienceIds.map(experienceId)];

// A name can have several owners (e.g. Substitute Teacher). Expand only
// exact title and organization aliases, never matches in descriptive prose.
const names = new Map<string, string | null>();
for (const { id, title, subtitle } of records.values()) {
  const localId = id.replace(/^resume-(?:project|timeline)-/u, "");
  if (id === localId) continue;
  const labels = [title, subtitle, shortNames[localId]];
  for (const label of [title, subtitle]) {
    if (!label) continue;
    const entries = resumeSearchIndex.normalizedConceptLexemes.get(normalizeSearchText(label));
    if (entries?.length !== 1) continue;
    const concept = resumeSearchIndex.concepts.get(entries[0].conceptId);
    if (concept) labels.push(concept.label, ...(concept.aliases ?? []), ...(concept.abbreviations ?? []));
  }
  for (const label of labels) {
    if (!label) continue;
    const name = key(label);
    if (name) names.set(name, names.has(name) && names.get(name) !== id ? null : id);
  }
}

// Two named works point to their shared question. Two questions point to
// their shared works. An ambiguous name or tie never elects a default line.
function intersection(text: string): { ids: string[]; line?: Thought } | undefined {
  if (!/ (?:and|to|\+|meets) | under pressure$/u.test(text)) return;
  const words = text
    .replace(/ (?:connect|intersect|overlap|meet|relate|connected|related|have in common|share)$/u, "")
    .replace(/ (?:relate|relates|connect|connects) to /gu, " to ")
    .split(" ");
  const start = words.findIndex(word => word === "in"
    || !(isFraming(word) || /^(?:connections?|links?|between|compare)$/u.test(word)));
  if (start < 0) return;
  const subjects = words.slice(start).join(" ");
  // "Information Studies and Digital Citizenship" has its own conjunction.
  // A split is valid only when both subjects resolve independently.
  const splits = Array.from(subjects.matchAll(/ (?:and|to|\+|meets) | (?=under pressure$)/gu), match =>
    [subjects.slice(0, match.index), subjects.slice(match.index + match[0].length)]);
  const namedPairs = splits.flatMap(([a, b]) => {
    const first = names.get(key(a)), second = names.get(key(b));
    return first && second && first !== second ? [[first, second]] : [];
  });
  if (namedPairs.length > 1) return { ids: [] };
  if (namedPairs.length === 1) {
    const [first, second] = namedPairs[0];
    const shared = thoughts.filter(line => members(line).includes(first) && members(line).includes(second));
    return { ids: [first, second], line: shared.length === 1 ? shared[0] : undefined };
  }
  if (splits.length !== 1) return;
  const [left, right] = splits[0].map(findLine);
  if (left && right && left !== right) {
    return { ids: members(left).filter(id => members(right).includes(id)) };
  }
  const line = left ?? right;
  const id = names.get(key(splits[0][left ? 1 : 0]));
  if (line && id) return members(line).includes(id) ? { ids: [id], line } : { ids: [] };
}

const skills = skillStacks.flatMap(stack =>
  [...stack.items, ...stack.sections.flatMap(section => section.items)].map(label => ({
    label, stackId: "resume-skill-" + stack.id, name: key(label),
  }))
);
// Use the exact skill's evidence for its stated abbreviation and common
// short forms. A broader term like "recovery" still opens a line of thought.
const skillNames = new Map(skills.map(skill => [skill.name, skill]));
for (const skill of skills) {
  const abbreviation = skill.label.match(/\(([A-Z/]+)\)/u);
  if (abbreviation) {
    skillNames.set(key(abbreviation[1]), skill);
    skillNames.set(key(skill.label.replace(abbreviation[0], "")), skill);
  }
}
for (const [label, phrases] of [
  ["Standard Operating Procedures and Recovery Runbooks", ["runbook", "runbooks", "recovery runbook", "recovery runbooks", "operational runbook", "operational runbooks"]],
  ["Failure-Mode and Recovery Testing", ["failure mode testing", "recovery testing"]],
  ["Metadata Crosswalks and Interoperability", ["metadata crosswalk", "metadata crosswalks", "interoperability"]],
] as const) {
  const skill = skillNames.get(key(label));
  if (skill) for (const phrase of phrases) skillNames.set(key(phrase), skill);
}

const artifacts = projects.flatMap(project => project.resources.flatMap(resource => {
  if (!("cardLabel" in resource) || ("kind" in resource && resource.kind === "contributor")) return [];
  const label = resource.cardLabel;
  const name = key(label);
  return [{ project, label, name, owner: key(project.name) }];
}));

// "Project Scheduling" describes a skill and "Case Study" ends a title.
// Test complete labels before dropping words used to frame a question.
const literalLabels = new Set([
  ...projects.map(project => project.name),
  ...skills.map(item => item.label),
  ...artifacts.map(item => item.label),
].map(normalizeSearchText));

function readQuestion(normalized: string) {
  const words = normalized.replace(/^(?:i(?:'m| am) looking for|evidence of|proof of) /u, "")
    .replace(/\bknow (?:if|whether) /gu, "")
    .replace(/\.$/u, "")
    .split(" ");
  for (let index = 0; index < words.length; index++) {
    const subject = words.slice(index).join(" ");
    if (literalLabels.has(subject)) return { subject, scope: words.slice(0, index).join(" ") };
    if (!isFraming(words[index])) break;
  }
  const subject = words.filter((word, i) => !isFraming(word)
    || (word === "on" && words[i + 1] === "foot")
    || (word === "in" && /^keeping(?:'s)?$/u.test(words[i + 1]))).join(" ");
  return { subject, scope: normalized };
}

export function searchResume(query: string): ResumeResults {
  const normalized = normalizeSearchText(query);
  if (!normalized || normalized.length > resumeSearchIndex.policy.maximumQueryGraphemes) {
    return { hits: searchOntology(resumeSearchIndex, query) };
  }
  const [head, verb] = normalized.split(" ", 2);
  const question = prompt.test(normalized) || (/^(?:projects?|roles?)$/u.test(head) && relations.has(verb));
  const { subject, scope } = question ? readQuestion(normalized) : { subject: normalized, scope: "" };
  const name = key(subject);
  const named = names.get(name);
  const pair = intersection(normalized);
  const line = pair ? pair.line : findLine(subject);
  const skill = skillNames.get(name);
  const artifact = artifacts.find(item => (
    (item.name.includes(" ") && item.name === name)
    || item.owner + " " + item.name === name || item.name + " " + item.owner === name
  ));
  const architecture = proofFor("Architecture and Design Documentation")?.find(({ project }) =>
    name === "architecture " + key(project.name) || name === key(project.name) + " architecture"
  );
  const lineQuery = line && (question || name === key(line.title));
  const found = new Map<string, ResumeResult>();
  const add = (id: string, highlightLabel?: string, proof?: Proof) => {
    const record = records.get(id);
    if (record && !found.has(id)) found.set(id, { record, highlightLabel, proof });
  };

  // Actual named artifacts and skill proofs take precedence over inferred
  // connections. Every result reuses an existing, source-backed record.
  if (artifact) add(projectId(artifact.project.id), artifact.label);
  if (architecture) add(projectId(architecture.project.id), architecture.artifact);
  if (skill) {
    for (const proof of proofFor(skill.label) ?? []) add(projectId(proof.project.id), proof.artifact, proof);
    const role = roleProofFor(skill.label);
    if (role) add(experienceId(role.id));
    add(skill.stackId);
  }
  if (pair) pair.ids.forEach(id => add(id));
  else if (!artifact && !architecture && !lineQuery && !skill) {
    // Put the named project first. Bare searches also retain the ontology's
    // cross-references, while "show me X" asks for X itself.
    const exactProject = named?.startsWith("resume-project-");
    if (named && exactProject) add(named);
    if (!question || !exactProject) {
      for (const hit of searchOntology(resumeSearchIndex, subject || query)) add(hit.record.id);
    }
    // Prefer literal spellings such as King's College before treating a
    // possessive as a query inflection, as in "Russia's invasion of Ukraine".
    if (!found.size && /'s\b/u.test(subject)) {
      for (const hit of searchOntology(resumeSearchIndex, subject.replace(/'s\b/gu, ""))) add(hit.record.id);
    }
  }
  if (!found.size && name) {
    for (const [id, label] of Object.entries(shortNames)) {
      if (key(label) === name) {
        add(projectId(id));
        add(experienceId(id));
      }
    }
  }
  if (!found.size && line) members(line).forEach(id => add(id));
  let hits = [...found.values()];
  if (/\bprojects?\b/u.test(scope) && !/\broles?\b/u.test(scope)) {
    hits = hits.filter(hit => hit.record.class === "Projects");
  } else if (/\broles?\b/u.test(scope) && !/\bprojects?\b/u.test(scope)) {
    hits = hits.filter(hit => hit.record.id.startsWith("resume-timeline-"));
  }
  return { hits, line: hits.length ? line : undefined };
}
