import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { verifyReleaseStatusState } from "../scripts/verify-text-to-lattice-release.mjs";
import {
  HOME_CONTENT_UPDATED,
  SITE_CONTENT_UPDATED,
  SITE_CONTENT_VERSION,
  SITE_REPOSITORY,
  homeQuestions,
  sharedRequirements,
  practiceStandards,
} from "../app/content/siteContent.js";
import { documents, essays } from "../app/content/writing.js";
import { readings, sequence } from "../app/resume/experienceMap.ts";
import { thoughts } from "../app/resume/thoughts.ts";
import { proofFor, proofURL, roleProofFor, siteProofFor, skills } from "../app/resume/skillEvidence.ts";
import { TEXT_TO_LATTICE_CONTENT_UPDATED, textToLatticeContract } from "../app/content/textToLatticeContent.js";
import {
  PROJECT_DOCUMENTS_UPDATED, PROJECT_DOCUMENTS_VERSION, projectDocuments,
} from "../app/content/projectDocuments.js";
import {
  LOCAL_LATTICE_MODEL as HISTORICAL_LOCAL_LATTICE_MODEL,
} from "../app/resume/lattice/modelContract.js";
import { LATTICE_EDGE_EXTERNAL_CALL_LIMIT, LATTICE_LONG_JOB_POLICY, LATTICE_PROVIDER_CALL_LIMIT } from "../app/resume/lattice/remoteProtocol.js";
import {
  HUGGING_FACE_CHAT_COMPLETIONS_URL,
  LATTICE_REMOTE_MODELS,
} from "../workers/text-to-lattice-api/huggingFaceAdapter.js";
import {
  knowledgeGraph,
  namespaceGraphId,
  namespaceTerms,
  projectsManifest,
  projectsSchema,
  projectsSchemaV1,
  renderAboutMarkdown,
  renderLlmsFull,
  renderLlmsTxt,
  renderProjectMarkdown,
  renderResumeMarkdown,
  renderToolsMarkdown,
  resumeManifest,
  shelfManifest,
  toolsManifest,
} from "../app/semantic/portfolio.js";
import {
  RESUME_CONTENT_UPDATED,
  SHELF_CONTENT_UPDATED,
  timeline,
  TOOLS_CONTENT_UPDATED,
  TOOLS_CONTENT_VERSION,
} from "../app/data.ts";

const hah = namespaceGraphId;
import {
  canonicalHtmlRoutes,
  semanticArtifactRoutes,
  staticExportRoutes,
  staticSourceCopies,
} from "../app/semantic/routes.js";
import {
  PROJECT_CONTENT_UPDATED,
  PROJECT_CONTENT_VERSION,
  SIMULATION_CONTENT_UPDATED,
  projects,
} from "../app/resume/projects.js";
import { resumeDetailList } from "../app/resume/resumeDetails.js";

const root = resolve(new URL("..", import.meta.url).pathname);
const releaseRegister = JSON.parse(await readFile(resolve(root, "docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json"), "utf8"));
const releaseState = verifyReleaseStatusState(releaseRegister);
const expectedInteractiveRelease = releaseState.enabled ? "enabled" : "held";
let handlerPromise;

const expectedSkillStacks = [
  {
    id: "systems-architecture",
    title: "Systems Architecture",
    sections: [{
      label: null,
      items: [
        "Local-First Architecture",
        "Data Synchronization and Conflict Resolution",
        "API Integration and Boundary Design",
        "Streaming HTTP APIs (NDJSON)",
        "State Modeling",
        "Deterministic Simulation",
        "Multi-Agent Systems",
        "Requirements Engineering and Traceability",
      ],
    }],
  },
  {
    id: "interaction-and-service-design",
    title: "Interaction and Service Design",
    sections: [{
      label: null,
      items: [
        "Information Architecture",
        "Interaction Design",
        "Accessibility Engineering",
        "VoiceOver",
        "Service and Ecosystem Mapping",
      ],
    }],
  },
  {
    id: "security-and-verification",
    title: "Security and Verification",
    sections: [
      {
        label: null,
        items: [
          "Threat Modeling",
          "Content Security Policy (CSP)",
          "API Rate Limiting",
          "Input and Import Validation",
          "Adversarial Testing",
          "Regression Testing",
          "Failure-Mode and Recovery Testing",
          "Software Bill of Materials (SBOM)",
        ],
      },
      { label: "Tools", items: ["Playwright", "axe-core", "CodeQL"] },
    ],
  },
  {
    id: "data-architecture-and-interoperability",
    title: "Data Architecture and Interoperability",
    sections: [
      {
        label: null,
        items: [
          "Schema Design and Validation",
          "Entity-Relationship Modeling",
          "Metadata Crosswalks and Interoperability",
          "Catalog Data Validation",
          "Data Governance",
        ],
      },
      {
        label: "Technologies",
        items: ["SQL", "SQLite", "MySQL", "Neo4j", "MongoDB", "ArangoDB", "IndexedDB", "R"],
      },
    ],
  },
  {
    id: "technical-documentation-and-modeling",
    title: "Technical Documentation and Modeling",
    sections: [{
      label: null,
      items: [
        "Architecture and Design Documentation",
        "Technical Guides and User Manuals",
        "Standard Operating Procedures and Recovery Runbooks",
        "Unified Modeling Language (UML)",
        "Network Diagrams",
        "Data-Flow Diagrams",
        "Interactive and Exportable Documentation",
      ],
    }],
  },
  {
    id: "business-analysis-and-operational-planning",
    title: "Business Analysis and Operational Planning",
    sections: [{
      label: null,
      items: [
        "Business Process Modeling (BPMN) and Flowcharts",
        "Project Scheduling (Gantt Charts)",
        "Contract Analysis",
        "Proposal Development",
        "Risk Assessment",
        "Incident Response and Continuity Planning",
        "Release and Change Management",
      ],
    }],
  },
  {
    id: "software-development",
    title: "Software Development",
    sections: [
      {
        label: "Languages",
        items: ["Rust", "TypeScript", "JavaScript", "Python", "C#", "C++", "Java", "Bash", "GLSL"],
      },
      { label: "Design Practices", items: ["Object-Oriented Design", "SOLID Principles"] },
    ],
  },
  {
    id: "frameworks-platforms-and-delivery",
    title: "Frameworks, Platforms & Delivery",
    sections: [
      {
        label: "Application frameworks and runtimes",
        items: [".NET", "React", "Next.js", "Node.js", "Vinext", "WebAssembly", "WebGL", "Three.js", "Bootstrap"],
      },
      {
        label: "Browser APIs",
        items: ["Web Workers", "Web Crypto API", "WebRTC", "WebSockets"],
      },
      {
        label: "Build and delivery",
        items: [
          "Vite",
          "Cargo",
          "wasm-bindgen",
          "Git",
          "npm",
          "GitHub Actions",
          "Continuous Integration & Deployment (CI/CD)",
          "Cloudflare Workers",
          "Cloudflare Durable Objects",
          "Wrangler",
        ],
      },
    ],
  },
  {
    id: "fabrication-and-electronics",
    title: "Fabrication & Electronics",
    sections: [
      {
        label: "Fabrication",
        items: [
          "Laser Cutting",
          "Machined Drilling",
          "Multi-Needle Embroidery",
          "3D Printing (Fused Deposition Modeling)",
          "Sublimation Printing",
        ],
      },
      { label: "Electronics", items: ["Soldering with 63Sn–37Pb Alloy"] },
      {
        label: "Electrostatic discharge controls",
        items: ["Grounding", "Continuous Monitoring", "Wrist Straps", "ESD Smocks"],
      },
    ],
  },
].map((stack) => ({
  ...stack,
  description: "",
  items: stack.sections.flatMap(({ items }) => items),
}));

