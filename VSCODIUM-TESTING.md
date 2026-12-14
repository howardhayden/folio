# VSCodium testing guide

This archive is a source candidate. It does not deploy or alter `hah.dev`.

## Prerequisites

- VSCodium
- Node.js 22.13.0 or newer
- npm

## Install and verify

Open the extracted folder in VSCodium, then run these commands in its terminal:

```bash
npm ci --ignore-scripts
npm run lint
npm test
```

`npm test` performs the production export, release-boundary checks, type checking,
worker-runtime checks, and the complete test suite.

## Run the local site

```bash
npm run dev -- --host 127.0.0.1
```

Open the URL Vite prints, normally `http://127.0.0.1:5173/`.

## Focused checks

### Resume Search

1. Open `/resume/` and confirm the centered input under **Resume** has the
   placeholder **Search**.
2. Try exact queries such as `accessibility`, ontology queries such as
   `information architecture`, and safe typos such as `accesibility` and
   `infrmation architecture`. Confirm `shift work`, `night shift`, `long
   shifts`, and `12-hour shift` retrieve **Corrections Officer**; try
   `sofwtare`, `informtion`, `accesib`, and `offcier` as progressive typo cases.
   Confirm `thin blue line` and `first responder` retrieve **Corrections
   Officer**; `government` retrieves **Corrections Officer**, **Officer
   Candidate**, and **University of Tartu**; and `wargaming` retrieves **FOG OF
   SEA** and the King’s College London record.
3. Try a deliberately ambiguous short typo. It must not guess between nearby
   concepts.
4. Confirm result groups remain ordered Projects, Experiences, Skills, then
   Education.
5. Open a same-page result. Search should close, the canonical résumé should
   return, and focus/scroll should reach the result target.
6. Press Escape or use **Close** and confirm the previous résumé state is
   restored.
7. With one short result, confirm the page ends with the visible results rather
   than retaining the full hidden résumé scroll length. Rapidly close and
   refocus Search; the transition must reverse without a jump or stuck blur.
8. Confirm `work` does not return Medium; `UX` and `Information Architecture`
   do not return Officer Candidate; and project cards never show raw types such
   as `CollectionPage`, `SoftwareApplication`, or `VideoGame`.
9. Open a project card's **Read More**, press Escape, and confirm only the card
   modal closes while Search remains open.
10. Check the University chronology. Its four columns divide the verified
    August 2019–May 2023 degree interval equally; **Digital Humanities Forum
    Committee** and **OhioLINK Luminary** begin in Q3, not Q4.

### Shelf Search

1. Open `/shelf/` and expand Search.
2. Exercise Language, Publisher, Author, and Collection separately. Each field
   owns its own ontology and typo-collision boundary.
3. Confirm multiple active fields retain AND behavior and that the existing
   Shelf ordering, randomization, dropdown, and zero-result behavior are
   unchanged.
4. Type `Engi`, `Engil`, `Engils`, and `Engilsh` in Language. Every state should
   retain the English results. Confirm the rule is engine-wide with Language
   `simplixf`, Publisher `stdu`, Author `jonh`, `adma`, or `erci`, and Collection
   `tecnol`; Author `chra` must fail closed as a true Charles/Cara collision.

### Text to Lattice modal continuity

1. Open `/resume/#text-to-lattice`. Check that **Source text** starts at one
   line, takes focus by click or keyboard and can expand vertically. Use only
   disposable, non-sensitive prose. Keep the confirmation unchecked.
2. Check the count at 700 and 701 words. At 701, confirm the form reports
   the limit and blocks processing without trimming the text. Return to a
   short input. Confirm that editing clears any earlier confirmation.
3. Switch between **Use the API**, **Service diagram** and **Network map**.
   Close with Escape, then reopen from **Use Text to Lattice**. The source
   should remain on the same page. Check keyboard focus, scrolling, the
   opaque background and both disclosures at desktop and narrow widths.
4. Confirm that no API request occurs during these checks. Reload, reopen
   the dialog and verify that the input and result are empty.

### Hosted behavior

Local Vite serves the interface. The deployed site uses a Cloudflare Worker
at `/api/lattice`. Use the [release qualification](docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md)
to identify which live checks a change requires.

For an authorized hosted check, confirm that one content-free setup request
precedes the single request carrying text. Compare the announced phase with
the service diagram. Closing the dialog preserves the request. **Cancel**
stops waiting, and **Start over** clears a completed result. Verify result
focus and clearing on reload. Keep passages, outputs, cookies and raw
network traces out of GitHub.
