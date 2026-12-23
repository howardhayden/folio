import type { MouseEvent } from "react";

export const selectionEvent = "hah-project-selection";
export const projectsTitle = "projects-title";

export function navigateTimeline(params: { lists?: boolean; line?: string; skill?: string; stop?: string },
  anchor = "timeline", replace = false) {
  const url = new URL(location.href);
  for (const key of ["timeline", "skill", "line", "stop"]) url.searchParams.delete(key);
  if (params.lists) url.searchParams.set("timeline", "lists");
  else if (url.hash === "#resume" && params.line) url.searchParams.set("timeline", "forest");
  if (params.line) url.searchParams.set("line", params.line);
  if (params.skill) url.searchParams.set("skill", params.skill);
  if (params.stop) url.searchParams.set("stop", params.stop);
  // The home shell keeps #resume while the canonical page can use fragments.
  if (url.hash !== "#resume") url.hash = anchor;
  if (url.pathname === "/projects/") url.pathname = "/resume/";
  if (url.href !== location.href) {
    if (replace) history.replaceState(history.state, "", url);
    else history.pushState(history.state, "", url);
    window.dispatchEvent(new Event(selectionEvent));
  }
}

export function selectProjects(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return false;
  }
  event.preventDefault();
  navigateTimeline({ lists: true, skill: new URL(event.currentTarget.href).searchParams.get("skill") || "" }, projectsTitle);
  return true;
}