const expectedSkillStacksMarkdown = `# Skill stacks\n\n${expectedSkillStacks.map((stack) => {
  const sections = stack.sections.map((section) => [
    ...(section.label === null ? [] : [`### ${section.label}`, ""]),
    section.items.map((item) => `- ${item}`).join("\n"),
  ].join("\n")).join("\n\n");
  return `## ${stack.title}\n\n${sections}`;
}).join("\n\n")}`;

function handler() {
  handlerPromise ??= import(`${pathToFileURL(resolve(root, "dist/server/index.js")).href}?semantic=${process.pid}-${Date.now()}`)
    .then(({ default: render }) => render);
  return handlerPromise;
}

async function request(pathname, accept) {
  const render = await handler();
  let url = new URL(pathname, "https://hah.dev");
  for (let count = 0; count <= 2; count += 1) {
    const response = await render(new Request(url, { headers: { accept } }));
    if (![301, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    assert.ok(location, `${pathname} redirect has a location`);
    url = new URL(location, url);
    assert.equal(url.origin, "https://hah.dev", `${pathname} stays on the canonical origin`);
  }
  assert.fail(`${pathname} exceeded the redirect bound`);
}

function authoredDocument(html) {
  return html.split('<script id="_R_">')[0];
}

function normalizeBuildInstanceChunkReferences(html) {
  return html
    .replace(
      /\/_next\/static\/chunks\/(index|vinext|layout-segment-context)-[A-Za-z0-9_-]+\.js/gu,
      "/_next/static/chunks/$1-[build-instance].js",
    )
    .replace(
      /deploymentVersion[^0-9]+[0-9a-f-]{36}/gu,
      "deploymentVersion:[build-instance]",
    );
}

const VINEXT_BOOTSTRAP_REFERENCE_PATTERN = /(?:<script src="(\/_next\/static\/chunks\/(?:rolldown-runtime|framework|vinext)-[A-Za-z0-9_-]+\.js)" type="module" async=""><\/script>|<link rel="modulepreload" href="(\/_next\/static\/chunks\/(?:rolldown-runtime|framework|vinext)-[A-Za-z0-9_-]+\.js)" crossorigin=""\/>)/gu;
const VINEXT_BOOTSTRAP_PATH_PATTERN = /^\/_next\/static\/chunks\/(?:rolldown-runtime|framework|vinext)-[A-Za-z0-9_-]+\.js$/u;

function extractVinextBootstrapReferences(html, label) {
  const references = [];
  const body = html.replace(
    VINEXT_BOOTSTRAP_REFERENCE_PATTERN,
    (_match, scriptReference, preloadReference) => {
      references.push(scriptReference ?? preloadReference);
      return "";
    },
  );
  return Object.freeze({ body, references: Object.freeze(references.sort()), label });
}

function assertExactVinextBootstrapReferences({ references, label }) {
  assert.deepEqual(
    references
      .map((reference) => reference.match(/\/(rolldown-runtime|framework|vinext)-/u)?.[1])
      .sort(),
    ["framework", "rolldown-runtime", "vinext"],
    `${label} has exactly the three Vinext bootstrap chunk references`,
  );
}

async function currentVinextBootstrapReferences() {
  const manifest = JSON.parse(await readFile(resolve(root, "dist/client/.vite/manifest.json"), "utf8"));
  const entry = manifest["virtual:vinext-app-browser-entry"];
  assert.ok(Array.isArray(entry?.imports), "the Vinext client manifest identifies browser-entry imports");
  const references = entry.imports
    .map((importId) => {
      const file = manifest[importId]?.file;
      assert.equal(typeof file, "string", `the Vinext client manifest resolves ${importId}`);
      return `/${file}`;
    })
    .filter((reference) => VINEXT_BOOTSTRAP_PATH_PATTERN.test(reference))
    .sort();
  const expected = Object.freeze({
    references: Object.freeze(references),
    label: "the Vinext client manifest",
  });
  assertExactVinextBootstrapReferences(expected);
  return expected.references;
}

function decodedText(html) {
  return authoredDocument(html)
    .replace(/<script\b[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[\s\S]*?<\/style>/giu, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&nbsp;", " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function staticFileUrl(filename) {
  return new URL(`../site/${filename}`, import.meta.url);
}

function decodeAttribute(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'");
}

function attributeFromTag(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, "iu"));
  return match ? decodeAttribute(match[1] ?? match[2]) : null;
}

function tagsWithAttribute(html, element, attribute, value) {
  return [...html.matchAll(new RegExp(`<${element}\\b[^>]*>`, "giu"))]
    .map((match) => match[0])
    .filter((tag) => attributeFromTag(tag, attribute)?.toLowerCase() === value.toLowerCase());
}

function embeddedJsonLd(html) {
  return [...authoredDocument(html).matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/giu)]
    .map((match) => JSON.parse(match[1]));
}

function jsonLdNodes(documents) {
  return documents.flatMap((document) => Array.isArray(document?.["@graph"]) ? document["@graph"] : [document]);
}

function internalAnchorPaths(html, basePathname) {
  const paths = new Set();
  for (const match of authoredDocument(html).matchAll(/<a\b[^>]*\bhref=(?:"([^"]+)"|'([^']+)')[^>]*>/giu)) {
    let url;
    try {
      url = new URL(decodeAttribute(match[1] ?? match[2]), new URL(basePathname, "https://hah.dev"));
    } catch {
      continue;
    }
    if (url.origin === "https://hah.dev") paths.add(url.pathname);
  }
  return paths;
}

function collectInternalGraphReferences(value, references, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectInternalGraphReferences(item, references, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  if (typeof value["@id"] === "string" && value["@id"].startsWith("https://hah.dev")) {
    references.push({ id: value["@id"], path });
  }
  for (const [key, item] of Object.entries(value)) {
    collectInternalGraphReferences(item, references, `${path}.${key}`);
  }
}

function projectValidator(schema = projectsSchema) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

test("every canonical route is a substantive no-JavaScript document", async () => {
  for (const route of canonicalHtmlRoutes) {
    const response = await request(route.pathname, route.accept);
    const html = await response.text();
    const documentHtml = authoredDocument(html);
    assert.equal(response.status, 200, route.pathname);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/iu, route.pathname);
    assert.match(documentHtml, /<!DOCTYPE html>/iu, route.pathname);
    assert.equal((documentHtml.match(/<main\b/giu) ?? []).length, 1, `${route.pathname} has one main landmark`);
    assert.equal((documentHtml.match(/<h1\b/giu) ?? []).length, 1, `${route.pathname} has one h1`);
    assert.match(
      documentHtml,
      new RegExp(`<link rel="canonical" href="${new URL(route.pathname, "https://hah.dev").href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`),
      `${route.pathname} declares its canonical URL`,
    );
    assert.ok(decodedText(documentHtml).length >= 80, `${route.pathname} exposes substantive text before hydration`);
  }
});

