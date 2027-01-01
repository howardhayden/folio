import {
  papers,
  skillStacks,
  timeline,
  tools,
  RESUME_CONTENT_UPDATED,
  SHELF_CONTENT_UPDATED,
  TOOLS_CONTENT_UPDATED,
  TOOLS_CONTENT_VERSION,
} from "../data.ts";
import { ASCII_CAT_DRAWING_DESCRIPTION as ASCII_CHARACTER_DESCRIPTION } from "../components/catDrawing.js";
import {
  HOME_CONTENT_UPDATED, homeIntroduction, homeQuestions, person, practiceStandards,
  resumeEducationOverview, sharedRequirements, shelfNotice,
  SITE_CONTENT_TERMS_URL, SITE_CONTENT_UPDATED, SITE_CONTENT_VERSION,
  SITE_ORIGIN, SITE_REPOSITORY, SITE_SOURCE_TERMS_URL,
  toolsSocial,
} from "../content/siteContent.js";
import { textToLatticeContract } from "../content/textToLatticeContent.js";
import {
  PROJECT_DOCUMENTS_UPDATED, PROJECT_DOCUMENTS_VERSION, latticeReadingGuide, projectDocuments,
} from "../content/projectDocuments.js";
import {
  PROJECT_CONTENT_UPDATED, PROJECT_CONTENT_VERSION, projectBySlug, projectLicenses, projects,
} from "../resume/projects.js";
import { resumeDetailBySlug, resumeDetailList } from "../resume/resumeDetails.js";
import { documents, essays } from "../content/writing.js";
import { linesOfThought, skillEvidence } from "./curation.js";
import { canonicalHtmlRoutes } from "./routes.js";

export const absoluteUrl = (pathname) => new URL(pathname, SITE_ORIGIN).href;
export const projectGraphId = (project) => `${absoluteUrl(project.canonicalPath)}#work`;
export const requirementGraphId = (id) => `${SITE_ORIGIN}/requirements/#${id}`;
export const namespaceGraphId = (id) => `${SITE_ORIGIN}/ns/#${id}`;

const requirementSetId = `${SITE_ORIGIN}/requirements/#set`;
const namespaceSetId = `${SITE_ORIGIN}/ns/#set`;
const resumeRecordsId = `${absoluteUrl("/resume/")}#records`;
const projectsListId = `${absoluteUrl("/projects/")}#items`;
const toolsListId = `${absoluteUrl("/tools/")}#items`;
const shelfListId = `${absoluteUrl("/shelf/")}#items`;
const thirdPartyDocumentsId = `${absoluteUrl("/third-party-notices/")}#documents`;
const applicationId = `${absoluteUrl(textToLatticeContract.canonicalPath)}#application`;
const applicationReleaseStatus = projectBySlug("lattice")?.interactiveRelease ?? "not-applicable";
const applicationPublicationMode = applicationReleaseStatus === "enabled" ? "interactive-client" : "documentation-only";
const applicationDescription = applicationReleaseStatus === "held"
  ? `${textToLatticeContract.purpose} The public interactive client is held; this page publishes documentation only.`
  : textToLatticeContract.purpose;
const applicationReleaseNotes = applicationReleaseStatus === "held"
  ? textToLatticeContract.heldReleaseNotes
  : [];
const provenance = (sourcePaths, version, lastUpdated) => ({
  repository: SITE_REPOSITORY,
  sourcePaths: [...sourcePaths],
  version,
  lastUpdated,
});
const documentedList = (items) => ({ documented: items.length > 0, items: [...items] });
const skillStackRecord = (stack) => {
  const sections = [
    ...(stack.items.length > 0 ? [{ label: null, items: [...stack.items] }] : []),
    ...stack.sections.map((section) => ({ label: section.label, items: [...section.items] })),
  ];

  return {
    id: stack.id,
    title: stack.title,
    description: "",
    items: sections.flatMap((section) => section.items),
    sections,
  };
};

const cloneToolBranch = (branch) => ({
  label: branch.label,
  ...(branch.notes?.length ? { notes: [...branch.notes] } : {}),
  ...(branch.children?.length ? { children: branch.children.map(cloneToolBranch) } : {}),
});

const presentationBranchesForTool = (tool) => (
  tool.branches?.length
    ? tool.branches.map(cloneToolBranch)
    : tool.traits.map((label) => ({ label }))
);

const toolRecord = (tool) => ({
  kind: tool.kind,
  name: tool.name,
  ...(tool.url ? { url: tool.url } : {}),
  ...(tool.category ? { category: tool.category } : {}),
  ...(tool.summary ? { summary: tool.summary } : {}),
  traits: [...tool.traits],
  branches: presentationBranchesForTool(tool),
});

function documentationRecord(resource) {
  return {
    label: resource.label,
    url: resource.url,
    ...(resource.id ? { id: resource.id } : {}),
    ...(resource.artifactId ? { artifactId: resource.artifactId } : {}),
    ...(resource.title ? { title: resource.title } : {}),
    ...(resource.scope ? { scope: resource.scope } : {}),
    ...(resource.markdownUrl ? { markdownUrl: resource.markdownUrl } : {}),
    ...(resource.htmlMediaType ? { htmlMediaType: resource.htmlMediaType } : {}),
    ...(resource.markdownMediaType ? { markdownMediaType: resource.markdownMediaType } : {}),
  };
}

export const namespaceTerms = Object.freeze([
  ["ResumeRecord", "Résumé record", "A public résumé detail record authored for hah.dev.", "Class"],
  ["ProjectRelationship", "Project relationship", "A scoped, explicitly authored relationship between public project or requirement records.", "Class"],
  ["sourceCodeTerms", "source-code terms", "The proprietary terms governing Owner-controlled site source rather than authored portfolio content.", "Property"],
  ["inheritedRequirement", "inherited requirement", "A practice requirement inherited by a project.", "Property"],
  ["relationship", "project relationship", "A scoped relation asserted for a project.", "Property"],
  ["predicate", "relationship predicate", "The authored type of a project relationship.", "Property"],
  ["target", "relationship target", "The public graph record targeted by a relationship.", "Property"],
  ["scope", "relationship scope", "The bounded area in which a relationship applies.", "Property"],
  ["capability", "capability", "A documented project capability.", "Property"],
  ["technology", "technology", "A documented project technology.", "Property"],
  ["emphasis", "emphasis", "A project’s explicitly authored areas of emphasis.", "Property"],
  ["evidence", "evidence", "An authoritative public evidence link.", "Property"],
  ["limitation", "limitation", "A documented limitation or representation boundary.", "Property"],
  ["documentation", "documentation", "A labeled documentation record.", "Property"],
  ["publicationPrecision", "publication precision", "The stated precision of a publication display value.", "Property"],
  ["statusAsOf", "status as of", "The date on which a public project status was current.", "Property"],
  ["interactiveRelease", "interactive release", "The release status of a project’s or tool’s public interactive client: held, enabled, or not applicable.", "Property"],
  ["publicationMode", "publication mode", "The public scope currently published for an interactive tool, such as documentation-only.", "Property"],
  ["provenance", "provenance", "The repository, source paths, version, and update date behind a public record.", "Property"],
  ["projectLicenseDocumented", "project license documented", "Whether the external project record documents a project license.", "Property"],
  ["inputContract", "input contract", "The public input boundary of a tool.", "Property"],
  ["outputContract", "output contract", "The public output boundary of a tool.", "Property"],
  ["constraint", "constraint", "A public operational or representation constraint.", "Property"],
  ["usagePolicy", "usage policy", "The public request, external-processing, retention, and failure-mode contract for a bounded interactive demonstration.", "Property"],
  ["securityAndPrivacy", "security and privacy", "The documented input, upstream-service, API, and output-protection boundaries of a public tool.", "Property"],
  ["generator", "generator", "The model assigned to draft candidates.", "Property"],
  ["verifier", "verifier", "The independently trained model family assigned to check candidates.", "Property"],
  ["runtime", "runtime", "The server-side inference-provider runtime and implementation metadata.", "Property"],
  ["traits", "traits", "Documented traits of a tool.", "Property"],
  ["collection", "collection", "An authored shelf collection label.", "Property"],
  ["displayDate", "display date", "A publication-local date or era string preserved at its authored precision.", "Property"],
  ["heldBy", "held by", "The person whose résumé contains an engagement record.", "Property"],
  ["organization", "organization", "The organization associated with a résumé engagement without implying employment.", "Property"],
  ["engagementKind", "engagement kind", "The explicitly authored kind of résumé engagement.", "Property"],
  ["ongoing", "ongoing", "Whether an engagement is ongoing as of the record date.", "Property"],
  ["periodLabel", "period label", "The exact human-readable period shown for an engagement.", "Property"],
  ["detail", "detail", "An authored detail belonging to a public record.", "Property"],
].map(([id, label, description, kind]) => Object.freeze({ id, label, description, kind })));

