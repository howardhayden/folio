"use client";

import { createContext, useContext, type ReactNode } from "react";
import { SITE_ORIGIN } from "../content/siteContent.js";
import { projects } from "./projects.js";
import { readings } from "./experienceMap";
import type { Thought } from "./thoughts";
import { proofFor, proofURL, type Proof, type ResumeProject } from "./skillEvidence";
import "./thoughts.css";

const byDate = [...projects].sort((a, b) => b.publication.value.localeCompare(a.publication.value));

// The map, list and skill links all address a single set of cards. There is
// no second, independently selected line or project navigation.
export const TimelineProjects = createContext<{
  listing: boolean;
  line?: Thought;
  selected?: string;
  skill?: string;
}>({ listing: true });

export function Evidence({ match }: { match: Proof }) {
  const destination = proofURL(match);
  const href = destination.startsWith(SITE_ORIGIN + "/") ? destination.slice(SITE_ORIGIN.length) : destination;
  const title = match.source?.title ?? (match.note ? "Project summary" : "Technology list");
  return (
    <p className="thought-evidence">
      {match.note}
      {!match.artifact && (
        <>{" "}<a className="signal-fuzz" href={href} aria-label={title + " for " + match.project.name}>{title}</a></>
      )}
    </p>
  );
}

export default function ProjectBrowser({ children }: {
  children: (project: ResumeProject, artifact?: string, reading?: string) => ReactNode;
}) {
  const { listing, line, selected, skill } = useContext(TimelineProjects);
  const proof = skill ? proofFor(skill) : undefined;
  return (
    <div className="thought-register" id="project-results" tabIndex={-1}>
      <div className="folio-card-grid">
        {byDate.map(project => {
          const match = proof?.find(entry => entry.project.id === project.id);
          const visible = listing
            ? proof ? Boolean(match) : !line || line.projectIds.includes(project.id)
            : selected === project.id;
          const reading = visible && line ? readings[line.id]?.[project.id] : undefined;
          return (
            <div className={visible && !listing ? "thought-project trace-project" : "thought-project"}
              key={project.id} data-project-id={project.id} data-match={visible}
              aria-current={listing && selected === project.id ? "step" : undefined}>
              {match && <Evidence match={match} />}
              {children(project, match?.artifact, reading)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
