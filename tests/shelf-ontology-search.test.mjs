import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { papers } from "../app/data.ts";
import { filterShelfPapers } from "../app/shelf/shelfLogic.js";
import {
  SHELF_SEARCH_FIELDS,
  compileShelfSearchIndexes,
} from "../app/shelf/shelfSearchOntology.ts";

const blank = () => ({ language: "", publisher: "", author: "", collection: "" });
const titles = (items) => items.map(({ title }) => title);

test("The Pressure Cooker keeps its numbered Shelf entry across combined filters", () => {
  const title = "The Pressure Cooker: Forging Naval Officers Through Marine Leadership";
  assert.equal(papers[30].title, "Nippon Sangoku: The Three Nations of the Rising Sun");
  assert.equal(papers[31].title, title);
  assert.equal(papers[31].date, "2015-11-17");
  const filters = { language: "English", publisher: "Lulu.com", author: "John Crouch", collection: "Personal Resilience" };
  const matches = filterShelfPapers(papers, filters);
  assert.deepEqual(titles(matches), [title]);
  assert.equal(papers.indexOf(matches[0]) + 1, 32);
  assert.deepEqual(filterShelfPapers(papers, { ...filters, collection: "Societal Resilience" }), []);
});

test("Shelf compiles one collision universe per existing input", () => {
  const indexes = compileShelfSearchIndexes(papers);
  assert.deepEqual(Object.keys(indexes), [...SHELF_SEARCH_FIELDS]);
  for (const field of SHELF_SEARCH_FIELDS) assert.equal(indexes[field].version.endsWith(`:${field}`), true);
});

test("Shelf keeps progressive matching and adds ontology parents, aliases, and diacritic folding", () => {
  const englishCorpus = titles(papers.filter(({ languages }) => languages.some((language) => language.startsWith("English")))).sort();
  for (const query of ["Eng", "Engi", "Engil", "Engils", "Engilsh"]) {
    assert.deepEqual(
      titles(filterShelfPapers(papers, { ...blank(), language: query })).sort(),
      englishCorpus,
      `${query} must retain the collision-safe English autocomplete result`,
    );
  }
  for (const query of ["t", "te", "tec", "tech"]) {
    assert.deepEqual(
      titles(filterShelfPapers(papers, { ...blank(), collection: query })).sort(),
      titles(papers.filter(({ collections }) => collections.join(", ").toLowerCase().includes(query))).sort(),
      `collection search must preserve progressive literal matching for ${query}`,
    );
  }
  assert.deepEqual(
    titles(filterShelfPapers(papers, { ...blank(), language: "Spanish" })).sort(),
    titles(papers.filter(({ languages }) => languages.some((language) => language.startsWith("Spanish")))).sort(),
  );
  assert.deepEqual(titles(filterShelfPapers(papers, { ...blank(), publisher: "Production IG" })), ["Psycho-Pass"]);
  assert.deepEqual(titles(filterShelfPapers(papers, { ...blank(), publisher: "Simn and Schuster" })), ["Grit: The Power of Passion and Perseverance"]);
  assert.ok(titles(filterShelfPapers(papers, { ...blank(), collection: "Resilience" })).includes("Frostpunk 2"));
  assert.ok(titles(filterShelfPapers(papers, { ...blank(), author: "Dzierzykraj" })).includes("Frostpunk 2"));
  assert.deepEqual(titles(filterShelfPapers(papers, { ...blank(), author: "Dzire" })), ["Frostpunk 2"]);
  assert.deepEqual(titles(filterShelfPapers(papers, { ...blank(), author: "Stko" })), ["Frostpunk 2"]);
});

test("Shelf inputs remain isolated and ambiguous author typos fail closed", () => {
  assert.deepEqual(filterShelfPapers(papers, { ...blank(), language: "Wiley" }), []);
  assert.deepEqual(filterShelfPapers(papers, { ...blank(), language: "tehc" }), []);
  assert.ok(filterShelfPapers(papers, { ...blank(), collection: "tehc" }).length > 0);
  assert.deepEqual(filterShelfPapers(papers, { ...blank(), author: "ton" }), []);
  assert.deepEqual(
    titles(filterShelfPapers(papers, { ...blank(), language: "Japanese", collection: "Technology" })).sort(),
    ["Ascendance of a Bookworm", "Psycho-Pass", "The Wind Rises"].sort(),
  );
  assert.deepEqual(
    titles(filterShelfPapers(papers, { ...blank(), language: "engi", collection: "tehc" })).sort(),
    titles(papers.filter(({ languages, collections }) => (
      languages.some((language) => language.startsWith("English"))
      && collections.includes("Technology")
    ))).sort(),
  );
  for (const [field, query] of [
    ["language", "glish"],
    ["publisher", "view"],
    ["author", "zier"],
    ["collection", "nolo"],
  ]) {
    assert.ok(filterShelfPapers(papers, { ...blank(), [field]: query }).length > 0, `${field} retains Shelf's infix behavior`);
  }
});