function relationshipTargetId(target) {
  const project = projects.find(({ id }) => id === target);
  return project ? projectGraphId(project) : requirementGraphId(target);
}

function projectRecord(project) {
  const lastUpdated = project.lastUpdated ?? PROJECT_CONTENT_UPDATED;
  return {
    id: project.id,
    slug: project.slug,
    name: project.name,
    kind: project.type,
    thesis: project.thesis,
    summary: [...project.summary],
    emphasis: [...project.emphasis],
    ...(project.id === "lattice" ? {
      subjects: latticeReadingGuide.subjects,
      readingGuide: { introduction: latticeReadingGuide.introduction, documentation: latticeReadingGuide.documentationUrl,
        evidence: latticeReadingGuide.evidenceUrl, json: latticeReadingGuide.jsonUrl },
    } : {}),
    purpose: { documented: true, items: [project.thesis] },
    problem: { documented: false, items: [] },
    users: { documented: false, items: [] },
    invariants: { documented: true, items: sharedRequirements.map(({ id }) => requirementGraphId(id)) },
    capabilities: documentedList(project.capabilities),
    technologies: documentedList(project.technologies),
    evidence: project.evidence.map((url) => ({ type: "authoritative-link", url })),
    limitations: documentedList(project.limitations),
    status: { value: project.status, asOf: lastUpdated },
    publication: { ...project.publication },
    interactiveRelease: project.interactiveRelease ?? "not-applicable",
    canonicalUrl: absoluteUrl(project.canonicalPath),
    externalUrl: project.url,
    documentation: (project.resources ?? []).map(documentationRecord),
    relationships: project.relationships.map(({ relation, target, scope }) => ({
      predicate: relation,
      target: relationshipTargetId(target),
      scope,
    })),
    inheritedRequirements: sharedRequirements.map(({ id }) => requirementGraphId(id)),
    provenance: provenance([
      "app/resume/projects.js",
      ...(projectDocuments.some(({ projectId }) => projectId === project.id) ? ["app/content/projectDocuments.js"] : []),
      ...(project.id === "lattice" ? ["app/content/textToLatticeContent.js"] : []),
    ], PROJECT_CONTENT_VERSION, lastUpdated),
    license: { documented: projectLicenses.has(project.id), value: projectLicenses.get(project.id)?.url ?? null },
  };
}

// Dates describe authored records. Building the site never refreshes them.
const latestDate = (...dates) => dates.reduce((latest, date) => date > latest ? date : latest);
const projectsContentUpdated = latestDate(...projects.map(project => project.lastUpdated ?? PROJECT_CONTENT_UPDATED));
const resumeContentUpdated = latestDate(RESUME_CONTENT_UPDATED, projectsContentUpdated);
const terminalIndex = absoluteUrl("/terminal/index.txt");
const terminalUpdated = latestDate(HOME_CONTENT_UPDATED, resumeContentUpdated, TOOLS_CONTENT_UPDATED, SHELF_CONTENT_UPDATED);
const updatedByUrl = new Map([
  [absoluteUrl("/"), HOME_CONTENT_UPDATED],
  [absoluteUrl("/resume/"), resumeContentUpdated],
  [absoluteUrl("/projects/"), projectsContentUpdated],
  [absoluteUrl("/tools/"), TOOLS_CONTENT_UPDATED],
  [absoluteUrl("/shelf/"), SHELF_CONTENT_UPDATED],
  [absoluteUrl(textToLatticeContract.canonicalPath), textToLatticeContract.lastUpdated],
  ...projects.map(project => [absoluteUrl(project.canonicalPath), project.lastUpdated ?? PROJECT_CONTENT_UPDATED]),
  ...projectDocuments.map(document => [document.htmlUrl, PROJECT_DOCUMENTS_UPDATED]),
  [terminalIndex, terminalUpdated],
]);
const portfolioUpdated = latestDate(SITE_CONTENT_UPDATED, ...updatedByUrl.values());
const modified = (url) => updatedByUrl.get(url) ?? SITE_CONTENT_UPDATED;

export const projectsManifest = {
  schema: absoluteUrl("/schemas/projects-v2.schema.json"),
  version: PROJECT_CONTENT_VERSION,
  asOf: projectsContentUpdated,
  canonicalUrl: absoluteUrl("/projects/"),
  sharedRequirements: sharedRequirements.map((item) => ({ ...item, graphId: requirementGraphId(item.id) })),
  practiceStandards: practiceStandards.map((item) => ({ ...item, graphId: requirementGraphId(item.id) })),
  projects: projects.map(projectRecord),
};

export const resumeManifest = {
  version: SITE_CONTENT_VERSION,
  asOf: resumeContentUpdated,
  canonicalUrl: absoluteUrl("/resume/"),
  person: { id: person.id, name: person.name },
  educationOverview: {
    graduated: resumeEducationOverview.graduated,
    activities: resumeEducationOverview.activities.map((item) => ({ ...item })),
  },
  experience: timeline.map((entry) => ({
    id: entry.id,
    role: entry.role,
    engagementKind: entry.engagementKind,
    organization: { name: entry.organization },
    period: entry.period,
    start: entry.start,
    end: entry.end,
    ongoing: entry.ongoing,
    details: [...entry.details],
    featured: entry.featured === true,
  })),
  expandedDetails: resumeDetailList.map((detail) => ({
    id: detail.id,
    title: detail.title,
    subtitle: detail.subtitle,
    period: detail.period,
    details: [...detail.details],
    courses: [...(detail.courses ?? [])],
    canonicalUrl: absoluteUrl(detail.canonicalPath),
  })),
  linesOfThought,
  skillStacks: skillStacks.map(skillStackRecord),
  skillEvidence,
  projects: projects.map((project) => {
    const { id, name, canonicalUrl, thesis, summary, status, publication, interactiveRelease, documentation, limitations } = projectRecord(project);
    return {
      id, name, canonicalUrl, thesis, summary: [...summary], status: { ...status }, publication: { ...publication },
      interactiveRelease,
      documentation: documentation.map((item) => ({ ...item })),
      limitations: { documented: limitations.documented, items: [...limitations.items] },
    };
  }),
  provenance: provenance([
    "app/data.ts", "app/resume/resumeDetails.js", "app/resume/projects.js", "app/content/siteContent.js",
    "app/resume/skillEvidence.ts", "app/resume/thoughts.ts", "app/resume/experienceMap.ts", "app/resume/universityChronology.ts",
  ], SITE_CONTENT_VERSION, resumeContentUpdated),
};

export const toolsManifest = {
  version: TOOLS_CONTENT_VERSION,
  asOf: TOOLS_CONTENT_UPDATED,
  canonicalUrl: absoluteUrl("/tools/"),
  tools: tools.map(toolRecord),
  social: toolsSocial.map(({ name, title, url }) => ({ name, title, url })),
  provenance: provenance(
    ["app/data.ts", "app/content/siteContent.js"],
    TOOLS_CONTENT_VERSION,
    TOOLS_CONTENT_UPDATED,
  ),
};

export const shelfManifest = {
  version: SITE_CONTENT_VERSION,
  asOf: SHELF_CONTENT_UPDATED,
  canonicalUrl: absoluteUrl("/shelf/"),
  notice: shelfNotice,
  items: papers.map((paper, index) => ({
    id: `shelf-${String(index + 1).padStart(2, "0")}`,
    ...paper,
    languages: [...paper.languages],
    publishers: [...paper.publishers],
    authors: [...paper.authors],
    collections: [...paper.collections],
  })),
  provenance: provenance(["app/data.ts", "app/content/siteContent.js"], SITE_CONTENT_VERSION, SHELF_CONTENT_UPDATED),
};

function pageNode(pathname, name, description, type = "WebPage", mainEntity = null) {
  return {
    "@id": `${absoluteUrl(pathname)}#page`,
    "@type": type,
    url: absoluteUrl(pathname),
    dateModified: modified(absoluteUrl(pathname)),
    name,
    description,
    isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
    ...(mainEntity ? { mainEntity: { "@id": mainEntity } } : {}),
  };
}

