"use client";

import { useDialogMotion } from "../components/DisclosureMotion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LegacyIcon, type LegacyIconName } from "../components/LegacyIcon";
import { TerminalBranchTree } from "../components/TerminalBranchTree";
import { skillStacks } from "../data";
import ProjectPlay from "./ProjectPlay";
import { proofFor, roleProofFor, siteProofFor, skillId } from "./skillEvidence";
import { projectsTitle, selectProjects } from "./projectSelection";

const iconByStackId: Record<string, LegacyIconName> = {
  "systems-architecture": "map",
  "interaction-and-service-design": "app-indicator",
  "security-and-verification": "clipboard-check",
  "data-architecture-and-interoperability": "bar-chart-steps",
  "technical-documentation-and-modeling": "body-text",
  "business-analysis-and-operational-planning": "stopwatch",
  "software-development": "laptop",
  "frameworks-platforms-and-delivery": "browser-firefox",
  "fabrication-and-electronics": "tools",
};

export type SkillStack = (typeof skillStacks)[number];

type SkillNavigation = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void;

function LinkedSkills({ items, onNavigate }: { items: string[]; onNavigate?: SkillNavigation }) {
  return (
    <ul className="tool-branch-list">
      {items.map((label, index) => {
        const proof = proofFor(label);
        const role = roleProofFor(label);
        const site = siteProofFor(label);
        const id = skillId(label);
        return (
          <li key={label} className="tool-branch-node">
            <div className="tool-branch-line">
              <span className="tool-branch-prefix" aria-hidden="true">
                {index === items.length - 1 ? "└─ " : "├─ "}
              </span>
              {proof || role || site ? (
                <a
                  className="tool-branch-label skill-proof-link"
                  href={role?.canonicalPath ?? site?.url ?? `/resume/?skill=${id}#proof-${id}`}
                  onClick={role || site ? undefined : event => onNavigate?.(event, event.currentTarget.href)}
                >
                  <span className="skill-proof-name">{label}</span>
                  <small>{proof ? `${proof.length} ${proof.length === 1 ? "project" : "projects"}` : role ? role.subtitle + " role" : site?.title}</small>
                </a>
              ) : (
                <span className="tool-branch-label">{label}</span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Pick one concrete example per game from the same evidence behind the skill
// links. Prefer the engine work in stacks that cover several related skills.
function PlayableExamples({ stack }: { stack: SkillStack }) {
  const labels = new Set([...stack.items, ...stack.sections.flatMap(section => section.items)]);
  const examples = new Map<string, string>();
  for (const skill of ["Rust", "WebAssembly", "Deterministic Simulation", ...labels]) {
    if (!labels.has(skill)) continue;
    for (const { project, note } of proofFor(skill) ?? []) {
      if (project.type === "VideoGame" && note && !examples.has(project.slug)) {
        examples.set(project.slug, note);
      }
    }
  }
  if (!examples.size) return null;
  return (
    <div className="skill-games">
      {Array.from(examples, ([slug, note]) => (
        <div key={slug}>
          <ProjectPlay slug={slug} />
          <p>{note}</p>
        </div>
      ))}
    </div>
  );
}

export function SkillStackContent({ stack, contentId, links, onNavigate }: {
  stack: SkillStack;
  contentId: string;
  links?: boolean;
  onNavigate?: SkillNavigation;
}) {
  return (
    <div className="skill-stack-details" id={contentId}>
      <PlayableExamples stack={stack} />
      {stack.items.length > 0 ? (
        links ? <LinkedSkills items={stack.items} onNavigate={onNavigate} />
          : <TerminalBranchTree branches={stack.items.map((label) => ({ label }))} />
      ) : null}
      {stack.sections.map((section, index) => {
        const sectionTitleId = `${contentId}-section-${index + 1}`;
        return (
          <section className="skill-stack-group" aria-labelledby={sectionTitleId} key={section.label}>
            <h4 id={sectionTitleId} className="signal-fuzz">{section.label}</h4>
            {links ? <LinkedSkills items={section.items} onNavigate={onNavigate} />
              : <TerminalBranchTree branches={section.items.map((label) => ({ label }))} />}
          </section>
        );
      })}
    </div>
  );
}

type SkillStackCardProps = Readonly<{
  stack: SkillStack;
  idPrefix?: string;
  onNavigate?: SkillNavigation;
  onOpen?: (stackId: string, trigger: HTMLElement) => void;
}>;

/** The canonical skill card; Search uses a unique ID scope and native disclosure. */
export function SkillStackCard({ stack, idPrefix = "skill-stack", onOpen, onNavigate }: SkillStackCardProps) {
  const titleId = `${idPrefix}-title-${stack.id}`;
  const contentId = `${idPrefix}-content-${stack.id}`;
  return (
    <article
      aria-labelledby={titleId}
      className="card skill-stack-card"
      data-skill-stack-id={stack.id}
      id={`${idPrefix}-${stack.id}`}
    >
      <div className="card-body skill-stack-card-body">
        <div className="row justify-content-center stack-icon signal-fuzz">
          <LegacyIcon name={iconByStackId[stack.id]} />
        </div>
        <h3 className="card-title tools-card-title row justify-content-center" id={titleId}>
          {stack.title}
        </h3>
        <details className="skill-stack-disclosure">
          <summary
            aria-controls={contentId}
            onClick={onOpen ? (event) => {
              event.preventDefault();
              event.currentTarget.parentElement?.removeAttribute("open");
              onOpen(stack.id, event.currentTarget);
            } : undefined}
          >
            <span>Read More</span>
            <span className="skill-stack-summary-context"> about {stack.title}</span>
          </summary>
          <SkillStackContent stack={stack} contentId={contentId} links={!onOpen} onNavigate={onNavigate} />
        </details>
      </div>
    </article>
  );
}

export default function SkillStacks() {
  const [selectedStackId, setSelectedStackId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const selectedStack = useMemo(
    () => skillStacks.find(({ id }) => id === selectedStackId) ?? null,
    [selectedStackId],
  );

  const dismiss = useDialogMotion(dialogRef, Boolean(selectedStack));
  const closeSkillStack = useCallback(() => dismiss(() => setSelectedStackId(null)), [dismiss]);

  const followSkill: SkillNavigation = (event) => {
    if (!selectProjects(event, selectedStackId)) return;
    // The link selected a different section. Restore focus at the new evidence
    // instead of returning to a disclosure that is now below the viewport.
    returnFocusRef.current = document.getElementById(projectsTitle);
    closeSkillStack();
  };

  const openSkillStack = (stackId: string, trigger: HTMLElement) => {
    returnFocusRef.current = trigger;
    setSelectedStackId(stackId);
  };

  useEffect(() => {
    for (const disclosure of sectionRef.current?.querySelectorAll<HTMLDetailsElement>(
      ".skill-stack-disclosure[open]",
    ) ?? []) {
      disclosure.removeAttribute("open");
    }
  }, []);

  useEffect(() => {
    if (!selectedStack) return;

    const dialog = dialogRef.current;
    const focusableSelector = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])",
      "[tabindex]:not([tabindex='-1'])",
      "[contenteditable='true']",
    ].join(",");
    const focusableElements = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>(focusableSelector) ?? [],
    ).filter((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true");

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSkillStack();
        return;
      }

      if (event.key !== "Tab" || !dialog) return;
      const elements = focusableElements();
      if (elements.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || active === dialog || !dialog.contains(active))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (dialog && !dialog.contains(event.target as Node)) {
        (focusableElements()[0] ?? dialog).focus({ preventScroll: true });
      }
    };

    document.body.classList.add("resume-modal-open");
    document.body.classList.add("skill-stack-modal-open");
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("focusin", handleFocusIn);
    const focusFrame = window.requestAnimationFrame(() => dialog?.focus({ preventScroll: true }));

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("focusin", handleFocusIn);
      document.body.classList.remove("resume-modal-open");
      document.body.classList.remove("skill-stack-modal-open");
      const returnFocus = returnFocusRef.current;
      returnFocusRef.current = null;
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [closeSkillStack, selectedStack]);

  return (
    <>
      <section ref={sectionRef} className="container skill-stacks-section" aria-labelledby="skill-stacks-title">
        <h2 className="text-center skill-stack-heading" id="skill-stacks-title">Skill Stacks</h2>
        <div className="skill-stack-grid" id="skill-stacks-grid">
          {skillStacks.map((stack) => (
            <SkillStackCard stack={stack} onOpen={openSkillStack} key={stack.id} />
          ))}
        </div>
      </section>

      <div
        className="modal resume-modal skill-stack-modal"
        role="presentation"
        hidden={!selectedStack}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeSkillStack();
        }}
      >
        {selectedStack ? (
          <div
            ref={dialogRef}
            className="modal-content skill-stack-modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`skill-stack-modal-title-${selectedStack.id}`}
            aria-keyshortcuts="Escape"
            tabIndex={-1}
          >
            <button type="button" className="modal-dismiss" onClick={closeSkillStack}>Close</button>
            <h3 id={`skill-stack-modal-title-${selectedStack.id}`}>{selectedStack.title}</h3>
            <SkillStackContent
              stack={selectedStack}
              links
              onNavigate={followSkill}
              contentId={`skill-stack-modal-content-${selectedStack.id}`}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
