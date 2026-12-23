import { papers, skillStacks, timeline, tools } from "../data.ts";
import { homeQuestions, toolsSocial } from "../content/siteContent.js";
import { essays, documents } from "../content/writing.js";
import { projects } from "../resume/projects.js";
import { resumeDetails } from "../resume/resumeDetails.js";
import { thoughts } from "../resume/thoughts.ts";
import { universityChronology } from "../resume/universityChronology.ts";

// A project can belong to several lines. Filter memberships before collapsing
// duplicates, so a narrower listing still includes every relevant project.
export function projectTree(tag: string) {
  const keyword = normalizeLiteral(tag);
  const direct = thoughts.find(line => [line.id, normalizeLiteral(line.title)].includes(keyword));
  const seen = new Set<string>();
  return (direct ? [direct] : thoughts).map((line) => ({
    ...line,
    entries: line.projectIds.flatMap((id) => {
      const project = projects.find((entry) => entry.id === id);
      if (!project || seen.has(id)) return [];
      const tags = [line.id, line.title, ...line.terms, project.id, ...project.technologies, ...project.emphasis];
      if (["SoftwareSourceCode", "SoftwareApplication", "VideoGame"].includes(project.type)) tags.push("systems");
      if (keyword && !tags.some((item) => normalizeLiteral(item) === keyword)) return [];
      seen.add(id);
      return [project];
    }),
  })).filter((line) => line.entries.length);
}

type RecordEntry = {
  section: "timeline" | "education" | "skills" | "projects" | "shelf" | "tools" | "provisions" | "writing" | "about" | "workbench";
  id: string;
  title: string;
  href: string;
  date?: string;
  start?: string;
  fields: readonly string[];
};

const career: RecordEntry[] = timeline.map((entry) => {
  const detail = entry.id === "united-states-navy-officer-candidate" ? resumeDetails.officer
    : entry.id === "ohiolink-luminary" ? resumeDetails.ohiolink
    : entry.id === "miami-university-undergraduate-teaching-assistant" ? resumeDetails.teaching
    : null;
  return {
    id: entry.id,
    section: entry.engagementKind === "education" ? "education" : "timeline",
    title: entry.role.includes(entry.organization) ? entry.role : [entry.role, entry.organization].join(" · "),
    href: detail?.canonicalPath ?? "/resume/#" + entry.id,
    date: entry.period,
    start: entry.start,
    fields: [...new Set([
      ...entry.details,
      ...(detail?.details ?? []),
      ...(detail && "courses" in detail ? detail.courses : []),
      ...(detail === resumeDetails.officer ? ["USN Officer Candidate School (OCS)"] : []),
    ])],
  };
});

const university: RecordEntry[] = universityChronology
  .filter(({ id }) => !timeline.some((entry) => entry.id === id))
  .map((entry) => ({
    id: entry.id,
    section: "education",
    title: entry.label,
    href: entry.detail ? resumeDetails[entry.detail].canonicalPath : "/resume/#resume-university-title",
    date: [entry.startLabel, entry.endLabel].filter(Boolean).join(" – "),
    start: entry.start,
    fields: entry.detail ? resumeDetails[entry.detail].details : [],
  }));

export const skills: RecordEntry[] = skillStacks.map((stack) => ({
  id: stack.id,
  section: "skills",
  title: stack.title,
  href: "/resume/#skill-stack-" + stack.id,
  fields: [...stack.items, ...stack.sections.flatMap((section) => section.items)],
}));

const provisions = tools.find(tool => tool.kind === "provisions");

const records: RecordEntry[] = [
  ...[...career, ...university].sort((a, b) => (b.start ?? "").localeCompare(a.start ?? "")),
  ...skills,
  ...thoughts.map(line => ({
    section: "workbench" as const, title: line.title, id: line.id, href: "/?line=" + line.id + "#workbench",
    fields: [line.question, ...line.terms],
  })),
  ...projectTree("").flatMap(line => line.entries).map(project => ({
    section: "projects" as const, id: project.id, title: project.name, href: project.canonicalPath,
    date: project.publication.label,
    fields: [...project.summary, ...project.capabilities, ...project.technologies,
      ...project.emphasis, ...project.resources.map(({ label }) => label)],
  })),
  ...papers.map((paper, index) => ({
    section: "shelf" as const, id: String(index + 1).padStart(2, "0"), title: paper.title,
    href: "/shelf/#shelf-" + (index + 1), date: paper.date,
    fields: ["Language   " + paper.languages.join(", "), "Publisher  " + paper.publishers.join(", "),
      "Date       " + paper.date, "Author     " + paper.authors.join(", "), "Collection " + paper.collections.join(", ")],
  })),
  ...tools.filter(tool => tool.kind === "application").map(tool => ({
    section: "tools" as const, id: tool.name.toLowerCase(), title: tool.name, href: tool.url ?? "/tools/",
    fields: [tool.category, tool.summary, ...tool.traits].filter((item): item is string => !!item),
  })),
  { section: "tools", id: "social", title: "Social", href: "/tools/#social-title",
    fields: toolsSocial.map(profile => profile.name + " · " + profile.url) },
  ...(provisions?.branches ?? []).map(branch => ({
    section: "provisions" as const, id: branch.label, title: branch.label, href: "/tools/#tool-provisions",
    fields: (branch.children ?? []).map(item => [item.label, ...(item.notes ?? [])].join(" · ")),
  })),
  ...essays.map(entry => ({
    section: "writing" as const, ...entry, fields: ["Essay · Medium"],
  })),
  ...documents.map(({ id, title, kind, href }) => ({
    section: "writing" as const, id, title, href, fields: [kind],
  })),
  ...homeQuestions.map(({ question, answer }, index) => ({
    section: "about" as const, id: String(index + 1).padStart(2, "0"), title: question, href: "/#about",
    fields: typeof answer === "string" ? [answer] : answer,
  })),
];

export function normalizeLiteral(text: string) {
  return text.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

// grep "..." resume also traverses the Shelf. Bare grep at the root searches the entire index.
export function searchRecords(needle: string, scope = "resume") {
  const term = normalizeLiteral(needle);
  return records.flatMap((record) => {
    const include = scope === "all" || record.section === scope
      || (scope === "resume" && ["timeline", "education", "skills", "projects", "shelf"].includes(record.section))
      || (scope === "timeline" && record.section === "education")
      || (scope === "tools" && record.section === "provisions");
    if (!include) return [];
    const match = [record.title, record.date, ...record.fields].find(field => field && normalizeLiteral(field).includes(term));
    return match ? [{ ...record, match }] : [];
  });
}
