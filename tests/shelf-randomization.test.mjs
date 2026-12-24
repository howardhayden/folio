import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  arrangeShelfPapers,
  randomShelfSeed,
} from "../app/shelf/shelfLogic.js";

const fixture = [
  { title: "Alpha", languages: ["English"], publishers: ["One"], authors: ["A"], collections: ["Technology"] },
  { title: "Bravo", languages: ["English"], publishers: ["Two"], authors: ["B"], collections: ["Technology"] },
  { title: "Charlie", languages: ["Spanish"], publishers: ["One"], authors: ["C"], collections: ["Technology"] },
  { title: "Delta", languages: ["English"], publishers: ["One"], authors: ["D"], collections: ["History"] },
];

const emptyFilters = { language: "", publisher: "", author: "", collection: "" };

test("Shelf seeds each client arrangement from browser entropy", () => {
  const suppliedSeeds = [0x1020_3040, 0x5060_7080];
  const cryptoSource = {
    getRandomValues(words) {
      words[0] = suppliedSeeds.shift();
      return words;
    },
  };

  assert.equal(randomShelfSeed(cryptoSource), 0x1020_3040);
  assert.equal(randomShelfSeed(cryptoSource), 0x5060_7080);
  assert.equal(suppliedSeeds.length, 0, "a fresh entropy read is made for every arrangement");
});

test("Shelf retains a bounded random fallback and never mutates canonical records", () => {
  const sourceOrder = fixture.map(({ title }) => title);

  assert.equal(randomShelfSeed(null, () => 0.25), 0x4000_0000);
  arrangeShelfPapers(fixture, emptyFilters, 0x4000_0000);
  assert.deepEqual(fixture.map(({ title }) => title), sourceOrder);
});

test("Shelf randomizes after hydration, on BFCache restore, and on every search edit", async () => {
  const source = await readFile(new URL("../app/shelf/ShelfExplorer.tsx", import.meta.url), "utf8");
  const loadEffect = source.match(/useEffect\(\(\) => \{[\s\S]*?\n  \}, \[papers\]\);/u)?.[0] ?? "";

  assert.match(source, /const clientMount = \(\) => true;\s*const serverMount = \(\) => false;/u);
  assert.match(source, /const client = useSyncExternalStore\(subscribeToHydration, clientMount, serverMount\);/u);
  assert.match(source, /const \[filtered, setFiltered\] = useState\(\(\) => client\s*\? arrangeShelfPapers\(papers, filters, randomShelfSeed\(\), papers.map\(paper => paper.title\)\)\s*: papers\);/u,
    "hydration shares the canonical server order and a new client tree shuffles before layout");
  assert.match(source, /const initialOrder = useRef\(filtered === papers\);/u);
  assert.match(loadEffect, /initialOrder.current \? window.setTimeout\(randomize, 0\) : undefined/u,
    "only a hydrated Shelf needs a post-mount shuffle");
  assert.match(loadEffect, /randomShelfSeed\(\)/u,
    "the load-in arrangement draws a fresh seed");
  assert.match(loadEffect, /setTimeout\(randomize, 0\)/u,
    "load-in randomization begins in a post-hydration task without relying on an animation frame");
  assert.match(loadEffect, /addEventListener\("pageshow", handlePageShow\)/u);
  assert.match(loadEffect, /if \(event\.persisted\) randomize\(\);/u,
    "restoring the Shelf from BFCache produces a fresh order");
  assert.doesNotMatch(loadEffect, /requestAnimationFrame/u,
    "background-tab animation throttling cannot suppress the initial arrangement");

  const changeFilter = source.match(/const changeFilter =[\s\S]*?\n  \};/u)?.[0] ?? "";
  assert.match(changeFilter, /randomShelfSeed\(\)/u,
    "every input edit draws a fresh seed");
  assert.doesNotMatch(source, /arrangementRevision/u,
    "client arrangements no longer replay a fixed revision sequence");
});
