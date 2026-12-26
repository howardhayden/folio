"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { skillStacks, timeline } from "../data.ts";
import { UnderFog, useFog } from "../components/useFog";
import { projectsTitle, selectionEvent } from "./projectSelection";
import { captureResult, returnToResult, type SearchReturn } from "./searchReturn";
import { searchResume, type ResumeResult, type ResumeResults } from "./thoughtSearch";
import { projects } from "./projects.js";
import { TimelineManifest } from "./ResumeExperience";
import { Evidence } from "./ProjectBrowser";
import { ResumeProjectHeldCard } from "./ResumeProjectsHeld";
import {
  RESUME_SEARCH_CLASS_ORDER,
  resumeSearchEmptyMessage,
} from "./resumeSearchOntology.ts";
import { SkillStackCard } from "./SkillStacks";

type FollowResult = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;

const PROJECT_BY_SEARCH_ID: ReadonlyMap<string, (typeof projects)[number]> = new Map(
  projects.map((project) => [`resume-project-${project.id}`, project]),
);
const SKILL_BY_SEARCH_ID: ReadonlyMap<string, (typeof skillStacks)[number]> = new Map(
  skillStacks.map((stack) => [`resume-skill-${stack.id}`, stack]),
);
const TIMELINE_BY_SEARCH_ID: ReadonlyMap<string, (typeof timeline)[number]> = new Map(
  timeline.map((entry) => [`resume-timeline-${entry.id}`, entry]),
);

function ResumeSearchResultCard({
  hit,
  followResult,
}: {
  hit: ResumeResult;
  followResult: FollowResult;
}) {
  const { record } = hit;
  const project = PROJECT_BY_SEARCH_ID.get(record.id);
  if (project) {
    return (
      <div className="thought-project">
        {hit.proof && <Evidence match={hit.proof} />}
        <ResumeProjectHeldCard
          project={project}
          highlightLabel={hit.highlightLabel}
          headingPrefix="resume-search-project"
          disclosureId={`resume-search-${project.id}`}
          onNavigate={followResult}
        />
      </div>
    );
  }

  const stack = SKILL_BY_SEARCH_ID.get(record.id);
  if (stack) return <SkillStackCard stack={stack} idPrefix="resume-search-skill-stack" onNavigate={followResult} />;

  const entry = TIMELINE_BY_SEARCH_ID.get(record.id);
  const headingId = `resume-search-card-${record.id}`;
  return (
    <article className="forest-output" aria-labelledby={headingId}>
      <h3 id={headingId}>
        <a className="signal-fuzz" href={record.href} onClick={(event) => followResult(event, record.href)}>
          {record.title}
        </a>
      </h3>
      <TimelineManifest
        period={record.summary ?? ""}
        organization={record.subtitle ?? ""}
        secondaryLabel={entry ? "Organization" : "Program"}
        details={entry?.details ?? []}
      />
    </article>
  );
}

function canonicalRoutePath(pathname: string) {
  const withoutIndex = pathname.replace(/index\.html$/u, "").replace(/\/$/u, "");
  return `${withoutIndex}/`;
}

