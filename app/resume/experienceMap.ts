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

// A crossing keeps its record but changes the question. Forest and
// question-filtered Lists use the same short introduction to that record.
export const readings: Record<string, Record<string, string>> = {
  verification: {
    "ux-optimization-case-study": "Readers can praise a library site and still get lost. I checked interviews against observed behavior and A/B tests.",
    chorus: "Ten retellings can sound like ten witnesses. Night review in CHORUS lets you trace a rumor back to the original evidence.",
    "in-keeping": "Which edit broke the link? Follow one catalog record through its revisions and compare the old and new values.",
    lattice: "A friendlier reminder can still be wrong. Lattice checks “return the key” and “by Friday” separately before scoring tone.",
  },
  judgment: {
    "chromebook-management": "An overdue Chromebook may already be back. The app checks the return record before it locks the device.",
    medium: "What can a team still do when a crisis hits? These essays trace its options back to everyday maintenance and preparation.",
    chorus: "Who gets heard if you ask in private? In CHORUS, one public reply can change the pressure in five other rooms.",
    "fog-of-sea": "Which ships went unseen? FOG OF SEA reconstructs what your orders revealed, turn by turn.",
  },
  continuity: {
    "comparative-database-design-and-data-analytics": "Which change explains a slower query? I logged MySQL warehouse revisions in Git so the next analyst could retrace them.",
    "chromebook-management": "A returned laptop can still hold a student’s files. The workflow unlocks late returns and verifies each wipe before the next loan.",
    "lms-reimplementation-proposal": "Who keeps the learning platform running after launch? My proposal connected ongoing support needs to the campus budget.",
    "in-keeping": "Two librarians corrected the same field during a shift change. The next desk can compare both edits before choosing what to keep.",
  },
  civic: {
    "information-studies-and-digital-citizenship": "Who gets excluded by a design choice? Librarians and I built that question into a business and design course.",
    "ux-optimization-case-study": "Library jargon can hide a service from readers. Card sorting revealed how they grouped links, and usability tests checked navigation.",
    "finding-freedom-summer-traveling-exhibit": "What if you can’t visit the archive? The traveling exhibit drew on Sierra catalog records and Ruby on Rails web services.",
    "lms-reimplementation-proposal": "A campus can afford a platform that students can’t use. My proposal weighed stakeholder needs alongside costs and legal requirements.",
  },
  attention: {
    "information-studies-and-digital-citizenship": "How do students judge a new technology? The course pairs design choices with questions about who profits and who participates.",
    medium: "Which habits survive the end of training? I compared routines at Officer Candidate School with the ones I kept afterward.",
    evenward: "It’s hard to refocus on command. The studio pairs movement cues with repeatable patterns you can play through privately.",
    "fog-of-sea": "Was it a bad order or bad luck? A deterministic six-turn simulation lets players replay decisions and compare outcomes.",
  },
};

export function sequence(line: Thought) {
  return [...line.projectIds, ...line.experienceIds].map(id => nodes.get(id)!)
    .sort((a,b) => a.date.localeCompare(b.date));
}
