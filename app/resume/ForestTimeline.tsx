"use client";

import { terminalMenuEvents } from "../components/TerminalBranchTree";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useFog } from "../components/useFog";
import { projects } from "./projects.js";
import { person } from "../content/siteContent.js";
import { contains, crossings, records, sequence } from "./experienceMap";
import { navigateTimeline, selectionEvent } from "./projectSelection";
import { thoughts, type Thought } from "./thoughts";
import { trailhead } from "./trails";
import { growForest, prepareForest } from "./forest";
import { forestInk } from "./forestType";
import { forestDetail } from "./forestEngine";
import { TimelineProjects } from "./ProjectBrowser";
import { skillFromId } from "./skillEvidence";
import { degree, isUniversity, timelineLocation } from "./timelineLocation";
import StaticSkillIndex from "./StaticSkillIndex";
import "./forest-timeline.css";

function subscribe(update: () => void) {
  const events = ["hashchange", "popstate", selectionEvent];
  for (const name of events) window.addEventListener(name, update);
  return () => { for (const name of events) window.removeEventListener(name, update); };
}

function locationState() {
  return timelineLocation(new URL(location.href));
}

function stopAnchor(id: string) {
  if (id === degree) return "resume-university-title";
  const project = projects.find(entry => entry.id === id);
  return project ? "project-" + project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : id;
}

function TrailYears({ path, step }: { path: ReturnType<typeof sequence>; step: number }) {
  const current = path[step]?.date.slice(0, 4);
  const years = new Set(path.map(stop => stop.date.slice(0, 4)));
  return (
    <ol className="trail-years" aria-label="Years on this line">
      {Array.from(years, year => (
        <li key={year}><time dateTime={year} aria-current={year === current ? "date" : undefined}>{year}</time></li>
      ))}
    </ol>
  );
}

