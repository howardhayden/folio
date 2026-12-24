"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { useDeskHeight, useFog } from "./useFog";
import { SITE_ORIGIN } from "../content/siteContent.js";
import { projects } from "../resume/projects.js";
import { roles, shortNames as stopNames, thoughts } from "../resume/thoughts";

const shortNames: Record<string, string> = {
  "comparative-database-design-and-data-analytics": "Comparative Database Design",
  "finding-freedom-summer-traveling-exhibit": "Finding Freedom Summer",
  "lms-reimplementation-proposal": "MUDEC LMS Proposal",
  "information-studies-and-digital-citizenship": "Digital Citizenship",
  medium: "Essays on Medium",
};

const eventName = "hah-workbench";
function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener(eventName, update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener(eventName, update);
  };
}
function selectedLine() {
  const id = new URLSearchParams(window.location.search).get("line");
  return thoughts.find(item => item.id === id) ?? thoughts[0];
}

function hold(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.button !== 0 || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
  event.preventDefault();
  const url = new URL(window.location.href);
  url.searchParams.set("line", id);
  url.searchParams.delete("skill");
  url.searchParams.delete("stop");
  if (url.href !== window.location.href) {
    window.history.pushState(window.history.state, "", url);
    window.dispatchEvent(new Event(eventName));
  }
  requestAnimationFrame(() => {
    const result = document.getElementById("bench-result");
    if (result && result.getBoundingClientRect().top > innerHeight - 125) {
      result.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  });
}

type Piece = { name: string; href: string; file?: { name: string; href: string } };
function resumeAnchor(id: string) {
  const { name } = projects.find(project => project.id === id)!;
  return "/resume/#project-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function piece(id: string): Piece {
  const project = projects.find(item => item.id === id)!;
  const file = project.resources.find(item => !("kind" in item && item.kind === "contributor")
    && (id === "lattice" ? "cardLabel" in item && item.cardLabel === "Service Blueprint"
      : id === "chorus" ? "cardLabel" in item && item.cardLabel === "CSD Matrix" : true));
  return {
    name: shortNames[id] ?? project.name,
    href: project.canonicalPath,
    file: file && {
      name: ("cardLabel" in file && file.cardLabel) || file.label,
      href: file.url.startsWith(SITE_ORIGIN + "/") ? file.url.slice(SITE_ORIGIN.length) : file.url,
    },
  };
}

export default function Workbench({ follow }: { follow: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  const held = useSyncExternalStore(subscribe, selectedLine, () => null);
  const target = held ?? thoughts[0];
  const { shown, icing } = useFog(held);
  const result = useDeskHeight(icing);
  const active = shown ?? thoughts[0];
  const entries = active.projectIds.map(piece);
  if (active.projectIds.includes("lattice")) {
    entries.splice(1, 0, {
      name: "Text to Lattice", href: "/resume/#text-to-lattice",
      file: { name: "Security Model", href: "/documentation/text-to-lattice/text-to-lattice-security-model.html" },
    });
  }
  if (active.experienceIds.includes(roles.navy)) {
    entries.splice(2, 0, { name: stopNames[roles.navy], href: "/resume/officer-candidate/" });
  }
  if (active.id === "attention") {
    entries.splice(3, 0, { name: "Corrections Officer", href: `/resume/?line=${active.id}#${roles.custody}` });
  }
  return (
    <div className="desk-pair">
      <div>
        <h2>Hold a line of thought</h2>
        <ul className="desk-tree bench-lines" aria-label="Lines of thought">
          {thoughts.map(line => (
            <li key={line.id}>
              <a href={held ? `?line=${line.id}#workbench` : resumeAnchor(line.projectIds[0])} aria-current={line.id === target.id ? "true" : undefined}
                aria-controls="bench-result" onClick={event => hold(event, line.id)}>
                <span className="signal-fuzz">{line.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div ref={result} id="bench-result" className="shelf-fog" data-icing={icing || undefined} aria-live="polite" aria-atomic="true">
        <div>
          <h2>{active.question}</h2>
          <ul className="desk-tree bench-pieces" inert={active.id !== target.id}>
            {entries.map(({ name, href, file }) => (
              <li key={href}>
                <a href={href} className="signal-fuzz">{name}</a>
                {file && <a href={file.href} className="bench-file signal-fuzz">{file.name}</a>}
              </li>
            ))}
          </ul>
          <a className="desk-link signal-fuzz" onClick={follow} href={`/resume/?line=${target.id}#timeline`}>Follow this line</a>
        </div>
      </div>
    </div>
  );
}
