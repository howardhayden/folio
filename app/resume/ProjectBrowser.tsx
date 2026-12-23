"use client";

import { createContext, useContext, type ReactNode } from "react";
import { projects } from "./projects.js";
import { readings } from "./experienceMap";
import type { Thought } from "./thoughts";
import { proofFor, type ResumeProject } from "./skillEvidence";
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
          const reading = line && !listing ? readings[line.id]?.[project.id] : undefined;
          return (
            <div className={visible && !listing ? "thought-project trace-project" : "thought-project"}
              key={project.id} data-project-id={project.id} data-match={visible}>
              {match && (
                <p className="thought-evidence">
                  {match.note ?? project.technologies.join(" · ")}
                  {skill === "SQLite" && <a href={project.canonicalPath + "#technologies"}> See technologies</a>}
                </p>
              )}
              {children(project, match?.artifact, reading)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