test("Shelf applies generic progressive correction independently across every field", () => {
  const cases = [
    {
      field: "language",
      query: "simplixf",
      expected: papers.filter(({ languages }) => languages.includes("Simplified Chinese")),
    },
    {
      field: "publisher",
      query: "stdu",
      expected: papers.filter(({ publishers }) => publishers.some((publisher) => publisher.startsWith("Studio "))),
    },
    {
      field: "publisher",
      query: "studxio",
      expected: papers.filter(({ publishers }) => publishers.some((publisher) => publisher.startsWith("Studio "))),
    },
    {
      field: "author",
      query: "jonh",
      expected: papers.filter(({ authors }) => authors.some((author) => author.startsWith("John"))),
    },
    {
      field: "author",
      query: "adma",
      expected: papers.filter(({ authors }) => authors.some((author) => author.startsWith("Adam"))),
    },
    {
      field: "author",
      query: "erci",
      expected: papers.filter(({ authors }) => authors.some((author) => author.startsWith("Eric"))),
    },
    {
      field: "collection",
      query: "tecnol",
      expected: papers.filter(({ collections }) => collections.includes("Technology")),
    },
    {
      field: "collection",
      query: "texhn",
      expected: papers.filter(({ collections }) => collections.includes("Technology")),
    },
  ];
  for (const { field, query, expected } of cases) {
    assert.deepEqual(
      titles(filterShelfPapers(papers, { ...blank(), [field]: query })).sort(),
      titles(expected).sort(),
      `${field}:${query} follows the engine's generic correction policy`,
    );
  }
  assert.deepEqual(filterShelfPapers(papers, { ...blank(), author: "chra" }), [],
    "Charles/Cara is a distinct corrected-surface tie and must fail closed");
});

test("only navigating between pages carries Shelf Search through the page filter", async () => {
  const css = (await readFile(new URL("../app/globals.css", import.meta.url), "utf8"))
    .replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\s+/gu, " ");
  const outgoing = ".portfolio-shell[data-icing=true]";
  const arriving = outgoing + "[data-arriving=true]";
  const trigger = " > .site-header button[aria-controls=shelf-filters]";
  const together = (state, filter) => `${state}${trigger}, ${state} > main { filter: ${filter}; }`;
  // A normal departure and a reversed navigation use the same transition.
  // Older browsers mount under the outgoing rule before icing is released.
  assert.ok(css.includes(together(outgoing, "blur(5px)")));
  assert.ok(css.includes(together(arriving, "none")));
  assert.ok(css.includes(`@starting-style { ${together(arriving, "blur(5px)")} }`));
  assert.match(css, /\.nav-btn#navbarDropdown \{[^}]*transition: color 0\.5s ease, filter 0\.5s;/u);
  const headerBlur = [...css.matchAll(/([^{}]+)\{[^{}]*filter: blur\([^)]*\);/gu)]
    .flatMap(match => match[1].split(",").map(selector => selector.trim()))
    .filter(selector => /site-header|navbar|nav-link|nav-btn|shelf-filters|dropdown/iu.test(selector));
  assert.deepEqual(headerBlur, [outgoing + trigger, arriving + trigger],
    "Opening Search must leave its button, menu and the shared route links sharp");
  const reduced = "@media (prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)";
  const override = ".nav-btn#navbarDropdown { filter: none; transition: color 0.5s ease; }";
  assert.ok(css.split(reduced).slice(1).some(block => block.split("@media")[0].includes(override)));
});

