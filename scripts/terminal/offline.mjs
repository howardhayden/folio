import { normalizeLiteral, projectTree, searchRecords, skills } from "../../app/components/resumeTerminalIndex.ts";
import { renderCatFrame } from "../../app/components/catRenderer.js";
import { REST_POSE } from "../../app/components/catMotion.js";
import { homeIntroduction, person, shelfNotice, SITE_ORIGIN } from "../../app/content/siteContent.js";
import { sequence } from "../../app/resume/experienceMap.ts";
import { projects } from "../../app/resume/projects.js";
import { proofFor } from "../../app/resume/skillEvidence.ts";
import { shortNames, thoughts } from "../../app/resume/thoughts.ts";
import { createExplorer } from "./explore.mjs";

// Retain only public fields used by the downloadable, dependency-free explorer.
const data = {
  records: searchRecords("", "all").map(row => {
    const record = { ...row };
    delete record.match;
    return record;
  }),
  shortNames,
  thoughts: thoughts.map(line => ({ ...line, stops: sequence(line) })),
  cat: renderCatFrame({ ...REST_POSE, tailPhase: 0 }).body.split("\n").filter(line => line.trim()),
  origin: SITE_ORIGIN,
  intro: homeIntroduction,
  contact: person.profiles[0],
  shelfNotice,
  projects: projects.map(({ id, name, type, technologies, emphasis, summary, publication, canonicalPath, resources }) => ({
    id, name, type, technologies, emphasis, summary, publication, canonicalPath,
    links: resources.map(item => [item.cardLabel || item.label, item.url]),
  })),
  evidence: skills.flatMap(stack => stack.fields.flatMap(label => {
    const proof = proofFor(label);
    return proof ? [[label, proof.map(({ project, artifact }) => [project.id, artifact])]] : [];
  })),
};

export function offlineScript() {
  // Remove the enclosing factory's indentation when emitting the top-level function.
  const explore = createExplorer(data, process, console).toString().replace(/^  /gm, "");
  return [
    "#!/usr/bin/env node",
    "// Hayden Howard · hah.dev · Offline portfolio. Type help to begin.",
    'import { createInterface } from "node:readline";',
    'import { posix as path } from "node:path";',
    "const {" + Object.keys(data).join(", ") + "} = " + JSON.stringify(data) + ";",
    normalizeLiteral, projectTree, searchRecords, explore, "explore();",
  ].join("\n\n") + "\n";
}

// Render in process, without starting a separate Node instance per text page.
export function renderCommand(command) {
  const lines = [];
  const explore = createExplorer(data, {
    argv: ["node", "resume.mjs", command],
    stdin: {}, stdout: { columns: 80 }, env: {},
  }, { log: line => lines.push(line) });
  explore();
  return lines.join("\n").trimEnd();
}