test("project and résumé records preserve the exact current Lattice interaction boundary", async () => {
  const response = await request("/resume/", "text/html");
  const html = await response.text();
  const text = decodedText(html);

  for (const project of projects) {
    assert.ok(text.includes(project.name), `${project.name} title is server-rendered`);
    for (const paragraph of project.summary) assert.ok(text.includes(paragraph), `${project.name} summary is server-rendered`);
  }
  for (const detail of resumeDetailList) {
    assert.ok(text.includes(detail.title), `${detail.title} modal title is server-rendered`);
    for (const line of [...detail.details, ...(detail.courses ?? [])]) {
      assert.ok(text.includes(line), `${detail.id} modal content is server-rendered`);
    }
  }
  assert.match(html, /href="\/projects\/lattice\/"[^>]*>Lattice<\/a>/u);
  if (releaseState.enabled) {
    assert.equal((html.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length, 1);
    assert.match(html, /aria-label="Use Text to Lattice"/u);
    for (const id of ["lattice-demo-dialog", "lattice-demo-input", "lattice-use-confirmation"]) assert.ok(html.includes(`id="${id}"`));
    const consent = html.match(/<input[^>]*id="lattice-use-confirmation"[^>]*>/u)?.[0];
    assert.ok(consent);
    assert.doesNotMatch(consent, /\bchecked(?:=|\s|>)/u);
    assert.match(html, /class="modal resume-modal"/u);
  } else {
    assert.match(
      html,
      /<a(?=[^>]*class="tool-icon project-modal-trigger signal-fuzz")(?=[^>]*href="\/projects\/lattice\/text-to-lattice\/")(?=[^>]*aria-label="Read Text to Lattice release status")[^>]*>[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/a>/u,
    );
    assert.equal((html.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length, 0);
    assert.match(html, /class="modal resume-modal"/u);
    assert.doesNotMatch(html, /id="lattice-demo-dialog"|id="lattice-demo-input"|id="lattice-use-confirmation"/u);
    assert.match(html, /Text to Lattice remains held while deployment and end-to-end privacy evidence/iu);
  }
});

test("machine manifests match their authoritative source objects", async () => {
  const expected = new Map([
    ["/projects.json", projectsManifest],
    ["/resume.json", resumeManifest],
    ["/tools.json", toolsManifest],
    ["/shelf.json", shelfManifest],
    ["/knowledge-graph.jsonld", knowledgeGraph],
    ["/schemas/projects-v1.schema.json", projectsSchemaV1],
    ["/schemas/projects-v2.schema.json", projectsSchema],
  ]);

  for (const [pathname, value] of expected) {
    const response = await request(pathname, pathname.endsWith("jsonld") ? "application/ld+json" : "application/json");
    assert.equal(response.status, 200, pathname);
    assert.deepEqual(await response.json(), value, `${pathname} has no divergent copy`);
  }
  assert.equal(projectsManifest.schema, projectsSchema.$id);
  for (const required of projectsSchema.required) {
    assert.ok(Object.hasOwn(projectsManifest, required), `project manifest has required field ${required}`);
  }
});

test("Tools semantics preserve branch descriptions and the exact Provisions tree", () => {
  assert.equal(toolsManifest.version, TOOLS_CONTENT_VERSION);
  assert.equal(toolsManifest.asOf, TOOLS_CONTENT_UPDATED);
  assert.deepEqual(toolsManifest.tools.map(({ name }) => name), [
    "AppFlowy", "Newsflow", "Firefox", "VSCodium", "Tuta", "SearXNG", "Provisions",
  ]);

  const provisions = toolsManifest.tools.find(({ name }) => name === "Provisions");
  assert.ok(provisions);
  assert.equal(provisions.kind, "provisions");
  assert.equal(Object.hasOwn(provisions, "url"), false);
  assert.equal(Object.hasOwn(provisions, "category"), false);
  assert.equal(provisions.summary, "Used up, worn out, and replaced.");
  assert.deepEqual(provisions.traits, []);
  assert.deepEqual(provisions.branches, [
    {
      label: "training",
      children: [
        { label: "Creatine Monohydrate", notes: ["Thorne"] },
        { label: "Collagen", notes: ["Sports Research"] },
        { label: "Ghost 17 GTX", notes: ["Brooks"] },
        { label: "Women's Multi Whole Food Vitamin", notes: ["Garden of Life Organics"] },
        { label: "Beef Organs", notes: ["one earth Health"] },
      ],
    },
    {
      label: "upkeep",
      children: [
        { label: "Leather Rejuvenator Soap", notes: ["Saphir"] },
        { label: "Crème Surfine", notes: ["Saphir", "Navy Blue, White, Birch, Dark Green"] },
        { label: "Pâte de Luxe, Navy Blue", notes: ["Saphir"] },
        { label: "Mirror Gloss, Navy Blue", notes: ["Saphir"] },
        { label: "Amiral Gloss, Black", notes: ["Saphir"] },
        { label: "Pronamel Active Shield Whitening Toothpaste", notes: ["Sensodyne"] },
      ],
    },
    {
      label: "hair",
      children: [
        { label: "Pumpkin Seed Oil", notes: ["NOW Solutions"] },
        { label: "Hair, Skin & Nails", notes: ["NOW Solutions"] },
        { label: "Lustriva", notes: ["Nature's Bounty"] },
        { label: "Round Olivewood Brush", notes: ["SHASH"] },
      ],
    },
    {
      label: "scent",
      children: [
        { label: "Molecule 01+ Black Tea", notes: ["Escentric Molecules"] },
        { label: "Eastern Wood Accord Eau de Parfum", notes: ["Black Paw"] },
        { label: "Mineral Spring", notes: ["Civil Alchemy"] },
        { label: "Petrichor", notes: ["Civil Alchemy"] },
        { label: "Jasandar Perfume", notes: ["Civil Alchemy"] },
        { label: "Coffee Tobacco Oud", notes: ["Sandy’s"] },
        { label: "Dirty Suede", notes: ["Heretic"] },
      ],
    },
  ]);

  const toolsList = knowledgeGraph["@graph"].find(({ "@id": id }) => id === "https://hah.dev/tools/#items");
  assert.ok(toolsList);
  const provisionsGraphItem = toolsList.itemListElement.at(-1).item;
  assert.equal(provisionsGraphItem["@type"], "ItemList");
  assert.equal(provisionsGraphItem.name, "Provisions");
  assert.deepEqual(
    provisionsGraphItem.itemListElement.map(({ item }) => item.name),
    ["training", "upkeep", "hair", "scent"],
  );

  const markdown = renderToolsMarkdown();
  assert.match(markdown, /## Provisions\n\n- Summary: Used up, worn out, and replaced\.\n\n### Branches\n\n```text\n├─ training/u);
  assert.match(markdown, /│  │  Navy Blue, White, Birch, Dark Green/u);
  assert.match(markdown, /└─ scent[\s\S]*?      Heretic/u);
  assert.doesNotMatch(markdown, /(?:URL|Category|Summary): (?:null|undefined)/u);
});

test("JSON-LD uses a scalar context and absolute extension IRIs for WebKit compatibility", () => {
  assert.equal(knowledgeGraph["@context"], "https://schema.org");
  const visit = (value, path = "$") => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!value || typeof value !== "object") {
      if (typeof value === "string") assert.equal(value.startsWith("hah:"), false, `${path} has no compact hah IRI`);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      assert.equal(key.startsWith("hah:"), false, `${path}.${key} has no compact hah key`);
      visit(item, `${path}.${key}`);
    }
  };
  visit(knowledgeGraph);
  assert.ok(
    knowledgeGraph["@graph"].some((node) => Object.keys(node).some((key) => key.startsWith("https://hah.dev/ns/#"))),
    "the extension vocabulary remains explicit rather than being discarded",
  );
});

test("the nine skill stacks retain their exact hierarchy across AI-readable artifacts", async () => {
  assert.deepEqual(resumeManifest.skillStacks, expectedSkillStacks);
  assert.deepEqual(
    resumeManifest.skillStacks.map(({ id, title }) => ({ id, title })),
    expectedSkillStacks.map(({ id, title }) => ({ id, title })),
    "stack identifiers and presentation order remain authoritative",
  );
  for (const stack of resumeManifest.skillStacks) {
    assert.deepEqual(
      stack.items,
      stack.sections.flatMap(({ items }) => items),
      `${stack.id} keeps a complete flattened compatibility list`,
    );
  }

  const [resumeJsonResponse, resumeMarkdownResponse, llmsFullResponse] = await Promise.all([
    request("/resume.json", "application/json"),
    request("/content/resume.md", "text/markdown"),
    request("/llms-full.txt", "text/plain"),
  ]);
  const [resumeJson, resumeMarkdown, llmsFull] = await Promise.all([
    resumeJsonResponse.json(),
    resumeMarkdownResponse.text(),
    llmsFullResponse.text(),
  ]);

  assert.deepEqual(resumeJson.skillStacks, expectedSkillStacks, "/resume.json preserves every stack and group");

  const resumeSkillStart = resumeMarkdown.indexOf("# Skill stacks");
  assert.ok(resumeSkillStart >= 0, "résumé Markdown includes the skill-stack section");
  const resumeSkillMarkdown = resumeMarkdown.slice(resumeSkillStart).trimEnd();
  assert.equal(resumeSkillMarkdown, expectedSkillStacksMarkdown);

  const completeSkillStart = llmsFull.indexOf("# Skill stacks");
  assert.ok(completeSkillStart >= 0, "complete AI text includes the skill-stack section");
  const completeSkillEnd = llmsFull.indexOf("\n\n---", completeSkillStart);
  assert.ok(completeSkillEnd > completeSkillStart, "complete AI text bounds the résumé section");
  assert.equal(llmsFull.slice(completeSkillStart, completeSkillEnd).trimEnd(), expectedSkillStacksMarkdown);

  for (const renderedSkills of [resumeSkillMarkdown, llmsFull.slice(completeSkillStart, completeSkillEnd)]) {
    assert.doesNotMatch(renderedSkills, /No additional description is stated\.|- Not documented\./u);
  }
});

test("the project manifest passes its strict Draft 2020-12 schema and malformed records do not", () => {
  const validate = projectValidator();
  assert.equal(validate(projectsManifest), true, JSON.stringify(validate.errors, null, 2));

  const legacyManifest = structuredClone(projectsManifest);
  legacyManifest.schema = projectsSchemaV1.$id;
  legacyManifest.version = "hah-portfolio-projects.v1";
  for (const project of legacyManifest.projects) delete project.interactiveRelease;
  const validateV1 = projectValidator(projectsSchemaV1);
  assert.equal(validateV1(legacyManifest), true, JSON.stringify(validateV1.errors, null, 2));
  assert.equal(validateV1(projectsManifest), false, "archived v1 remains strict and does not silently accept the v2 field");

  const cases = [
    ["top-level extension", (manifest) => { manifest.runtimeText = "transient"; }],
    ["project extension", (manifest) => { manifest.projects[0].confidence = 1; }],
    ["missing required emphasis", (manifest) => { delete manifest.projects[0].emphasis; }],
    ["unknown project status", (manifest) => { manifest.projects[0].status.value = "unknown"; }],
    ["unknown interactive release status", (manifest) => { manifest.projects[0].interactiveRelease = "preview"; }],
    ["missing interactive release status", (manifest) => { delete manifest.projects[0].interactiveRelease; }],
    ["evidence extension", (manifest) => { manifest.projects[0].evidence[0].confidence = "high"; }],
    ["unknown relationship predicate", (manifest) => { manifest.projects[0].relationships[0].predicate = "loosely-related-to"; }],
    ["unresolvable relationship target", (manifest) => { manifest.projects[0].relationships[0].target = "https://hah.dev/projects/unlisted/#work"; }],
    ["undocumented license carrying a value", (manifest) => {
      manifest.projects[0].license = { documented: false, value: "https://example.com/license" };
    }],
    ["documented list with no items", (manifest) => {
      manifest.projects[0].capabilities = { documented: true, items: [] };
    }],
    ["unsecured evidence URL", (manifest) => { manifest.projects[0].evidence[0].url = "http://example.com/evidence"; }],
    ["absolute provenance source path", (manifest) => { manifest.projects[0].provenance.sourcePaths[0] = "/private/source"; }],
  ];

  for (const [label, mutate] of cases) {
    const candidate = structuredClone(projectsManifest);
    mutate(candidate);
    assert.equal(validate(candidate), false, `${label} is rejected`);
    assert.ok(validate.errors?.length, `${label} reports a schema error`);
  }
});

test("the completed King's College London record is exact across representations", async () => {
  const expected = {
    role: "Continuing Education",
    engagementKind: "education",
    organization: { name: "King’s College London" },
    period: "June 2026 — August 2026",
    start: "2026-06",
    end: "2026-08",
    ongoing: false,
    details: [
      "Professional Certificate in Grand Strategy:",
      "Strategic Communications",
      "Artificial Intelligence in National Security",
      "Sanctions and Statecraft",
      "Wargaming and Strategy",
    ],
  };
  const entry = resumeManifest.experience.find(({ id }) => id === "kings-college-london-grand-strategy");
  assert.ok(entry);
  assert.deepEqual(
    {
      role: entry.role,
      engagementKind: entry.engagementKind,
      organization: entry.organization,
      period: entry.period,
      start: entry.start,
      end: entry.end,
      ongoing: entry.ongoing,
      details: entry.details,
    },
    expected,
  );

  const [resumeHtml, resumeJson, graphText, resumeMarkdown, llmsFull] = await Promise.all([
    readFile(staticFileUrl("resume/index.html"), "utf8"),
    readFile(staticFileUrl("resume.json"), "utf8"),
    readFile(staticFileUrl("knowledge-graph.jsonld"), "utf8"),
    readFile(staticFileUrl("content/resume.md"), "utf8"),
    readFile(staticFileUrl("llms-full.txt"), "utf8"),
  ]);
  const bodies = [decodedText(resumeHtml), resumeJson, graphText, resumeMarkdown, llmsFull];
  for (const body of bodies) {
    assert.ok(body.includes(expected.period));
    for (const line of expected.details) assert.ok(body.includes(line));
  }
  const graphRole = JSON.parse(graphText)["@graph"].find((node) => node["@id"].endsWith("#kings-college-london-grand-strategy"));
  assert.deepEqual(
    {
      type: graphRole["@type"],
      role: graphRole.roleName,
      start: graphRole.startDate,
      end: graphRole.endDate,
      period: graphRole[hah("periodLabel")],
      organization: graphRole[hah("organization")],
      engagementKind: graphRole[hah("engagementKind")],
      ongoing: graphRole[hah("ongoing")],
      details: graphRole[hah("detail")],
    },
    {
      type: "Role",
      role: expected.role,
      start: expected.start,
      end: expected.end,
      period: expected.period,
      organization: { "@type": "Organization", name: expected.organization.name },
      engagementKind: expected.engagementKind,
      ongoing: expected.ongoing,
      details: expected.details,
    },
  );
  assert.deepEqual(graphRole[hah("heldBy")], { "@id": "https://hah.dev/#hayden-howard" });
  assert.equal(Object.hasOwn(graphRole, "worksFor"), false, "education is not represented as employment");
  assert.equal(Object.hasOwn(graphRole, "member"), false, "education is not represented as membership");

  const article = authoredDocument(resumeHtml).match(/<article\b[^>]*data-record-id="kings-college-london-grand-strategy"[^>]*>[\s\S]*?<\/article>/u)?.[0];
  assert.ok(article, "the KCL record is a visible semantic article");
  assert.match(article, /id="kings-college-london-grand-strategy"/u);
  assert.ok(article.includes(`<h3>${expected.role}</h3><dl class="timeline-manifest">`));
  assert.match(article, /<span>Period<\/span>[\s\S]*?<span>June 2026 — August 2026<\/span>/u);
  assert.match(article, /<span>Organization<\/span>[\s\S]*?<span>King’s College London<\/span>/u);
  assert.match(article, /<span>Details<\/span>[\s\S]*?<dd class="timeline-manifest-details"><ul>/u);
  let detailCursor = article.indexOf("<span>Details</span>");
  for (const detail of expected.details) {
    const detailAt = article.indexOf(`<span>${detail}</span>`, detailCursor + 1);
    assert.ok(detailAt > detailCursor, `${detail} remains in authored Timeline order`);
    detailCursor = detailAt;
  }
  assert.equal((article.match(/class="timeline-manifest-prefix" aria-hidden="true"/gu) ?? []).length, 10);
  assert.doesNotMatch(article, /present/iu);
  assert.doesNotMatch(resumeJson, /June 2026 — present/u);
});

test("legacy query-state views declare the canonical page and page-local JSON-LD", async () => {
  const cases = [
    ["/?view=resume", "/resume/"],
    ["/?view=tools", "/tools/"],
    ["/?view=shelf", "/shelf/"],
    ["/?view=home", "/"],
    ["/?view=unrecognized", "/"],
  ];

  for (const [requestPath, canonicalPath] of cases) {
    const response = await request(requestPath, "text/html");
    const html = authoredDocument(await response.text());
    const canonicalUrl = new URL(canonicalPath, "https://hah.dev").href;
    const pageId = `${canonicalUrl}#page`;
    const canonicalTags = tagsWithAttribute(html, "link", "rel", "canonical");
    const openGraphUrlTags = tagsWithAttribute(html, "meta", "property", "og:url");
    assert.equal(response.status, 200, requestPath);
    assert.deepEqual(canonicalTags.map((tag) => attributeFromTag(tag, "href")), [canonicalUrl], `${requestPath} has one query-free canonical`);
    assert.deepEqual(openGraphUrlTags.map((tag) => attributeFromTag(tag, "content")), [canonicalUrl], `${requestPath} has one matching Open Graph URL`);

    const pageNodes = jsonLdNodes(embeddedJsonLd(html)).filter((node) => node?.["@id"] === pageId);
    assert.equal(pageNodes.length, 1, `${requestPath} emits its canonical page node once`);
    assert.ok(pageNodes[0].mainEntity?.["@id"], `${requestPath} names a stable main entity`);
    assert.equal(pageNodes[0].url, canonicalUrl);
  }
});

test("every canonical page and internal JSON-LD reference resolves in the full graph", async () => {
  const graphNodes = knowledgeGraph["@graph"];
  const graphById = new Map(graphNodes.map((node) => [node["@id"], node]));
  assert.equal(graphById.size, graphNodes.length, "knowledge graph identifiers are unique");

  for (const route of canonicalHtmlRoutes) {
    const canonicalUrl = new URL(route.pathname, "https://hah.dev").href;
    const pageId = `${canonicalUrl}#page`;
    const page = graphById.get(pageId);
    assert.ok(page, `${route.pathname} has a page node in the authoritative graph`);
    assert.equal(page.url, canonicalUrl, `${route.pathname} page-node URL is canonical`);
    assert.ok(page.mainEntity?.["@id"], `${route.pathname} has a reference-valued mainEntity`);
    assert.ok(graphById.has(page.mainEntity["@id"]), `${route.pathname} mainEntity resolves`);

    const response = await request(route.pathname, "text/html");
    const localPages = jsonLdNodes(embeddedJsonLd(await response.text())).filter((node) => node?.["@id"] === pageId);
    assert.equal(localPages.length, 1, `${route.pathname} emits exactly one matching page node`);
    assert.equal(localPages[0].mainEntity?.["@id"], page.mainEntity["@id"], `${route.pathname} local and full graphs name the same main entity`);

    const mainEntity = graphById.get(page.mainEntity["@id"]);
    if (mainEntity.mainEntityOfPage) {
      assert.equal(mainEntity.mainEntityOfPage["@id"], pageId, `${route.pathname} has a consistent reverse page relation`);
    }
  }

  const references = [];
  collectInternalGraphReferences(knowledgeGraph, references);
  for (const { id, path } of references) {
    assert.ok(graphById.has(id), `${path} resolves ${id}`);
  }
});

test("requirements and namespace terms have stable anchors, routes, and graph definitions", async () => {
  const [requirementsResponse, namespaceResponse] = await Promise.all([
    request("/requirements/", "text/html"),
    request("/ns/", "text/html"),
  ]);
  const requirementsHtml = authoredDocument(await requirementsResponse.text());
  const namespaceHtml = authoredDocument(await namespaceResponse.text());
  const graphById = new Map(knowledgeGraph["@graph"].map((node) => [node["@id"], node]));

  assert.equal(requirementsResponse.status, 200);
  for (const requirement of [...sharedRequirements, ...practiceStandards]) {
    assert.match(requirementsHtml, new RegExp(`\\bid="${requirement.id}"`, "u"), `${requirement.id} has a stable HTML anchor`);
    const graphId = `https://hah.dev/requirements/#${requirement.id}`;
    assert.deepEqual(
      { type: graphById.get(graphId)?.["@type"], name: graphById.get(graphId)?.name, description: graphById.get(graphId)?.description },
      { type: "DefinedTerm", name: requirement.label, description: requirement.description },
    );
  }

  assert.equal(namespaceResponse.status, 200);
  for (const term of namespaceTerms) {
    assert.match(namespaceHtml, new RegExp(`\\bid="${term.id}"`, "u"), `${term.id} has a stable HTML anchor`);
    const graphId = `https://hah.dev/ns/#${term.id}`;
    assert.deepEqual(
      {
        type: graphById.get(graphId)?.["@type"],
        name: graphById.get(graphId)?.name,
        description: graphById.get(graphId)?.description,
        code: graphById.get(graphId)?.termCode,
      },
      { type: "DefinedTerm", name: term.label, description: term.description, code: term.id },
    );
  }
});

test("the not-found document contains only exclusionary crawler directives", async () => {
  const response = await request("/not-found/", "text/html");
  const html = authoredDocument(await response.text());
  const robotsTags = tagsWithAttribute(html, "meta", "name", "robots");
  const directives = robotsTags.flatMap((tag) => (attributeFromTag(tag, "content") ?? "")
    .toLowerCase().split(",").map((item) => item.trim()).filter(Boolean));

  assert.equal(response.status, 404);
  assert.ok(robotsTags.length >= 1, "the 404 has a robots directive");
  assert.ok(directives.includes("noindex"), "the 404 is excluded from indexing");
  assert.equal(directives.includes("index"), false, "the 404 has no conflicting index directive");
  assert.equal(directives.includes("follow"), false, "the 404 has no conflicting follow directive");
});

test("project and Text to Lattice implementation provenance stays source-aligned", async () => {
  const graphById = new Map(knowledgeGraph["@graph"].map((node) => [node["@id"], node]));
  const resumeMarkdown = renderResumeMarkdown();
  assert.equal(PROJECT_CONTENT_VERSION, "hah-portfolio-projects.v17");
  assert.equal(projectsManifest.version, PROJECT_CONTENT_VERSION);
  assert.equal(projectsManifest.asOf, "2027-01-01");
  const mediumProject = projects.find(({ id }) => id === "medium");
  assert.equal(mediumProject?.resources[0]?.label, "Howie’s Medium Articles");
  assert.match(resumeMarkdown, /Howie’s Medium Articles: https:\/\/medium\.com\/@howardhayden/u);
  assert.doesNotMatch(resumeMarkdown, /Howard Hayden’s Medium Essays/u);
  const expectedLeadingProjectIds = ["lattice", "in-keeping", "fog-of-sea"];
  assert.deepEqual(projects.slice(0, 3).map(({ id }) => id), expectedLeadingProjectIds);
  assert.deepEqual(projectsManifest.projects.slice(0, 3).map(({ id }) => id), expectedLeadingProjectIds);
  const projectsList = graphById.get("https://hah.dev/projects/#items");
  assert.ok(projectsList, "the knowledge graph has an ordered Projects list");
  assert.deepEqual(
    projectsList.itemListElement.slice(0, 3).map(({ position, item }) => ({ position, id: item["@id"] })),
    [
      { position: 1, id: "https://hah.dev/projects/lattice/#work" },
      { position: 2, id: "https://hah.dev/projects/in-keeping/#work" },
      { position: 3, id: "https://hah.dev/projects/fog-of-sea/#work" },
    ],
  );

  for (const source of projects) {
    const record = projectsManifest.projects.find(({ id }) => id === source.id);
    assert.ok(record, `${source.id} has a manifest record`);
    assert.equal(source.summary.length, 2, `${source.id} has one hook and one disclosed paragraph`);
    assert.equal(source.thesis, source.summary[0], `${source.id} exposes its hook as the semantic thesis`);
    assert.equal(source.readmeAfterFirstParagraph, true, `${source.id} records the progressive-disclosure boundary`);
    assert.ok(source.summary.every((paragraph) => paragraph.trim().length > 0), `${source.id} does not ship empty project copy`);
    assert.notEqual(source.summary[0], source.summary[1], `${source.id} paragraph adds substance beyond its hook`);
    for (const resource of source.resources ?? []) {
      assert.notEqual(
        resource.label.trim().toLowerCase(),
        "documentation",
        `${source.id} does not expose a vague Documentation link`,
      );
      const cardLabel = resource.cardLabel ?? resource.label;
      assert.ok(cardLabel.trim(), `${source.id} has a nonempty card-facing resource label`);
      if (resource.kind === "contributor") {
        assert.equal(cardLabel, `Contributor: ${resource.contributorName}`);
      } else {
        assert.equal(
          cardLabel.toLowerCase().includes(source.name.toLowerCase()),
          false,
          `${source.id} card-facing resource label does not repeat its project title: ${cardLabel}`,
        );
      }
      assert.ok(
        resumeMarkdown.includes(resource.markdownUrl
          ? `${resource.label}: HTML ${resource.url}; Markdown ${resource.markdownUrl}`
          : `${resource.label}: ${resource.url}`),
        `${source.id} AI-readable resource preserves the visible information scent`,
      );
    }
    assert.deepEqual(
      {
        slug: record.slug,
        name: record.name,
        kind: record.kind,
        thesis: record.thesis,
        summary: record.summary,
        emphasis: record.emphasis,
        canonicalUrl: record.canonicalUrl,
        externalUrl: record.externalUrl,
        evidence: record.evidence.map(({ url }) => url),
        documentation: record.documentation,
        publication: record.publication,
        status: record.status,
        interactiveRelease: record.interactiveRelease,
      },
      {
        slug: source.slug,
        name: source.name,
        kind: source.type,
        thesis: source.thesis,
        summary: [...source.summary],
        emphasis: [...source.emphasis],
        canonicalUrl: new URL(source.canonicalPath, "https://hah.dev").href,
        externalUrl: source.url,
        evidence: [...source.evidence],
        documentation: (source.resources ?? []).map((document) => Object.fromEntries(
          Object.entries(document).filter(([key]) => ![
            "cardLabel", "contributorName", "featured", "icon", "kind", "opensInNewTab",
          ].includes(key)),
        )),
        publication: { ...source.publication },
        status: { value: source.status, asOf: source.lastUpdated ?? PROJECT_CONTENT_UPDATED },
        interactiveRelease: source.interactiveRelease ?? "not-applicable",
      },
    );
    assert.deepEqual(record.provenance, {
      repository: SITE_REPOSITORY,
      sourcePaths: [
        "app/resume/projects.js",
        ...(source.id === "lattice" ? ["app/content/projectDocuments.js", "app/content/textToLatticeContent.js"] : []),
      ],
      version: PROJECT_CONTENT_VERSION,
      lastUpdated: source.lastUpdated ?? PROJECT_CONTENT_UPDATED,
    });
    const graphNode = graphById.get(`${record.canonicalUrl}#work`);
    assert.ok(graphNode, `${source.id} has a graph record`);
    assert.deepEqual(graphNode[hah("provenance")], record.provenance);
    assert.equal(graphNode.mainEntityOfPage?.["@id"], `${record.canonicalUrl}#page`);
    assert.equal(graphNode.dateModified, source.lastUpdated ?? PROJECT_CONTENT_UPDATED);
  }

  const latticeRecord = projectsManifest.projects.find(({ id }) => id === "lattice");
  const latticeResumeRecord = resumeManifest.projects.find(({ id }) => id === "lattice");
  const latticeSource = projects.find(({ id }) => id === "lattice");
  assert.ok(latticeRecord && latticeResumeRecord && latticeSource);
  assert.equal(latticeSource.interaction, releaseState.enabled ? "lattice-demo" : null);
  assert.equal(latticeRecord.interactiveRelease, expectedInteractiveRelease);
  assert.deepEqual(latticeResumeRecord.documentation, latticeRecord.documentation);
  assert.equal(latticeResumeRecord.interactiveRelease, expectedInteractiveRelease);
  assert.deepEqual(latticeResumeRecord.limitations, latticeRecord.limitations);
  assert.deepEqual(
    latticeRecord.documentation.filter(({ markdownUrl }) => markdownUrl).map(({ artifactId }) => artifactId),
    projectDocuments.map(({ artifactId }) => artifactId),
  );
  const latticeGraph = graphById.get("https://hah.dev/projects/lattice/#work");
  assert.equal(latticeGraph[hah("interactiveRelease")], expectedInteractiveRelease);
  assert.deepEqual(latticeGraph.hasPart, projectDocuments.map(({ htmlUrl }) => ({ "@id": htmlUrl })));
  for (const document of projectDocuments) {
    const node = graphById.get(document.htmlUrl);
    assert.ok(node, `${document.id} has a DigitalDocument graph record`);
    assert.equal(node["@type"], "DigitalDocument");
    assert.equal(node.name, document.title);
    assert.equal(node.version, PROJECT_DOCUMENTS_VERSION);
    assert.equal(node.dateModified, PROJECT_DOCUMENTS_UPDATED);
    assert.deepEqual(node.about, { "@id": "https://hah.dev/projects/lattice/#work" });
    assert.equal(node.encoding.contentUrl, document.markdownUrl);
    assert.equal(node.encoding.encodingFormat, document.markdownMediaType);
  }

  const expectedGenerator = {
    name: "Qwen3-235B-A22B-Instruct-2507 server-side generator",
    modelId: LATTICE_REMOTE_MODELS.generator,
    revision: "provider-managed remote serving revision",
    repository: "https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507",
    reviewedSourceRevision: "ac9c66cc9b46af7306746a9250f23d47083d689e",
    revisionUrl: "https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507/tree/ac9c66cc9b46af7306746a9250f23d47083d689e",
    baseModelRepository: "https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507",
    licenseName: "Apache License 2.0",
    licenseUrl: "https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507/blob/ac9c66cc9b46af7306746a9250f23d47083d689e/LICENSE",
    inference: {
      stages: {
        analysis: { maximumOutputTokens: 2_048 },
        candidate: { maximumOutputTokens: 800 },
        repair: { maximumOutputTokens: 800 },
      },
    },
    inferenceSummary: "The server routes Qwen analysis and drafting to Parasail and Llama review to CoreWeave through Hugging Face and OpenRouter. Each stage has an output limit. The server checks returned objects against a closed contract and rejects invalid or incomplete output.",
  };
  const expectedVerifier = {
    name: "Llama 3.3 70B Instruct server-side verifier",
    modelId: LATTICE_REMOTE_MODELS.verifier,
    revision: "provider-managed remote serving revision",
    repository: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
    reviewedSourceRevision: "6f6073b423013f6a7d4d9f39144961bfbfbc386b",
    revisionUrl: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/tree/6f6073b423013f6a7d4d9f39144961bfbfbc386b",
    baseModelRepository: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct",
    licenseName: "Llama 3.3 Community License Agreement",
    licenseUrl: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct/blob/6f6073b423013f6a7d4d9f39144961bfbfbc386b/LICENSE",
    acceptableUseUrl: "https://www.llama.com/llama3_3/use-policy",
    inference: {
      stages: {
        verification: {
          maximumOutputTokens: 2_048,
        },
        certification: {
          maximumOutputTokens: 520,
        },
      },
    },
  };
  const expectedRuntime = {
    name: "Hugging Face Inference Providers with OpenRouter, Parasail and CoreWeave",
    version: "provider-managed remote service",
    packageUrl: "https://huggingface.co/docs/inference-providers/",
    documentationUrl: "https://huggingface.co/docs/inference-providers/en/tasks/chat-completion",
    repository: HUGGING_FACE_CHAT_COMPLETIONS_URL,
    tokenizerName: "Provider-managed model tokenizer",
    tokenizerVersion: "provider-managed",
    tokenizerPackageUrl: "https://huggingface.co/docs/inference-providers/",
    structuredOutputName: "Bounded structured output with exact host-side closed-schema validation",
    structuredOutputVersion: "provider-managed",
    structuredOutputPackageUrl: "https://huggingface.co/docs/inference-providers/en/guides/structured-output",
    structuredOutputRepository: "https://huggingface.co/docs/inference-providers/en/guides/structured-output",
    structuredOutputLicenseName: "Hugging Face and provider service terms",
    structuredOutputLicenseUrl: "https://huggingface.co/terms-of-service",
    wasmRevision: "historical and inactive",
    wasmRepository: HISTORICAL_LOCAL_LATTICE_MODEL.wasmRepository,
    wasmLicenseStatus: "The active provider-managed runtime is not asserted to be byte-for-byte equivalent to the historical pinned MLC/WebGPU artifacts. Those artifact records describe the inactive browser-local release only.",
  };
  assert.deepEqual(textToLatticeContract.implementation.generator, expectedGenerator);
  assert.deepEqual(textToLatticeContract.implementation.verifier, expectedVerifier);
  assert.deepEqual(textToLatticeContract.implementation.runtime, expectedRuntime);
  const publishedLimits = textToLatticeContract.securityAndPrivacy.inputHardening.limits;
  const callBudget = publishedLimits.find((limit) => limit.includes("logical provider calls"));
  for (const statement of [
    `Standard jobs allow up to ${LATTICE_PROVIDER_CALL_LIMIT} logical provider calls`,
    `at least ${LATTICE_LONG_JOB_POLICY.minimumWords} words and ${LATTICE_LONG_JOB_POLICY.minimumBatches} planned groups allows up to ${LATTICE_LONG_JOB_POLICY.providerCallLimit} at the application level`,
    `at most ${LATTICE_EDGE_EXTERNAL_CALL_LIMIT} outbound provider calls per job`,
  ]) assert.ok(callBudget?.includes(statement), statement);
  assert.equal(
    publishedLimits.some((limit) => /512 protocol-level model completions/iu.test(limit)),
    false,
  );
  const historicalRuntime = textToLatticeContract.implementation.historicalLocalRuntime;
  assert.equal(historicalRuntime.status, "inactive");
  assert.equal(historicalRuntime.generatorModelId, HISTORICAL_LOCAL_LATTICE_MODEL.models[0].id);
  assert.equal(historicalRuntime.verifierModelId, HISTORICAL_LOCAL_LATTICE_MODEL.models[1].id);
  assert.equal(
    historicalRuntime.runtime,
    `${HISTORICAL_LOCAL_LATTICE_MODEL.runtime.name} ${HISTORICAL_LOCAL_LATTICE_MODEL.runtime.version}`,
  );
  assert.match(historicalRuntime.statement, /provenance only[\s\S]*?not the active inference path/iu);
  assert.notEqual(expectedGenerator.modelId, HISTORICAL_LOCAL_LATTICE_MODEL.models[0].id);
  assert.notEqual(expectedVerifier.modelId, HISTORICAL_LOCAL_LATTICE_MODEL.models[1].id);

  const applicationId = `${new URL(textToLatticeContract.canonicalPath, "https://hah.dev").href}#application`;
  const application = graphById.get(applicationId);
  assert.ok(application, "the tool has a SoftwareApplication graph record");
  assert.equal(textToLatticeContract.name, "Text to Lattice");
  assert.equal(textToLatticeContract.id, "text-to-lattice");
  assert.equal(textToLatticeContract.canonicalPath, "/projects/lattice/text-to-lattice/");
  assert.equal(application.name, "Text to Lattice");
  assert.equal(application.creativeWorkStatus, latticeRecord.interactiveRelease);
  assert.equal(application[hah("interactiveRelease")], latticeRecord.interactiveRelease);
  assert.equal(application[hah("publicationMode")], releaseState.enabled ? "interactive-client" : "documentation-only");
  assert.equal(application.operatingSystem, "Modern browser with JavaScript over HTTPS");
  assert.equal(
    application.description,
    releaseState.enabled ? textToLatticeContract.purpose : `${textToLatticeContract.purpose} The public interactive client is held; this page publishes documentation only.`,
  );
  assert.equal(graphById.get(`${new URL(textToLatticeContract.canonicalPath, "https://hah.dev").href}#page`)?.description, application.description);
  assert.deepEqual(application[hah("generator")], expectedGenerator);
  assert.deepEqual(application[hah("verifier")], expectedVerifier);
  assert.deepEqual(application[hah("runtime")], expectedRuntime);
  assert.deepEqual(application[hah("securityAndPrivacy")], textToLatticeContract.securityAndPrivacy);

  const privateVerifierMarkers = [
    /lattice_(?:verification|certification)_wire_v\d+/u,
    /forced_named_tool/u,
    /responseTransport/u,
    /toolName/u,
    /stoppedContentCompatibility/u,
    /only_when_tool_calls_and_function_call_are_absent/u,
    /tool_calls and function_call/iu,
  ];
  const privateInferenceMarkers = [
    /"(?:seed|thinking|temperature|topP|responseFormat|strict)":/u,
    /71903/u,
    /request seed/iu,
    /fixed seed/iu,
    /non-thinking/iu,
    /request-fitted analysis output limits/iu,
    /768 through 2048/u,
    /256-token steps/iu,
    /strict JSON Schema analysis/iu,
    /JSON-object candidate/iu,
  ];
  for (const [label, body] of [
    ["public contract", JSON.stringify(textToLatticeContract)],
    ["public knowledge graph", JSON.stringify(knowledgeGraph)],
    ["public project Markdown projection", renderProjectMarkdown("lattice")],
  ]) {
    for (const marker of privateVerifierMarkers) {
      assert.doesNotMatch(body, marker, `${label} excludes ${marker}`);
    }
    for (const marker of privateInferenceMarkers) {
      assert.doesNotMatch(body, marker, `${label} excludes ${marker}`);
    }
  }

  const [toolHtml, latticeMarkdown, completeText, noticesHtml] = await Promise.all([
    request(textToLatticeContract.canonicalPath, "text/html").then((response) => response.text()),
    readFile(staticFileUrl("content/projects/lattice.md"), "utf8"),
    readFile(staticFileUrl("llms-full.txt"), "utf8"),
    readFile(staticFileUrl("third-party-notices/index.html"), "utf8"),
  ]);
  const machineValueLabel = (value) => {
    const words = value.replaceAll("-", " ");
    return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
  };
  for (const body of [renderProjectMarkdown("lattice"), latticeMarkdown]) {
    assert.ok(body.includes(`Interactive client release: ${machineValueLabel(latticeRecord.interactiveRelease)}`));
    assert.ok(body.includes(`Public client status: ${machineValueLabel(application[hah("interactiveRelease")])}`));
    assert.ok(body.includes(`Publication mode: ${machineValueLabel(application[hah("publicationMode")])}`));
    if (releaseState.enabled) assert.match(body, /public interactive client is included in the public bundle/iu);
    else assert.match(body, /interactive client is not included in the public bundle|public interactive client is held/iu);
  }
  const publicProvenance = [authoredDocument(toolHtml), authoredDocument(noticesHtml), latticeMarkdown];
  for (const body of publicProvenance) {
    for (const value of [
      expectedGenerator.name, expectedGenerator.revision, expectedGenerator.repository,
      expectedGenerator.inferenceSummary,
      expectedVerifier.name, expectedVerifier.revision, expectedVerifier.repository,
      expectedRuntime.name, expectedRuntime.version, expectedRuntime.tokenizerName,
      expectedRuntime.tokenizerVersion, expectedRuntime.structuredOutputName,
      expectedRuntime.structuredOutputVersion,
    ]) assert.ok(body.includes(value), `public tool provenance includes ${value}`);
    for (const marker of privateVerifierMarkers) {
      assert.doesNotMatch(body, marker, `public site provenance excludes ${marker}`);
    }
    for (const marker of privateInferenceMarkers) {
      assert.doesNotMatch(body, marker, `public site provenance excludes ${marker}`);
    }
  }
  for (const body of [decodedText(toolHtml), latticeMarkdown, completeText]) {
    assert.match(body, /Text to Lattice/u);
    assert.doesNotMatch(body, /Text-to-Lattice/u);
    assert.match(body, /same-origin (?:POST to |\/api\/lattice capability)|same-origin \/api\/lattice/iu);
    assert.match(body, /text leaves hah\.dev|sends server-created prompts containing the submitted text/iu);
    assert.match(body, /ordinary connection metadata/iu);
    assert.match(body, /opaque.*HttpOnly.*quota cookie|browser-owned API-scoped quota cookie/iu);
    assert.match(body, /inert data/iu);
    assert.match(body, /server-side encrypted Worker secret/iu);
    assert.match(body, /no automatic (?:browser )?retry|does not retry automatically/iu);
    assert.match(body, /no provider or model fallback|does not fall back to another provider or model/iu);
    assert.match(body, /cannot prevent operating-system screenshots/iu);
    assert.match(body, /cannot guarantee.*unreadable to an AI system/iu);
  }
  for (const { url } of textToLatticeContract.securityAndPrivacy.huggingFace.sources) {
    assert.ok(toolHtml.includes(`href="${url}"`), `tool documentation links ${url}`);
    assert.ok(latticeMarkdown.includes(url), `project Markdown links ${url}`);
    assert.ok(completeText.includes(url), `llms-full includes ${url}`);
  }
  const upstreamUrls = new Set(textToLatticeContract.securityAndPrivacy.huggingFace.sources.map(({ url }) => url));
  for (const required of [
    "https://huggingface.co/privacy",
    "https://huggingface.co/terms-of-service",
    "https://huggingface.co/docs/inference-providers/en/tasks/chat-completion",
    "https://huggingface.co/docs/inference-providers/en/guides/structured-output",
    "https://huggingface.co/docs/inference-providers/en/security",
    "https://huggingface.co/docs/inference-providers/en/providers",
    "https://openrouter.ai/docs/guides/privacy/data-collection",
    "https://openrouter.ai/privacy",
    "https://docs.deepinfra.com/account/data-privacy",
    "https://deepinfra.com/terms",
    "https://docs.coreweave.com/policies/terms-of-service",
    "https://www.coreweave.com/products/coreweave-forge/serverless-inference",
  ]) assert.ok(upstreamUrls.has(required), required);
  for (const id of ["securityAndPrivacy", "interactiveRelease", "publicationMode"]) {
    assert.ok(namespaceTerms.some((term) => term.id === id), `${id} has a vocabulary definition`);
  }
  assert.equal(SITE_CONTENT_VERSION, resumeManifest.version);
  assert.equal(resumeManifest.asOf, [RESUME_CONTENT_UPDATED, projectsManifest.asOf].sort().at(-1));
  assert.equal(resumeManifest.provenance.lastUpdated, resumeManifest.asOf);
});

test("project relationships and inherited requirements resolve in the graph", () => {
  const graphIds = knowledgeGraph["@graph"].map((node) => node["@id"]);
  assert.equal(new Set(graphIds).size, graphIds.length, "knowledge graph identifiers are unique");
  const resolvable = new Set(graphIds);
  for (const project of projectsManifest.projects) {
    assert.ok(resolvable.has(`${project.canonicalUrl}#work`), `${project.id} graph node exists`);
    for (const relationship of project.relationships) {
      assert.ok(resolvable.has(relationship.target), `${project.id} relationship target resolves`);
      assert.ok(relationship.predicate.length > 0 && relationship.scope.length > 0);
    }
    for (const requirement of project.inheritedRequirements) {
      assert.ok(resolvable.has(requirement), `${project.id} inherited requirement resolves`);
    }
  }
});

test("the published Firefox release result agrees with the visible project page", { skip: !releaseState.qualified }, async () => {
  const html = await request(textToLatticeContract.canonicalPath, "text/html").then((response) => response.text());
  const text = decodedText(authoredDocument(html));
  const registerPath = "documentation/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json";
  const published = JSON.parse(await readFile(staticFileUrl(registerPath), "utf8"));
  const result = published.latestProductionResult;
  assert.deepEqual(result, releaseRegister.latestProductionResult);
  assert.equal(result.outcome, "translated");
  assert.equal(result.visibleOutput, true);
  assert.equal(result.sameBrowserSession, true);
  assert.equal(result.documentCertificationCalls, 1);
  assert.ok(text.includes(result.browser));
  assert.ok(text.includes(`${result.inputWords}-word passage`));
  assert.ok(text.includes(`${result.logicalProviderCalls} provider calls`));
  const seconds = Math.round(result.elapsedSeconds);
  assert.ok(text.includes(`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`));
  assert.ok(authoredDocument(html).includes(published.operationalAssessment.documentationPublication.browserResult));
});

test("each simulation leads with its public play link and describes its Rust and WebAssembly engine", async () => {
  for (const id of ["chorus", "fog-of-sea"]) {
    const html = authoredDocument(await readFile(staticFileUrl(`projects/${id}/index.html`), "utf8"));
    const record = projectsManifest.projects.find((project) => project.id === id);
    for (const skill of ["Rust", "WebAssembly", "Cargo"]) {
      assert.ok(record.technologies.items.includes(skill));
      assert.ok(html.includes(`<li>${skill}</li>`));
    }
    const links = tagsWithAttribute(html, "a", "class", "project-play");
    const expectedUrl = id === "chorus" ? "https://chorus.observer/" : "https://fogofsea.app/";
    assert.equal(links.length, 1);
    assert.equal(attributeFromTag(links[0], "href"), expectedUrl);
    assert.equal(record.externalUrl, expectedUrl);
    const article = decodedText(html);
    if (id === "chorus") {
      assert.match(article, /Can you correct a rumor without spreading it further\? Play CHORUS .*Rust engine compiled to WebAssembly/u);
      for (const phrase of ["24 decisions", "150 illustrated rooms", "2,400 room stories", "150 originals", "adaptive jazz", "VoiceOver"]) {
        assert.ok(article.includes(phrase), phrase);
      }
      assert.equal(record.limitations.documented, true);
      const featured = html.match(/<nav [^>]*aria-label="CHORUS resources">([\s\S]*?)<\/nav>/u)?.[1] ?? "";
      assert.ok(featured.includes('href="https://chorus.observer/guide/">Player Guide</a>'));
      assert.ok(featured.includes('href="https://chorus.observer/license/">License</a>'));
      assert.ok(html.indexOf(featured) < html.indexOf('id="summary"'));
      assert.deepEqual(record.documentation.map(({ url }) => url), [
        "https://chorus.observer/guide/",
        "https://chorus.observer/license/",
        "https://chorus.observer/notebooks/",
        "https://chorus.observer/documentation/chorus-concept-map.html",
        "https://chorus.observer/documentation/chorus-csd-matrix.html",
      ]);
    } else {
      assert.match(article, /Was the route clear, or did your crew miss a ship\? Play FOG OF SEA .*Rust engine .*WebAssembly.*WebGL/u);
      assert.ok(article.includes("WebAssembly SIMD"));
    }
  }
});

test("Text to Lattice dates agree across published surfaces without refreshing unrelated projects", async () => {
  assert.equal(TEXT_TO_LATTICE_CONTENT_UPDATED, "2026-12-14");
  assert.equal(SIMULATION_CONTENT_UPDATED, "2027-01-01");
  assert.equal(textToLatticeContract.lastUpdated, TEXT_TO_LATTICE_CONTENT_UPDATED);
  assert.equal(projects.find(({ id }) => id === "lattice")?.lastUpdated, "2027-01-01");
  const [contractHtml, projectHtml, manifestText, resumeText, graphText, projectMarkdown, sitemap] = await Promise.all([
    request(textToLatticeContract.canonicalPath, "text/html").then((response) => response.text()),
    request("/projects/lattice/", "text/html").then((response) => response.text()),
    readFile(staticFileUrl("projects.json"), "utf8"),
    readFile(staticFileUrl("resume.json"), "utf8"),
    readFile(staticFileUrl("knowledge-graph.jsonld"), "utf8"),
    readFile(staticFileUrl("content/projects/lattice.md"), "utf8"),
    readFile(staticFileUrl("sitemap.xml"), "utf8"),
  ]);
  assert.match(authoredDocument(contractHtml), /<time datetime="2026-12-14">2026-12-14<\/time>/iu);
  assert.match(decodedText(projectHtml), /Last updated 2027-01-01/u);
  for (const html of [contractHtml, projectHtml]) {
    assert.ok(authoredDocument(html).includes("/documentation/text-to-lattice/writing-guide.html"));
  }
  assert.ok(projectMarkdown.includes(`Status: public as of 2027-01-01`));
  assert.ok(projectMarkdown.includes(`Last updated: 2027-01-01`));
  const manifest = JSON.parse(manifestText);
  const resume = JSON.parse(resumeText);
  assert.equal(manifest.asOf, "2027-01-01");
  assert.equal(resume.asOf, [RESUME_CONTENT_UPDATED, manifest.asOf].sort().at(-1));
  assert.equal(resume.provenance.lastUpdated, resume.asOf);
  assert.ok(manifest.asOf >= PROJECT_CONTENT_UPDATED);
  assert.ok(resume.asOf >= SITE_CONTENT_UPDATED && resume.asOf >= manifest.asOf);
  const graph = new Map(JSON.parse(graphText)["@graph"].map((node) => [node["@id"], node]));
  for (const id of [
    "https://hah.dev/projects/lattice/#work",
    "https://hah.dev/projects/lattice/#page",
    "https://hah.dev/projects/lattice/text-to-lattice/#application",
    "https://hah.dev/projects/lattice/text-to-lattice/#page",
  ]) assert.equal(graph.get(id)?.dateModified, id.includes("/text-to-lattice/") ? TEXT_TO_LATTICE_CONTENT_UPDATED : "2027-01-01", id);
  const sitemapDates = new Map([...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>\s*<\/url>/gu)]
    .map((match) => [match[1], match[2]]));
  const updatedUrls = new Map([
    ["https://hah.dev/", HOME_CONTENT_UPDATED],
    ["https://hah.dev/resume/", resume.asOf],
    ["https://hah.dev/projects/", manifest.asOf],
    ["https://hah.dev/tools/", TOOLS_CONTENT_UPDATED],
    ["https://hah.dev/shelf/", SHELF_CONTENT_UPDATED],
    ["https://hah.dev/terminal/index.txt", "2027-01-01"],
    ["https://hah.dev/projects/in-keeping/", "2027-01-01"],
    ["https://hah.dev/projects/lms-reimplementation-proposal/", "2026-12-26"],
    ["https://hah.dev/projects/lattice/", "2027-01-01"],
    ["https://hah.dev/projects/evenward/", "2027-01-01"],
    ["https://hah.dev/projects/lattice/text-to-lattice/", TEXT_TO_LATTICE_CONTENT_UPDATED],
    ["https://hah.dev/projects/chorus/", SIMULATION_CONTENT_UPDATED],
    ["https://hah.dev/projects/fog-of-sea/", SIMULATION_CONTENT_UPDATED],
    ...projectDocuments.map(({ htmlUrl }) => [htmlUrl, PROJECT_DOCUMENTS_UPDATED]),
  ]);
  for (const [url, date] of updatedUrls) assert.equal(sitemapDates.get(url), date);
  for (const [url, lastmod] of sitemapDates) {
    if (!updatedUrls.has(url)) assert.equal(lastmod, SITE_CONTENT_UPDATED, `${url} keeps its prior date`);
    if (!url.endsWith("/terminal/index.txt")) {
      const page = graph.get(`${url}#page`) ?? graph.get(url);
      assert.equal(page.dateModified, lastmod, `${url} agrees across the graph and sitemap`);
    }
  }
  for (const source of projects) {
    const record = manifest.projects.find(({ id }) => id === source.id);
    const resumed = resume.projects.find(({ id }) => id === source.id);
    const override = updatedUrls.get(record.canonicalUrl);
    const expectedDate = override ?? PROJECT_CONTENT_UPDATED;
    assert.equal(record.status.asOf, expectedDate);
    assert.equal(record.provenance.lastUpdated, expectedDate);
    assert.equal(resumed.status.asOf, expectedDate);
    assert.ok(manifest.asOf >= record.status.asOf && manifest.asOf >= record.provenance.lastUpdated);
    assert.ok(resume.asOf >= resumed.status.asOf);
    assert.equal(source.lastUpdated, override, `${source.id} has the expected date override`);
    assert.equal(graph.get(`${record.canonicalUrl}#work`)?.dateModified, expectedDate);
    assert.equal(graph.get(`${record.canonicalUrl}#page`)?.dateModified, expectedDate);
  }
});

test("public text and résumé records preserve questions, readings, writing and primary evidence", () => {
  const about = renderAboutMarkdown();
  const resume = renderResumeMarkdown();
  const full = renderLlmsFull();
  for (const { question, answer } of homeQuestions) {
    for (const item of [question, ...[answer].flat()]) {
      assert.ok(about.includes(item) && full.includes(item), item);
    }
  }
  for (const { title, href, kind } of [...essays, ...documents]) {
    const taggedLink = `[${title}](${new URL(href, "https://hah.dev").href}) — ${kind ?? "Essay"}`;
    assert.ok(about.includes(taggedLink) && full.includes(taggedLink), taggedLink);
  }
  assert.deepEqual(resumeManifest.linesOfThought.map(line => line.id), thoughts.map(line => line.id));
  for (const line of thoughts) {
    const record = resumeManifest.linesOfThought.find(item => item.id === line.id);
    assert.equal(record.question, line.question);
    assert.equal(record.url, `https://hah.dev/resume/?line=${line.id}#timeline`);
    assert.deepEqual(record.stops.map(stop => stop.id), sequence(line).map(stop => stop.id));
    assert.ok(about.includes(line.question) && resume.includes(line.question));
    assert.equal(full.split(line.question).length, 2, line.question + " occurs once in the combined text");
    for (const stop of record.stops) {
      assert.ok(full.includes(`?line=${line.id}&stop=${stop.id}#timeline`));
      if (line.projectIds.includes(stop.id)) {
        assert.equal(stop.reading, readings[line.id][stop.id]);
        assert.ok(resume.includes(stop.reading) && full.includes(stop.reading));
      }
    }
  }
  for (const label of skills) {
    const records = resumeManifest.skillEvidence[label] ?? [];
    const role = roleProofFor(label);
    const site = siteProofFor(label);
    const expectedUrls = [
      ...(role ? [new URL(role.canonicalPath, "https://hah.dev").href] : []),
      ...(site ? [site.url] : []),
      ...(proofFor(label) ?? []).map(proofURL),
    ];
    assert.deepEqual(records.map(item => item.url), expectedUrls, label);
    for (const item of records) {
      assert.ok(resume.includes(item.url) && full.includes(item.url), item.url);
      if (item.basis === "technology") assert.ok(projects.find(p => p.id === item.projectId).technologies.includes(label));
    }
  }
  assert.equal(resumeManifest.skillEvidence["Contract Analysis"][0].basis, "role");
  assert.equal(shelfManifest.asOf, "2026-12-23");
  assert.equal(shelfManifest.provenance.lastUpdated, shelfManifest.asOf);
  const updated = knowledgeGraph["@graph"].find(node => node["@type"] === "WebSite").dateModified;
  assert.equal(updated, [HOME_CONTENT_UPDATED, resumeManifest.asOf, projectsManifest.asOf, toolsManifest.asOf,
    shelfManifest.asOf, PROJECT_DOCUMENTS_UPDATED, TEXT_TO_LATTICE_CONTENT_UPDATED].sort().at(-1));
  assert.ok(full.includes(`As of: ${updated}`));
  assert.ok(renderLlmsTxt().includes(`Last updated: ${updated}`));
});

test("the published Terminal index is discoverable and reaches the same evidence as the résumé", async () => {
  const indexUrl = "https://hah.dev/terminal/index.txt";
  const text = file => readFile(staticFileUrl(file), "utf8");
  for (const file of ["index.html", "resume/index.html", "shelf/index.html", "tools/index.html"]) {
    const html = authoredDocument(await text(file)).split("</head>")[0];
    const links = tagsWithAttribute(html, "link", "rel", "help");
    assert.ok(links.some(link => attributeFromTag(link, "href") === indexUrl && attributeFromTag(link, "type") === "text/plain"), file);
  }
  for (const file of ["llms.txt", "llms-full.txt", "sitemap.xml", "content/about.md"]) {
    assert.ok((await text(file)).includes(indexUrl), file);
  }
  const index = await text("terminal/index.txt");
  assert.ok(index.includes("/terminal/resume.mjs"));
  for (const [path] of index.matchAll(/\/terminal\/[a-z0-9/-]+\.(?:txt|mjs)/gu)) {
    assert.ok((await text(path.slice(1))).trim().length > 0, path);
  }
  for (const line of thoughts) assert.ok(index.includes(line.question));
  const fieldwork = timeline.find(entry => entry.id === "university-of-tartu-student-researcher")
    .details.find(detail => detail.startsWith("Building Digital Governments"));
  assert.match(fieldwork, /on foot in Tartu.*August 2022.*full-scale invasion of Ukraine/u);
  for (const file of ["terminal/resume.txt", "resume.json", "knowledge-graph.jsonld", "content/resume.md", "llms-full.txt"]) {
    assert.ok((await text(file)).includes(fieldwork), file);
  }
  const readingList = await text("terminal/writing.txt");
  for (const item of [...essays, ...documents]) {
    assert.ok(readingList.includes(item.title) && readingList.includes(new URL(item.href, "https://hah.dev").href));
  }
  const skillText = await text("terminal/skills.txt");
  const published = JSON.parse(await text("resume.json"));
  assert.deepEqual(published.skillEvidence, resumeManifest.skillEvidence);
  assert.deepEqual(published.linesOfThought, resumeManifest.linesOfThought);
  for (const [label, records] of Object.entries(published.skillEvidence)) {
    assert.ok(skillText.includes(label));
    for (const { url } of records) assert.ok(skillText.includes(url), label + " · " + url);
  }
  for (const label of ["State Modeling", "Contract Analysis", "Proposal Development"]) {
    const output = execFileSync(process.execPath, [resolve(root, "site/terminal/resume.mjs"), "cat", "skills/" + label],
      { encoding: "utf8" });
    for (const { url } of published.skillEvidence[label]) assert.ok(output.includes(url), label + " · " + url);
  }
});

test("robots, sitemap, and llms discovery cover canonical public records", async () => {
  const [robots, sitemap, llms, resumeMarkdown, resumeJson, portfolioSource] = await Promise.all([
    readFile(staticFileUrl("robots.txt"), "utf8"),
    readFile(staticFileUrl("sitemap.xml"), "utf8"),
    readFile(staticFileUrl("llms.txt"), "utf8"),
    readFile(staticFileUrl("content/resume.md"), "utf8"),
    readFile(staticFileUrl("resume.json"), "utf8"),
    readFile(new URL("../app/semantic/portfolio.js", import.meta.url), "utf8"),
  ]);
  assert.match(robots, /^User-agent: \*$/mu);
  assert.match(robots, /^Allow: \/$/mu);
  assert.match(robots, /^Disallow: \/api\/lattice$/mu);
  assert.match(robots, /^Sitemap: https:\/\/hah\.dev\/sitemap\.xml$/mu);

  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);
  assert.deepEqual(sitemapUrls, [
    ...canonicalHtmlRoutes.map(({ pathname }) => new URL(pathname, "https://hah.dev").href),
    ...projectDocuments.map(({ htmlUrl }) => htmlUrl),
    "https://hah.dev/terminal/index.txt",
  ]);
  for (const { markdownUrl } of projectDocuments) assert.equal(sitemapUrls.includes(markdownUrl), false);

  const resumeBoundary = releaseState.enabled
    ? /## Lattice[\s\S]*?Interactive client: enabled[\s\S]*?### Limitations[\s\S]*?same-origin \/api\/lattice capability[\s\S]*?external services process submitted content/iu
    : /## Lattice[\s\S]*?Interactive client: held[\s\S]*?### Limitations[\s\S]*?same-origin \/api\/lattice capability[\s\S]*?external services process submitted content/iu;
  assert.match(resumeMarkdown, resumeBoundary);
  assert.equal(JSON.parse(resumeJson).projects.find(({ id }) => id === "lattice")?.interactiveRelease, expectedInteractiveRelease);
  assert.ok(llms.includes(`The Text to Lattice interactive client is ${expectedInteractiveRelease}.`));
  assert.match(portfolioSource, /const releaseBoundary = applicationReleaseStatus === "held"/u);
  assert.match(portfolioSource, /applicationReleaseStatus === "enabled"[\s\S]*?interactive client is enabled/u);
  for (const filename of [
    "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md",
    "TEXT-TO-LATTICE-RELEASE-REGISTER.json",
    "LLAMA-USE-EVALUATION-CASES.json",
  ]) assert.ok(llms.includes(`https://hah.dev/documentation/text-to-lattice/${filename}`));

  const linked = [...llms.matchAll(/\]\((https:\/\/hah\.dev\/[^)]+)\)/gu)].map((match) => new URL(match[1]));
  assert.ok(linked.length >= 12);
  for (const url of linked) {
    let filename = url.pathname.slice(1);
    if (!filename) filename = "index.html";
    else if (filename.endsWith("/")) filename += "index.html";
    await assert.doesNotReject(readFile(staticFileUrl(filename), "utf8"), `${url.href} resolves in the static artifact`);
  }
});

