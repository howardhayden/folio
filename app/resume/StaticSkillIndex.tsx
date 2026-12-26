import { SITE_ORIGIN } from "../content/siteContent.js";
import { proofFor, proofURL, roleProofFor, siteProofFor, skillId, skills } from "./skillEvidence";

// A static host can't read ?skill. The fragment also names a native target
// so a shared skill link still reaches its evidence without a JS runtime.
const labels = [...new Set(skills)];
const linked = labels.filter(label => proofFor(label));
export default function StaticSkillIndex() {
  return (
    <noscript>
      <details className="static-skills">
        <summary>Evidence by skill</summary>
        <ul>
          {labels.map(label => {
            const direct = roleProofFor(label)?.canonicalPath ?? siteProofFor(label)?.url;
            if (!direct && !proofFor(label)) return null;
            return <li key={label}><a href={direct ?? "#proof-" + skillId(label)}>{label}</a></li>;
          })}
        </ul>
      </details>
      {linked.map(label => (
        <div key={label} id={"proof-" + skillId(label)} className="static-proof" tabIndex={-1}>
          <h4>{label}</h4>
          <ul>
            {proofFor(label)?.map(proof => {
              const url = new URL(proofURL(proof));
              const href = url.origin === SITE_ORIGIN ? url.pathname + url.search + url.hash : url.href;
              const title = proof.artifact ?? proof.source?.title ?? (proof.note ? "Project summary" : "Listed technology");
              return <li key={proof.project.id}>
                <a href={href}>{proof.project.name} / {title}</a>
                {proof.note && <p>{proof.note}</p>}
              </li>;
            })}
          </ul>
          <a href="#projects-title">All projects</a>
        </div>
      ))}
    </noscript>
  );
}
