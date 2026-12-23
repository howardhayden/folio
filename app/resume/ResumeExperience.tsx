"use client";

import { useDialogMotion } from "../components/DisclosureMotion";
import { useCallback, useEffect, useRef, useState, type ReactNode, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import ForestTimeline from "./ForestTimeline";
import { TerminalProgressBar } from "../components/TerminalProgressBar";
import { timeline } from "../data";
import { resumeEducationOverview } from "../content/siteContent.js";
import { resumeDetails } from "./resumeDetails.js";
import {
  deriveUniversityChronologyGeometry,
  universityChronology,
  universityChronologyPercent,
  type UniversityChronologyRecord,
} from "./universityChronology";

type ModalKey = keyof typeof resumeDetails;
type ModalId = ModalKey | null;

function shouldInterceptResumeModalLink(event: ReactMouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented
    && event.button === 0
    && !event.metaKey
    && !event.ctrlKey
    && !event.shiftKey
    && !event.altKey;
}

export default function ResumeExperience({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<ModalId>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openModal = (modal: Exclude<ModalId, null>, trigger: HTMLElement) => {
    returnFocusRef.current = trigger;
    setSelected(modal);
  };

  const dismiss = useDialogMotion(dialogRef, Boolean(selected));
  const closeModal = useCallback(() => dismiss(() => setSelected(null)), [dismiss]);

  useEffect(() => {
    document.body.classList.toggle("resume-modal-open", Boolean(selected));
    if (!selected) return () => document.body.classList.remove("resume-modal-open");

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
    const focusableElements = () => Array.from(dialog?.querySelectorAll<HTMLElement>(focusableSelector) ?? [])
      .filter((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true");

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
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
      const activeElement = document.activeElement;

      if (event.shiftKey && (activeElement === first || !dialog.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (activeElement === last || !dialog.contains(activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (dialog && !dialog.contains(event.target as Node)) {
        (focusableElements()[0] ?? dialog).focus();
      }
    };

    dialog?.focus({ preventScroll: true });
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("focusin", handleFocusIn);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("focusin", handleFocusIn);
      document.body.classList.remove("resume-modal-open");
      const returnFocus = returnFocusRef.current;
      returnFocusRef.current = null;
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [closeModal, selected]);

  return (
    <>
      <ForestTimeline projectCards={children} renderRecord={(entry, index) => {
        const className = `timeline-entry ${index % 2 ? "left" : "right"}`;
        const detailLink = entry.role === "Officer Candidate" ? {
          href: resumeDetails.officer.canonicalPath,
          onActivate: (trigger: HTMLAnchorElement) => openModal("officer", trigger),
        } : undefined;
        const role = universityChronology.find((record) => record.id === entry.id);

        return (
          <article className={className} data-record-id={entry.id} id={entry.id} tabIndex={-1}>
            <TimelineEntry entry={entry} detailLink={detailLink} />
            {role?.detail && (
              <UniversityLink
                record={role}
                onActivate={(trigger) => openModal(role.detail!, trigger)}
                label={role.detail === "teaching" ? "Courses supported" : "Program details"}
              />
            )}
          </article>
        );
      }}>
        <section className="university-section" id="miami-university-degree" aria-labelledby="resume-university-title">
          <h3 className="text-red text-center signal-fuzz" id="resume-university-title" tabIndex={-1}>University</h3>
          <p className="lead text-center university-graduation">
            Graduated <time dateTime="2023-05">{resumeEducationOverview.graduated}</time>
          </p>
          <div className="university-chronology">
            <ol className="university-quarter-scale" aria-label="Four equal quarters of the degree">
              {[1, 2, 3, 4].map((quarter) => (
                <li aria-label={`Degree quarter ${quarter}`} data-degree-quarter={quarter} key={quarter}>
                  <span aria-hidden="true">Q{quarter}</span>
                </li>
              ))}
            </ol>
            <ul className="university-chronology-list" aria-label="University degree, roles, and activities">
              {universityChronology.map((record) => (
                <UniversityChronologyEntry
                  key={record.id}
                  onActivate={record.detail ? (trigger) => openModal(record.detail!, trigger) : undefined}
                  record={record}
                />
              ))}
            </ul>
          </div>
        </section>
      </ForestTimeline>

      {(Object.entries(resumeDetails) as [ModalKey, (typeof resumeDetails)[ModalKey]][]).map(([id, content]) => (
        <div className="modal resume-modal" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) closeModal(); }} hidden={selected !== id} key={id}>
          <div ref={selected === id ? dialogRef : undefined} className="modal-content" id={`resume-modal-${id}`} role="dialog" aria-modal="true" aria-labelledby={`resume-modal-title-${id}`} aria-keyshortcuts="Escape" tabIndex={-1}>
            <button type="button" className="modal-dismiss" onClick={closeModal}>Close</button>
            <h3 id={`resume-modal-title-${id}`}>{content.title}</h3>
            {content.subtitle && <p className="lead text-center">{content.subtitle}</p>}
            <p className="small text-center">{content.period}</p>
            {id === "undergrad" ? <UndergraduateDetails /> : content.details.map((detail) => (
              <p key={detail}>{id === "ohiolink" && detail.startsWith("Won Poster") ? <small>{detail}</small>
                : id === "ohiolink" || id === "teaching" ? <span className="university-detail">{detail}</span> : detail}</p>
            ))}
            {id === "teaching" && <CourseChart />}
          </div>
        </div>
      ))}
    </>
  );
}

function UndergraduateDetails() {
  return (
    <>
      <p>Bachelor of <kbd>Arts</kbd></p>
      <p>Major in <kbd>Computer Science</kbd></p>
      <p>Minor in <kbd>Commerce</kbd></p>
      <p>Thematic Sequence of <kbd>LUX 3</kbd></p>
      <p className="small">*European Culture and Society</p>
    </>
  );
}

function TimelineEntry({
  entry,
  detailLink,
}: {
  entry: (typeof timeline)[number];
  detailLink?: {
    href: string;
    onActivate: (trigger: HTMLAnchorElement) => void;
  };
}) {
  return (
    <>
      <h3>
        {detailLink ? (
          <a
            className="signal-fuzz"
            aria-controls="resume-modal-officer"
            aria-haspopup="dialog"
            href={detailLink.href}
            onClick={(event) => {
              if (!shouldInterceptResumeModalLink(event)) return;
              event.preventDefault();
              detailLink.onActivate(event.currentTarget);
            }}
          >
            {entry.role}
          </a>
        ) : entry.role}
      </h3>
      <TimelineManifest
        period={entry.engagementKind === "volunteer" ? entry.period.replace("—", "–") : entry.period}
        organization={entry.organization}
        details={entry.details}
      />
    </>
  );
}

export function TimelineManifest({
  period,
  organization,
  secondaryLabel = "Organization",
  details,
}: Readonly<{
  period: string;
  organization: string;
  secondaryLabel?: string;
  details: readonly string[];
}>) {
  const hasDetails = details.length > 0;

  return (
    <dl className="timeline-manifest">
      <div className="timeline-manifest-entry">
        <dt className="timeline-manifest-line">
          <span className="timeline-manifest-prefix" aria-hidden="true">├─ </span>
          <span>Period</span>
        </dt>
        <dd className="timeline-manifest-line timeline-manifest-value">
          <span className="timeline-manifest-prefix" aria-hidden="true">│  </span>
          <span>{period}</span>
        </dd>
      </div>
      <div className="timeline-manifest-entry">
        <dt className="timeline-manifest-line">
          <span className="timeline-manifest-prefix" aria-hidden="true">{hasDetails ? "├─ " : "└─ "}</span>
          <span>{secondaryLabel}</span>
        </dt>
        <dd className="timeline-manifest-line timeline-manifest-value">
          <span className="timeline-manifest-prefix" aria-hidden="true">{hasDetails ? "│  " : "   "}</span>
          <span>{organization}</span>
        </dd>
      </div>
      {hasDetails ? (
        <div className="timeline-manifest-entry">
          <dt className="timeline-manifest-line">
            <span className="timeline-manifest-prefix" aria-hidden="true">└─ </span>
            <span>Details</span>
          </dt>
          <dd className="timeline-manifest-details">
            <ul>
              {details.map((detail, index) => (
                <li className="timeline-manifest-line timeline-manifest-value" key={detail}>
                  <span className="timeline-manifest-prefix" aria-hidden="true">
                    {index === details.length - 1 ? "   └─ " : "   ├─ "}
                  </span>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

function UniversityChronologyEntry({
  record,
  onActivate,
}: {
  record: UniversityChronologyRecord;
  onActivate?: (trigger: HTMLAnchorElement) => void;
}) {
  const geometry = deriveUniversityChronologyGeometry(record);
  const detail = record.detail ? resumeDetails[record.detail] : null;
  const titleId = `university-chronology-title-${record.id}`;
  const trackStyle = {
    "--university-start": universityChronologyPercent(geometry.startPercent),
    "--university-span": universityChronologyPercent(geometry.spanPercent),
  } as CSSProperties;
  const quarterLabel = geometry.endQuarter && geometry.endQuarter !== geometry.startQuarter
    ? `Q${geometry.startQuarter}–Q${geometry.endQuarter}`
    : `Q${geometry.startQuarter}`;
  const title = detail && onActivate
    ? <UniversityLink record={record} onActivate={onActivate} label={record.label} />
    : record.label;

  return (
    <li
      className={`university-chronology-entry${detail ? " university-chronology-entry--interactive" : ""}`}
      data-chronology-kind={geometry.kind}
      data-degree-quarter={geometry.startQuarter}
    >
      <article aria-labelledby={titleId}>
        <div className="university-chronology-heading">
          <h4 className="progress-label" id={titleId}>{title}</h4>
          <p className="university-chronology-period">
            <time dateTime={record.start}>{record.startLabel}</time>
            {record.end && record.endLabel ? (
              <> – <time dateTime={record.end}>{record.endLabel}</time></>
            ) : null}
            <span className="university-quarter-label" aria-label={`Degree ${quarterLabel}`}>
              {quarterLabel}
            </span>
          </p>
        </div>
        <div className="progress-bar-wrapper university-progress-track" aria-hidden="true">
          {geometry.kind === "interval" ? (
            <span
              className={`progress-bar-fill university-progress-span${record.gradient ? " background-gradient-green-blue" : ""}`}
              style={trackStyle}
            >
              <span className="progress-value">{record.startLabel}</span>
            </span>
          ) : (
            <span className="university-progress-point" style={trackStyle} />
          )}
        </div>
      </article>
    </li>
  );
}

function UniversityLink({
  record, label, onActivate,
}: {
  record: UniversityChronologyRecord;
  label: string;
  onActivate: (trigger: HTMLAnchorElement) => void;
}) {
  if (!record.detail) return label;
  const detail = resumeDetails[record.detail];
  return (
    <a
      aria-controls={`resume-modal-${record.detail}`}
      aria-haspopup="dialog"
      href={detail.canonicalPath}
      onClick={(event) => {
        if (!shouldInterceptResumeModalLink(event)) return;
        event.preventDefault();
        onActivate(event.currentTarget);
      }}
    >
      {label}
    </a>
  );
}

function CourseChart() {
  const courses = [
    { label: resumeDetails.teaching.courses[0], manifest: "technology-ethics-global-society", percent: 20, tone: "red-orange" },
    { label: resumeDetails.teaching.courses[1], manifest: "software-engineering-ui-ux", percent: 34, tone: "blue-green" },
    { label: resumeDetails.teaching.courses[2], manifest: "introduction-software-engineering", percent: 46, tone: "storm-gray" },
  ] as const;

  return (
    <figure className="teaching-manifest" aria-labelledby="teaching-manifest-title">
      <figcaption id="teaching-manifest-title" className="signal-fuzz">
        <span aria-hidden="true">teaching.support</span>
        <span className="sr-only">Courses supported and their share of the Teaching Assistant appointment</span>
      </figcaption>
      <ol className="teaching-manifest-list">
        {courses.map((course, index) => (
          <li className={`teaching-manifest-entry teaching-manifest-entry--${course.tone}`} key={course.manifest}>
            <div className="teaching-manifest-line">
              <span className="teaching-manifest-branch" aria-hidden="true">{index === courses.length - 1 ? "└─" : "├─"}</span>
              <span className="teaching-manifest-key" aria-hidden="true">{course.manifest}</span>
              <span className="sr-only">{course.label}</span>
              <span className="teaching-manifest-percent">{course.percent}%</span>
            </div>
            <TerminalProgressBar percent={course.percent} />
          </li>
        ))}
      </ol>
    </figure>
  );
}