test("semantic artifacts exclude transient Text to Lattice state", async () => {
  const semanticBodies = await Promise.all(semanticArtifactRoutes.map(({ output }) => readFile(staticFileUrl(output), "utf8")));
  const combined = semanticBodies.join("\n");
  for (const privateStateIdentifier of [
    "clarificationAnswers",
    "clarificationHistory",
    "latticeInput",
    "latticeResult",
    "latticeJobRef",
  ]) {
    assert.doesNotMatch(combined, new RegExp(privateStateIdentifier, "u"));
  }
  assert.match(
    combined,
    /bounded Worker and browser keep only transient in-memory state needed for the request and display/u,
  );
});

test("semantic artifacts and supplied license records are directly present at their public paths", async () => {
  const publicPaths = new Set();
  for (const route of semanticArtifactRoutes) {
    assert.equal(route.output, route.pathname.replace(/^\//u, ""), `${route.pathname} is not hidden behind an index redirect`);
    assert.equal(publicPaths.has(route.pathname), false, `${route.pathname} is unique`);
    publicPaths.add(route.pathname);
    const body = await readFile(staticFileUrl(route.output));
    assert.ok(body.byteLength > 0, `${route.pathname} is a nonempty direct static file`);
  }

  for (const record of staticSourceCopies) {
    assert.equal(record.output, record.pathname.replace(/^\//u, ""), `${record.pathname} is copied to its direct public path`);
    assert.equal(publicPaths.has(record.pathname), false, `${record.pathname} is unique`);
    publicPaths.add(record.pathname);
    const [source, exported] = await Promise.all([
      readFile(new URL(`../${record.source}`, import.meta.url)),
      readFile(staticFileUrl(record.output)),
    ]);
    assert.deepEqual(exported, source, `${record.pathname} is an exact, non-generated source copy`);
  }

  const noticesHtml = await readFile(staticFileUrl("third-party-notices/index.html"), "utf8");
  const noticeLinks = internalAnchorPaths(noticesHtml, "/third-party-notices/");
  for (const record of staticSourceCopies.filter(({ pathname }) => /^(?:\/LICENSES\/|\/NOTICE$|\/THIRD_PARTY_)/u.test(pathname))) {
    assert.ok(noticeLinks.has(record.pathname), `the notices page links directly to ${record.pathname}`);
  }
  assert.ok(noticeLinks.has("/LICENSES/LicenseRef-Hayden-Proprietary-1.1.txt"));
  assert.ok(noticeLinks.has("/LICENSES/HISTORICAL/LicenseRef-Hayden-Proprietary-1.0.txt"));
  assert.ok(noticeLinks.has("/LICENSES/HISTORICAL/PolyForm-Noncommercial-1.0.0.txt"));
  assert.equal(noticeLinks.has("/LICENSES/PolyForm-Noncommercial-1.0.0.txt"), false);
  assert.match(noticesHtml, /Current Owner terms/u);
  assert.match(noticesHtml, /Historical Owner license records/u);
  assert.match(noticesHtml, /do not automatically attach to later copies/u);
  assert.match(noticesHtml, /grant rights over new Owner-controlled material/u);
});

test("a no-JavaScript anchor crawl from home reaches every canonical HTML record", async () => {
  const routeByPath = new Map(canonicalHtmlRoutes.map((route) => [route.pathname, route]));
  const reached = new Set(["/"]);
  const queue = ["/"];

  while (queue.length > 0) {
    const pathname = queue.shift();
    const route = routeByPath.get(pathname);
    assert.ok(route, `${pathname} is a declared canonical route`);
    const html = await readFile(staticFileUrl(route.output), "utf8");
    for (const target of internalAnchorPaths(html, pathname)) {
      if (!routeByPath.has(target) || reached.has(target)) continue;
      reached.add(target);
      queue.push(target);
    }
  }

  assert.deepEqual(
    [...routeByPath.keys()].filter((pathname) => !reached.has(pathname)),
    [],
    "all canonical documents are discoverable through authored HTML anchors",
  );
});

test("every static export matches its built server representation and references shipped assets", async () => {
  const expectedVinextBootstrapReferences = await currentVinextBootstrapReferences();
  for (const route of staticExportRoutes) {
    const [response, staticBody] = await Promise.all([
      request(route.pathname, route.accept),
      readFile(staticFileUrl(route.output), "utf8"),
    ]);
    const renderedBody = await response.text();
    assert.equal(response.status, route.expectedStatus, route.pathname);
    assert.match(response.headers.get("content-type") ?? "", new RegExp(`^${route.contentType.replace("+", "\\+")}`, "u"));
    for (const match of staticBody.matchAll(/(?:href|src)="(\/_next\/static\/[^"]+)"/gu)) {
      await assert.doesNotReject(
        readFile(staticFileUrl(match[1].slice(1))),
        `${route.output} references shipped asset ${match[1]}`,
      );
    }
    if (route.contentType === "text/html") {
      const staticRender = extractVinextBootstrapReferences(staticBody, route.output);
      const serverRender = extractVinextBootstrapReferences(renderedBody, route.pathname);
      assertExactVinextBootstrapReferences(staticRender);
      assert.deepEqual(
        staticRender.references,
        expectedVinextBootstrapReferences,
        `${route.output} references the current manifest's Vinext bootstrap chunks`,
      );
      if (route.expectedStatus === 404) {
        if (serverRender.references.length > 0) {
          assertExactVinextBootstrapReferences(serverRender);
          assert.deepEqual(
            serverRender.references,
            expectedVinextBootstrapReferences,
            `${route.pathname} uses the current manifest when its 404 response includes bootstrap chunks`,
          );
        }
      } else {
        assertExactVinextBootstrapReferences(serverRender);
        assert.deepEqual(
          serverRender.references,
          expectedVinextBootstrapReferences,
          `${route.pathname} references the current manifest's Vinext bootstrap chunks`,
        );
      }
      assert.equal(
        normalizeBuildInstanceChunkReferences(staticRender.body),
        normalizeBuildInstanceChunkReferences(serverRender.body),
        `${route.output} is an exact semantic render of ${route.pathname}`,
      );
    } else {
      assert.equal(
        normalizeBuildInstanceChunkReferences(staticBody),
        normalizeBuildInstanceChunkReferences(renderedBody),
        `${route.output} is an exact semantic render of ${route.pathname}`,
      );
    }
  }
});

test("verified licenses agree on project pages, in Markdown and the public graph", async () => {
  const sources = new Map([
    ["in-keeping", /^https:\/\/github\.com\/howardhayden\/inkeeping\/blob\/[a-f0-9]{40}\/LICENSE$/u],
    ["fog-of-sea", /^https:\/\/github\.com\/howardhayden\/fogofsea\/blob\/[a-f0-9]{40}\/LICENSE$/u],
    ["chorus", /^https:\/\/github\.com\/howardhayden\/chorus\/blob\/[a-f0-9]{40}\/LICENSE$/u],
    ["evenward", /^https:\/\/hah\.dev\/LICENSES\/LicenseRef-Hayden-Proprietary-1\.1\.txt$/u],
    ["lattice", /^https:\/\/hah\.dev\/projects\/lattice\/#project-license$/u],
  ]);
  for (const record of projectsManifest.projects) {
    const { documented, value } = record.license;
    assert.equal(documented, sources.has(record.id));
    const graph = knowledgeGraph["@graph"].find(item => item["@id"] === record.canonicalUrl + "#work");
    assert.equal(graph.license ?? null, value);
    const page = await request("/projects/" + record.slug + "/", "text/html");
    const note = authoredDocument(await page.text()).split('id="project-license"')[1].split("</dd>")[0];
    const markdown = renderProjectMarkdown(record.slug);
    if (!documented) {
      assert.equal(value, null);
      assert.match(note, /Not documented in this portfolio record/u);
      assert.match(markdown, /External project license: not documented in this portfolio record/u);
      continue;
    }
    assert.match(value, sources.get(record.id));
    assert.match(note, /Hayden Kiley Proprietary Product and Source License 1\.1/u);
    if (record.id === "lattice") {
      assert.match(note, /separate terms/u);
      assert.match(note, /Lattice Exclusive Register License 1\.0/u);
      assert.match(note, /reserve all rights/u);
    } else assert.ok(note.includes('href="' + value + '"'));
    assert.ok(markdown.includes(value));
    sources.delete(record.id);
  }
  assert.equal(sources.size, 0);
});