export default function ResumeSearch({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const suppressFocusActivation = useRef(false);
  const destinationRef = useRef<URL | null>(null);
  const returns = useRef(new Map<string, SearchReturn>());
  const pendingReturn = useRef<SearchReturn | null>(null);
  // Keep one real sheet beneath the input. An empty open search ices over
  // the original content exactly as Shelf does, with no blank white overlay.
  const requested = active && query.trim() ? "find/" + query : "resume";
  const { shown, icing } = useFog(requested, false, active);
  const displayedQuery = shown === "resume" ? "" : shown.slice(5);
  const resultsVisible = shown !== "resume";
  const searching = requested !== shown;
  const frosted = icing || (active && requested === "resume");
  const canonicalInert = resultsVisible || frosted;
  const resultsInert = !resultsVisible || frosted;

  const { hits, line, failure } = useMemo<ResumeResults & { failure?: string }>(() => {
    if (!resultsVisible) return { hits: [] };
    try {
      return searchResume(displayedQuery);
    } catch {
      return { hits: [], failure: "Search could not complete. Shorten the query and try again." };
    }
  }, [displayedQuery, resultsVisible]);

  const activate = () => {
    if (suppressFocusActivation.current) return;
    pendingReturn.current = null;
    destinationRef.current = null;
    setActive(true);
  };

  const closeSearch = useCallback(() => {
    pendingReturn.current = null;
    returns.current.delete(history.state?.resumeReturn);
    suppressFocusActivation.current = true;
    try {
      inputRef.current?.focus({ preventScroll: true });
    } finally {
      suppressFocusActivation.current = false;
    }
    setActive(false);
    setQuery("");
  }, []);

  const followResult = useCallback((event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) return;
    const destination = new URL(href, window.location.href);
    const destinationPath = canonicalRoutePath(destination.pathname);
    if (!destination.hash || destination.origin !== location.origin || destinationPath !== "/resume/") return;
    event.preventDefault();
    const token = crypto.randomUUID();
    const saved = returns.current;
    saved.delete(history.state?.resumeReturn);
    if (saved.size >= 20) saved.delete(saved.keys().next().value!);
    saved.set(token, captureResult(displayedQuery, event.currentTarget));
    history.replaceState({ resumeReturn: token }, "");
    // Select the entry while the resume is still covered, so the timeline
    // can switch immediately underneath the outgoing search results.
    window.history.pushState(null, "", destination.href);
    window.dispatchEvent(new Event(selectionEvent));
    destinationRef.current = destination;
    closeSearch();
  }, [closeSearch, displayedQuery]);

  useEffect(() => {
    function traverse() {
      const saved = returns.current.get(history.state?.resumeReturn);
      destinationRef.current = null;
      pendingReturn.current = saved ?? null;
      if (saved) {
        setQuery(saved.query);
        setActive(true);
      } else if (active) {
        // Forward, or a second Back before the first transition cleared.
        if (location.hash) destinationRef.current = new URL(location.href);
        setActive(false);
        setQuery("");
      }
    }
    window.addEventListener("popstate", traverse);
    return () => window.removeEventListener("popstate", traverse);
  }, [active]);

  useEffect(() => {
    const saved = pendingReturn.current;
    if (!saved || resultsInert || !active || displayedQuery !== saved.query) return;
    // Let browser scroll restoration and the incoming fog swap finish first.
    const frame = requestAnimationFrame(() => {
      if (pendingReturn.current !== saved || !inputRef.current) return;
      pendingReturn.current = null;
      returnToResult(saved, inputRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, displayedQuery, resultsInert]);

  useEffect(() => {
    const destination = destinationRef.current;
    // The sheet remains inert for two paints after it becomes visible.
    if (!destination || active || canonicalInert) return;
    destinationRef.current = null;
    if (window.location.href !== destination.href) return;
    const target = document.getElementById(destination.hash.startsWith("#proof-")
      ? projectsTitle : destination.hash.slice(1));
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }, [active, canonicalInert]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape"
        && !event.defaultPrevented
        && active
        && !document.body.classList.contains("resume-modal-open")
      ) {
        event.preventDefault();
        closeSearch();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [active, closeSearch]);

  const groupedHits = new Map(RESUME_SEARCH_CLASS_ORDER.map((recordClass) => [
    recordClass,
    hits.filter(({ record }) => record.class === recordClass),
  ]));
  const status = failure
    || (!searching && displayedQuery && !line && hits.length === 0
      ? resumeSearchEmptyMessage(displayedQuery)
      : "");
  const lineHref = line ? `/resume/?line=${line.id}#timeline` : "";

  return (
    <>
      <section className="container resume-search" aria-label="Search Resume">
        <div className="resume-search-controls">
          <label className="resume-search-label" htmlFor="resume-search-input">Search Resume</label>
          <div className="resume-search-entry">
            <input
              ref={inputRef}
              type="search"
              className="form-control shelf-search-entry resume-search-input"
              id="resume-search-input"
              placeholder="Search"
              value={query}
              aria-controls="resume-search-results"
              aria-busy={searching}
              autoComplete="off"
              spellCheck="false"
              onPointerDown={activate}
              onFocus={activate}
              onChange={(event) => {
                setQuery(event.target.value);
                activate();
              }}
            />
            <button
              type="button"
              className="button-reset resume-search-clear signal-fuzz"
              aria-label="Clear Resume search"
              aria-hidden={query ? undefined : "true"}
              disabled={!query}
              tabIndex={query ? 0 : -1}
              onClick={() => {
                setQuery("");
                inputRef.current?.focus({ preventScroll: true });
              }}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <button
            type="button"
            className={`button-reset resume-search-close signal-fuzz${active ? "" : " resume-search-close--hidden"}`}
            aria-label="Close Resume search"
            aria-hidden={active ? undefined : "true"}
            disabled={!active}
            tabIndex={active ? 0 : -1}
            onClick={closeSearch}
          >
            Close
          </button>
        </div>
      </section>

      <div className="resume-search-stage resume-search-surface shelf-fog" data-icing={frosted || undefined}>
        <div className="resume-search-canonical" hidden={resultsVisible}
          inert={canonicalInert ? true : undefined}
          aria-hidden={canonicalInert ? "true" : undefined}
        >
          <UnderFog.Provider value={frosted || resultsVisible}>{children}</UnderFog.Provider>
        </div>
        <section
          className="container resume-search-results"
          id="resume-search-results"
          aria-label="Resume search results"
          aria-busy={searching}
          hidden={!resultsVisible}
          inert={resultsInert ? true : undefined}
          aria-hidden={resultsInert ? "true" : undefined}
        >
          {status ? <p className="resume-search-status" role="status">{status}</p> : null}
          {line && (
            <p className="resume-search-status">
              <a className="signal-fuzz" href={lineHref} onClick={event => followResult(event, lineHref)}>
                {line.title} · {line.question}
              </a>
            </p>
          )}
          {!failure && displayedQuery ? RESUME_SEARCH_CLASS_ORDER.map((recordClass) => {
            const classHits = groupedHits.get(recordClass) ?? [];
            if (!classHits.length) return null;
            return (
              <section className="resume-search-group" aria-labelledby={`resume-search-${recordClass.toLocaleLowerCase("en-US")}`} key={recordClass}>
                <h2 className="list-heading" id={`resume-search-${recordClass.toLocaleLowerCase("en-US")}`}>{recordClass}</h2>
                <div className={recordClass === "Skills" ? "skill-stack-grid" : "resume-search-hits thought-register"}>
                  {classHits.map((hit) => (
                    <ResumeSearchResultCard
                      hit={hit}
                      followResult={followResult}
                      key={hit.record.id}
                    />
                  ))}
                </div>
              </section>
            );
          }) : null}
        </section>
      </div>
    </>
  );
}
