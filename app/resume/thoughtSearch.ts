import { skillStacks } from "../data.ts";
import { normalizeSearchText, searchOntology, type SearchRecord } from "../search/ontologySearch.ts";
import { projects } from "./projects.js";
import { resumeSearchIndex } from "./resumeSearchOntology.ts";
import { proofFor } from "./skillEvidence.ts";
import { shortNames, thoughts, type Thought } from "./thoughts.ts";

export type ResumeResult = { record: SearchRecord; highlightLabel?: string };
export type ResumeResults = { hits: readonly ResumeResult[]; line?: Thought };

const records = new Map(resumeSearchIndex.records.map(({ record }) => [record.id, record]));
const projectId = (id: string) => "resume-project-" + id;
const experienceId = (id: string) => id === "miami-university-degree" ? "resume-education-miami-university" : "resume-timeline-" + id;

// Strip conversational framing only for questions. A bare subject, role or
// technical term retains the ontology's original phrasing and punctuation.
const prompt = /^(?:how|what|when|where|who|which|why|can|could|do|does|did|has|have|is|are|show|find|give|tell|list|examples?|proof|evidence of|projects? (?:about|using|with|on)|i(?:'m| am) looking for)\b/u;
const framing = new Set((
  "a an about any are as at be by can could did do does examples example experience find for from give had has have " +
  "hayden he his how i in involves involving is it list me of on please project projects related role roles " +
  "show shows some tell that the there to use used using what when where which who why will with you your " +
  "demonstrate demonstrates demonstrating demonstrated studied study work worked see if through people"
).split(" "));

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
    .filter(word => word && !framing.has(word))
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
const names = [...records.values()].flatMap(({ id, title }) => {
  const localId = id.replace(/^resume-(?:project|timeline)-/u, "");
  if (id === localId) return [];
  return [{ id, title: key(title), short: key(shortNames[localId] ?? "") }];
});

// Two named works point to their shared question. Two questions point to
// their shared works. An ambiguous name or tie never elects a default line.
function intersection(text: string): { ids: string[]; line?: Thought } | undefined {
  const pair = text
    .replace(/^(?:(?:what|which|where|how|are|do|show|me|the|projects?|roles?|connections?|links?|connects?|between|from|compare) )+/u, "")
    .replace(/ (?:connect|intersect|overlap|meet|relate|connected|related|have in common)$/u, "")
    .split(/ (?:and|to|\+|meets) | (?=under pressure$)/u);
  if (pair.length !== 2) return;
  const ids = pair.map(part => {
    const name = key(part);
    const matches = names.filter(item => name && (item.title === name || item.short === name));
    return matches.length === 1 ? matches[0].id : undefined;
  });
  const [first, second] = ids;
  if (first && second && first !== second) {
    const shared = thoughts.filter(line => members(line).includes(first) && members(line).includes(second));
    return { ids: [first, second], line: shared.length === 1 ? shared[0] : undefined };
  }
  const [left, right] = pair.map(findLine);
  if (left && right && left !== right) {
    return { ids: members(left).filter(id => members(right).includes(id)) };
  }
}

const skills = skillStacks.flatMap(stack =>
  [...stack.items, ...stack.sections.flatMap(section => section.items)].map(label => ({
    label, stackId: "resume-skill-" + stack.id, name: key(label),
  }))
);
const artifacts = projects.flatMap(project => project.resources.flatMap(resource => {
  if (!("cardLabel" in resource) || ("kind" in resource && resource.kind === "contributor")) return [];
  const label = resource.cardLabel;
  const name = key(label);
  return [{ project, label, name, owner: key(project.name) }];
}));

export function searchResume(query: string): ResumeResults {
  const normalized = normalizeSearchText(query);
  if (!normalized || normalized.length > resumeSearchIndex.policy.maximumQueryGraphemes) {
    return { hits: searchOntology(resumeSearchIndex, query) };
  }
  const question = prompt.test(normalized);
  const subject = question
    ? normalized.replace(/^(?:i(?:'m| am) looking for|evidence of|proof of) /u, "")
      .replace(/\bknow (?:if|whether) /gu, "")
      .replace(/\.$/u, "")
      .split(" ").filter(word => !framing.has(word)).join(" ")
    : normalized;
  const name = key(subject);
  const pair = intersection(normalized);
  const line = pair ? pair.line : findLine(subject);
  const skill = skills.find(item => item.name === name);
  const artifact = artifacts.find(item => (
    (item.name.includes(" ") && item.name === name)
    || item.owner + " " + item.name === name || item.name + " " + item.owner === name
  ));
  const architecture = proofFor("Architecture and Design Documentation")?.find(({ project }) =>
    name === "architecture " + key(project.name) || name === key(project.name) + " architecture"
  );
  const lineQuery = line && (question || name === key(line.title));
  const found = new Map<string, ResumeResult>();
  const add = (id: string, highlightLabel?: string) => {
    const record = records.get(id);
    if (record && !found.has(id)) found.set(id, { record, highlightLabel });
  };

  // Actual named artifacts and skill proofs take precedence over inferred
  // connections. Every result reuses an existing, source-backed record.
  if (artifact) add(projectId(artifact.project.id), artifact.label);
  if (architecture) add(projectId(architecture.project.id), architecture.artifact);
  if (skill) {
    for (const proof of proofFor(skill.label) ?? []) add(projectId(proof.project.id), proof.artifact);
    add(skill.stackId);
  }
  if (pair) pair.ids.forEach(id => add(id));
  else if (!artifact && !architecture && !lineQuery && !(question && skill)) {
    for (const hit of searchOntology(resumeSearchIndex, subject || query)) add(hit.record.id);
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
  if (question && /\bprojects?\b/u.test(normalized) && !/\broles?\b/u.test(normalized)) {
    hits = hits.filter(hit => hit.record.class === "Projects");
  } else if (question && /\broles?\b/u.test(normalized) && !/\bprojects?\b/u.test(normalized)) {
    hits = hits.filter(hit => hit.record.id.startsWith("resume-timeline-"));
  }
  return { hits, line };
}
