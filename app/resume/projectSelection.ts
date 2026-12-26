import type { MouseEvent } from "react";

export const selectionEvent = "hah-project-selection";
export const projectsTitle = "projects-title";

export function navigateTimeline(params: { lists?: boolean; line?: string; skill?: string; stop?: string },
  anchor = "timeline", replace = false) {
  const url = new URL(location.href);
  for (const key of ["timeline", "skill", "line", "stop"]) url.searchParams.delete(key);
  if (params.lists) url.searchParams.set("timeline", "lists");
  else if (params.skill || (url.hash === "#resume" && params.line)) url.searchParams.set("timeline", "forest");
  if (params.line) url.searchParams.set("line", params.line);
  if (params.skill) url.searchParams.set("skill", params.skill);
  if (params.stop) url.searchParams.set("stop", params.stop);
  // The home shell keeps #resume while the canonical page can use fragments.
  if (url.hash !== "#resume") url.hash = anchor;
  if (url.pathname === "/projects/") url.pathname = "/resume/";
  if (url.href !== location.href) {
    // Let the router supply fresh traversal metadata. Copying the current
    // entry can turn Back into a document load on a static host.
    if (replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    window.dispatchEvent(new Event(selectionEvent));
  }
}

export function selectProjects(event: MouseEvent<HTMLAnchorElement>, stackId: string | null) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return false;
  }
  const skill = new URL(event.currentTarget.href).searchParams.get("skill");
  if (!skill) return false;
  event.preventDefault();
  if (stackId) history.replaceState({ resumeStack: stackId }, "");
  navigateTimeline({ lists: true, skill }, "proof-" + skill);
  return true;
}
