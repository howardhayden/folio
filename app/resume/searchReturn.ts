// Only a token goes into session history. The query and expanded disclosures
// are private to this mounted résumé and disappear on a reload.
export type SearchReturn = {
  query: string;
  href: string;
  top: number;
  expanded: string[];
};

export function captureResult(query: string, link: HTMLAnchorElement): SearchReturn {
  const controls = document.querySelectorAll<HTMLElement>("#resume-search-results details[open] > summary[aria-controls]");
  return {
    query,
    href: link.href,
    top: link.getBoundingClientRect().top,
    expanded: Array.from(controls, control => control.getAttribute("aria-controls")!),
  };
}

export function returnToResult(saved: SearchReturn, fallback: HTMLInputElement) {
  const results = document.getElementById("resume-search-results");
  if (!results || results.inert) return;
  for (const id of saved.expanded) {
    const details = document.getElementById(id)?.closest("details");
    if (details && results.contains(details)) details.open = true;
  }
  const link = Array.from(results.querySelectorAll("a")).find(item => item.href === saved.href);
  if (!link?.getClientRects().length) {
    fallback.focus();
    return;
  }
  link.focus({ preventScroll: true });
  const rect = link.getBoundingClientRect();
  // Retain the position of the link even if surrounding records reflowed.
  const top = Math.max(0, Math.min(saved.top, innerHeight - rect.height));
  window.scrollBy({ top: rect.top - top, behavior: "instant" });
}