function projectJsonLdNode(project) {
  const record = projectRecord(project);
  const documentation = projectDocuments.filter(({ projectId }) => projectId === project.id);
  return {
    "@id": projectGraphId(project),
    "@type": project.type,
    name: project.name,
    description: project.thesis,
    abstract: record.summary.join("\n\n"),
    url: record.canonicalUrl,
    sameAs: project.url,
    datePublished: project.publication.value,
    dateModified: record.provenance.lastUpdated,
    ...(project.publication.start && project.publication.end ? {
      temporalCoverage: `${project.publication.start}/${project.publication.end}`,
    } : {}),
    creativeWorkStatus: project.status,
    author: { "@id": person.id },
    isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
    mainEntityOfPage: { "@id": `${record.canonicalUrl}#page` },
    [namespaceGraphId("capability")]: record.capabilities.items,
    [namespaceGraphId("technology")]: record.technologies.items,
    [namespaceGraphId("emphasis")]: record.emphasis,
    [namespaceGraphId("evidence")]: record.evidence.map(({ url }) => url),
    ...(record.subjects ? { subjectOf: { "@id": latticeReadingGuide.jsonUrl } } : {}),
    [namespaceGraphId("limitation")]: record.limitations.items,
    [namespaceGraphId("documentation")]: record.documentation,
    ...(documentation.length ? { hasPart: documentation.map(({ htmlUrl }) => ({ "@id": htmlUrl })) } : {}),
    [namespaceGraphId("publicationPrecision")]: record.publication.precision,
    [namespaceGraphId("statusAsOf")]: record.status.asOf,
    [namespaceGraphId("interactiveRelease")]: record.interactiveRelease,
    [namespaceGraphId("provenance")]: record.provenance,
    [namespaceGraphId("projectLicenseDocumented")]: record.license.documented,
    ...(record.license.value ? { license: record.license.value } : {}),
    [namespaceGraphId("inheritedRequirement")]: record.inheritedRequirements.map((id) => ({ "@id": id })),
    [namespaceGraphId("relationship")]: record.relationships.map((relationship) => ({
      "@type": namespaceGraphId("ProjectRelationship"),
      [namespaceGraphId("predicate")]: relationship.predicate,
      [namespaceGraphId("target")]: { "@id": relationship.target },
      [namespaceGraphId("scope")]: relationship.scope,
    })),
  };
}

const graphContext = "https://schema.org";

const experienceNodes = resumeManifest.experience.map((entry) => ({
  "@id": `${absoluteUrl("/resume/")}#${entry.id}`,
  "@type": "Role",
  roleName: entry.role,
  startDate: entry.start,
  ...(entry.end ? { endDate: entry.end } : {}),
  description: entry.details.join("; "),
  [namespaceGraphId("periodLabel")]: entry.period,
  [namespaceGraphId("heldBy")]: { "@id": person.id },
  [namespaceGraphId("organization")]: { "@type": "Organization", name: entry.organization.name },
  [namespaceGraphId("engagementKind")]: entry.engagementKind,
  [namespaceGraphId("ongoing")]: entry.ongoing,
  [namespaceGraphId("detail")]: entry.details,
}));

const detailNodes = resumeManifest.expandedDetails.map((detail) => ({
  "@id": `${detail.canonicalUrl}#record`,
  "@type": ["CreativeWork", namespaceGraphId("ResumeRecord")],
  name: detail.title,
  ...(detail.subtitle ? { alternateName: detail.subtitle } : {}),
  temporalCoverage: detail.period,
  url: detail.canonicalUrl,
  author: { "@id": person.id },
  mainEntityOfPage: { "@id": `${detail.canonicalUrl}#page` },
  [namespaceGraphId("detail")]: [...detail.details, ...detail.courses],
}));

const requirementNodes = [
  ...sharedRequirements.map((item) => ({ "@id": requirementGraphId(item.id), "@type": "DefinedTerm", name: item.label, description: item.description, inDefinedTermSet: { "@id": requirementSetId } })),
  ...practiceStandards.map((item) => ({ "@id": requirementGraphId(item.id), "@type": "DefinedTerm", name: item.label, description: item.description, inDefinedTermSet: { "@id": requirementSetId } })),
];
const namespaceNodes = namespaceTerms.map((item) => ({
  "@id": namespaceGraphId(item.id), "@type": "DefinedTerm", name: item.label,
  description: item.description, termCode: item.id, inDefinedTermSet: { "@id": namespaceSetId },
}));
const shelfDate = (value) => /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/u.test(value) ? { datePublished: value } : {};
const toolBranchGraphNode = (branch) => ({
  "@type": branch.children?.length ? "ItemList" : "Thing",
  name: branch.label,
  ...(branch.notes?.length ? { [namespaceGraphId("detail")]: [...branch.notes] } : {}),
  ...(branch.children?.length ? {
    itemListElement: branch.children.map((child, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: toolBranchGraphNode(child),
    })),
  } : {}),
});
const toolGraphNode = (tool) => tool.kind === "application"
  ? {
      "@type": "SoftwareApplication",
      name: tool.name,
      url: tool.url,
      description: tool.summary,
      applicationCategory: tool.category,
      [namespaceGraphId("traits")]: tool.traits,
    }
  : {
      "@type": "ItemList",
      name: tool.name,
      itemListElement: tool.branches.map((branch, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: toolBranchGraphNode(branch),
      })),
    };
const thirdPartyDocuments = Object.freeze([
  ["Required notice", "/NOTICE", "text/plain", "The site notice, including required Text to Lattice attribution."],
  ["Third-party notices", "/THIRD_PARTY_NOTICES.md", "text/markdown", "Pinned component versions, revisions, upstream sources, terms, and the binary-asset provenance boundary."],
  ["Third-party license index", "/THIRD_PARTY_LICENSES.txt", "text/plain", "An index of the license texts supplied with hah.dev."],
  ["Apache License 2.0", "/LICENSES/Apache-2.0.txt", "text/plain", "License text supplied for identified Apache-licensed components."],
  ["MIT License for React and React DOM", "/LICENSES/MIT-React.txt", "text/plain", "License text supplied for the React application framework."],
  ["MIT License for Vinext", "/LICENSES/MIT-vinext.txt", "text/plain", "License text supplied for the Vinext application runtime."],
  ["MIT License for Bootstrap", "/LICENSES/MIT-Bootstrap.txt", "text/plain", "License text supplied for the Bootstrap presentation framework."],
  ["MIT License for loglevel", "/LICENSES/MIT-loglevel.txt", "text/plain", "License text supplied for loglevel."],
  ["Llama 3.3 Community License", "/LICENSES/Llama-3.3-Community-License.txt", "text/plain", "Agreement snapshot supplied for the active Llama 3.3 verifier."],
  ["Llama 3.3 Acceptable Use Policy", "/LICENSES/Llama-3.3-Acceptable-Use-Policy.md", "text/markdown", "Acceptable-use policy snapshot supplied for the active Llama 3.3 verifier."],
  ["Llama 3.1 Community License", "/LICENSES/Llama-3.1-Community-License.txt", "text/plain", "Agreement snapshot supplied for the historical remote Llama 3.1 verifier."],
  ["Llama 3.1 Acceptable Use Policy", "/LICENSES/Llama-3.1-Acceptable-Use-Policy.md", "text/markdown", "Acceptable-use policy snapshot supplied for the historical remote Llama 3.1 verifier."],
  ["Historical Llama 3.2 Community License", "/LICENSES/Llama-3.2-Community-License.txt", "text/plain", "Agreement snapshot retained for the inactive historical Llama 3.2 verifier."],
  ["Historical Llama 3.2 Acceptable Use Policy", "/LICENSES/Llama-3.2-Acceptable-Use-Policy.md", "text/markdown", "Acceptable-use policy snapshot retained for the inactive historical Llama 3.2 verifier."],
  ["Hayden Kiley Proprietary Product and Source License 1.1", "/LICENSES/LicenseRef-Hayden-Proprietary-1.1.txt", "text/plain", "Current terms governing Owner-controlled source and Official Product use."],
  ["Historical Hayden Proprietary 1.0", "/LICENSES/HISTORICAL/LicenseRef-Hayden-Proprietary-1.0.txt", "text/plain", "Superseded proprietary terms retained as historical evidence; they are not the current terms."],
  ["Historical PolyForm Noncommercial 1.0.0", "/LICENSES/HISTORICAL/PolyForm-Noncommercial-1.0.0.txt", "text/plain", "Historical license text retained as evidence of permissions attached to earlier copies; it is not a new grant over material first published under the current terms."],
  ["Hayden Kiley’s portfolio content terms", "/LICENSES/LicenseRef-Hayden-Portfolio-Content.txt", "text/plain", "Terms governing owner-authored portfolio content."],
].map(([name, pathname, encodingFormat, description]) => Object.freeze({ name, pathname, encodingFormat, description })));
const thirdPartyDocumentNodes = thirdPartyDocuments.map((document) => ({
  "@id": absoluteUrl(document.pathname),
  "@type": "DigitalDocument",
  name: document.name,
  url: absoluteUrl(document.pathname),
  encodingFormat: document.encodingFormat,
  description: document.description,
  isPartOf: { "@id": thirdPartyDocumentsId },
}));
const projectDocumentNodes = projectDocuments.map((document) => ({
  "@id": document.htmlUrl,
  "@type": "DigitalDocument",
  name: document.title,
  url: document.htmlUrl,
  encodingFormat: document.htmlMediaType,
  version: PROJECT_DOCUMENTS_VERSION,
  dateModified: PROJECT_DOCUMENTS_UPDATED,
  about: { "@id": projectGraphId(projectBySlug(document.projectId)) },
  isPartOf: { "@id": projectGraphId(projectBySlug(document.projectId)) },
  encoding: {
    "@type": "MediaObject",
    contentUrl: document.markdownUrl,
    encodingFormat: document.markdownMediaType,
  },
}));

