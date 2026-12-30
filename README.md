# Hayden Kiley Portfolio

Hayden Kiley’s portfolio connects work in systems, information, resilience and public service through recurring questions. Visitors can explore in a browser, read the plain text files in a terminal or use a local, offline copy.

## Views

- `/` — Workbench, Writing and About, including the interactive ASCII cat and Q&A
- `/resume/` — Search, Timeline and Skill Stacks. A line of thought connects roles, education and projects. Forest traces the connections through time. Lists offers the same records without the animation and is available without JavaScript.
- `/tools/` — tools and provisions
- `/shelf/` — a filterable catalogue of selected works
- `/projects/` — canonical project records, documentation and relationships
- `/requirements/` and `/ns/` — shared requirements and the site vocabulary

## Terminal

The [Terminal index](https://hah.dev/terminal/index.txt) links plain text files that work with curl. Start with the index, then follow a question or look up a skill.

```sh
curl -fsSL https://hah.dev/terminal/index.txt
curl -fsSL https://hah.dev/terminal/workbench/evidence.txt
curl -fsSL https://hah.dev/terminal/skills.txt
```

For offline exploration, save [resume.mjs](https://hah.dev/terminal/resume.mjs), review it, then run `node resume.mjs` in a terminal with Node.js 22.13 or later. Try `help`, `follow evidence`, `open 2`, `cat skills/state-modeling` or `grep "estonia" resume`. The explorer uses a local snapshot of the public records. Its text search matches literal wording. The browser’s Resume Search also recognizes related concepts.

The [public map](https://hah.dev/llms.txt) lists machine-readable records and [portfolio text](https://hah.dev/llms-full.txt). The static export generates both the Terminal files and these records from the same sources.

## Architecture

- Canonical Next-compatible routes rendered through Vinext and exported as static HTML
- Native navigation between canonical pages and direct links to questions and timeline records
- Reusable shared chrome and conditionally mounted view components
- Typed data for skills, roles, tools, and shelf records
- An ASCII cat generated from a small 3D skeleton, with continuous tracking, long reaches, repeated bats, grooming, petting, and settling
- One focused client component for shelf filtering and sorting
- Bootstrap 4.6.2 styling retained locally for visual compatibility
- React-managed interactions in place of jQuery and page-global DOM scripts
- Shared and view-specific stylesheets with reduced-motion fallbacks
- Direct JSON, JSON-LD, Markdown, sitemap, robots, and llms artifacts for machine-readable access
- Ontology-first fuzzy Search adapters whose evolving subject vocabularies remain part of each product's information architecture

The ASCII character's state model, collision map, accessibility behavior, and validation rules are documented in [`docs/ascii-character.md`](docs/ascii-character.md).

The [`docs/search/ONTOLOGY-SEARCH.md`](docs/search/ONTOLOGY-SEARCH.md) contract is the default for new Search work: define and maintain the product or service subject ontology first, then apply the shared collision-safe fuzzy engine through a product-bounded adapter.

## Lattice documentation

For writers, find an example [by kind of writing](https://hah.dev/documentation/text-to-lattice/index.html#by-kind) or [by reader task](https://hah.dev/documentation/text-to-lattice/writing-guide.html#genre-examples). The guides also cover [what you can share](https://hah.dev/documentation/text-to-lattice/writer-privacy.html) and [how to check a revision](https://hah.dev/documentation/text-to-lattice/reviewing-a-revision.html).

For engineers, the [documentation index](https://hah.dev/documentation/text-to-lattice/) links the Lattice writing method, the hosted API’s request path, its security controls, and the evidence behind those claims. The [documentation atlas](docs/text-to-lattice/LATTICE-DOCUMENTATION-ATLAS.json) supplies the four technical maps in HTML and Markdown. Run `npm run docs:lattice` to regenerate the published references and `npm run docs:lattice:check` to verify them.

## Local development

```bash
npm install
npm run dev
```

## Quality checks

```bash
npm run lint
npm test
```

The test command checks release evidence, validates ASCII poses, builds the static site and runs Node’s test suite.

## Accessibility and performance notes

- One visible semantic main landmark with a consistent heading order in every state
- Visible focus treatment and keyboard-native controls
- Accessible labels and keyboard dismissal for Shelf search
- Stable accessible description for changing ASCII frames, with the character data hidden from repeated assistive-technology announcements
- Fine-pointer anatomical touch regions, touch-safe ambient motion, and a reduced-motion resting pose
- Pointer input is sampled at most once per animation frame; frame changes bypass React renders while retaining fixed geometry
- The ASCII forest has a text alternative in Lists
- Modal information remains present in structured source data
- Reduced-motion support and mobile-first layout fallbacks
- No jQuery, Bootstrap JavaScript, or page-specific global scripts

## Licensing

Current Owner-controlled material is proprietary under the
[Hayden Kiley Proprietary Product and Source License 1.1](LICENSE)
(`LicenseRef-Hayden-Proprietary-1.1`). Repository visibility grants no general
permission to build, run, modify, redistribute, self-host, or reuse the source.
Personal, résumé, ASCII-character, animation, and distinctive identity material
also remains rights-reserved under the [portfolio content terms](LICENSES/LicenseRef-Hayden-Portfolio-Content.txt).
The [legal notices on hah.dev](https://hah.dev/third-party-notices/) link to both licenses and the required third-party credits.

This policy applies prospectively. Valid MIT, PolyForm, third-party, platform,
and statutory rights attached to earlier distributed copies or separately
identified material remain governed by their own terms within their scope. See
[`COMMERCIAL_BASELINE.md`](COMMERCIAL_BASELINE.md) for the transition record.
See [`LICENSING.md`](LICENSING.md),
[`WORKFLOW-BOUNDARIES.md`](WORKFLOW-BOUNDARIES.md), and
[`LICENSE-MAP.json`](LICENSE-MAP.json) for scope and historical limits.
