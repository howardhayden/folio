import { SITE_ORIGIN } from "../content/siteContent.js";
import { readings, sequence } from "../resume/experienceMap.ts";
import { proofFor, proofURL, roleProofFor, siteProofFor, skills } from "../resume/skillEvidence.ts";
import { thoughts } from "../resume/thoughts.ts";

// Preserve the chronological Timeline and its question-specific readings.
// The same project can answer several questions without changing its record.
export const linesOfThought = thoughts.map(line => ({
  id: line.id,
  title: line.title,
  question: line.question,
  url: new URL(`/resume/?line=${line.id}#timeline`, SITE_ORIGIN).href,
  stops: sequence(line).map(({ id, date, label }) => ({
    id, date, label,
    ...(readings[line.id][id] ? { reading: readings[line.id][id] } : {}),
  })),
}));

// The résumé JSON, public text and offline explorer all use the same targets.
// Keep technology matches separate from authored examples and named artifacts.
function evidenceFor(label) {
  const role = roleProofFor(label);
  const site = siteProofFor(label);
  const examples = proofFor(label) ?? [];
  return [
    ...(role ? [{
      roleId: role.id,
      title: [role.subtitle, role.title].filter(Boolean).join(" "),
      url: new URL(role.canonicalPath, SITE_ORIGIN).href,
      basis: "role",
    }] : []),
    ...(site ? [{ title: site.title, url: site.url, basis: "source" }] : []),
    ...examples.map(example => ({
      projectId: example.project.id,
      title: example.project.name,
      url: proofURL(example),
      basis: example.artifact ? "artifact" : example.source ? "source" : example.note ? "project" : "technology",
      ...(example.source ? { sourceTitle: example.source.title } : {}),
      ...(example.artifact ? { artifact: example.artifact } : {}),
      ...(example.note ? { note: example.note } : {}),
    })),
  ];
}

export const skillEvidence = Object.fromEntries(skills.flatMap(label => {
  const examples = evidenceFor(label);
  return examples.length ? [[label, examples]] : [];
}));