export const knowledgeGraph = {
  "@context": graphContext,
  "@graph": [
    {
      "@id": `${SITE_ORIGIN}/#website`, "@type": "WebSite", url: `${SITE_ORIGIN}/`, name: "hah.dev",
      description: person.headline, author: { "@id": person.id }, dateModified: portfolioUpdated,
      license: SITE_CONTENT_TERMS_URL, [namespaceGraphId("sourceCodeTerms")]: SITE_SOURCE_TERMS_URL,
    },
    {
      "@id": person.id, "@type": "Person", name: person.name, givenName: person.givenName,
      familyName: person.familyName, description: person.headline,
      homeLocation: { "@type": "Place", name: person.homeLocation }, sameAs: [...person.profiles],
    },
    pageNode("/", "hah.dev", person.headline, "ProfilePage", person.id),
    pageNode("/resume/", "Resume", "Hayden Howard’s experience, education, projects, and interdisciplinary skill stacks.", "ProfilePage", resumeRecordsId),
    pageNode("/tools/", "Tools", "A considered productivity and technology stack used by Hayden Howard.", "CollectionPage", toolsListId),
    pageNode("/shelf/", "Shelf", shelfManifest.notice, "CollectionPage", shelfListId),
    pageNode("/projects/", "Projects", "Public projects and their explicit relationships, capabilities, evidence, and limitations.", "CollectionPage", projectsListId),
    pageNode("/requirements/", "Requirements", "Shared public project requirements and practice standards.", "CollectionPage", requirementSetId),
    pageNode("/ns/", "hah.dev semantic vocabulary", "Definitions for the hah.dev JSON-LD extension terms.", "CollectionPage", namespaceSetId),
    pageNode("/third-party-notices/", "Legal and third-party notices", "Hayden Kiley’s current license terms, historical records, and third-party credits for hah.dev and Text to Lattice.", "WebPage", thirdPartyDocumentsId),
    ...projects.map((project) => pageNode(project.canonicalPath, project.name, project.thesis, "WebPage", projectGraphId(project))),
    pageNode(textToLatticeContract.canonicalPath, textToLatticeContract.name, applicationDescription, "WebPage", applicationId),
    ...resumeDetailList.map((detail) => pageNode(detail.canonicalPath, detail.title, `${detail.title}${detail.subtitle ? `, ${detail.subtitle}` : ""}: ${detail.period}.`, "WebPage", `${absoluteUrl(detail.canonicalPath)}#record`)),
    { "@id": requirementSetId, "@type": "DefinedTermSet", name: "hah.dev project requirements and practice standards", url: absoluteUrl("/requirements/") },
    ...requirementNodes,
    { "@id": namespaceSetId, "@type": "DefinedTermSet", name: "hah.dev semantic vocabulary", url: absoluteUrl("/ns/") },
    ...namespaceNodes,
    {
      "@id": thirdPartyDocumentsId,
      "@type": "ItemList",
      name: "hah.dev legal notices and license documents",
      url: absoluteUrl("/third-party-notices/"),
      itemListElement: thirdPartyDocumentNodes.map((node, index) => ({
        "@type": "ListItem", position: index + 1, item: { "@id": node["@id"] },
      })),
    },
    ...thirdPartyDocumentNodes,
    ...projectDocumentNodes,
    { "@id": latticeReadingGuide.jsonUrl, "@type": "DigitalDocument", name: "Lattice documentation and evidence guide",
      url: latticeReadingGuide.jsonUrl, encodingFormat: "application/json", dateModified: latticeReadingGuide.updated,
      about: { "@id": projectGraphId(projectBySlug("lattice")) } },
    ...projects.map(projectJsonLdNode),
    { "@id": projectsListId, "@type": "ItemList", name: "Projects", itemListElement: projects.map((project, index) => ({ "@type": "ListItem", position: index + 1, item: { "@id": projectGraphId(project) } })) },
    {
      "@id": applicationId, "@type": "SoftwareApplication", name: textToLatticeContract.name,
      description: applicationDescription,
      url: absoluteUrl(textToLatticeContract.canonicalPath),
      dateModified: textToLatticeContract.lastUpdated,
      applicationCategory: "Portfolio demonstration", operatingSystem: "Modern browser with JavaScript over HTTPS",
      creativeWorkStatus: applicationReleaseStatus,
      ...(applicationReleaseNotes.length > 0 ? { releaseNotes: [...applicationReleaseNotes] } : {}),
      isPartOf: { "@id": projectGraphId(projectBySlug("lattice")) },
      mainEntityOfPage: { "@id": `${absoluteUrl(textToLatticeContract.canonicalPath)}#page` },
      [namespaceGraphId("interactiveRelease")]: applicationReleaseStatus,
      [namespaceGraphId("publicationMode")]: applicationPublicationMode,
      [namespaceGraphId("inputContract")]: textToLatticeContract.input,
      [namespaceGraphId("outputContract")]: textToLatticeContract.output,
      [namespaceGraphId("constraint")]: [...textToLatticeContract.constraints],
      [namespaceGraphId("usagePolicy")]: {
        status: "active",
        endpoint: absoluteUrl("/api/lattice"),
        method: "POST",
        requestBody: Object.freeze(["text", "requested_mode", "schema_version"]),
        schemaVersion: 1,
        trigger: "explicit user confirmation",
        globalUtcDayLimit: 30,
        ordinaryBrowserCookieJarUtcDayLimit: 3,
        operatorEndedQualification: { globalUtcDayLimit: null, ordinaryBrowserCookieJarUtcDayLimit: null, serviceExpiry: null },
        quotaIdentity: "One opaque HttpOnly cookie scoped to /api/lattice until the next UTC-day boundary; no IP or browser fingerprint.",
        applicationRetention: "No application storage, raw-content logging, cache, queue, or analytics for source, prompts, candidates, or results.",
        retry: "No automatic browser retry.",
        providerFallback: "None; generator and verifier provider targets are fixed.",
        historicalControls: "The WebLLM/MLC runtime, quota lease, Turnstile attestation, renewal, and release protocol are inactive provenance.",
      },
      [namespaceGraphId("securityAndPrivacy")]: textToLatticeContract.securityAndPrivacy,
      [namespaceGraphId("generator")]: textToLatticeContract.implementation.generator,
      [namespaceGraphId("verifier")]: textToLatticeContract.implementation.verifier,
      [namespaceGraphId("runtime")]: textToLatticeContract.implementation.runtime,
    },
    ...experienceNodes,
    ...detailNodes,
    { "@id": resumeRecordsId, "@type": "ItemList", name: "Résumé records", itemListElement: [...experienceNodes, ...detailNodes].map((node, index) => ({ "@type": "ListItem", position: index + 1, item: { "@id": node["@id"] } })) },
    {
      "@id": toolsListId, "@type": "ItemList", name: "Tools",
      itemListElement: toolsManifest.tools.map((tool, index) => ({
        "@type": "ListItem", position: index + 1,
        item: toolGraphNode(tool),
      })),
      [namespaceGraphId("detail")]: toolsManifest.social,
    },
    {
      "@id": shelfListId, "@type": "ItemList", name: "Shelf", description: shelfManifest.notice,
      itemListElement: shelfManifest.items.map((item, index) => ({
        "@type": "ListItem", position: index + 1,
        item: {
          "@type": "CreativeWork", name: item.title, ...shelfDate(item.date), [namespaceGraphId("displayDate")]: item.date,
          inLanguage: item.languages, publisher: item.publishers.map((name) => ({ "@type": "Organization", name })),
          author: item.authors.map((name) => ({ "@type": "Person", name })), [namespaceGraphId("collection")]: item.collections,
        },
      })),
    },
  ],
};

