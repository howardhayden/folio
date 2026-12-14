# Hayden Howard Portfolio

A progressively enhanced portfolio for Hayden Howard, centered on systems, information, resilience, and public service. The refactor deliberately preserves the original Bootstrap-era presentation and interaction design: its Jost typography, light navigation, interactive ASCII landing composition, pulsing Q&A, masonry cards, alternating timeline, modal details, hover motion, and blurred shelf-search overlay.

## Views

- `/` — introduction, animated ASCII illustration, and Q&A
- `/resume/` — structured skill stacks, career timeline, education, and projects
- `/tools/` — a considered productivity and technology stack
- `/shelf/` — a progressively enhanced, filterable catalogue of 31 works
- `/projects/` — canonical project records and relationships
- `/requirements/` and `/ns/` — shared requirements and the site vocabulary

## Architecture

- Canonical Next-compatible routes rendered through Vinext and exported as static HTML
- Native navigation between canonical pages; legacy query/hash state remains a client-side compatibility path
- Reusable shared chrome and conditionally mounted view components
- Typed data for skills, roles, tools, and shelf records
- An ASCII cat generated from a small 3D skeleton, with continuous tracking, long reaches, repeated bats, grooming, petting, and settling
- One focused client component for shelf filtering and sorting
- Bootstrap 4.6.2 styling retained locally for visual compatibility
- React-managed interactions in place of jQuery and page-global DOM scripts
- A single responsive stylesheet with reduced-motion fallbacks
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

The test command validates every ASCII pose, performs a production build, validates the worker artifact, and checks the index shell and each rendered state.

## Accessibility and performance notes

- One visible semantic main landmark with a consistent heading order in every state
- Visible focus treatment and keyboard-native controls
- Accessible labels and keyboard dismissal for Shelf search
- Stable accessible description for changing ASCII frames, with the character data hidden from repeated assistive-technology announcements
- Fine-pointer anatomical touch regions, touch-safe ambient motion, and a reduced-motion resting pose
- Pointer input is sampled at most once per animation frame; frame changes bypass React renders while retaining fixed geometry
- Search, blur, cards, timeline, and modal behavior retained
- Modal information remains present in structured source data
- Reduced-motion support and mobile-first layout fallbacks
- No jQuery, Bootstrap JavaScript, or page-specific global scripts

## Licensing

Current Owner-controlled material is proprietary under the
**Hayden Howard Proprietary Product and Source License 1.1**
(`LicenseRef-Hayden-Proprietary-1.1`). Repository visibility grants no general
permission to build, run, modify, redistribute, self-host, or reuse the source.
Personal, résumé, ASCII-character, animation, and distinctive identity material
also remains rights-reserved under its mapped content terms.

This policy applies prospectively. Valid MIT, PolyForm, third-party, platform,
and statutory rights attached to earlier distributed copies or separately
identified material remain governed by their own terms within their scope. See
[`COMMERCIAL_BASELINE.md`](COMMERCIAL_BASELINE.md) for the transition record.
See [`LICENSING.md`](LICENSING.md),
[`WORKFLOW-BOUNDARIES.md`](WORKFLOW-BOUNDARIES.md), and
[`LICENSE-MAP.json`](LICENSE-MAP.json) for scope and historical limits.
