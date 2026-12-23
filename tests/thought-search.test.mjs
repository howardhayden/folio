import assert from "node:assert/strict";
import { test } from "node:test";
import { searchOntology } from "../app/search/ontologySearch.ts";
import { resumeSearchIndex } from "../app/resume/resumeSearchOntology.ts";
import { searchResume } from "../app/resume/thoughtSearch.ts";
import { roles, thoughts } from "../app/resume/thoughts.ts";

const ids = hits => hits.map(hit => hit.record.id);

test("line names, questions and aliases resolve to the curated line without duplicating records", () => {
  for (const line of thoughts) {
    const expected = [
      ...line.projectIds.map(id => "resume-project-" + id),
      ...line.experienceIds.map(id => id === "miami-university-degree" ? "resume-education-miami-university" : "resume-timeline-" + id),
    ];
    for (const query of [line.title, line.question, ...line.terms.map(term => "Show me " + term)]) {
      const result = searchResume(query);
      assert.equal(result.line?.id, line.id, query);
      assert.deepEqual(ids(result.hits), expected, query);
      assert.equal(new Set(ids(result.hits)).size, result.hits.length, query);
    }
  }
});

test("natural questions distinguish purpose, projects and roles", () => {
  for (const [question, id] of [
    ["How do I know if a source is credible?", "verification"],
    ["How do you make decisions under pressure?", "judgment"],
    ["How do you keep systems running?", "continuity"],
    ["How do you make public services accessible?", "civic"],
    ["How do people learn through practice?", "attention"],
    ["Where did you use hands-on learning?", "attention"],
    ["How do you hand off work?", "continuity"],
    ["Recovering from failure", "continuity"],
    ["Maintaining records", "continuity"],
    ["Systems under pressure", "judgment"],
    ["How do you prevent meaning from changing?", "verification"],
  ]) assert.equal(searchResume(question).line?.id, id, question);
  const roles = searchResume("Which roles deal with uncertainty?");
  assert.ok(roles.hits.length && ids(roles.hits).every(id => id.startsWith("resume-timeline-")));
  const projects = searchResume("Which projects demonstrate fact-checking?");
  assert.ok(projects.hits.length && ids(projects.hits).every(id => id.startsWith("resume-project-")));
});

test("two names keep both records and identify a line only if it is unique", () => {
  for (const [query, pair, line] of [
    ["What connects CHORUS and Lattice?", ["CHORUS", "Lattice"], "verification"],
    ["CHORUS and FOG OF SEA", ["CHORUS", "FOG OF SEA"], "judgment"],
    ["From OhioLINK to Tartu", ["OhioLINK Luminary", "Student Researcher, Student"], undefined],
    ["What do IN KEEPING and Lattice have in common?", ["IN KEEPING", "Lattice"], "verification"],
  ]) {
    const result = searchResume(query);
    assert.deepEqual(result.hits.map(hit => hit.record.title), pair, query);
    assert.equal(result.line?.id, line, query);
  }
});

test("two concepts return only shared records, with no guessed primary line", () => {
  const navy = "resume-timeline-" + roles.navy;
  const custody = "resume-project-in-keeping";
  const library = "resume-timeline-germantown-public-library-intern";
  for (const [query, shared] of [
    ["trust under pressure", ["resume-project-chorus", navy]],
    ["evidence and continuity", [custody, library]],
    ["Where do continuity and evidence overlap?", [custody, library]],
    ["Which projects connect evidence and continuity?", [custody]],
    ["Which roles connect evidence and continuity?", [library]],
    ["evidence and practice", [navy]],
    ["Which roles connect judgment and practice?", [navy, "resume-timeline-" + roles.custody]],
  ]) {
    const result = searchResume(query);
    assert.deepEqual(ids(result.hits), shared, query);
    assert.equal(result.line, undefined, query);
  }
});

test("specific artifacts and named skills lead to their existing project documentation", () => {
  for (const [query, project, label] of [
    ["Where can I see the service blueprint?", "lattice", "Service Blueprint"],
    ["Show me CHORUS’s CSD matrix", "chorus", "CSD Matrix"],
    ["Systems Atlas", "fog-of-sea", "Systems Atlas"],
    ["Which projects demonstrate threat modelling?", "lattice", "Security Model"],
    ["Show me the architecture for Fog of Sea", "fog-of-sea", "Systems Atlas"],
  ]) {
    const { hits } = searchResume(query);
    assert.deepEqual(ids(hits), ["resume-project-" + project], query);
    assert.equal(hits[0].highlightLabel, label);
  }
  const { hits } = searchResume("Show me examples of state modeling");
  assert.ok(ids(hits).includes("resume-skill-systems-architecture"));
  assert.equal(hits.find(hit => hit.record.id === "resume-project-fog-of-sea")?.highlightLabel, "Systems Atlas");
  assert.equal(new Set(ids(hits)).size, hits.length);
});

test("specific lookups preserve ontology scope and ambiguous or constrained queries never fan out", () => {
  for (const query of ["Estonia", "NCO", "CPO", "risk modeling", "strategy", "public service", "2022"]) {
    assert.deepEqual(ids(searchResume(query).hits), ids(searchOntology(resumeSearchIndex, query)), query);
  }
  assert.deepEqual(ids(searchResume("Where did you study in Estonia?").hits), ["resume-timeline-university-of-tartu-student-researcher"]);
  for (const query of ["trust under pressure", "not verification", "risk 2021", "the", "unknown handoff aircraft"]) {
    assert.equal(searchResume(query).line, undefined, query);
  }
  assert.throws(() => searchResume("x".repeat(161)), RangeError);
});