/**
 * Return the bounded JSON-LD graph for one public page.
 * @param {string} pathname
 * @param {ReturnType<typeof projectBySlug>} project
 */
export function jsonLdForPage(pathname, project = null) {
  const graph = knowledgeGraph["@graph"];
  const ids = new Set([`${SITE_ORIGIN}/#website`, person.id, `${absoluteUrl(pathname)}#page`]);
  const page = graph.find((node) => node["@id"] === `${absoluteUrl(pathname)}#page`);
  if (page?.mainEntity?.["@id"]) ids.add(page.mainEntity["@id"]);
  if (pathname === "/resume/") [...experienceNodes, ...detailNodes].forEach((node) => ids.add(node["@id"]));
  if (pathname === "/projects/") projects.forEach((item) => ids.add(projectGraphId(item)));
  if (pathname === "/requirements/") {
    ids.add(requirementSetId);
    requirementNodes.forEach((node) => ids.add(node["@id"]));
  }
  if (pathname === "/ns/") {
    ids.add(namespaceSetId);
    namespaceNodes.forEach((node) => ids.add(node["@id"]));
  }
  if (pathname === "/third-party-notices/") {
    ids.add(thirdPartyDocumentsId);
    thirdPartyDocumentNodes.forEach((node) => ids.add(node["@id"]));
  }
  if (project) {
    ids.add(projectGraphId(project));
    projectDocuments
      .filter(({ projectId }) => projectId === project.id)
      .forEach(({ htmlUrl }) => ids.add(htmlUrl));
    project.relationships.forEach(({ target }) => ids.add(relationshipTargetId(target)));
    sharedRequirements.forEach(({ id }) => ids.add(requirementGraphId(id)));
  }
  if (pathname === textToLatticeContract.canonicalPath) {
    ids.add(projectGraphId(projectBySlug("lattice")));
    ids.add(applicationId);
    projectDocuments
      .filter(({ projectId }) => projectId === "lattice")
      .forEach(({ htmlUrl }) => ids.add(htmlUrl));
  }
  const detail = resumeDetailBySlug(pathname.match(/^\/resume\/([^/]+)\/$/u)?.[1] ?? "");
  if (detail) ids.add(`${absoluteUrl(detail.canonicalPath)}#record`);
  return { "@context": graphContext, "@graph": graph.filter((node) => ids.has(node["@id"])) };
}

const heading = (text) => text.replace(/[\r\n]+/gu, " ").trim();
const machineValueLabel = (value) => {
  const words = heading(value).replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};
const bullets = (items, empty = "Not documented.") => items.length ? items.map((item) => `- ${item}`).join("\n") : `- ${empty}`;
const documentationMarkdownLine = (document) => document.markdownUrl
  ? `${document.label}: HTML ${document.url}; Markdown ${document.markdownUrl}`
  : `${document.label}: ${document.url}`;

export function renderAboutMarkdown({ includeWorkbench = true } = {}) {
  const writing = [
    ...essays.map(({ title, href }) => `[${title}](${absoluteUrl(href)}) — Essay`),
    ...documents.map(({ title, kind, href }) => `[${title}](${absoluteUrl(href)}) — ${kind}`),
  ];
  const questions = homeQuestions.map(({ question, answer }) => {
    const rendered = Array.isArray(answer) ? answer.map((item) => `1. ${item}`).join("\n") : answer;
    return `## ${heading(question)}\n\n${rendered}`;
  }).join("\n\n");
  return [
    `# ${person.name}`,
    `Canonical URL: ${SITE_ORIGIN}/`,
    `Visual: ${ASCII_CHARACTER_DESCRIPTION}`,
    ...homeIntroduction,
    ...(includeWorkbench ? ["## Workbench", bullets(linesOfThought.map(line => `[${line.title}](${line.url}) — ${line.question}`))] : []),
    "## Writing", bullets(writing),
    "## Terminal", `[Terminal index](${terminalIndex})\n\n\`curl -fsSL ${terminalIndex}\``,
    questions,
  ].join("\n\n") + "\n";
}

function renderLinesOfThought() {
  return linesOfThought.map(line => {
    const stops = line.stops.map(({ id, date, label, reading }) => {
      const stop = new URL(line.url);
      stop.searchParams.set("stop", id);
      return `${date} · [${label}](${stop.href})${reading ? " — " + reading : ""}`;
    });
    return `## [${line.title}](${line.url})\n\n${line.question}\n\n${bullets(stops)}`;
  }).join("\n\n");
}

function renderSkillEvidence() {
  // Group related skills when the example and destination are identical.
  const examples = new Map();
  for (const [skill, items] of Object.entries(skillEvidence)) {
    for (const { title, artifact, sourceTitle, url, basis, note } of items) {
      const label = [title, artifact ?? sourceTitle].filter(Boolean).join(" · ");
      const context = basis === "technology" ? "Listed technology" : note;
      const detail = `[${label}](${url})${context ? " — " + context : ""}`;
      if (!examples.has(detail)) examples.set(detail, []);
      examples.get(detail).push(skill);
    }
  }
  return bullets([...examples].map(([detail, labels]) => `${labels.join(", ")} · ${detail}`));
}

export function renderResumeMarkdown() {
  const experience = resumeManifest.experience.map((entry) => `## ${heading(entry.role)} — ${heading(entry.organization.name)}\n\n- Engagement: ${entry.engagementKind}\n- Period: ${entry.period}\n\n${bullets(entry.details, "No additional details are stated.")}`).join("\n\n");
  const details = resumeManifest.expandedDetails.map((detail) => `## ${heading(detail.title)}${detail.subtitle ? ` — ${heading(detail.subtitle)}` : ""}\n\nCanonical URL: ${detail.canonicalUrl}\n\n${detail.period}\n\n${bullets([...detail.details, ...detail.courses])}`).join("\n\n");
  const skills = resumeManifest.skillStacks.map((stack) => {
    const sections = stack.sections.map((section) => (
      `${section.label ? `### ${heading(section.label)}\n\n` : ""}${bullets(section.items)}`
    )).join("\n\n");
    return `## ${heading(stack.title)}\n\n${sections}`;
  }).join("\n\n");
  const activities = resumeManifest.educationOverview.activities.map(({ label, start }) => `- ${label} — ${start}`).join("\n");
  const projectCards = resumeManifest.projects.map((project) => `## ${heading(project.name)}\n\nCanonical URL: ${project.canonicalUrl}${project.interactiveRelease === "not-applicable" ? "" : `\n\nInteractive client: ${heading(project.interactiveRelease)}`}\n\n${project.summary.join("\n\n")}\n\n### Documentation\n\n${bullets(project.documentation.map(documentationMarkdownLine))}\n\n### Limitations\n\n${bullets(project.limitations.items)}`).join("\n\n");
  return `# Resume\n\nCanonical URL: ${resumeManifest.canonicalUrl}\n\n## University\n\nGraduated ${resumeManifest.educationOverview.graduated}\n\n${activities}\n\n# Workbench — Lines of thought\n\n${renderLinesOfThought()}\n\n# Experience and education\n\n${experience}\n\n# Expanded résumé details\n\n${details}\n\n# Projects\n\n${projectCards}\n\n# Skill evidence\n\n${renderSkillEvidence()}\n\n# Skill stacks\n\n${skills}\n`;
}

function relationshipLabel(item) {
  const targetProject = projects.find((project) => projectGraphId(project) === item.target);
  const targetStandard = [...sharedRequirements, ...practiceStandards].find((standard) => requirementGraphId(standard.id) === item.target);
  return `${item.predicate} → ${targetProject?.name ?? targetStandard?.label ?? item.target} (${item.scope})`;
}

function implementationMarkdown() {
  const { generator, verifier, runtime, historicalLocalRuntime } = textToLatticeContract.implementation;
  return `### Server-side implementation provenance\n\n- Generator: ${generator.name} (${generator.modelId}); ${generator.revision}; ${generator.inferenceSummary}; model card ${generator.repository}; ${generator.licenseName}: ${generator.licenseUrl}\n- Verifier: ${verifier.name} (${verifier.modelId}); ${verifier.revision}; bounded verification and certification output; model card ${verifier.repository}\n- Runtime: ${runtime.name} ${runtime.version}; documentation ${runtime.documentationUrl}; fixed provider endpoint ${runtime.repository}; tokenizer ${runtime.tokenizerName} ${runtime.tokenizerVersion}; ${runtime.structuredOutputName} ${runtime.structuredOutputVersion}\n- Provider terms: ${runtime.structuredOutputLicenseName}: ${runtime.structuredOutputLicenseUrl}\n- Historical local runtime: ${historicalLocalRuntime.status}; ${historicalLocalRuntime.runtime}; ${historicalLocalRuntime.statement}\n- Runtime equivalence boundary: ${runtime.wasmLicenseStatus}\n- Llama license: ${verifier.licenseUrl}\n- Llama acceptable-use policy: ${verifier.acceptableUseUrl}`;
}

