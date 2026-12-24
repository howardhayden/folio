"use client";

import { terminalMenuEvents } from "../components/TerminalBranchTree";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SiteHeader, type SiteRouteKey } from "../components/SiteChrome";
import type { Paper } from "../data";
import { arrangeShelfPapers, randomShelfSeed } from "./shelfLogic.js";
import { shelfNotice } from "../content/siteContent.js";

const MONTH_CODES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const formatDate = (value: string) => {
  const sourceDate = value.trim();
  const fullDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sourceDate);
  if (fullDate) {
    const [, year, monthText, dayText] = fullDate;
    const month = Number(monthText);
    const day = Number(dayText);
    const candidate = new Date(Date.UTC(Number(year), month - 1, day));
    const isValid = candidate.getUTCFullYear() === Number(year)
      && candidate.getUTCMonth() === month - 1
      && candidate.getUTCDate() === day;

    return isValid ? `${dayText} ${MONTH_CODES[month - 1]} ${year}` : sourceDate;
  }

  const monthDate = /^(\d{4})-(\d{2})$/.exec(sourceDate);
  if (monthDate) {
    const [, year, monthText] = monthDate;
    const month = Number(monthText);
    return month >= 1 && month <= 12 ? `${MONTH_CODES[month - 1]} ${year}` : sourceDate;
  }

  // Years, eras, ranges, approximate dates, and publication-local times are
  // archival display values. Preserve their stated precision and wording.
  return sourceDate;
};

// A direct visit must initially match the server's ordered list. On an
// in-site visit there is no server tree to hydrate. Shuffle before laying
// out the columns so they never change places during the clearing blur.
const subscribeToHydration = () => () => {};
const clientMount = () => true;
const serverMount = () => false;

