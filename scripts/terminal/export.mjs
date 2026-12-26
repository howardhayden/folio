// node --experimental-strip-types scripts/terminal/export.mjs <destination>
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { searchRecords } from "../../app/components/resumeTerminalIndex.ts";
import { person, shelfNotice, SITE_ORIGIN } from "../../app/content/siteContent.js";
import { linesOfThought as thoughts, skillEvidence } from "../../app/semantic/curation.js";
import { offlineScript, renderCommand } from "./offline.mjs";

if (!process.argv[2]) throw new Error("Supply an output directory for the terminal assets.");
const destination = resolve(process.argv[2]);
const records = section => searchRecords("", section);
const projects = records("projects");
const career = records("timeline");
const route = name => "/terminal/" + name + ".txt";
const linePath = line => "workbench/" + line.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const tree = rows => rows.map((row, i) => (i === rows.length - 1 ? "└─ " : "├─ ") + row).join("\n");

function page(name, heading, ...blocks) {
  const file = join(destination, name + ".txt");
  mkdirSync(dirname(file), { recursive: true });
  if (name !== "index") blocks.push("↑ " + route("index"));
  writeFileSync(file, ["hah.dev / " + heading, ...blocks].join("\n\n") + "\n");
}

const sections = [
  ["resume", "Resume and education"], ["workbench", "Lines of thought"],
  ["projects", "Projects and documentation"], ["skills", "Skills and evidence"],
  ["writing", "Writing"], ["tools", "Tools"], ["provisions", "Provisions"],
  ["shelf", "Shelf"], ["about", "About and Q&A"],
];
page("index", person.name,
  "Use curl with the same host and any path below.\ncurl -fsSL " + SITE_ORIGIN + route("workbench"),
  tree(sections.map(([name, label]) => route(name).padEnd(26) + label)),
  "Start with a question\n" + tree(thoughts.map(line => route(linePath(line)) + "\n   " + line.question)),
  "Optional offline explorer\n/terminal/resume.mjs\nSave and review the script, then run node resume.mjs for an interactive session.\nTry follow evidence, open 2 or cat skills/state-modeling. Use grep for literal text.");

page("workbench", "Lines of thought", ...thoughts.map(line =>
  [line.title, line.question, route(linePath(line))].join("\n")));
for (const line of thoughts) {
  page(linePath(line), line.title, line.question,
    tree(line.stops.map(({ id, date, reading }) => {
      const project = projects.find(row => row.id === id);
      const item = project ?? career.find(row => row.id === id);
      return [date + " · " + item.title, reading, project && route("projects/" + id)].filter(Boolean).join("\n   ");
    })),
    route("resume") + "    " + route("workbench"));
}

page("projects", "Projects", tree(projects.map(row =>
  row.title + " · " + row.date + "\n   " + route("projects/" + row.id))));
for (const row of projects) {
  page("projects/" + row.id, "Projects", renderCommand("inspect " + row.id), route("resume"));
}

page("resume", "Resume", renderCommand("whoami"), route("projects") + "    " + route("skills"),
  ...career.map(row => [row.title, row.date, tree(row.fields)].filter(Boolean).join("\n")));
page("skills", "Skills and evidence", "See " + route("projects") + " for the project files.",
  ...records("skills").map(row => row.title + "\n" + tree(row.fields.map(skill => {
    const examples = (skillEvidence[skill] ?? []).map(({ title, artifact, sourceTitle, url, basis }) =>
      [title, artifact ?? sourceTitle, basis === "technology" && "Listed technology"].filter(Boolean).join(" / ") + "\n      " + url);
    return [skill, ...examples].join("\n   ");
  }))));
page("shelf", "Shelf", shelfNotice, ...records("shelf").map(row => row.id + "  " + row.title + "\n" + tree(row.fields)));
page("tools", "Tools", route("provisions"), ...records("tools").filter(row => row.section === "tools")
  .map(row => [row.title, tree(row.fields), row.id === "social" ? "" : row.href].filter(Boolean).join("\n")));
page("provisions", "Provisions", renderCommand("cat provisions"), route("tools"));
page("writing", "Writing", renderCommand("cat writing"));
page("about", "About", renderCommand("cat about"));

writeFileSync(join(destination, "resume.mjs"), offlineScript(), { mode: 0o755 });
