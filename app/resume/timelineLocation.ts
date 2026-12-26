import { contains, records } from "./experienceMap.ts";
import { skillFromId } from "./skillEvidence.ts";
import { thoughts } from "./thoughts.ts";

export const degree = "miami-university-degree";
export const isUniversity = (id: string) => id === degree || id === "resume-university-title" || id.startsWith("university-chronology-title-");

// useSyncExternalStore needs a stable primitive. Only known, URL-safe IDs
// belong here. Labels such as CI/CD may themselves contain the separator.
export function timelineLocation({ hash, searchParams, pathname }: URL) {
  const anchor = hash.slice(1);
  const held = thoughts.find(line => line.id === searchParams.get("line"));
  const skill = searchParams.get("skill") || "";
  const proof = skillFromId(skill) ? skill : "";
  const record = records.find(entry => entry.id === anchor)?.id;
  const direct = isUniversity(anchor) || anchor.startsWith("project-") || anchor.startsWith("text-to-lattice");
  const mode = searchParams.get("timeline");
  const lists = direct || anchor === "projects-title" || anchor === "experience-title" || anchor === "lists"
    || (proof && mode !== "forest") || pathname === "/projects/" || mode === "lists" || searchParams.get("line") === "date";
  const requested = record || searchParams.get("stop") || "";
  if (lists) {
    if (direct) return "list///";
    if (proof) return "list///" + proof;
    // A direct record link must never be hidden by an unrelated filter.
    const filter = record && held && !contains(held, record) ? undefined : held;
    return ["list", filter?.id, filter && contains(filter, requested) ? requested : "", ""].join("/");
  }
  // A question on Workbench stays there until Follow this line is used.
  const enter = hash !== "#resume" || searchParams.has("stop") || mode === "forest";
  const line = held ?? thoughts.find(item => contains(item, requested));
  const stop = line && contains(line, requested) ? requested : "";
  return ["map", enter ? line?.id : "", stop, line ? "" : proof].join("/");
}