test("Shelf Search keeps the trigger readable and reveals the same borderless menu as Timeline", async () => {
  const [source, css, motion] = await Promise.all([
    readFile(new URL("../app/shelf/ShelfExplorer.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/components/disclosure-motion.css", import.meta.url), "utf8"),
  ]);
  assert.ok(source.includes('aria-controls="shelf-filters" aria-expanded={open}'));
  assert.ok(source.includes('id="shelf-filters"'));
  assert.ok(source.includes('inert={!open}'));
  assert.doesNotMatch(css, /#navbarDropdown[^{}]*\{[^}]*filter: blur/u);
  const dropdown = css.slice(css.indexOf(".forest-switch > .dropdown .dropdown-menu,"));
  const menu = dropdown.split("}")[0];
  assert.ok(menu.includes("border: 0;") && menu.includes("box-shadow: none;"));
  const row = dropdown.match(/\.dropdown-menu \.shelf-search-entry \{([^}]*)\}/u)?.[1] ?? "";
  for (const declaration of ["border: 0;", "box-shadow: none;", "text-align: left;", "calc(var(--branch-indent) + 2.5ch)"]) assert.ok(row.includes(declaration));
  const paper = css.match(/^\.modal-content,\s*dialog,\s*\[role="dialog"\]\[aria-modal="true"\],\s*\.dropdown-menu \.form-group \{([^}]*)\}/mu)?.[1] ?? "";
  assert.ok(css.includes("--dialog-paper: rgb(255 255 255 / 94%);"));
  assert.ok(paper.includes("background-color: var(--dialog-paper);"));
  assert.ok(paper.includes("border-radius: var(--dialog-radius);"));
  assert.ok(menu.includes("background: transparent;") && row.includes("background: transparent;"),
    "Only individual rows paint the dialog background, leaving the gaps open");
  assert.ok(source.includes('className="filter-prompt" aria-hidden="true"'));
  const tree = await readFile(new URL("../app/components/terminal-motion.css", import.meta.url), "utf8");
  const directory = await readFile(new URL("../app/workbench.css", import.meta.url), "utf8");
  assert.match(directory, /\.desk-tree li::before, \.dropdown-menu \.form-group::before \{\s*content: "├─"/u);
  assert.match(directory, /\.desk-tree li:last-child::before, \.dropdown-menu \.form-group:last-child::before \{\s*content: "└─"/u);
  const joint = dropdown.split(".form-group::before {")[1].split("}")[0];
  assert.doesNotMatch(joint, /content:|height: 1px/u, "Keep actual text for the shared branch shadow");
  assert.ok(joint.includes("margin-left: calc(.5px - .5ch)") && joint.includes("line-height: var(--row-height)"));
  const emphasis = tree.split(".form-group[data-preview]::before,")[1].split("}")[0];
  assert.ok(emphasis.includes(".tool-branch-prefix,") && emphasis.includes(".shelf-manifest-prefix,"));
  assert.ok(emphasis.includes("text-shadow: .045em 0 currentColor;"));
  assert.doesNotMatch(tree, /font-weight: 700/u, "The stroke belongs on the branch, preserving the label font");
  assert.ok(tree.includes(".form-group:has(~ [data-preview])::after"));
  assert.ok(tree.includes("input:focus)[data-block]) + .filter-prompt::after"));
  assert.ok(css.includes(".form-group:is([data-preview],:focus-within,:has([aria-current])) .terminal-menu-label,"));
  assert.ok(dropdown.includes('margin-top: var(--branch-gap)'));
  assert.ok(motion.includes("clip-path: inset(0 0 100%)") && motion.includes("clip-path: inset(0)"));
});

test("the terminal block follows the visible text through hover, focus and linked headings", async () => {
  const [motion, css] = await Promise.all(["components/terminal-motion.css", "globals.css"]
    .map(name => readFile(new URL("../app/" + name, import.meta.url), "utf8")));
  const [targets, cell] = motion.split("{", 2);
  assert.match(cell, /background-color: var\(--cell-ink, currentColor\)/u);
  assert.doesNotMatch(motion, /--cell-ink:\s*(?:var|#|color-mix)/u, "the block cannot substitute another color");
  assert.match(motion, /:where\(input, textarea\) \{ caret-color: currentColor; \}/u);
  assert.match(targets, /\.trace-project\) h3 > a::after/u, "a linked title and its block share the same hover filter");
  assert.doesNotMatch(targets, /\.trace-project h3::after/u);
  for (const target of [".tool-branch-line", ".shelf-manifest-line", ".timeline-manifest-line",
    ".project-resource-line", ".skill-proof-name", ".teaching-manifest-key", ".chromebook-blueprint-action",
    ".filter-prompt", ".university-detail", "kbd::after"]) {
    assert.ok(targets.includes(target), target + " uses the shared blink, grain and ink");
  }
  for (const tone of ["red-orange", "blue-green", "storm-gray"]) {
    assert.ok(css.includes(".teaching-manifest-entry--" + tone + " :is(.teaching-manifest-percent,.teaching-manifest-caret)"));
  }
});