function usagePolicyMarkdown() {
  const security = textToLatticeContract.securityAndPrivacy;
  return [
    "### Usage policy",
    "",
    `- Endpoint: ${absoluteUrl("/api/lattice")} accepts same-origin POST only. The browser contacts no provider origin. The Worker uses the API-scoped opaque HttpOnly quota cookie and discards Cloudflare’s cf_clearance cookie.`,
    "- Exact JSON request body: {text, requested_mode, schema_version: 1}; no additional fields",
    "- Trigger: only the visitor's explicit Process with external service confirmation",
    "- Standard daily admission is at most 30 accepted transformations globally per UTC day and 3 per ordinary persistent browser cookie jar. The original operator-ended browser qualification temporarily lifted both limits. The service uses no IP address or browser fingerprint as a quota identity.",
    `- External processing: ${security.huggingFace.summary}`,
    "- Application retention: no database, object storage, raw-content log, cache, queue, or analytics event for source, prompts, candidates, results, or raw provider bodies; responses use Cache-Control: no-store",
    "- Failure: one bounded success or machine-readable error; no automatic browser retry and no provider or model fallback",
    `- Provider boundary: ${security.api.limitation}`,
    "- Historical boundary: the WebLLM/MLC browser runtime, bodyless quota lease, Turnstile attestation, renewal, and release protocol are inactive and retained only as provenance",
  ].join("\n");
}

function securityAndPrivacyMarkdown() {
  const security = textToLatticeContract.securityAndPrivacy;
  const upstreamLinks = security.huggingFace.sources
    .map(({ label, url }) => `- ${label}: ${url}`)
    .join("\n");
  const apiLinks = security.api.sources
    .map(({ label, url }) => `- ${label}: ${url}`)
    .join("\n");
  return [
    "### Security and privacy",
    "",
    "#### Input and model hardening",
    "",
    security.inputHardening.summary,
    "",
    bullets(security.inputHardening.limits),
    "",
    bullets(security.inputHardening.isolation),
    "",
    "#### Hugging Face boundary",
    "",
    security.huggingFace.summary,
    "",
    bullets(security.huggingFace.protections),
    "",
    security.huggingFace.residualDisclosure,
    "",
    upstreamLinks,
    "",
    "#### Same-origin remote capability",
    "",
    security.api.summary,
    "",
    bullets(security.api.rules),
    "",
    security.api.limitation,
    "",
    apiLinks,
    "",
    "#### Output handling",
    "",
    security.outputProtection.summary,
    "",
    bullets(security.outputProtection.controls),
    "",
    security.outputProtection.limitation,
  ].join("\n");
}

export function renderProjectMarkdown(slug) {
  const project = projectsManifest.projects.find((item) => item.slug === slug);
  if (!project) return null;
  const releaseStatus = project.interactiveRelease === "not-applicable"
    ? ""
    : `\n\nInteractive client release: ${machineValueLabel(project.interactiveRelease)}`;
  const applicationAvailability = applicationReleaseStatus === "held"
    ? "The interactive client is not included in the public bundle when the machine release record contains an open blocker. This section documents the client contract and accepted residuals; it does not make the conversion client available."
    : applicationReleaseStatus === "enabled"
      ? "The public interactive client is included in the public bundle."
      : "No public interactive client is represented as available.";
  const tool = slug === "lattice" ? `\n\n## ${textToLatticeContract.name}\n\nCanonical URL: ${absoluteUrl(textToLatticeContract.canonicalPath)}\n\nPublic client status: ${machineValueLabel(applicationReleaseStatus)}\n\nPublication mode: ${machineValueLabel(applicationPublicationMode)}. ${applicationAvailability}\n\n${textToLatticeContract.purpose}${applicationReleaseNotes.length > 0 ? `\n\n### Release status\n\n${applicationReleaseNotes.join("\n\n")}` : ""}\n\n### Input\n\n${textToLatticeContract.input}\n\n### Output\n\n${textToLatticeContract.output}\n\n### Process\n\n${bullets(textToLatticeContract.process)}\n\n### Constraints\n\n${bullets(textToLatticeContract.constraints)}\n\n${securityAndPrivacyMarkdown()}\n\n${usagePolicyMarkdown()}\n\n${implementationMarkdown()}` : "";
  const overview = project.readingGuide ? [project.thesis, project.readingGuide.introduction] : project.summary;
  const edge = latticeReadingGuide.edgeArchitecture;
  const edgeSection = project.readingGuide ? [
    `## ${edge.title}`,
    ...edge.claims.map(({ id, title, summary }) => `**[${title}](${project.readingGuide.evidence}#${id})**\n\n${summary}`),
  ].join("\n\n") : "";
  const evidence = project.evidence.map(({ url }) => url);
  if (project.readingGuide) evidence.push(`[Evidence by claim](${project.readingGuide.evidence})`, `[Reading guide (JSON)](${project.readingGuide.json})`);
  const scopedList = (field, fallback) => project.subjects
    ? project.subjects.map((subject) => `### ${subject.name}\n\n${bullets(subject[field])}`).join("\n\n")
    : bullets(fallback);
  return `# ${heading(project.name)}\n\nCanonical URL: ${project.canonicalUrl}\n\nExternal URL: ${project.externalUrl}\n\nStatus: ${project.status.value} as of ${project.status.asOf}\n\nPublication: ${project.publication.label} (${project.publication.precision})${releaseStatus}\n\n${[...overview, edgeSection].filter(Boolean).join("\n\n")}\n\n## Emphasis\n\n${scopedList("emphasis", project.emphasis)}\n\n## Capabilities\n\n${scopedList("capabilities", project.capabilities.items)}\n\n## Technologies\n\n${scopedList("technologies", project.technologies.items)}\n\n## Evidence\n\n${bullets(evidence)}\n\n## Documentation\n\n${bullets(project.documentation.map(documentationMarkdownLine))}\n\n## Limitations\n\n${bullets(project.limitations.items)}\n\n## Relationships\n\n${bullets(project.relationships.map(relationshipLabel))}\n\n## Inherited requirements\n\n${bullets(sharedRequirements.map(({ label, id }) => `${label}: ${absoluteUrl(`/requirements/#${id}`)}`))}\n\n## Provenance\n\n- Repository: ${project.provenance.repository}\n- Sources: ${project.provenance.sourcePaths.join(", ")}\n- Version: ${project.provenance.version}\n- Last updated: ${project.provenance.lastUpdated}\n- External project license: ${project.license.documented ? projectLicenses.get(project.id).name + " " + project.license.value : "not documented in this portfolio record."}\n- This portfolio record’s authored content: ${SITE_CONTENT_TERMS_URL}.${tool}\n`;
}

export function renderProjectsMarkdown() {
  return `# Projects\n\nCanonical URL: ${absoluteUrl("/projects/")}\n\n${projects.map(({ slug }) => renderProjectMarkdown(slug)).join("\n\n---\n\n")}`;
}

function toolBranchLines(branches, ancestorContinues = [], separateRootBranches = false) {
  const lines = [];

  branches.forEach((branch, index) => {
    const isLast = index === branches.length - 1;
    const continues = !isLast;
    const ancestorPrefix = ancestorContinues
      .map((ancestorContinuesAfterNode) => ancestorContinuesAfterNode ? "│  " : "   ")
      .join("");

    if (separateRootBranches && ancestorContinues.length === 0 && index > 0) lines.push("");
    lines.push(`${ancestorPrefix}${isLast ? "└─ " : "├─ "}${branch.label}`);

    const notePrefix = [...ancestorContinues, continues]
      .map((ancestorContinuesAfterNode) => ancestorContinuesAfterNode ? "│  " : "   ")
      .join("");
    for (const note of branch.notes ?? []) lines.push(`${notePrefix}${note}`);

    if (branch.children?.length) {
      lines.push(...toolBranchLines(
        branch.children,
        [...ancestorContinues, continues],
        separateRootBranches,
      ));
    }
  });

  return lines;
}

