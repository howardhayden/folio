import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { timelineLocation } from "../app/resume/timelineLocation.ts";
import { sequence } from "../app/resume/experienceMap.ts";
import { thoughts } from "../app/resume/thoughts.ts";
import { proofFor, skillFromId, skillId, skills } from "../app/resume/skillEvidence.ts";
import { homeQuestions } from "../app/content/siteContent.js";
import { timeline } from "../app/data.ts";

const state = relative => timelineLocation(new URL(relative, "https://hah.dev/resume/"));

test("every line and clearing survives both Timeline views, including shared records", () => {
  for (const line of thoughts) {
    for (const stop of ["", ...sequence(line).map(record => record.id)]) {
      const query = "line=" + line.id + "&stop=" + stop;
      assert.equal(state("?" + query + "#timeline"), ["map", line.id, stop, ""].join("/"));
      assert.equal(state("?timeline=lists&" + query + "#timeline"), ["list", line.id, stop, ""].join("/"));
      assert.equal(state("?timeline=forest&" + query + "#resume"), ["map", line.id, stop, ""].join("/"));
    }
  }
  assert.equal(state("?line=judgment&stop=lattice#timeline"), "map/judgment//");
  assert.equal(state("?timeline=lists&line=verification&stop=unknown#timeline"), "list/verification//");
  assert.equal(state("?line=verification#resume"), "map///");
  assert.equal(state("?skill=invalid#timeline"), "map///");
  assert.equal(state("#project-chorus"), "list///");
  assert.equal(state("#resume-university-title"), "list///");
  assert.equal(state("?timeline=lists&line=civic#united-states-navy-officer-candidate"), "list///");
});

test("linked skills have unambiguous IDs, survive a mode switch and have static evidence targets", async () => {
  const html = await readFile(new URL("../site/resume/index.html", import.meta.url), "utf8");
  const ids = [...html.matchAll(/id="proof-([a-z0-9-]+)"/gu)].map(match => match[1]);
  const linked = [...new Set(skills)].filter(label => proofFor(label));
  assert.deepEqual(ids.sort(), linked.map(skillId).sort());
  for (const skill of linked) {
    const id = skillId(skill);
    assert.equal(skillFromId(id), skill);
    assert.equal(state("?skill=" + id + "#projects-title"), "list///" + id);
    assert.equal(state("?skill=" + id + "#proof-" + id), "list///" + id);
    assert.equal(state("?timeline=forest&skill=" + id + "#timeline"), "map///" + id);
    assert.equal(state("?timeline=lists&skill=" + id + "#timeline"), "list///" + id);
  }
});

test("the Home answer and Tartu fieldwork retain their exact scope across views", async () => {
  const answer = "I discovered during self-study of pathophysiology while taking an anatomy and physiology course that I truly enjoy the systematic nature of physiology. My directive became transparent: Type one fun.";
  assert.ok(homeQuestions.some(question => question.answer === answer));
  const tartu = timeline.find(entry => entry.id === "university-of-tartu-student-researcher");
  assert.equal(tartu.start, "2022-07");
  assert.match(tartu.details[0], /^Building Digital Governments .*on foot in Tartu, Estonia, in August 2022, five and a half months after Russia launched its full-scale invasion of Ukraine\.$/u);
  for (const [path, phrase] of [
    ["index.html", answer], ["terminal/about.txt", answer],
    ["resume/index.html", tartu.details[0]], ["resume.json", tartu.details[0]],
    ["llms-full.txt", tartu.details[0]], ["terminal/resume.mjs", tartu.details[0]],
  ]) {
    const file = await readFile(new URL("../site/" + path, import.meta.url), "utf8");
    assert.ok(file.replace(/\s+/gu, " ").includes(phrase), path);
  }
});