export default function ShelfExplorer({ papers, onNavigate }: { papers: Paper[]; onNavigate?: (route: SiteRouteKey, event: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState({ language: "", publisher: "", author: "", collection: "" });
  const client = useSyncExternalStore(subscribeToHydration, clientMount, serverMount);
  const [filtered, setFiltered] = useState(() => client
    ? arrangeShelfPapers(papers, filters, randomShelfSeed(), papers.map(paper => paper.title))
    : papers);
  const initialOrder = useRef(filtered === papers);
  // Keep the original Terminal record number through every shuffle and filter.
  const recordNumbers = useMemo(() => new Map(papers.map((paper, i) => [paper, i + 1])), [papers]);
  const menuRef = useRef<HTMLLIElement>(null);
  const filtersRef = useRef(filters);

  useEffect(() => {
    const randomize = () => {
      setFiltered((current) => arrangeShelfPapers(
        papers,
        filtersRef.current,
        randomShelfSeed(),
        current.map((paper) => paper.title),
      ));
    };
    const timer = initialOrder.current ? window.setTimeout(randomize, 0) : undefined;
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) randomize();
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [papers]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: PointerEvent | FocusEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        document.getElementById("navbarDropdown")?.focus();
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("focusin", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("focusin", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const changeFilter = (field: keyof typeof filters, value: string) => {
    const nextFilters = { ...filtersRef.current, [field]: value };
    filtersRef.current = nextFilters;
    setFilters(nextFilters);
    setFiltered((current) => arrangeShelfPapers(
      papers,
      nextFilters,
      randomShelfSeed(),
      current.map((paper) => paper.title),
    ));
  };

  // The shelf shuffles after hydration. Resolve a terminal link against the
  // original record position, then follow it once the new order has painted.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || filtered === papers) return;
    restored.current = true;
    const target = window.location.hash.slice(1);
    if (/^shelf-\d+$/.test(target)) document.getElementById(target)?.scrollIntoView({ block: "center" });
  }, [filtered, papers]);

  const searchItem = (
    <li className={`nav-item dropdown ${open ? "show" : ""}`} ref={menuRef}>
      <button type="button" className="nav-btn nav-link dropdown-toggle" id="navbarDropdown" aria-controls="shelf-filters" aria-expanded={open} onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}>
        <span className="signal-fuzz signal-fuzz--nav">Search</span>
      </button>
      <div {...terminalMenuEvents} id="shelf-filters" className={`dropdown-menu dropdown-menu-right ${open ? "show" : ""}`} aria-labelledby="navbarDropdown" inert={!open}>
        <form onSubmit={(event) => {
          event.preventDefault();
          setOpen(false);
          document.getElementById("navbarDropdown")?.focus();
        }}>
          <SearchField open={open} id="languageInput" label="Language" value={filters.language} onChange={(value) => changeFilter("language", value)} />
          <SearchField open={open} id="publisherInput" label="Publisher" value={filters.publisher} onChange={(value) => changeFilter("publisher", value)} />
          <SearchField open={open} id="authorInput" label="Author" value={filters.author} onChange={(value) => changeFilter("author", value)} />
          <SearchField open={open} id="collectionInput" label="Collection" value={filters.collection} onChange={(value) => changeFilter("collection", value)} />
        </form>
      </div>
    </li>
  );

  return (
    <>
      <noscript dangerouslySetInnerHTML={{ __html: "<style>.nav-btn#navbarDropdown{display:none}</style>" }} />
      <SiteHeader current="shelf" shelfSearch={searchItem} onNavigate={onNavigate} />
      <main
        className={open
          ? "container mt-4 shelf-page page-view page-view--shelf shelf-page-is-blurred"
          : "container mt-4 shelf-page page-view page-view--shelf"}
        data-page-view="shelf"
        id="view-shelf"
        tabIndex={-1}
      >
        <div className="row">
          <aside className="col-lg-3 shelf-intro">
            <h1 className="text-center">Shelf</h1>
            <p>{shelfNotice}</p>
          </aside>
          <section className="col-lg-9" aria-label={`${filtered.length} shelf results`}>
            <div id="papershelf" className="card-columns">
              {filtered.map((paper) => (
                <ShelfCard key={paper.title} paper={paper} number={recordNumbers.get(paper)!} />
              ))}
            </div>
            {filtered.length === 0 && <p className="text-center shelf-empty" role="status">No materials match all four fields.</p>}
          </section>
        </div>
      </main>
    </>
  );
}

const ShelfCard = memo(function ShelfCard({ paper, number }: { paper: Paper; number: number }) {
  return (
    <article className="card" id={`shelf-${number}`}>
      <div className="card-body">
        <h2 className="card-title">{paper.title}</h2>
        <dl className="paper-meta">
          <Meta label="Language" value={paper.languages.join(", ")} />
          <Meta label="Publisher" value={paper.publishers.join(", ")} />
          <Meta label="Date" value={formatDate(paper.date)} />
          <Meta label="Author(s)" value={paper.authors.join(", ")} />
          <Meta label="Collection(s)" value={paper.collections.join(", ")} isLast />
        </dl>
      </div>
    </article>
  );
});

function SearchField({ open, id, label, value, onChange }: { open: boolean; id: string; label: string; value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const field = input.current;
    if (!open || !field) return;
    // The block belongs after the last character. Hand back to the real
    // caret for inline edits, scrolling, selection and composing text.
    let composing = false;
    function update() {
      if (!field) return;
      const end = field.value.length;
      const atEnd = field.selectionStart === end && field.selectionEnd === end;
      field.toggleAttribute("data-block", !composing && atEnd && !field.scrollLeft
        && field.scrollWidth <= field.clientWidth && getComputedStyle(field).direction === "ltr");
    }
    const events = new AbortController();
    const options = { signal: events.signal };
    for (const name of ["focus", "input", "select", "selectionchange", "keyup", "pointerup", "scroll"]) {
      field.addEventListener(name, update, options);
    }
    field.addEventListener("compositionstart", () => { composing = true; update(); }, options);
    field.addEventListener("compositionend", () => { composing = false; update(); }, options);
    const resize = new ResizeObserver(update);
    resize.observe(field);
    return () => { events.abort(); resize.disconnect(); };
  }, [open]);

  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <input ref={input} type="text" className="form-control shelf-search-entry" id={id} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
      <span className="filter-prompt" aria-hidden="true">
        <span className={value ? "filter-measure" : "terminal-menu-label"}>{value || label}</span>
      </span>
    </div>
  );
}

function Meta({ label, value, isLast = false }: { label: string; value: string; isLast?: boolean }) {
  return (
    <div className="paper-meta-item shelf-manifest-entry">
      <dt className="shelf-manifest-line">
        <span className="shelf-manifest-prefix" aria-hidden="true">{isLast ? "└─ " : "├─ "}</span>
        <span>{label}</span>
      </dt>
      <dd className="shelf-manifest-line shelf-manifest-value">
        <span className="shelf-manifest-prefix" aria-hidden="true">{isLast ? "   " : "│  "}</span>
        <span>{value}</span>
      </dd>
    </div>
  );
}