export function renderToolsMarkdown() {
  const records = toolsManifest.tools.map((tool) => {
    const metadata = [
      tool.category ? `- Category: ${tool.category}` : null,
      tool.url ? `- URL: ${tool.url}` : null,
      tool.summary ? `- Summary: ${tool.summary}` : null,
    ].filter(Boolean);
    const details = metadata.length ? `${metadata.join("\n")}\n\n` : "";
    const branches = toolBranchLines(tool.branches, [], tool.kind === "provisions").join("\n");

    return `## ${heading(tool.name)}\n\n${details}### Branches\n\n\`\`\`text\n${branches}\n\`\`\``;
  }).join("\n\n");
  const social = toolsManifest.social.map((profile) => `- ${profile.name}: ${profile.url}`).join("\n");
  return `# Tools\n\nCanonical URL: ${toolsManifest.canonicalUrl}\n\n${records}\n\n## Social\n\n${social}\n`;
}

export function renderShelfMarkdown() {
  const records = shelfManifest.items.map((item) => `## ${heading(item.title)}\n\n- Language: ${item.languages.join(", ")}\n- Publisher: ${item.publishers.join(", ")}\n- Date: ${item.date}\n- Author(s): ${item.authors.join(", ")}\n- Collection(s): ${item.collections.join(", ")}`).join("\n\n");
  return `# Shelf\n\nCanonical URL: ${shelfManifest.canonicalUrl}\n\n${shelfManifest.notice}\n\n${records}\n`;
}

export function renderLlmsTxt() {
  const documentation = projectDocuments
    .flatMap((document) => [
      `- [${document.title} — interactive HTML](${document.htmlUrl})`,
      `- [${document.title} — Markdown](${document.markdownUrl})`,
    ])
    .join("\n");
  const releaseEvidence = [
    ["Text to Lattice release qualification", "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md"],
    ["Text to Lattice machine release register", "TEXT-TO-LATTICE-RELEASE-REGISTER.json"],
    ["Llama-use evaluation cases", "LLAMA-USE-EVALUATION-CASES.json"],
  ].map(([label, filename]) => `- [${label}](${absoluteUrl(`/documentation/text-to-lattice/${filename}`)})`).join("\n");
  const releaseBoundary = applicationReleaseStatus === "held"
    ? "The Text to Lattice interactive client is held."
    : applicationReleaseStatus === "enabled"
      ? "The Text to Lattice interactive client is enabled."
      : "No Text to Lattice interactive client is represented as available.";
  return `# hah.dev\n\n> ${person.headline}\n\nAuthoritative public portfolio map. ${releaseBoundary} After explicit confirmation, Text to Lattice first sends a content-free bodyless cookie-setup POST to the same-origin /api/lattice path and, after an accepted 204, exactly one content-bearing POST with {text, requested_mode, schema_version: 1}. Only the second request contains submitted text or can initiate provider processing. The browser may attach one API-scoped opaque HttpOnly quota cookie; standard daily admission is 30 transformations globally and 3 per ordinary persistent cookie jar, without IP identity or browser fingerprinting. The original operator-ended browser qualification temporarily lifted both limits. The server uses Parasail for Qwen generation and CoreWeave for Llama 3.3 70B review. Hugging Face routes both models through OpenRouter. hah.dev does not incorporate submitted text or results into these public files or retain them in application storage, raw-content logs, caches, queues, or analytics; the browser does not retry automatically, and the server does not fall back to another provider or model. ${textToLatticeContract.securityAndPrivacy.huggingFace.residualDisclosure}\n\n## Primary pages\n\n- [About](${SITE_ORIGIN}/)\n- [Resume](${absoluteUrl("/resume/")})\n- [Projects](${absoluteUrl("/projects/")})\n- [Requirements](${absoluteUrl("/requirements/")})\n- [Semantic vocabulary](${absoluteUrl("/ns/")})\n- [Legal and third-party notices](${absoluteUrl("/third-party-notices/")})\n- [Tools](${absoluteUrl("/tools/")})\n- [Shelf](${absoluteUrl("/shelf/")})\n\n## Lattice documentation\n\n${documentation}\n\n### Text to Lattice release evidence\n\n${releaseEvidence}\n\n## Structured records\n\n- [Project manifest](${absoluteUrl("/projects.json")})\n- [Resume manifest](${absoluteUrl("/resume.json")})\n- [Tools manifest](${absoluteUrl("/tools.json")})\n- [Shelf manifest](${absoluteUrl("/shelf.json")})\n- [Knowledge graph](${absoluteUrl("/knowledge-graph.jsonld")})\n- [Project schema, current v2](${absoluteUrl("/schemas/projects-v2.schema.json")})\n- [Project schema, archived v1](${absoluteUrl("/schemas/projects-v1.schema.json")})\n\n## Canonical text\n\n- [Terminal index](${terminalIndex})\n- [About Markdown](${absoluteUrl("/content/about.md")})\n- [Resume Markdown](${absoluteUrl("/content/resume.md")})\n- [Projects Markdown](${absoluteUrl("/content/projects.md")})\n- [Tools Markdown](${absoluteUrl("/content/tools.md")})\n- [Shelf Markdown](${absoluteUrl("/content/shelf.md")})\n- [Complete authoritative text](${absoluteUrl("/llms-full.txt")})\n\n## Provenance and terms\n\n- [Portfolio repository](${SITE_REPOSITORY})\n- Site content version: ${SITE_CONTENT_VERSION}\n- Last updated: ${portfolioUpdated}\n- [Current source terms](${SITE_SOURCE_TERMS_URL})\n- [Authored portfolio-content terms](${SITE_CONTENT_TERMS_URL})\n- [Legal, historical, and third-party notices](${absoluteUrl("/third-party-notices/")})\n`;
}

export function renderLlmsFull() {
  const requirements = [...sharedRequirements, ...practiceStandards].map((item) => `- ${item.label}: ${item.description} (${requirementGraphId(item.id)})`).join("\n");
  const vocabulary = namespaceTerms.map((item) => `- ${item.id}: ${item.description}`).join("\n");
  return `# hah.dev — complete authoritative portfolio text\n\nAs of: ${portfolioUpdated}\nVersion: ${SITE_CONTENT_VERSION}\nRepository: ${SITE_REPOSITORY}\nCurrent site source terms: ${SITE_SOURCE_TERMS_URL}\nAuthored portfolio-content terms: ${SITE_CONTENT_TERMS_URL}\n\n## Representation boundary\n\nThis file contains owner-authored public portfolio information. The Writing section links to the selected essays and documents. Only after explicit confirmation, Text to Lattice first sends a content-free bodyless cookie-setup POST to the same-origin /api/lattice path and, after an accepted 204, exactly one content-bearing POST with {text, requested_mode, schema_version: 1}. Only the second request contains submitted text or can initiate provider processing. The browser may attach one API-scoped opaque HttpOnly quota cookie; standard daily admission is 30 transformations globally and 3 per ordinary persistent cookie jar, without IP identity or browser fingerprinting. The original operator-ended browser qualification temporarily lifted both limits. Its server uses Parasail for Qwen generation and CoreWeave for Llama 3.3 70B review. Hugging Face routes both models through OpenRouter. hah.dev does not incorporate source, prompts, candidates, findings, or results here or keep them in application storage, raw-content logs, caches, queues, or analytics. The browser does not retry automatically, and the server does not fall back to another provider or model. ${textToLatticeContract.securityAndPrivacy.huggingFace.residualDisclosure}\n\n## Requirements and practice standards\n\n${requirements}\n\n## Semantic vocabulary\n\n${vocabulary}\n\n---\n\n${renderAboutMarkdown({ includeWorkbench: false })}\n\n---\n\n${renderResumeMarkdown()}\n\n---\n\n${renderProjectsMarkdown()}\n\n---\n\n${renderToolsMarkdown()}\n\n---\n\n${renderShelfMarkdown()}`;
}

