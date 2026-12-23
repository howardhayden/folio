"use client";

import { createPortal } from "react-dom";
import { useFog } from "../components/useFog";
import { useDialogMotion } from "../components/DisclosureMotion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type Ref,
  type SyntheticEvent,
} from "react";
import {
  LATTICE_INPUT_SAFETY_LIMIT,
  countLatticeWords,
  LATTICE_WORD_LIMIT,
  validateLatticeInput,
} from "./lattice/inputPolicy.js";
import {
  LLAMA_3_3_PUBLIC_TERMS,
} from "./lattice/publicTerms.js";
import {
  LatticeRemoteError,
  requestRemoteLattice,
} from "./lattice/remoteRequest.js";
import { mayRevealLatticeOutput } from "./lattice/outputProtection.js";
import { projects } from "./projects.js";
import ProjectDescriptionDisclosure from "./ProjectDescriptionDisclosure";
import ProjectResources from "./ProjectResources";
import ProjectBrowser from "./ProjectBrowser";
import { TerminalProgressBar } from "../components/TerminalProgressBar";
import { RovingStateTabs, TerminalStateDiagram } from "./ChromebookManagementViews";
import { latticeServiceViewState } from "./lattice/serviceView.js";

type ProjectIconName =
  | "airplane-engines"
  | "tree"
  | "diagram-3"
  | "bricks"
  | "backpack4"
  | "pen-fill"
  | "archive";

const LATTICE_USE_CONFIRMATION_ERROR = "Confirm that you are authorized to send this source to the external service.";

function AirplaneEnginesIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-airplane-engines"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 0c-.787 0-1.292.592-1.572 1.151A4.35 4.35 0 0 0 6 3v3.691l-2 1V7.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.191l-1.17.585A1.5 1.5 0 0 0 0 10.618V12a.5.5 0 0 0 .582.493l1.631-.272.313.937a.5.5 0 0 0 .948 0l.405-1.214 2.21-.369.375 2.253-1.318 1.318A.5.5 0 0 0 5.5 16h5a.5.5 0 0 0 .354-.854l-1.318-1.318.375-2.253 2.21.369.405 1.214a.5.5 0 0 0 .948 0l.313-.937 1.63.272A.5.5 0 0 0 16 12v-1.382a1.5 1.5 0 0 0-.83-1.342L14 8.691V7.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v.191l-2-1V3c0-.568-.14-1.271-.428-1.849C9.292.591 8.787 0 8 0M7 3c0-.432.11-.979.322-1.401C7.542 1.159 7.787 1 8 1s.458.158.678.599C8.889 2.02 9 2.569 9 3v4a.5.5 0 0 0 .276.447l5.448 2.724a.5.5 0 0 1 .276.447v.792l-5.418-.903a.5.5 0 0 0-.575.41l-.5 3a.5.5 0 0 0 .14.437l.646.646H6.707l.647-.646a.5.5 0 0 0 .14-.436l-.5-3a.5.5 0 0 0-.576-.411L1 11.41v-.792a.5.5 0 0 1 .276-.447l5.448-2.724A.5.5 0 0 0 7 7z" />
    </svg>
  );
}

function TreeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-tree"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8.416.223a.5.5 0 0 0-.832 0l-3 4.5A.5.5 0 0 0 5 5.5h.098L3.076 8.735A.5.5 0 0 0 3.5 9.5h.191l-1.638 3.276a.5.5 0 0 0 .447.724H7V16h2v-2.5h4.5a.5.5 0 0 0 .447-.724L12.31 9.5h.191a.5.5 0 0 0 .424-.765L10.902 5.5H11a.5.5 0 0 0 .416-.777zM6.437 4.758A.5.5 0 0 0 6 4.5h-.066L8 1.401 10.066 4.5H10a.5.5 0 0 0-.424.765L11.598 8.5H11.5a.5.5 0 0 0-.447.724L12.69 12.5H3.309l1.638-3.276A.5.5 0 0 0 4.5 8.5h-.098l2.022-3.235a.5.5 0 0 0 .013-.507" />
    </svg>
  );
}

function Diagram3Icon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-diagram-3"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fillRule="evenodd"
        d="M6 3.5A1.5 1.5 0 0 1 7.5 2h1A1.5 1.5 0 0 1 10 3.5v1A1.5 1.5 0 0 1 8.5 6v1H14a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-1 0V8h-5v.5a.5.5 0 0 1-1 0V8h-5v.5a.5.5 0 0 1-1 0v-1A.5.5 0 0 1 2 7h5.5V6A1.5 1.5 0 0 1 6 4.5zM8.5 5a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5zM0 11.5A1.5 1.5 0 0 1 1.5 10h1A1.5 1.5 0 0 1 4 11.5v1A1.5 1.5 0 0 1 2.5 14h-1A1.5 1.5 0 0 1 0 12.5zm1.5-.5a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm4.5.5A1.5 1.5 0 0 1 7.5 10h1a1.5 1.5 0 0 1 1.5 1.5v1A1.5 1.5 0 0 1 8.5 14h-1A1.5 1.5 0 0 1 6 12.5zm1.5-.5a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm4.5.5a1.5 1.5 0 0 1 1.5-1.5h1a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5zm1.5-.5a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5z"
      />
    </svg>
  );
}

function BricksIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-bricks"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 .5A.5.5 0 0 1 .5 0h15a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5H14v2h1.5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5H14v2h1.5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5H.5a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5H2v-2H.5a.5.5 0 0 1-.5-.5v-3A.5.5 0 0 1 .5 6H2V4H.5a.5.5 0 0 1-.5-.5zM3 4v2h4.5V4zm5.5 0v2H13V4zM3 10v2h4.5v-2zm5.5 0v2H13v-2zM1 1v2h3.5V1zm4.5 0v2h5V1zm6 0v2H15V1zM1 7v2h3.5V7zm4.5 0v2h5V7zm6 0v2H15V7zM1 13v2h3.5v-2zm4.5 0v2h5v-2zm6 0v2H15v-2z" />
    </svg>
  );
}

function Backpack4Icon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-backpack4"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 9.5a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5zm1 .5v3h6v-3h-1v.5a.5.5 0 0 1-1 0V10z" />
      <path d="M8 0a2 2 0 0 0-2 2H3.5a2 2 0 0 0-2 2v1c0 .52.198.993.523 1.349A.5.5 0 0 0 2 6.5V14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6.5a.5.5 0 0 0-.023-.151c.325-.356.523-.83.523-1.349V4a2 2 0 0 0-2-2H10a2 2 0 0 0-2-2m0 1a1 1 0 0 0-1 1h2a1 1 0 0 0-1-1M3 14V6.937q.24.062.5.063h4v.5a.5.5 0 0 0 1 0V7h4q.26 0 .5-.063V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1m9.5-11a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
    </svg>
  );
}

function PenFillIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-pen-fill"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m13.498.795.149-.149a1.207 1.207 0 1 1 1.707 1.708l-.149.148a1.5 1.5 0 0 1-.059 2.059L4.854 14.854a.5.5 0 0 1-.233.131l-4 1a.5.5 0 0 1-.606-.606l1-4a.5.5 0 0 1 .131-.232l9.642-9.642a.5.5 0 0 0-.642.056L6.854 4.854a.5.5 0 1 1-.708-.708L9.44.854A1.5 1.5 0 0 1 11.5.796a1.5 1.5 0 0 1 1.998-.001" />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      fill="currentColor"
      className="bi bi-archive"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 2a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1v7.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 1 12.5V5a1 1 0 0 1-1-1zm2 3v7.5A1.5 1.5 0 0 0 3.5 14h9a1.5 1.5 0 0 0 1.5-1.5V5zm13-3H1v2h14zM5 7.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5" />
    </svg>
  );
}

function ProjectIcon({ icon }: { icon: ProjectIconName }) {
  switch (icon) {
    case "airplane-engines":
      return <AirplaneEnginesIcon />;

    case "tree":
      return <TreeIcon />;

    case "diagram-3":
      return <Diagram3Icon />;

    case "bricks":
      return <BricksIcon />;

    case "backpack4":
      return <Backpack4Icon />;

    case "pen-fill":
      return <PenFillIcon />;

    case "archive":
      return <ArchiveIcon />;

    default: {
      const exhaustiveCheck: never = icon;
      return exhaustiveCheck;
    }
  }
}

