import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "../../components/SiteChrome";
import { practiceStandards, sharedRequirements, SITE_CONTENT_TERMS_URL } from "../../content/siteContent.js";
import { latticeReadingGuide, projectDocuments } from "../../content/projectDocuments.js";
import { projectBySlug, projectLicenses, projects } from "../../resume/projects.js";
import ProjectPlay from "../../resume/ProjectPlay";
import { JsonLd } from "../../semantic/JsonLd";
import { semanticMetadata } from "../../semantic/metadata";
import { jsonLdForPage, projectsManifest } from "../../semantic/portfolio.js";

export function generateStaticParams() {
  return projects.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const project = projectBySlug((await params).slug);
  if (!project) return {};
  return semanticMetadata(project.name, project.thesis, project.canonicalPath);
}

function LatticeSection({ field }: { field: "emphasis" | "capabilities" | "technologies" }) {
  return latticeReadingGuide.subjects.map((subject) => (
    <section key={subject.id} aria-labelledby={`${subject.id}-${field}`}>
      <h3 id={`${subject.id}-${field}`}>{subject.name}</h3>
      <ul>{subject[field].map((item) => <li key={item}>{item}</li>)}</ul>
      {field === "capabilities" ? (
        <p>
          {subject.id === "text-to-lattice-api" ? (
            <>
              <a href={`${latticeReadingGuide.evidenceUrl}#repair-and-outcomes`}>How the service decides what to return</a>
              {" · "}<a href={`${latticeReadingGuide.evidenceUrl}#browser-results`}>What Safari and Brave returned</a>
            </>
          ) : <a href={`${latticeReadingGuide.evidenceUrl}#meaning-contract`}>Compare a change of tone with a change of meaning</a>}
        </p>
      ) : null}
    </section>
  ));
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const project = projectBySlug((await params).slug);
  if (!project) notFound();

  const projectTargets = new Map<string, (typeof projects)[number]>(projects.map((item) => [item.id, item]));
  const requirementTargets = [...sharedRequirements, ...practiceStandards];
  const record = projectsManifest.projects.find(({ id }) => id === project.id)!;
  const license = projectLicenses.get(project.id);
  const featured = project.resources.filter(resource => "featured" in resource && resource.featured);
  const evidenceLabel = (url: string) => {
    if (url === "https://inkeep.ing/?view=reports") return "Report workspace";
    if (project.id === "chorus") return project.resources.find(item => item.url === url)?.label ?? url;
    return url;
  };
  const overview = record.readingGuide ? [record.thesis, record.readingGuide.introduction] : record.summary;
  return (
    <>
      <JsonLd value={jsonLdForPage(project.canonicalPath, project)} />
      <SiteHeader />
      <main className="container mt-4 page-view semantic-page" data-page-view="project">
        <article data-project-id={project.id}>
          <nav className="project-context" aria-label="Resume">
            <a href="/resume/#projects-title">Timeline / Projects</a>
          </nav>
          <h1>{project.name}</h1>
          <p className="lead">{overview[0]}</p>
          <ProjectPlay slug={project.slug} />
          {featured.length > 0 && (
            <nav className="d-flex flex-wrap mb-3" aria-label={`${project.name} resources`}>
              {featured.map(resource => (
                <a key={resource.url} className="mr-4 py-1" aria-label={resource.label} href={resource.url}>
                  {"cardLabel" in resource ? resource.cardLabel : resource.label}
                </a>
              ))}
            </nav>
          )}
          {overview.slice(1).map((paragraph, index) => <p id={index === 0 ? "summary" : undefined} key={paragraph}>{paragraph}</p>)}
          <dl className="paper-meta">
            <div className="paper-meta-item"><dt>Status</dt><dd>{project.status}</dd></div>
            <div className="paper-meta-item"><dt>Publication</dt><dd>{project.publication.label}</dd></div>
            <div className="paper-meta-item"><dt>{record.readingGuide ? "Public reference" : project.url.endsWith("/details/projects/") ? "LinkedIn projects" : "Authoritative source"}</dt><dd>{record.readingGuide
              ? <a href={record.readingGuide.documentation}>Lattice documentation</a> : <a href={project.url}>{project.url}</a>}</dd></div>
          </dl>
          {project.id === "lattice" ? (
            <section aria-labelledby={latticeReadingGuide.edgeArchitecture.anchor}>
              <h2 id={latticeReadingGuide.edgeArchitecture.anchor}>{latticeReadingGuide.edgeArchitecture.title}</h2>
              {record.interactiveRelease === "enabled" ? <p><a href="/resume/#text-to-lattice-network">Trace a request in the network map</a></p> : null}
              <dl>
                {latticeReadingGuide.edgeArchitecture.claims.map(({ id, title, summary }) => (
                  <div key={id}>
                    <dt><a href={`${latticeReadingGuide.evidenceUrl}#${id}`}>{title}</a></dt>
                    <dd>{summary}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          <h2 id="emphasis">Emphasis</h2>
          {project.id === "lattice" ? <LatticeSection field="emphasis" /> : <ul>{project.emphasis.map((item) => <li key={item}>{item}</li>)}</ul>}
          <h2 id="capabilities">Capabilities</h2>
          {project.id === "lattice" ? <LatticeSection field="capabilities" /> : project.capabilities.length ? <ul>{project.capabilities.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Not documented.</p>}
          <h2 id="technologies">Technologies</h2>
          {project.id === "lattice" ? <LatticeSection field="technologies" /> : project.technologies.length ? <ul>{project.technologies.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Not documented.</p>}
          <h2 id="evidence-and-documentation">Evidence and documentation</h2>
          {project.id === "lattice" ? (
            <ul>
              <li>Browse the writing guide <a href="/documentation/text-to-lattice/index.html#by-kind">by kind of writing</a> or <a href="/documentation/text-to-lattice/writing-guide.html#genre-examples">by reader task</a>.</li>
              <li><a href={latticeReadingGuide.documentationUrl}>Engineering documentation</a> explains how the service chooses wording, checks meaning, and handles a submission.</li>
              <li><a href={latticeReadingGuide.evidenceUrl}>Evidence</a> pairs each claim with an example, code, or an observation from the live service.</li>
              {projectDocuments.map((doc) => <li key={doc.id}><a href={doc.htmlUrl}>{doc.label}</a></li>)}
              <li><a href={latticeReadingGuide.jsonUrl}>Reading guide (JSON)</a> connects subjects, claims, documents and primary sources by stable identifiers.</li>
            </ul>
          ) : <ul>
            {project.evidence.map((url) => (
              <li key={url}>
                {url.endsWith("/#summary") ? <a href="#summary">Proposal summary</a>
                  : <a href={url}>{evidenceLabel(url)}</a>}
              </li>
            ))}
            {project.resources.filter(resource => !featured.includes(resource) && !project.evidence.includes(resource.url)).map((resource) => {
              const contributorName = "kind" in resource
                && resource.kind === "contributor"
                && "contributorName" in resource
                ? resource.contributorName
                : null;

              return (
                <li key={`${resource.label}-${resource.url}`}>
                  {contributorName ? (
                    <>
                      Contributor:{" "}
                      <a
                        href={resource.url}
                        target={resource.opensInNewTab ? "_blank" : undefined}
                        rel={resource.opensInNewTab ? "noopener noreferrer" : undefined}
                      >
                        {contributorName}
                      </a>
                    </>
                  ) : (
                    <a href={resource.url}>{resource.label}</a>
                  )}
                </li>
              );
            })}
          </ul>}
          <h2>Limitations</h2>
          {project.limitations.length ? <ul>{project.limitations.map((item) => <li key={item}>{item}</li>)}</ul> : <p>None are documented in this portfolio record.</p>}
          <h2>Relationships</h2>
          {project.relationships.length ? (
            <ul>{project.relationships.map(({ relation, target, scope }) => {
              const targetProject = projectTargets.get(target);
              const targetRequirement = requirementTargets.find(({ id }) => id === target);
              const href = targetProject?.canonicalPath ?? (targetRequirement ? `/requirements/#${target}` : "/requirements/");
              return <li key={`${relation}-${target}`}>{relation}: <a href={href}>{targetProject?.name ?? targetRequirement?.label ?? target}</a>; scope: {scope}.</li>;
            })}</ul>
          ) : <p>None are documented in this portfolio record.</p>}
          <h2>Inherited requirements</h2>
          <ul>{sharedRequirements.map((requirement) => <li key={requirement.id}><a href={`/requirements/#${requirement.id}`}>{requirement.label}</a>: {requirement.description}</li>)}</ul>
          <h2>Provenance and terms</h2>
          <dl className="paper-meta">
            <div className="paper-meta-item"><dt>Repository</dt><dd><a href={record.provenance.repository}>{record.provenance.repository}</a></dd></div>
            <div className="paper-meta-item"><dt>Source path</dt><dd>{record.provenance.sourcePaths.join(", ")}</dd></div>
            <div className="paper-meta-item"><dt>Record version</dt><dd>{record.provenance.version}</dd></div>
            <div className="paper-meta-item"><dt>Last updated</dt><dd>{record.provenance.lastUpdated}</dd></div>
            <div className="paper-meta-item" id="project-license">
              <dt>External project license</dt>
              <dd>{license
                ? project.id === "lattice" ? license.name : <a href={license.url}>{license.name}</a>
                : "Not documented in this portfolio record."}</dd>
            </div>
            <div className="paper-meta-item"><dt>Portfolio record terms</dt><dd><a href={SITE_CONTENT_TERMS_URL}>Authored portfolio-content terms</a></dd></div>
          </dl>
          {project.id === "lattice" ? <p><a href="/projects/lattice/text-to-lattice/">Text to Lattice tool contract</a></p> : null}
        </article>
      </main>
    </>
  );
}
