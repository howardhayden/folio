import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { papers, skillStacks } from "../app/data.ts";
import { projects } from "../app/resume/projects.js";
import { roles, thoughts } from "../app/resume/thoughts.ts";
import { proofFor, skillFromId, skillId } from "../app/resume/skillEvidence.ts";
import { projectTree, searchRecords } from "../app/components/resumeTerminalIndex.ts";

test("the overlapping lines cover the register and the native directory lists each project once", async () => {
  const ids = projects.map(project => project.id).sort();
  assert.deepEqual([...new Set(thoughts.flatMap(line => line.projectIds))].sort(), ids);
  assert.deepEqual(projectTree("").flatMap(line => line.entries.map(project => project.id)).sort(), ids);
  const [workbench, browser, header, home, tools] = await Promise.all([
    "components/Workbench.tsx", "resume/ProjectBrowser.tsx", "components/SiteChrome.tsx", "components/HomeView.tsx", "tools/ToolsView.tsx"
  ].map(file => readFile(new URL("../app/" + file, import.meta.url), "utf8")));
  for (const source of [workbench, browser, home]) assert.doesNotMatch(source, /<img\b|\/plates\/|loupe|Laboratory/iu);
  assert.doesNotMatch(header, /ResumeTerminal|<button|<svg/);
  assert.doesNotMatch(tools, /tool-visit|↗/);
  assert.doesNotMatch(home, /ResumeTerminal/);
  assert.match(workbench, /Hold a line of thought/);
});

test("each project answers the question on its own trail, even at a crossing", async () => {
  const { readings, sequence } = await import("../app/resume/experienceMap.ts");
  const seen = new Set();
  for (const line of thoughts) {
    const answers = readings[line.id];
    assert.deepEqual(Object.keys(answers).sort(), [...line.projectIds].sort());
    for (const id of line.projectIds) {
      const answer = answers[id].trim();
      assert.ok(answer, line.title + "/" + id);
      assert.notEqual(answer, projects.find(project => project.id === id).summary[0]);
      assert.ok(!seen.has(answer), "Repeated reading for " + line.title + "/" + id);
      seen.add(answer);
    }
  }
  const evidence = sequence(thoughts.find(line => line.id === "verification"));
  assert.deepEqual([...new Set(evidence.map(item => item.date.slice(0,4)))], ["2021", "2022", "2024", "2025", "2026"]);
  assert.match(readings.verification.lattice, /^A friendlier reminder can still be wrong\. .*Friday/);
});

test("skill filters round trip and refer only to recorded work and the original resources", () => {
  const labels = skillStacks.flatMap(stack => [...stack.items, ...stack.sections.flatMap(group => group.items)]);
  for (const label of labels) {
    const records = proofFor(label);
    if (!records) continue;
    assert.equal(skillFromId(skillId(label)), label);
    assert.ok(records.length);
    assert.equal(records.length, new Set(records.map(({project}) => project.id)).size);
    for (const {project, artifact} of records) {
      assert.ok(projects.includes(project));
      if (artifact) assert.ok(project.resources.some(resource => resource.cardLabel === artifact));
    }
  }
  assert.ok(proofFor("Threat Modeling").some(hit => hit.artifact === "Security Model"));
  assert.ok(proofFor("State Modeling").some(hit => hit.artifact === "Systems Atlas"));
  assert.ok(proofFor("Multi-Agent Systems").some(hit => hit.artifact === "CSD Matrix"));
});

test("literal terminal search includes education, work and the numbered Shelf", () => {
  assert.ok(searchRecords("estonia").some(row => row.title.includes("University of Tartu")));
  assert.ok(searchRecords("computer science", "education").length);
  assert.ok(projectTree("systems").some(line => line.entries.some(project => project.id === "fog-of-sea")));
  assert.equal(projectTree("unlisted").length, 0);
  for (const [offset, item] of papers.entries()) {
    const hit = searchRecords(item.title, "shelf").find(row => row.title === item.title);
    assert.equal(hit?.href, "/shelf/#shelf-" + (offset + 1));
  }
});

test("each visible crossing has a shared record, and every question can be followed through time", async () => {
  const { timeline } = await import("../app/data.ts");
  const { contains, crossings, readings, sequence } = await import("../app/resume/experienceMap.ts");
  const graph = new Map();
  assert.deepEqual([...new Set(thoughts.flatMap(item => item.experienceIds))].sort(), [...timeline.map(item => item.id), "miami-university-degree"].sort());
  for (const line of thoughts) {
    const path = sequence(line);
    const groups = crossings(line);
    assert.ok(groups.length <= 5);
    assert.deepEqual(path.map(node => node.date), path.map(node => node.date).sort());
    // A clearing appears once on a trail, with one crossing per other
    // question it answers. USN OCS now belongs to three questions.
    assert.equal(new Set(path.map(node => node.id)).size, path.length);
    for (const { id } of path) {
      const expected = thoughts.filter(other => other !== line && contains(other, id));
      const links = groups.flatMap(group => group.items.filter(item => item.id === id).map(() => group.line));
      assert.deepEqual(links, expected.length ? expected : [null], line.title + "/" + id);
    }
    graph.set(line, new Set());
    for (const group of groups) {
      if (group.line) graph.get(line).add(group.line);
      for (const item of group.items) {
        assert.ok(item.label && item.date && contains(line, item.id));
        if (group.line) assert.ok(contains(group.line, item.id));
        else assert.equal(thoughts.filter(other => contains(other,item.id)).length, 1);
        if (line.projectIds.includes(item.id)) assert.ok(readings[line.id][item.id]);
      }
    }
  }
  const shared = id => thoughts.filter(line => contains(line, id)).map(line => line.title);
  assert.deepEqual(shared(roles.navy), ["Evidence", "Judgment", "Practice"]);
  assert.deepEqual(shared(roles.custody), ["Judgment", "Practice"]);
  const visited = new Set([thoughts[0]]);
  for (const line of visited) for (const next of graph.get(line)) visited.add(next);
  assert.equal(visited.size, thoughts.length);
});