function projectHeadingId(name: string, prefix = "project") {
  return `${prefix}-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

type ResumeProject = (typeof projects)[number];

type ResumeProjectCardProps = Readonly<{
  project: ResumeProject;
  highlightLabel?: string;
  reading?: string;
  headingPrefix?: string;
  disclosureId?: string;
  latticeLaunchRef?: Ref<HTMLAnchorElement>;
  onLatticeLaunch?: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
  onNavigate?: (event: ReactMouseEvent<HTMLAnchorElement>, href: string) => void;
}>;

/** The canonical Resume project card, shared verbatim with Resume Search. */
export function ResumeProjectCard({
  project,
  highlightLabel,
  reading,
  headingPrefix = "project",
  disclosureId = project.id,
  latticeLaunchRef,
  onLatticeLaunch,
  onNavigate,
}: ResumeProjectCardProps) {
  const headingId = projectHeadingId(project.name, headingPrefix);
  const latticeProject = "interaction" in project && project.interaction === "lattice-demo";
  const linksToAuthoritativeSource = "resumeCardLink" in project
    && project.resumeCardLink === "authoritative-source";
  const cardHref = linksToAuthoritativeSource ? project.url : project.canonicalPath;

  return (
    <article className="card" aria-labelledby={headingId}>
      <div className="card-body">
        <div className="row justify-content-center">
          {latticeProject && onLatticeLaunch ? (
            <a
              ref={latticeLaunchRef}
              className="tool-icon project-modal-trigger signal-fuzz"
              data-lattice-launch="text-to-lattice"
              href="/projects/lattice/text-to-lattice/"
              aria-label="Use Text to Lattice"
              aria-haspopup="dialog"
              aria-controls="lattice-demo-dialog"
              onClick={onLatticeLaunch}
            >
              <ProjectIcon icon={project.icon as ProjectIconName} />
              <span>Use Text to Lattice</span>
            </a>
          ) : latticeProject ? (
            <a
              className="tool-icon project-modal-trigger signal-fuzz"
              href="/projects/lattice/text-to-lattice/"
              aria-label="Open Text to Lattice"
              onClick={(event) => onNavigate?.(event, "/projects/lattice/text-to-lattice/")}
            >
              <ProjectIcon icon={project.icon as ProjectIconName} />
            </a>
          ) : linksToAuthoritativeSource ? (
            <a
              className="tool-icon signal-fuzz"
              href={cardHref}
              aria-label={`Open ${project.name} authoritative source`}
              onClick={(event) => onNavigate?.(event, cardHref)}
            >
              <ProjectIcon icon={project.icon as ProjectIconName} />
            </a>
          ) : (
            <span className="tool-icon signal-fuzz" aria-hidden="true">
              <ProjectIcon icon={project.icon as ProjectIconName} />
            </span>
          )}
        </div>

        <h3 className="card-title tools-card-title project-card-title row justify-content-center" id={headingId}>
          <a
            className="signal-fuzz"
            href={cardHref}
            onClick={(event) => onNavigate?.(event, cardHref)}
          >
            {project.name}
          </a>
        </h3>

        <ProjectDescriptionDisclosure
          hook={reading ?? project.summary[0]}
          paragraph={project.summary[1]}
          projectId={disclosureId}
          projectName={project.name}
          projectSlug={project.slug}
          technologies={project.technologies}
        />

        <ProjectResources projectName={project.name} highlightLabel={highlightLabel} resources={project.resources ?? []} />

        <p className="card-text">
          <small>{linksToAuthoritativeSource
            ? <a href={project.canonicalPath} aria-label={project.name + " project record, " + project.publication.label}>{project.publication.label}</a>
            : project.publication.label}</small>
        </p>
      </div>
    </article>
  );
}

type LatticeResult = Awaited<ReturnType<typeof requestRemoteLattice>>;
type LatticeView = "api" | "diagram" | "network";
type LatticePhase = "idle" | "ready" | "validating" | "submitting" | "processing" | "success" | "canceling" | "error";

function latticeOutcomeLabel(result: LatticeResult | null) {
  if (!result) return "";
  if (result.status === "translated") return "Latticed text";
  if (result.status === "conformant-for-context") return "Source fits this context";
  if (result.status === "unable-to-attempt") return "No Latticed result";
  return "Review needed";
}

function latticeResultAnnouncement(result: LatticeResult) {
  const register = result.layerLabel?.trim();
  return `Result ready. ${latticeOutcomeLabel(result)}.${register ? ` Register: ${register}.` : ""}`;
}

function isLatticeInputFailure(error: unknown) {
  if (!(error instanceof RangeError)) return false;
  return /^(?:This browser cannot safely segment Text to Lattice input\.|Text to Lattice input |Enter text with at least one word|Text to Lattice accepts up to |Text to Lattice cannot safely split |Text to Lattice supports at most |Text to Lattice cannot safely model |Text to Lattice could not create a safe work unit|Text to Lattice could not fit every exact literal)/u.test(error.message);
}

function latticeInputFailureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (/at least one word/iu.test(message)) {
    return "Enter at least one word.";
  }
  if (/accepts up to 700 words|words or fewer/iu.test(message)) {
    return `Keep the source to ${LATTICE_WORD_LIMIT} words or fewer.`;
  }
  if (/12,000-character safety limit|characters or fewer/iu.test(message)) {
    return `Keep the source to ${LATTICE_INPUT_SAFETY_LIMIT.toLocaleString("en-US")} characters or fewer.`;
  }
  if (/too many separate exact literals|more than twenty-four separate exact literals/iu.test(message)) {
    return "This source is too complex for one run. Shorten it and try again.";
  }
  if (/too many bounded passages|supports at most .*passages/iu.test(message)) {
    return "This source is too complex for one run. Shorten it and try again.";
  }
  if (/bounded work groups|too (?:large|structurally dense)/iu.test(message)) {
    return "This source is too complex for one run. Shorten it and try again.";
  }
  if (/control|unicode|noncharacter|direction|grapheme|character sequence|word-like token|invisible formatting|segment/iu.test(message)) {
    return "This source contains unsupported characters or formatting. Remove them and try again.";
  }
  return "This source cannot be processed safely.";
}

function latticeFailureMessage(error: unknown) {
  if (isLatticeInputFailure(error)) return latticeInputFailureMessage(error);
  if (error instanceof LatticeRemoteError) {
    if (error.code === "visitor_session_required") {
      return "The external provider did not receive your text because hah.dev could not establish its private daily-limit cookie. Allow site cookies for hah.dev, then submit again only if you choose.";
    }
    if (error.code === "input_too_large") {
      return "This source is too large for one request. Split it at a paragraph or sentence, then submit one section at a time.";
    }
    if (error.code === "invalid_request") {
      return "The service rejected this source. Review the limits and submit again only if you choose.";
    }
    if (error.code === "rate_limited") {
      const retry = error.retryAfterSeconds === null ? "later" : `in ${error.retryAfterSeconds} seconds`;
      return `Text to Lattice is at capacity. You can make a new submission ${retry}.`;
    }
    if (error.code === "client_timeout" || error.code === "upstream_timeout") {
      return "The transformation timed out. For a longer passage, split at a paragraph and submit one section at a time. hah.dev keeps no partial result.";
    }
    if (error.code === "network_failure" || error.code === "upstream_unavailable") {
      return "The request could not complete and may have reached the configured external service. hah.dev does not retain your sample or result. Submit again only if you choose.";
    }
    if (error.code === "malformed_upstream_response" || error.code === "invalid_response") {
      return "The external service returned a result that hah.dev could not safely display. hah.dev does not retain your sample or result.";
    }
  }
  return "Text to Lattice could not finish. The request may have reached the configured external service; hah.dev does not retain your sample or result.";
}

function LatticeServiceDiagram({ state }: Readonly<{
  state: ReturnType<typeof latticeServiceViewState>;
}>) {
  const tone = (stepId: string) => state.stepId === stepId ? state.tone : "storm-gray";
  const center = (line: string, width = 31) => line.padStart(line.length + Math.floor((width - line.length) / 2)).padEnd(width);
  const stages: ReadonlyArray<readonly [string, string[]]> = [
    ["prepare", ["Bind source integrity"]],
    ["analysis", ["Analyze", "Qwen · Parasail"]],
    ["draft", ["Draft", "Qwen · Parasail"]],
    ["bind", ["Bind candidate integrity"]],
    ["verify", ["Verify", "Llama · CoreWeave"]],
    ["repair", ["Repair / regenerate if needed", "Revisit earlier checks"]],
    ["certify", ["Certify when needed", "Llama · CoreWeave"]],
  ];
  const node = (stepId: string, lines: string[]) => (
    <span className={`lattice-service-state teaching-manifest-entry--${tone(stepId)}`}>
      {"┌─────────────────────────────────┐\n"}
      {lines.map((line) => (
        <span key={line}>{"│ "}<span className="lattice-state-text signal-fuzz">{center(line)}</span>{" │\n"}</span>
      ))}
      {"└─────────────────────────────────┘"}
    </span>
  );
  return (
    <TerminalStateDiagram
      caption={<>Server pipeline<small>Current phase: {state.label}</small></>}
      description={`Current phase: ${state.label}. The browser checks source and consent, then sends a content-free cookie setup and one text request to hah.dev. The server reports its actual phase through that request: source integrity, Parasail analysis and drafting, candidate integrity, CoreWeave verification, bounded repair and certification when needed. The browser receives a checked result or a finite error. Phase names contain no source or generated text.`}
      diagramClassName="lattice-service-diagram"
    >
      <span className={`lattice-service-state teaching-manifest-entry--${tone("input")}`}>
        <span className="lattice-state-text signal-fuzz">{center("Browser · source + consent", 35)}</span>
      </span>
      {"\n"}
      <span className={`lattice-service-state teaching-manifest-entry--${tone("submit")}`}>
        <span className="lattice-state-text signal-fuzz">{center("hah.dev · setup + request", 35)}</span>
      </span>
      {"\n                 │\n                 ▼\n"}
      <span className={`lattice-service-state teaching-manifest-entry--${tone("service")}`}>
        <span className="lattice-state-text signal-fuzz">{center("SERVER · Hugging Face / OpenRouter", 35)}</span>
      </span>
      {"\n\n"}
      {stages.map(([stepId, lines], index) => (
        <span key={stepId}>
          {node(stepId, lines)}
          {index < 6 ? "\n                 │\n                 ▼\n" : ""}
        </span>
      ))}
      {"\n                 │\n                 ▼\n"}
      <span className={`lattice-service-state teaching-manifest-entry--${tone("result")}`}>
        <span className="lattice-state-text signal-fuzz">{center("Browser · result or error", 35)}</span>
      </span>
    </TerminalStateDiagram>
  );
}

const networkSteps = [
  {
    id: "page", label: "Open page", route: ["pages", "delivery", "policy", "rules", "browser"],
    explanation: "GitHub Pages serves the résumé. The page Worker tells your browser it can send API requests only to hah.dev. While you type, the passage stays on your device.",
  },
  {
    id: "limits", label: "Check limits", route: ["browser", "exchange", "api", "claim", "counter"],
    explanation: "When you confirm and submit, the browser sets up a cookie without text, then sends your passage. The API Worker checks the request. All locations share one daily counter, so only one request gets the last place. A full or unavailable counter stops work before any paid model call.",
  },
  {
    id: "models", label: "Use models", route: ["api", "admitted", "router", "fork", "qwen", "llama"],
    explanation: "Once admitted, the API Worker sends the passage through Hugging Face and OpenRouter. Qwen drafts new wording. Llama checks it against your source. If a draft changes an obligation, the Worker can send it back for repair.",
  },
  {
    id: "result", label: "Return result", route: ["api", "exchange", "browser"],
    explanation: "The API Worker checks that the reply has the expected parts and fits the size limit. Your browser can show a checked rewrite, your original if it already fits, a draft marked for human review, or a reason the service withheld the text.",
  },
];

function LatticeNetworkDiagram({ active }: { active: boolean }) {
  const [requestedStep, setStep] = useState(networkSteps[0]);
  const { shown: step, icing } = useFog(requestedStep, !active);
  const node = (area: string, name: string, detail: string) => (
    <div className="lattice-map-node" style={{ gridArea: area }} data-traced={step.route.includes(area)}>
      <strong>{name}</strong><small>{detail}</small>
    </div>
  );
  const edge = (area: string, arrow: string, label?: string) => (
    <span className="lattice-map-edge" style={{ gridArea: area }} data-traced={step.route.includes(area)}>
      {arrow}{label && <small>{label}</small>}
    </span>
  );
  return (
    <figure className="lattice-network-figure" tabIndex={0} aria-labelledby="lattice-network-title">
      <figcaption id="lattice-network-title">Where your text goes</figcaption>
      <p>Edge Workers are small programs that Cloudflare can run close to visitors. These two run on demand, so hah.dev can offer this tool without keeping an API server running.</p>
      <RovingStateTabs
        className="lattice-map-steps"
        idPrefix="lattice-map-step"
        items={networkSteps}
        label="Trace an example request"
        onSelect={(id) => {
          const next = networkSteps.find((item) => item.id === id);
          if (next) setStep(next);
        }}
        panelId="lattice-map-step-panel"
        selected={requestedStep.id}
      />
      <div id="lattice-map-step-panel" role="tabpanel" aria-labelledby={`lattice-map-step-${requestedStep.id}-tab`}
        className={active ? "shelf-fog" : undefined} data-icing={icing || undefined} aria-busy={icing}>
        <p className="lattice-map-explanation">{step.explanation}</p>
        <div className="lattice-map-grid" role="img" aria-label="GitHub Pages delivers the page through Cloudflare’s page Worker to your browser. Your browser exchanges text and results only with the API Worker on hah.dev. The API Worker checks a shared counter that holds no passage text. Only admitted requests reach Hugging Face and OpenRouter, which route drafting to Qwen on Parasail and review to Llama on CoreWeave. The result returns through the API Worker to your browser.">
          {node("pages", "GitHub Pages", "Serves the résumé")}
          {edge("delivery", "→")}
          {node("policy", "Page Worker", "Cloudflare · sets browser rules")}
          {edge("rules", "↓", "page + rules")}
          {node("browser", "Your browser", "Holds your passage as you type")}
          {edge("exchange", "↕", "passage / result")}
          {node("counter", "Shared daily counter", "Full or unavailable → stop here")}
          {edge("claim", "↔")}
          {node("api", "API Worker", "Cloudflare · checks each request")}
          {edge("admitted", "↕", "admitted work")}
          {node("router", "Hugging Face → OpenRouter", "Routes the Worker’s model calls")}
          <span className="lattice-map-fork" style={{ gridArea: "fork" }} data-traced={step.route.includes("fork")} />
          {node("qwen", "Qwen · Parasail", "Analyzes and drafts")}
          {node("llama", "Llama · CoreWeave", "Reviews the meaning")}
        </div>
      </div>
      <p className="chromebook-view-note"><a href="/documentation/text-to-lattice/evidence.html#edge-release-verification">See which page and Worker versions served the browser tests</a>.</p>
    </figure>
  );
}

function latticeFindingMessage(finding: { id: string }) {
  const id = finding.id.toLowerCase();
  if (/(?:unsupported|addition|added-meaning)/u.test(id)) {
    return "The draft added meaning that was not in the source.";
  }
  if (/(?:language-support|language-unsupported)/u.test(id)) {
    return "This language could not be checked reliably.";
  }
  if (/(?:register|layer|plan-fit|conformance)/u.test(id)) {
    return "The selected register did not fit every passage.";
  }
  if (/(?:literal|boundary|structure|bidi|unicode|control)/u.test(id)) {
    return "Some exact wording or structure was not preserved.";
  }
  if (/(?:not-material|materiality)/u.test(id)) {
    return "A passage did not change enough to count as Latticed.";
  }
  if (/(?:context|capacity|size|expanded|growth|coverage|unavailable|incomplete)/u.test(id)) {
    return "The full text could not be checked in this run.";
  }
  if (/(?:atom|meaning|semantic|missing|omission|fidelity)/u.test(id)) {
    return "Some source meaning was not preserved.";
  }
  return "The result needs further review.";
}

function latticeVisibleFindings(result: LatticeResult): string[] {
  const findings = result.findings as ReadonlyArray<{ id: string }>;
  return [...new Set<string>(findings.map(latticeFindingMessage))].slice(0, 5);
}

const subscribeDocument = () => () => {};
const onClient = () => true;
const onServer = () => false;

export default function ResumeProjects() {
  const mounted = useSyncExternalStore(subscribeDocument, onClient, onServer);
  const [latticeOpen, setLatticeOpen] = useState(false);
  const [latticeInput, setLatticeInput] = useState("");
  const [latticeUseConfirmed, setLatticeUseConfirmed] = useState(false);
  const [latticeError, setLatticeError] = useState("");
  const [latticeInputInvalid, setLatticeInputInvalid] = useState(false);
  const [latticeResult, setLatticeResult] = useState<LatticeResult | null>(null);
  const [latticePhase, setLatticePhase] = useState<LatticePhase>("idle");
  // A direct map link opens straight into its destination. Subsequent tab
  // choices update the tab stop immediately and exchange views under the fog.
  const [tab, setTab] = useState<{ id: LatticeView; direct: boolean }>({ id: "api", direct: true });
  const setLatticeView = (id: LatticeView) => setTab({ id, direct: false });
  const { shown: latticeView, icing } = useFog(tab.id, tab.direct || !latticeOpen);
  const [latticeLastActivePhase, setLatticeLastActivePhase] = useState<LatticePhase | null>(null);
  const [latticeServicePhase, setLatticeServicePhase] = useState<string | null>(null);
  const latticeDialogRef = useRef<HTMLDivElement>(null);
  const latticeInputRef = useRef<HTMLTextAreaElement>(null);
  const latticeOutputRef = useRef<HTMLElement>(null);
  const latticeOutputRefreshRef = useRef<(() => void) | null>(null);
  const latticeTriggerRef = useRef<HTMLAnchorElement | null>(null);
  const latticeDirectLaunchRef = useRef<HTMLAnchorElement | null>(null);
  const latticeCancelButtonRef = useRef<HTMLButtonElement>(null);
  const latticeCloseRef = useRef<() => void>(() => {});
  const latticeAbortRef = useRef<AbortController | null>(null);
  const latticeJobRef = useRef(0);
  const latticeMountedRef = useRef(true);
  const latticePhaseRef = useRef<LatticePhase>(latticePhase);
  const latticeResultRef = useRef<LatticeResult | null>(latticeResult);
  const wordCount = countLatticeWords(latticeInput);
  const busy = ["validating", "submitting", "processing", "canceling"].includes(latticePhase);
  const taskContinuesWhileClosed = busy;
  const overLimit = wordCount > LATTICE_WORD_LIMIT;
  const serviceState = latticeServiceViewState({
    phase: latticePhase,
    lastActivePhase: latticeLastActivePhase,
    hasError: Boolean(latticeError),
    resultStatus: latticeResult?.status ?? null,
    servicePhase: latticeServicePhase,
  });
  const progressText = serviceState.label;
  const primaryUnavailable = busy || latticeInputInvalid || wordCount === 0 || overLimit || !latticeUseConfirmed;

  useLayoutEffect(() => {
    latticePhaseRef.current = latticePhase;
  }, [latticePhase]);

  useLayoutEffect(() => {
    latticeResultRef.current = latticeResult;
    if (!latticeResult) return;

    const output = latticeOutputRef.current;
    if (!output || output.closest("[hidden]")) return;
    output.scrollIntoView({ block: "nearest" });
    output.focus({ preventScroll: true });
  }, [latticeResult]);

  const cancelLattice = useCallback(() => {
    const controller = latticeAbortRef.current;
    if (!controller || !latticeMountedRef.current) return;
    setLatticePhase("canceling");
    controller.abort(new DOMException("Text to Lattice was canceled.", "AbortError"));
  }, []);

  useEffect(() => {
    latticeMountedRef.current = true;
    return () => {
      latticeMountedRef.current = false;
      latticeJobRef.current += 1;
      const controller = latticeAbortRef.current;
      latticeAbortRef.current = null;
      controller?.abort();
      if (latticeInputRef.current) latticeInputRef.current.value = "";
      latticeInputRef.current = null;
      latticeDialogRef.current = null;
      latticeOutputRef.current = null;
      latticeTriggerRef.current = null;
      latticeDirectLaunchRef.current = null;
    };
  }, []);

  const dismiss = useDialogMotion(latticeDialogRef, latticeOpen);
  const closeLattice = useCallback(() => {
    // Closing is visibility-only. Cancel and Start over are the explicit
    // teardown controls; input, active work, and any eventual result remain
    // mounted for the next open.
    dismiss(() => setLatticeOpen(false));
  }, [dismiss]);

  useEffect(() => {
    latticeCloseRef.current = closeLattice;
    return () => { latticeCloseRef.current = () => {}; };
  }, [closeLattice]);

  useEffect(() => {
    if (!latticeOpen) return;

    const previousOverflow = document.body.style.overflow;
    const dialog = latticeDialogRef.current;
    const focusableSelector = [
      "a[href]",
      "button:not([disabled])",
      "input:not([disabled])",
      "select:not([disabled])",
      "summary",
      "textarea:not([disabled])",
      "[tabindex]:not([tabindex='-1'])",
    ].join(",");
    const focusableElements = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>(focusableSelector) ?? [],
    ).filter((element) => element.tabIndex >= 0 && !element.closest("[hidden], [aria-hidden='true']") && element.getClientRects().length > 0);
    let containmentFrame = 0;
    const preferredFocusTarget = () => {
      const phase = latticePhaseRef.current;
      const result = latticeResultRef.current;
      if (["validating", "submitting", "processing", "canceling"].includes(phase)) {
        const cancel = latticeCancelButtonRef.current;
        if (cancel?.isConnected && !cancel.disabled) return cancel;
      }
      const diagram = dialog?.querySelector<HTMLElement>(".lattice-service-view:not([hidden]) figure");
      if (diagram) return diagram;
      if (result && latticeOutputRef.current && !latticeOutputRef.current.closest("[hidden]")) return latticeOutputRef.current;
      const input = latticeInputRef.current;
      if (input && !input.disabled) return input;
      return dialog;
    };
    const containFocus = () => {
      if (!dialog) return;
      const active = document.activeElement;
      const activeIsUsable = active instanceof HTMLElement
        && dialog.contains(active)
        && !active.closest("[hidden], [aria-hidden='true']")
        && active.getClientRects().length > 0
        && !active.matches(":disabled, [hidden], [aria-hidden='true'], [tabindex='-1']");
      const preferred = preferredFocusTarget();
      if (activeIsUsable || active === preferred) return;
      preferred?.focus({ preventScroll: true });
    };
    const scheduleFocusContainment = () => {
      window.cancelAnimationFrame(containmentFrame);
      containmentFrame = window.requestAnimationFrame(containFocus);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        latticeCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !dialog) return;
      const elements = focusableElements();
      if (elements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (dialog && !dialog.contains(event.target as Node)) {
        (focusableElements()[0] ?? dialog).focus();
      }
    };

    document.body.classList.add("resume-modal-open");
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("focusin", handleFocusIn);
    const focusObserver = new MutationObserver(scheduleFocusContainment);
    if (dialog) {
      focusObserver.observe(dialog, {
        attributes: true,
      attributeFilter: ["aria-hidden", "disabled", "hidden", "tabindex", "open"],
        childList: true,
        subtree: true,
      });
    }
    const focusFrame = window.requestAnimationFrame(containFocus);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.cancelAnimationFrame(containmentFrame);
      focusObserver.disconnect();
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("focusin", handleFocusIn);
      document.body.classList.remove("resume-modal-open");
      document.body.style.overflow = previousOverflow;
      const trigger = latticeTriggerRef.current;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [latticeOpen]);

  useEffect(() => {
    if (!latticeOpen) return;
    const output = latticeOutputRef.current;
    let revealFrame = 0;
    let printScreenTimer = 0;
    let shieldUntil = 0;
    let printing = false;
    const shield = () => {
      window.cancelAnimationFrame(revealFrame);
      output?.setAttribute("data-shielded", "true");
    };
    const reveal = () => {
      window.cancelAnimationFrame(revealFrame);
      window.clearTimeout(printScreenTimer);
      const remainingShieldTime = Math.max(0, shieldUntil - Date.now());
      if (!mayRevealLatticeOutput({
        documentHidden: document.hidden,
        windowFocused: document.hasFocus(),
        printing,
        now: Date.now(),
        shieldUntil,
      })) {
        shield();
        if (remainingShieldTime > 0) {
          printScreenTimer = window.setTimeout(reveal, remainingShieldTime + 16);
        }
        return;
      }
      revealFrame = window.requestAnimationFrame(() => {
        if (mayRevealLatticeOutput({
          documentHidden: document.hidden,
          windowFocused: document.hasFocus(),
          printing,
          now: Date.now(),
          shieldUntil,
        })) {
          output?.removeAttribute("data-shielded");
        } else {
          shield();
        }
      });
    };
    const handleVisibility = () => {
      if (document.hidden) shield();
      else reveal();
    };
    const handlePrintScreen = (event: KeyboardEvent) => {
      if (event.key !== "PrintScreen") return;
      shieldUntil = Math.max(shieldUntil, Date.now() + 1_500);
      shield();
      window.clearTimeout(printScreenTimer);
      printScreenTimer = window.setTimeout(reveal, 1_516);
    };
    const handleBeforePrint = () => {
      printing = true;
      shield();
    };
    const handleAfterPrint = () => {
      printing = false;
      reveal();
    };

    window.addEventListener("blur", shield);
    window.addEventListener("focus", reveal);
    window.addEventListener("pageshow", reveal);
    window.addEventListener("beforeprint", handleBeforePrint);
    window.addEventListener("afterprint", handleAfterPrint);
    document.addEventListener("focusin", reveal);
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("keydown", handlePrintScreen, true);
    document.addEventListener("keyup", handlePrintScreen, true);
    latticeOutputRefreshRef.current = reveal;
    handleVisibility();
    return () => {
      latticeOutputRefreshRef.current = null;
      window.cancelAnimationFrame(revealFrame);
      window.clearTimeout(printScreenTimer);
      window.removeEventListener("blur", shield);
      window.removeEventListener("focus", reveal);
      window.removeEventListener("pageshow", reveal);
      window.removeEventListener("beforeprint", handleBeforePrint);
      window.removeEventListener("afterprint", handleAfterPrint);
      document.removeEventListener("focusin", reveal);
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("keydown", handlePrintScreen, true);
      document.removeEventListener("keyup", handlePrintScreen, true);
      output?.setAttribute("data-shielded", "true");
    };
  }, [latticeOpen]);

  useEffect(() => {
    // Refresh on result arrival without recreating the protection controller
    // or resetting its active print/capture deadline.
    if (latticeOpen && latticeResult) latticeOutputRefreshRef.current?.();
  }, [latticeOpen, latticeResult]);

  const openLattice = useCallback((trigger: HTMLAnchorElement, view?: LatticeView) => {
    latticeTriggerRef.current = trigger;
    if (view) setTab({ id: view, direct: true });
    setLatticeOpen(true);
    setLatticePhase((current) => current === "idle" ? "ready" : current);
  }, []);

  const launchLattice = useCallback((event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) return;
    event.preventDefault();
    openLattice(event.currentTarget);
  }, [openLattice]);

  useEffect(() => {
    function openFromLocation() {
      const url = new URL(window.location.href);
      if (url.searchParams.get("tool") === "text-to-lattice") {
        window.location.replace("/resume/#text-to-lattice");
        return;
      }
      const openNetwork = url.hash === "#text-to-lattice-network";
      if (url.hash !== "#text-to-lattice" && !openNetwork) return;
      const trigger = latticeDirectLaunchRef.current;
      if (!trigger) return;
      url.hash = "#project-lattice";
      window.history.replaceState(window.history.state, "", url);
      openLattice(trigger, openNetwork ? "network" : "api");
    }
    openFromLocation();
    window.addEventListener("hashchange", openFromLocation);
    return () => window.removeEventListener("hashchange", openFromLocation);
  }, [openLattice]);

  const updateLatticeInput = (value: string) => {
    setLatticeUseConfirmed(false);
    setLatticeLastActivePhase(null);
    setLatticeServicePhase(null);
    if (value.length > LATTICE_INPUT_SAFETY_LIMIT) {
      setLatticeResult(null);
      setLatticeError(`Keep the source to ${LATTICE_INPUT_SAFETY_LIMIT.toLocaleString("en-US")} characters or fewer.`);
      setLatticeInputInvalid(true);
      setLatticePhase("ready");
      return;
    }
    setLatticeInput(value);
    setLatticeResult(null);
    const nextCount = countLatticeWords(value);
    let validationError = "";
    if (nextCount > 0) {
      try {
        validateLatticeInput(value);
      } catch (error) {
        validationError = latticeInputFailureMessage(error);
      }
    }
    setLatticeError(validationError);
    setLatticeInputInvalid(Boolean(validationError));
    setLatticePhase("ready");
  };

  const executeLattice = async () => {
    if (latticeAbortRef.current) return;
    if (!latticeUseConfirmed) {
      setLatticeError(LATTICE_USE_CONFIRMATION_ERROR);
      setLatticeInputInvalid(false);
      return;
    }
    const jobId = latticeJobRef.current + 1;
    latticeJobRef.current = jobId;
    const controller = new AbortController();
    latticeAbortRef.current = controller;
    try {
      setLatticePhase("validating");
      setLatticeLastActivePhase("validating");
      setLatticeServicePhase(null);
      validateLatticeInput(latticeInput);
      setLatticeResult(null);
      setLatticeError("");
      setLatticeInputInvalid(false);
      const result = await requestRemoteLattice(latticeInput, {
        requestedMode: "auto",
        signal: controller.signal,
        onState: (phase: LatticePhase) => {
          if (!latticeMountedRef.current || latticeJobRef.current !== jobId) return;
          setLatticePhase(phase);
          setLatticeLastActivePhase(phase);
        },
        onServicePhase: (phase: string) => {
          if (!latticeMountedRef.current || latticeJobRef.current !== jobId || controller.signal.aborted) return;
          setLatticeServicePhase(phase);
        },
      });
      if (!latticeMountedRef.current || latticeJobRef.current !== jobId || controller.signal.aborted) return;
      setLatticeResult(result);
      setLatticePhase("success");
    } catch (error) {
      if (!latticeMountedRef.current || latticeJobRef.current !== jobId) return;
      if (controller.signal.aborted || error instanceof DOMException && error.name === "AbortError") {
        setLatticeResult(null);
        setLatticeError("Canceled. The request may already have reached the configured external service. hah.dev does not retain your sample or result.");
        setLatticeInputInvalid(false);
        setLatticePhase("ready");
        return;
      }
      setLatticeResult(null);
      setLatticeError(latticeFailureMessage(error));
      setLatticeInputInvalid(isLatticeInputFailure(error));
      setLatticePhase("error");
    } finally {
      if (latticeJobRef.current === jobId) latticeAbortRef.current = null;
    }
  };

  const runLattice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void executeLattice();
  };

  const startLatticeOver = () => {
    updateLatticeInput("");
    setLatticeUseConfirmed(false);
    setLatticePhase("ready");
    window.requestAnimationFrame(() => latticeInputRef.current?.focus({ preventScroll: true }));
  };

  const blockLatticeOutputTransfer = (event: SyntheticEvent<HTMLElement>) => {
    event.preventDefault();
    const nativeEvent = event.nativeEvent as Event & {
      clipboardData?: DataTransfer | null;
      dataTransfer?: DataTransfer | null;
    };
    nativeEvent.clipboardData?.clearData();
    nativeEvent.dataTransfer?.clearData();
  };

  // A fixed dialog must stay outside the filter applied to Timeline.
  const dialog = (
    <div
      className="modal resume-modal lattice-modal"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeLattice();
      }}
      hidden={!latticeOpen}
    >
      <div
        ref={latticeDialogRef}
        className="modal-content lattice-modal-content"
        id="lattice-demo-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lattice-demo-title"
        aria-describedby="lattice-demo-description lattice-processing-summary"
        aria-keyshortcuts="Escape"
        tabIndex={-1}
      >
        <h3 id="lattice-demo-title">Text to Lattice</h3>

        <RovingStateTabs
          className="chromebook-view-tabs"
          idPrefix="lattice-view"
          items={[{ id: "api", label: "Use the API" }, { id: "diagram", label: "Service diagram" }, { id: "network", label: "Network map" }]}
          label="Text to Lattice views"
          onSelect={(view) => { if (view === "api" || view === "diagram" || view === "network") setLatticeView(view); }}
          panelId="lattice-view-panel"
          selected={tab.id}
        />
        <span className="chromebook-visually-hidden" role="status" aria-live="polite">{progressText}</span>
        <div id="lattice-view-panel" role="tabpanel" aria-labelledby={`lattice-view-${tab.id}-tab`}
          className="shelf-fog" data-icing={icing || undefined} aria-busy={icing}
          aria-hidden={icing || undefined} inert={icing || undefined}>
        <div className="lattice-api-view" hidden={latticeView !== "api"}>

        <div className="lattice-modal-introduction">
          <p id="lattice-demo-description" className="lattice-modal-description">
            Enter up to {LATTICE_WORD_LIMIT} words. One model drafts and another checks the meaning against your source. Follow their progress in the terminal. It can show a rewrite, keep your original, flag a draft for review, or explain why it withheld the text.
          </p>
          <details className="lattice-disclosure">
            <summary id="lattice-processing-summary">External processing, privacy and limits</summary>
            <div className="lattice-disclosure-content">
          <p id="lattice-external-privacy" className="lattice-local-note">
            This text leaves hah.dev for processing by the configured external Hugging Face inference service only when you choose <strong>Process with external service</strong>. hah.dev does not retain your sample or result. Do not submit classified, controlled, privileged, export-controlled, operationally sensitive, or otherwise restricted information. <a href="/projects/lattice/text-to-lattice/#text-to-lattice-privacy">Privacy details</a>.
          </p>
          <p id="lattice-model-disclosure" className="lattice-local-note">
            Long passages can receive a third review when earlier checks find unresolved wording or meaning. A qualifying long job can run for up to 30 minutes, with five more minutes for browser setup and transfer.
            Model-assisted result: Qwen3-235B-A22B-Instruct-2507 drafts and Llama 3.3 70B Instruct checks through the configured external service. Hugging Face routes requests through OpenRouter to Parasail for the draft and CoreWeave for review. OpenRouter records metadata and may categorize prompts or retain content for safety or legal purposes. Hugging Face’s settings for this route are unknown. Parasail keeps serverless inputs and outputs through delivery and may retain masked operational metadata. Its terms exclude using that content to train its models. The standard DeepInfra route deletes ordinary inputs and outputs after inference, with support, legal and temporary caching exceptions. CoreWeave describes zero data retention by default for serverless inference. Optional tracing can record requests. The tracing setting for this route is unknown. External processing policies are separate from hah.dev’s application no-retention rule. Known limits: the models and automated checks can alter or omit meaning, introduce bias, or fail to catch unsafe content. Review every result before relying on it. <a href={LLAMA_3_3_PUBLIC_TERMS.licenseUrl}>Built with Llama</a>.
          </p>
          <p className="lattice-usage-note" id="lattice-demonstration-profile">
            Demonstration profile: after explicit confirmation, the browser sends one
            content-free cookie setup POST and then exactly one content-bearing POST to
            <code> /api/lattice</code>. Only the second includes your text or can initiate
            external-provider processing. The browser does not contact model providers directly,
            and a failed request is not retried automatically.
          </p>
          <p className="lattice-usage-note" id="lattice-usage-policy">
            Demonstration only: 30 content-bearing transformation requests are accepted globally
            per UTC day and 3 from one ordinary persistent browser cookie jar. hah.dev uses one
            opaque, HttpOnly quota cookie scoped only to <code>/api/lattice</code> until the next UTC
            day. It contains no submitted text or result. Blocking cookies can prevent submission.
            Clearing them can reset the browser count. The global limit still applies.
            Availability also depends on provider capacity.
          </p>
            </div>
          </details>
        </div>

        <form className="lattice-form" onSubmit={runLattice} noValidate>
          <div className="lattice-source-field">
            <label className="lattice-input-label" htmlFor="lattice-demo-input">
              Source text
            </label>
            <textarea
              ref={latticeInputRef}
              className="form-control shelf-search-entry resume-search-input lattice-input"
              id="lattice-demo-input"
              value={latticeInput}
              rows={1}
              dir="auto"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              disabled={busy}
              aria-describedby={`lattice-word-count${latticeInputInvalid && latticeError ? " lattice-input-error" : ""}`}
              aria-errormessage={latticeInputInvalid ? "lattice-input-error" : undefined}
              aria-invalid={latticeInputInvalid ? "true" : undefined}
              onChange={(event) => updateLatticeInput(event.currentTarget.value)}
            />
            <div className="lattice-input-meta">
              <small id="lattice-word-count" className={overLimit ? "text-red" : undefined}>{wordCount} of {LATTICE_WORD_LIMIT} words</small>
            </div>
          </div>
          <div className="lattice-use-confirmation">
            <input
              id="lattice-use-confirmation"
              type="checkbox"
              checked={latticeUseConfirmed}
              required
              disabled={busy || wordCount === 0 || overLimit || latticeInputInvalid}
              onChange={(event) => {
                const confirmed = event.currentTarget.checked;
                setLatticeUseConfirmed(confirmed);
                if (confirmed && latticeError === LATTICE_USE_CONFIRMATION_ERROR) setLatticeError("");
              }}
            />
            <label className="lattice-use-confirmation-label" htmlFor="lattice-use-confirmation">
              I confirm that this source is in one of the supported languages, I am authorized to send it through Hugging Face and OpenRouter to Parasail for generation and CoreWeave for review, and this conversion has a lawful purpose and will not materially further conduct prohibited by the Llama 3.3 Acceptable Use Policy or the service terms of Parasail, DeepInfra or CoreWeave.
            </label>
            <details className="lattice-disclosure lattice-use-confirmation-detail">
              <summary>Supported languages and use policies</summary>
              <small id="lattice-use-confirmation-detail" className="lattice-disclosure-content">
              Supported languages: English, German, French, Italian, Portuguese, Hindi, Spanish, and Thai. See the <a href={LLAMA_3_3_PUBLIC_TERMS.acceptableUseUrl}>Llama 3.3 Acceptable Use Policy</a>, <a href="https://www.parasail.io/legal/terms-of-service">Parasail terms of service</a>, <a href="https://deepinfra.com/terms">DeepInfra terms of service</a>, and <a href="https://docs.coreweave.com/policies/terms-of-service">CoreWeave terms of service</a>.
              </small>
            </details>
          </div>
          {latticeError ? (
            <p className="lattice-input-error" id="lattice-input-error" role="alert">
              {latticeError}{!latticeInputInvalid ? <> <a href="/projects/lattice/text-to-lattice/">Tool details</a>.</> : null}
            </p>
          ) : null}
          <div className="lattice-actions">
            <button className="lattice-run-button" type="submit" disabled={primaryUnavailable}>
              Process with external service
            </button>
            {latticeResult ? (
              <button className="lattice-cancel-button" type="button" onClick={startLatticeOver} disabled={busy}>
                Start over
              </button>
            ) : null}
          </div>
        </form>

        <div className={`lattice-progress teaching-manifest-entry--${serviceState.tone}`}>
          <span className="teaching-manifest-percent progress-label signal-fuzz" aria-hidden="true">{progressText}</span>
          <div
            role={busy ? "progressbar" : undefined}
            aria-label={busy ? "Request phase" : undefined}
            aria-valuetext={busy ? progressText : undefined}
          >
            <TerminalProgressBar percent={serviceState.widthPercent} />
          </div>
        </div>

        <section
          ref={latticeOutputRef}
          className="lattice-output"
          aria-labelledby="lattice-output-title"
          tabIndex={-1}
          onCopy={blockLatticeOutputTransfer}
          onCut={blockLatticeOutputTransfer}
          onDragStart={blockLatticeOutputTransfer}
          onContextMenu={blockLatticeOutputTransfer}
        >
          <h4 id="lattice-output-title">Result</h4>
          <p className="lattice-output-register">
            {latticeResult
              ? latticeResult.layerLabel
              : ""}
          </p>
          <p className="lattice-result-announcement" role="status" aria-live="polite">
            {latticeResult ? latticeResultAnnouncement(latticeResult) : ""}
          </p>
          {latticeResult ? (
            <>
              <h5 className="lattice-output-outcome">{latticeOutcomeLabel(latticeResult)}</h5>
              {latticeResult.status === "review-required" ? (
                <p className="lattice-output-note">A writing concern remains. Compare this draft with the original before using it.</p>
              ) : null}
              {latticeResult.status === "unable-to-attempt" ? (
                <p className="lattice-output-note">Nothing was changed.</p>
              ) : null}
              {latticeResult.status === "conformant-for-context" ? (
                <p className="lattice-output-note">The source already fit the selected register.</p>
              ) : null}
              {latticeResult.text ? (
                <div className="lattice-output-protection">
                  <pre
                    className="lattice-output-text"
                    dir="auto"
                    data-nosnippet=""
                    draggable={false}
                  >{latticeResult.text}</pre>
                </div>
              ) : null}
              {latticeVisibleFindings(latticeResult).length ? (
                <details className="lattice-output-findings">
                  <summary>Why this result</summary>
                  <ul>
                    {latticeVisibleFindings(latticeResult).map((message, index) => (
                      <li key={`${message}-${index}`}>{message}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : (
            <p className="lattice-output-placeholder">Your result will appear here.</p>
          )}
          <p className="lattice-output-privacy-curtain" aria-hidden="true">Return to this window to view the result.</p>
        </section>
        </div>
        <div className="lattice-service-view" hidden={latticeView !== "diagram"}>
          <LatticeServiceDiagram state={serviceState} />
          <p className="chromebook-view-note">The highlight follows the live request. Repair can revisit earlier phases; bar position identifies the phase, not time remaining.</p>
        </div>
        <div className="lattice-service-view" hidden={latticeView !== "network"}>
          <LatticeNetworkDiagram active={latticeOpen && !icing && latticeView === "network"} />
        </div>
        </div>
        <div className="lattice-actions">
          {busy ? (
            <button ref={latticeCancelButtonRef} className="lattice-cancel-button" type="button" onClick={cancelLattice} disabled={latticePhase === "canceling"}>
              {latticePhase === "canceling" ? "Canceling…" : "Cancel"}
            </button>
          ) : null}
          <button className={taskContinuesWhileClosed || latticeResult ? "modal-dismiss" : "lattice-cancel-button"} type="button" onClick={closeLattice} aria-label={taskContinuesWhileClosed ? "Close; current task continues" : latticeResult ? "Close" : "Cancel"}>
            {taskContinuesWhileClosed || latticeResult ? "Close" : "Cancel"}
          </button>
        </div>
      </div>
    </div>
  );
  return (
    <>
      <ProjectBrowser>
        {(project, highlightLabel, reading) => (
          <ResumeProjectCard
            project={project}
            highlightLabel={highlightLabel}
            reading={reading}
            latticeLaunchRef={project.id === "lattice" ? latticeDirectLaunchRef : undefined}
            onLatticeLaunch={"interaction" in project && project.interaction === "lattice-demo" ? launchLattice : undefined}
          />
        )}
      </ProjectBrowser>
      <noscript>
        <p className="lattice-noscript-note">
          Text to Lattice is unavailable here. <a href="/projects/lattice/text-to-lattice/">Read the tool details</a>.
        </p>
      </noscript>
      {mounted ? createPortal(dialog, document.body) : dialog}
    </>
  );
}