function TimelineLines({ ready, filter, onSelect }: {
  ready: boolean;
  filter: Thought | null;
  onSelect: (line: Thought | null) => void;
}) {
  // The same index links directly to dated records when scripts are off.
  function jump(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const id = event.currentTarget.hash.slice(1);
    navigateTimeline({ lists:true }, id);
    const node = document.getElementById(id);
    if (node?.getClientRects().length) {
      node.focus({ preventScroll:true });
      node.scrollIntoView({ block:"start" });
    }
  }
  return (
    <div className="thought-rail forest-lines">
      <nav aria-label="Timeline lists" className="timeline-groups">
        <a onClick={jump} href="/projects/#projects-title">Projects<span aria-hidden="true">/</span></a>
        <a onClick={jump} href="#experience-title">Experience<span aria-hidden="true">/</span></a>
        <a onClick={jump} href="#resume-university-title">University<span aria-hidden="true">/</span></a>
      </nav>
      <nav aria-label="Timeline lines of thought">
        <h3>Lines of thought</h3>
        <ul className="thought-lines">
          {thoughts.map((item, index) => {
            const title = <>
              <span aria-hidden="true">{index === thoughts.length - 1 ? "└─" : "├─"}</span>
              <span className="signal-fuzz">{item.title}</span>
            </>;
            return (
              <li key={item.id}>
                {ready ? (
                  <button type="button" aria-pressed={filter === item} aria-controls="trace-readout"
                    onClick={() => onSelect(item)}>{title}</button>
                ) : (
                  <details>
                    <summary>{title}</summary>
                    <p>{item.question}</p>
                    <ul>
                      {sequence(item).map(stop => (
                        <li key={stop.id}><a href={"#" + stopAnchor(stop.id)}>{stop.date.slice(0,4)} {stop.label}</a></li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
        {ready && filter && (
          <button className="thought-by-date" type="button" aria-pressed={!filter} aria-controls="trace-readout"
            onClick={() => onSelect(null)}>All records</button>
        )}
      </nav>
      <a className="timeline-contact signal-fuzz" href={person.profiles[0]}>LinkedIn</a>
    </div>
  );
}

function TrailChooser({ line, select }: { line?: Thought; select: (next: Thought | null) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function choose(next: Thought | null) {
    setOpen(false);
    select(next);
  }

  function moveFocus(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (open && event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
      return;
    }
    const key = event.key;
    if (key !== "ArrowUp" && key !== "ArrowDown" && !(open && (key === "Home" || key === "End"))) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("#trail-choices button"));
    const at = items.findIndex(item => item === event.target);
    const first = key === "Home" || (at < 0 && key === "ArrowDown");
    const last = key === "End" || (at < 0 && key === "ArrowUp");
    const next = first ? 0 : last ? items.length - 1 : (at + (key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    if (open) items[next]?.focus();
    else {
      setOpen(true);
      requestAnimationFrame(() => items[next]?.focus());
    }
  }

  return (
    <div className={`trail-chooser dropdown ${open ? "show" : ""}`} ref={root}
      onMouseDown={event => {
        // WebKit focuses the surrounding <main> before a button click.
        // Keep focus inside until the click can select or dismiss the menu.
        if (event.button === 0 && event.target instanceof Element && event.target.closest("button")) event.preventDefault();
      }}
      onKeyDown={moveFocus}>
      <button type="button" ref={trigger} className="nav-btn dropdown-toggle" aria-expanded={open} aria-controls="trail-choices"
        onClick={event => {
          // A tap in WebKit can leave focus on the page. Keep Escape and
          // the next arrow key with the menu without scrolling the field.
          event.currentTarget.focus({ preventScroll: true });
          setOpen(value => !value);
        }}>
        <span className="signal-fuzz signal-fuzz--nav">Choose a line</span>
      </button>
      <div {...terminalMenuEvents} id="trail-choices" className={`dropdown-menu dropdown-menu-right ${open ? "show" : ""}`}
        role="group" aria-label="Lines of thought" inert={!open}>
        {thoughts.map(item => (
          <div className="form-group" key={item.id}>
            <button type="button" className="form-control shelf-search-entry" value={item.id} aria-current={item===line || undefined}
              onClick={() => choose(item)}><span className="terminal-menu-label">{item.title}</span></button>
          </div>
        ))}
        {line && <div className="form-group">
          <button type="button" className="form-control shelf-search-entry" onClick={() => choose(null)}><span className="terminal-menu-label">All trails</span></button>
        </div>}
      </div>
    </div>
  );
}

export default function ForestTimeline({ renderRecord, projectCards, children }: {
  renderRecord: (entry: (typeof records)[number], index: number) => ReactNode;
  projectCards: ReactNode;
  children: ReactNode;
}) {
  const request = useSyncExternalStore(subscribe, locationState, () => "");
  const ready = Boolean(request);
  const gpuEligible = ready && forestDetail() && !!forestInk();
  const [requestedMode, requestedLine, requestedStop, requestedSkill] = request.split("/");
  const field = useRef<HTMLDivElement>(null);
  const result = useFog(request, false, false, { sheet: field });
  const [mode, lineId, selected = "", skillKey] = result.shown.split("/");
  const skill = mode === "list" && skillKey ? skillFromId(skillKey) : undefined;
  const listing = !ready || mode === "list";
  // A view change frosts the entire field. Following a path only changes
  // the reading below the trees. Never stack two filters over the record.
  const icing = result.icing && result.previous.split("/")[0] !== requestedMode;
  const line = thoughts.find(item => item.id === lineId);
  const filter = listing ? line ?? null : null;
  const path = line ? sequence(line) : [];
  const step = path.findIndex(node => node.id === selected);
  const mapLine = icing ? line : thoughts.find(item => item.id === requestedLine);
  const surface = useRef<HTMLDivElement>(null);
  const landing = useRef(true);
  const scrollAfterPick = useRef(false);
  const stepFocus = useRef<{ stop: string; trigger: HTMLButtonElement } | null>(null);
  const scrollAfterFilter = useRef(false);
  const related = line && selected ? crossings(line).filter(group => group.line && group.items.some(item => item.id === selected)) : [];
  const readoutIcing = !icing && result.icing;
  const showUniversity = listing ? !skill && (!filter || filter.experienceIds.includes(degree)) : selected === degree;
  const showExperience = listing ? !skill : records.some(entry => entry.id === selected);

  useEffect(() => {
    if (listing && requestedMode === "map" && icing) return prepareForest();
  }, [listing, requestedMode, icing]);

  useLayoutEffect(() => {
    if (ready && surface.current && !listing) return growForest(surface.current);
  }, [ready, listing]);

  function keepReadingInView() {
    // Keep the question's answer visible alongside the project title.
    const reading = field.current?.querySelector(".trace-project .project-card-title + .card-text, .forest-stop[data-selected=true] h3, .timeline-university[data-match=true] h3");
    if (!reading || !surface.current) return;
    const missing = reading.getBoundingClientRect().bottom + 28 - innerHeight;
    if (missing <= 0) return;
    // Leave the trail on screen, even when the title spans two lines.
    const top = Math.min(missing, Math.max(0, surface.current.getBoundingClientRect().top + innerHeight * .1));
    if (top > 0) window.scrollBy({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  useEffect(() => {
    if (!ready || mode !== requestedMode || request !== result.shown) return;
    const id = location.hash.slice(1);
    const proof = skill && (id === "resume" || !id || id.startsWith("proof-"));
    const target = proof ? "projects-title" : id;
    const initial = landing.current && target === "timeline";
    const jump = isUniversity(target) || target.startsWith("project") || target.startsWith("skill-stack")
      || target === "experience-title" || records.some(entry => entry.id === target);
    const frame = requestAnimationFrame(() => {
      landing.current = false;
      // A skill dialog is gone by the time Back restores the prior view.
      // Wait for its original stack to be in the settled document again.
      const stack = history.state?.resumeStack;
      const opener = stack && document.getElementById("skill-stack-" + stack)?.querySelector("summary");
      if (opener) {
        opener.focus({ preventScroll: true });
        opener.scrollIntoView({ block: "nearest", behavior: "instant" });
      } else if (scrollAfterPick.current) {
        scrollAfterPick.current = false;
        keepReadingInView();
      } else if (scrollAfterFilter.current) {
        scrollAfterFilter.current = false;
        const reading = document.getElementById("trace-readout");
        const top = reading?.getBoundingClientRect().top;
        if (top !== undefined && (top < 0 || top > innerHeight * .52)) {
          reading?.scrollIntoView({ block: "start", behavior: "instant" });
        }
      } else if (jump || initial) {
        const node = document.getElementById(target);
        if (skill) node?.focus({ preventScroll: true });
        node?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [line, listing, mode, ready, request, requestedMode, result.shown, skill]);

  // First/Last disappear, and Earlier/Later can become disabled. Hand off
  // focus when the new clearing is painted, including after a touch tap.
  // A user who has already moved on during the fog keeps their new focus.
  useLayoutEffect(() => {
    const pending = stepFocus.current;
    if (!pending || request !== result.shown) return;
    stepFocus.current = null;
    if (listing || selected !== pending.stop || (document.activeElement !== pending.trigger
      && document.activeElement !== document.body)) return;
    const target = pending.trigger.matches(":enabled") && pending.trigger.isConnected
      ? pending.trigger : field.current?.querySelector<HTMLButtonElement>(".trace-steps button:enabled");
    target?.focus({ preventScroll: true });
  }, [request, result.shown, listing, selected]);

  function walk(trigger: HTMLButtonElement, id: string) {
    trigger.focus({ preventScroll: true });
    stepFocus.current = { trigger, stop: id };
    reveal(id, true);
  }

  function reveal(id: string, fromMap = false) {
    if (!mapLine) return;
    scrollAfterPick.current = fromMap;
    navigateTimeline({ line: mapLine.id, stop: id }, "timeline", true);
  }

  function follow(next: Thought | null, keepStop = true) {
    const stop = keepStop && next && contains(next, requestedStop) ? requestedStop : "";
    scrollAfterPick.current = Boolean(next);
    navigateTimeline({ line: next?.id, stop });
    const head = surface.current?.querySelector<HTMLButtonElement>('.forest-shift[value="' + (next ?? mapLine)?.id + '"]');
    head?.focus({ preventScroll: true });
  }

  function switchView(lists: boolean) {
    if ((requestedMode === "list") === lists) return;
    scrollAfterPick.current = false;
    scrollAfterFilter.current = false;
    navigateTimeline({ lists, line: requestedLine, stop: requestedStop, skill: requestedSkill });
  }

  return (
    <section className="container forest-timeline" aria-label="Career timeline">
      <header className="forest-heading">
        <h2 id="timeline" tabIndex={-1}>Timeline</h2>
        {!listing && line && (
          <div className="forest-core shelf-fog" data-icing={result.icing && result.previous.split("/")[1] !== requestedLine || undefined}>
            <h3><span className="signal-fuzz">{line.title}</span></h3>
            <p>{line.question}</p>
            <TrailYears path={path} step={step} />
          </div>
        )}
        {ready && <div role="group" aria-label="Timeline view" className="forest-switch">
          {!listing && <TrailChooser line={mapLine} select={next => follow(next, false)} />}
          <button type="button" aria-pressed={requestedMode === "map"} aria-controls="timeline-body"
            onClick={event => { event.currentTarget.focus({ preventScroll: true }); switchView(false); }}>Forest</button>
          <button type="button" aria-pressed={requestedMode === "list"} aria-controls="timeline-body"
            onClick={event => { event.currentTarget.focus({ preventScroll: true }); switchView(true); }}>Lists</button>
        </div>}
      </header>
      <div id="timeline-body" className="forest-field shelf-fog" data-icing={icing || undefined} ref={field} data-ready={ready} data-gpu-eligible={gpuEligible || undefined} data-mode={listing ? "list" : "map"}>
        {!listing && (
          <div className="forest-space" ref={surface} role="group" aria-label="Choose a trailhead"
            data-line={mapLine?.id ?? ""} data-stop={requestedStop}
            onKeyDown={event => {
              if (event.altKey || event.metaKey || event.ctrlKey || !(event.target instanceof HTMLButtonElement)) return;
              if (event.key === "Escape" && mapLine) { event.preventDefault(); follow(null); return; }
              const onTrail = event.target.matches(".forest-pick");
              const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(onTrail ? ".forest-pick" : ".forest-shift"));
              const index = buttons.indexOf(event.target);
              if(index < 0) return;
              let next = index;
              if (event.key === "Home") next = 0;
              else if (event.key === "End") next = buttons.length - 1;
              else if (["ArrowRight", "ArrowDown"].includes(event.key)) next = (index + 1) % buttons.length;
              else if (["ArrowLeft", "ArrowUp"].includes(event.key)) next = (index + buttons.length - 1) % buttons.length;
              else return;
              event.preventDefault();
              buttons[next].focus({ preventScroll: true });
              if (onTrail) reveal(buttons[next].value, true);
            }}>
            <div className="forest-map">
              <div className="forest-type">
                <pre className="forest-ascii" aria-hidden="true" />
                <pre className="forest-dark" aria-hidden="true" />
              </div>
              {thoughts.map(item => {
                const {x,y}=trailhead(item.id);
                const active=mapLine===item;
                return (
                  <button key={item.id} className="forest-shift" type="button"
                    style={{left:x*100+"%",top:y*100+"%"}}
                    value={item.id} aria-pressed={active} data-bank={x<.12?"left":x>.88?"right":y<.5?"top":"bottom"}
                    aria-label={"Follow " + item.title} aria-controls="trace-readout"
                    onClick={() => follow(active ? null : item)} />
                );
              })}
              {mapLine && sequence(mapLine).map(({id,label,date}, index, stops) => (
                <button key={mapLine.id + "/" + id} type="button" className="forest-pick" value={id}
                  aria-label={`Clearing ${index + 1} of ${stops.length}, ${date.slice(0,4)} ${label}`}
                  title={date.slice(0,4) + " " + label}
                  aria-pressed={requestedStop===id} aria-controls="trace-readout"
                  onClick={()=>reveal(id, true)}>
                  <span aria-hidden="true">{index + 1}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {!listing && (
          <div className="forest-caption shelf-fog" data-icing={readoutIcing || undefined}>
            {line && (
              <nav className="trace-steps" aria-label="Follow this question by date">
                {step < 0 ? <>
                  <button type="button" onClick={event => walk(event.currentTarget, path[0].id)}>First</button>
                  <span>{path.length} clearings</span>
                  <button type="button" onClick={event => walk(event.currentTarget, path[path.length-1].id)}>Last</button>
                </> : <>
                  <time dateTime={path[step].date}>{path[step].date.slice(0,4)}</time>
                  <button type="button" disabled={step === 0} onClick={event => walk(event.currentTarget, path[step - 1].id)}>Earlier</button>
                  <span aria-live="polite">{step + 1} of {path.length}</span>
                  <button type="button" disabled={step === path.length - 1} onClick={event => walk(event.currentTarget, path[step + 1].id)}>Later</button>
                </>}
              </nav>
            )}
          </div>
        )}
        {listing && <TimelineLines ready={ready} filter={filter}
          onSelect={next => {
            if (filter === next) return;
            scrollAfterFilter.current = true;
            const stop = next && contains(next, requestedStop) ? requestedStop : "";
            navigateTimeline({ lists:true, line:next?.id, stop });
          }} />}
        <div className="forest-readout shelf-fog" id="trace-readout" data-icing={readoutIcing || undefined}
          aria-live={listing ? "off" : "polite"}>
          {listing && filter && (
            <div className="forest-question">
              <p role="status">{filter.question}</p>
              <TrailYears path={path} step={step} />
            </div>
          )}
          <section className="timeline-projects" aria-label="Projects" data-match={listing || Boolean(line?.projectIds.includes(selected))}>
            <h3 className="list-heading" id="projects-title" tabIndex={-1}>
              Projects{skill && <span> / {skill}</span>}
            </h3>
            {!ready && <StaticSkillIndex />}
            {skill && <button className="all-records" type="button"
              onClick={() => navigateTimeline({lists:true}, "projects-title")}>All records</button>}
            <TimelineProjects.Provider value={{ listing, line, selected, skill }}>{projectCards}</TimelineProjects.Provider>
          </section>
          <section className="timeline-roles" aria-label="Experience" data-match={showExperience}>
            <h3 className="list-heading" id="experience-title" tabIndex={-1}>Experience</h3>
            {records.map((entry, index) => (
              <div className="forest-stop" key={entry.id} data-selected={selected === entry.id}
                aria-current={listing && selected === entry.id ? "step" : undefined}
                data-match={!filter || filter.experienceIds.includes(entry.id)}>
                <div className="forest-output">{renderRecord(entry, index)}</div>
              </div>
            ))}
          </section>
          <div className="timeline-university" data-match={showUniversity} aria-current={listing && selected === degree ? "step" : undefined}>{children}</div>
          {!listing && selected && related.length>0 && (
            <nav className="trail-crossings" aria-label="Other questions about this record">
              {related.map((group, index) => group.line && (
                <button key={group.line.id} type="button" onClick={()=>follow(group.line)}>
                  <span aria-hidden="true">{index === related.length - 1 ? "└─ " : "├─ "}</span>{group.line.title}/
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
