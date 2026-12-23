import { UNDERGRADUATE_INTERVAL } from "./universityChronology.ts";
import { timeline } from "../data.ts";
import { projects } from "./projects.js";
import { shortNames, thoughts, type Thought } from "./thoughts.ts";

export const records = [...timeline].sort((a, b) => b.start.localeCompare(a.start));

export const nodes = new Map([
  { id: "miami-university-degree", date: UNDERGRADUATE_INTERVAL.start, label: "University" },
  ...records.map(({ id, start, role }) => ({ id, date: start, label: shortNames[id] || role })),
  ...projects.map(({ id, publication, name }) => ({ id, date: publication.value, label: shortNames[id] || name })),
].map(item => [item.id, item]));

export function contains(line: Thought, id: string) {
  return line.projectIds.includes(id) || line.experienceIds.includes(id);
}

// Each crossing is supported by an actual shared record. A terminal branch
// without a further link contains work specific to the question in focus.
export function crossings(line: Thought) {
  const related = sequence(line);
  const groups = thoughts.filter(other => other !== line).map(other => ({
    line: other as Thought | null, items: related.filter(item => contains(other, item.id)),
  })).filter(group => group.items.length);
  const tips = related.filter(item => !groups.some(group => group.items.includes(item)));
  if (tips.length) groups.push({ line: null, items: tips });
  return groups;
}

// The same work can answer a different question at a crossing. These short
// readings are displayed in place of the project's general summary.
export const readings: Record<string, Record<string, string>> = {
  verification: {
    "ux-optimization-case-study": "Watching people use a library website gave me a way to check what I heard in interviews.",
    chorus: "A claim can travel further simply because a network amplifies it. The simulation lets you trace who passed it on.",
    "in-keeping": "A record has a history. Each revision keeps a link to the evidence that came before it.",
    lattice: "A friendlier reminder can still be wrong. Change a deadline or turn an obligation into a suggestion and the meaning check should catch it.",
  },
  judgment: {
    "chromebook-management": "An overdue device could already be back. The decision to lock it depended on both the deadline and its return status.",
    medium: "The essays look at how ordinary routines shape the choices people have in a crisis.",
    chorus: "One actor’s decision changes the information available to the next.",
    "fog-of-sea": "Players issue orders with only part of the tactical picture. The debrief lets them examine the consequences.",
  },
  continuity: {
    "comparative-database-design-and-data-analytics": "A version history made changes to the data warehouse traceable across tests and revisions.",
    "chromebook-management": "A late return needed an extra step. Unlock the device, wipe it, then verify the wipe before it changes hands.",
    "lms-reimplementation-proposal": "The revised proposal spelled out what the institution would need to support the system over time.",
    "in-keeping": "If a library loses access to a collection, the next custodian can follow its dependencies and recovery options.",
  },
  civic: {
    "information-studies-and-digital-citizenship": "Working with instructional librarians brought questions of responsible participation into course design.",
    "ux-optimization-case-study": "Card sorting and usability tests showed how people tried to find their way through a library website.",
    "finding-freedom-summer-traveling-exhibit": "A traveling exhibit depended on the library teams who connected the catalog to web services.",
    "lms-reimplementation-proposal": "Whose needs would a new system meet? The case for adoption brought stakeholders, cost and legal constraints into the same decision.",
  },
  attention: {
    "information-studies-and-digital-citizenship": "Designing a course with librarians meant deciding how students would engage with emerging technologies.",
    medium: "Writing about the return from Officer Candidate School gave me a way to examine which routines carried over.",
    evenward: "The studio gives people a place to practice shifting attention through movement and play.",
    "fog-of-sea": "An uncertain outcome creates a reason to try again. A repeatable simulation makes it possible to compare decisions.",
  },
};

export function sequence(line: Thought) {
  return [...line.projectIds, ...line.experienceIds].map(id => nodes.get(id)!)
    .sort((a,b) => a.date.localeCompare(b.date));
}