const xmlEscape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
export function renderSitemap() {
  const urls = [
    ...canonicalHtmlRoutes.map(({ pathname }) => absoluteUrl(pathname)),
    ...projectDocuments.map(({ htmlUrl }) => htmlUrl),
    terminalIndex,
  ];
  const rows = urls.map((url) => `  <url>\n    <loc>${xmlEscape(url)}</loc>\n    <lastmod>${modified(url)}</lastmod>\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}
export function renderRobots() {
  return `User-agent: *\nAllow: /\nDisallow: /api/lattice\n\nSitemap: ${absoluteUrl("/sitemap.xml")}\n`;
}

const projectKinds = [...new Set(projects.map(({ type }) => type))];
const projectStatuses = [...new Set(projects.map(({ status }) => status))];
const publicationPrecisions = [...new Set(projects.map(({ publication }) => publication.precision))];
const interactiveReleaseStatuses = ["held", "enabled", "not-applicable"];
const relationshipPredicates = [...new Set(projects.flatMap(({ relationships }) => relationships.map(({ relation }) => relation)))];
const relationshipTargets = [
  ...projects.map(projectGraphId),
  ...sharedRequirements.map(({ id }) => requirementGraphId(id)),
  ...practiceStandards.map(({ id }) => requirementGraphId(id)),
];

export const projectsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": absoluteUrl("/schemas/projects-v2.schema.json"),
  title: "hah.dev project manifest",
  type: "object",
  additionalProperties: false,
  required: ["schema", "version", "asOf", "canonicalUrl", "sharedRequirements", "practiceStandards", "projects"],
  properties: {
    schema: { const: absoluteUrl("/schemas/projects-v2.schema.json") },
    version: { "$ref": "#/$defs/nonEmptyString" },
    asOf: { type: "string", format: "date" },
    canonicalUrl: { const: absoluteUrl("/projects/") },
    sharedRequirements: { type: "array", items: { "$ref": "#/$defs/standard" } },
    practiceStandards: { type: "array", items: { "$ref": "#/$defs/standard" } },
    projects: { type: "array", minItems: 1, items: { "$ref": "#/$defs/project" } },
  },
  "$defs": {
    nonEmptyString: { type: "string", minLength: 1 },
    uri: { type: "string", format: "uri", pattern: "^https://" },
    stringList: {
      type: "object", additionalProperties: false, required: ["documented", "items"],
      properties: { documented: { type: "boolean" }, items: { type: "array", items: { "$ref": "#/$defs/nonEmptyString" } } },
      allOf: [
        { if: { properties: { documented: { const: false } }, required: ["documented"] }, then: { properties: { items: { type: "array", maxItems: 0 } } } },
        { if: { properties: { documented: { const: true } }, required: ["documented"] }, then: { properties: { items: { type: "array", minItems: 1 } } } },
      ],
    },
    standard: {
      type: "object", additionalProperties: false, required: ["id", "label", "description", "graphId"],
      properties: {
        id: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" }, label: { "$ref": "#/$defs/nonEmptyString" },
        description: { "$ref": "#/$defs/nonEmptyString" },
        graphId: { type: "string", enum: relationshipTargets.filter((value) => value.includes("/requirements/")) },
      },
    },
    evidence: { type: "object", additionalProperties: false, required: ["type", "url"], properties: { type: { const: "authoritative-link" }, url: { "$ref": "#/$defs/uri" } } },
    status: { type: "object", additionalProperties: false, required: ["value", "asOf"], properties: { value: { type: "string", enum: projectStatuses }, asOf: { type: "string", format: "date" } } },
    publication: {
      type: "object", additionalProperties: false, required: ["label", "value", "precision"],
      properties: {
        label: { "$ref": "#/$defs/nonEmptyString" },
        value: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
        start: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
        end: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
        precision: { type: "string", enum: publicationPrecisions },
      },
    },
    documentation: {
      type: "object",
      additionalProperties: false,
      required: ["label", "url"],
      properties: {
        id: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" },
        artifactId: { type: "string", pattern: "^DOC-[A-Z]+$" },
        label: { "$ref": "#/$defs/nonEmptyString" },
        title: { "$ref": "#/$defs/nonEmptyString" },
        scope: { type: "string", enum: ["method", "method-and-ecosystem", "wrapper"] },
        url: { "$ref": "#/$defs/uri" },
        markdownUrl: { "$ref": "#/$defs/uri" },
        htmlMediaType: { const: "text/html" },
        markdownMediaType: { const: "text/markdown" },
      },
      allOf: [{
        if: { properties: { markdownUrl: true }, required: ["markdownUrl"] },
        then: {
          properties: {
            id: true, artifactId: true, title: true, scope: true,
            htmlMediaType: true, markdownMediaType: true,
          },
          required: ["id", "artifactId", "title", "scope", "htmlMediaType", "markdownMediaType"],
        },
      }],
    },
    relationship: {
      type: "object", additionalProperties: false, required: ["predicate", "target", "scope"],
      properties: { predicate: { type: "string", enum: relationshipPredicates }, target: { type: "string", enum: relationshipTargets }, scope: { "$ref": "#/$defs/nonEmptyString" } },
    },
    provenance: {
      type: "object", additionalProperties: false, required: ["repository", "sourcePaths", "version", "lastUpdated"],
      properties: {
        repository: { const: SITE_REPOSITORY }, sourcePaths: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", minLength: 1, pattern: "^(?![/~])" } },
        version: { "$ref": "#/$defs/nonEmptyString" }, lastUpdated: { type: "string", format: "date" },
      },
    },
    license: {
      type: "object", additionalProperties: false, required: ["documented", "value"],
      properties: { documented: { type: "boolean" }, value: { type: ["string", "null"] } },
      oneOf: [
        { properties: { documented: { const: false }, value: { type: "null" } } },
        { properties: { documented: { const: true }, value: { "$ref": "#/$defs/uri" } } },
      ],
    },
    project: {
      type: "object", additionalProperties: false,
      required: ["id", "slug", "name", "kind", "thesis", "summary", "emphasis", "purpose", "problem", "users", "invariants", "capabilities", "technologies", "evidence", "limitations", "status", "publication", "interactiveRelease", "canonicalUrl", "externalUrl", "documentation", "relationships", "inheritedRequirements", "provenance", "license"],
      properties: {
        id: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" }, slug: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" },
        name: { "$ref": "#/$defs/nonEmptyString" }, kind: { type: "string", enum: projectKinds }, thesis: { "$ref": "#/$defs/nonEmptyString" },
        summary: { type: "array", minItems: 1, items: { "$ref": "#/$defs/nonEmptyString" } }, emphasis: { type: "array", minItems: 1, uniqueItems: true, items: { "$ref": "#/$defs/nonEmptyString" } },
        readingGuide: { type: "object", additionalProperties: false, required: ["introduction", "documentation", "evidence", "json"],
          properties: { introduction: { "$ref": "#/$defs/nonEmptyString" }, documentation: { "$ref": "#/$defs/uri" },
            evidence: { "$ref": "#/$defs/uri" }, json: { "$ref": "#/$defs/uri" } } },
        subjects: { type: "array", items: {
          type: "object", additionalProperties: false, required: ["id", "name", "emphasis", "capabilities", "technologies", "evidence"],
          properties: {
            id: { "$ref": "#/$defs/nonEmptyString" }, name: { "$ref": "#/$defs/nonEmptyString" },
            ...Object.fromEntries(["emphasis", "capabilities", "technologies", "evidence"].map((key) => [key, {
              type: "array", minItems: 1, uniqueItems: true, items: { "$ref": "#/$defs/nonEmptyString" },
            }])),
          },
        } },
        purpose: { "$ref": "#/$defs/stringList" }, problem: { "$ref": "#/$defs/stringList" }, users: { "$ref": "#/$defs/stringList" }, invariants: { "$ref": "#/$defs/stringList" },
        capabilities: { "$ref": "#/$defs/stringList" }, technologies: { "$ref": "#/$defs/stringList" }, evidence: { type: "array", minItems: 1, items: { "$ref": "#/$defs/evidence" } },
        limitations: { "$ref": "#/$defs/stringList" }, status: { "$ref": "#/$defs/status" }, publication: { "$ref": "#/$defs/publication" },
        interactiveRelease: { type: "string", enum: interactiveReleaseStatuses },
        canonicalUrl: { type: "string", pattern: "^https://hah\\.dev/projects/[a-z0-9-]+/$" }, externalUrl: { "$ref": "#/$defs/uri" },
        documentation: { type: "array", items: { "$ref": "#/$defs/documentation" } }, relationships: { type: "array", items: { "$ref": "#/$defs/relationship" } },
        inheritedRequirements: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", enum: sharedRequirements.map(({ id }) => requirementGraphId(id)) } },
        provenance: { "$ref": "#/$defs/provenance" }, license: { "$ref": "#/$defs/license" },
      },
    },
  },
};

export const projectsSchemaV1 = (() => {
  const schema = structuredClone(projectsSchema);
  schema.$id = absoluteUrl("/schemas/projects-v1.schema.json");
  schema.properties.schema.const = schema.$id;
  schema.$defs.project.required = schema.$defs.project.required.filter((name) => name !== "interactiveRelease");
  delete schema.$defs.project.properties.interactiveRelease;
  return schema;
})();
