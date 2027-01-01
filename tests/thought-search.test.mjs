import assert from "node:assert/strict";
import { test } from "node:test";
import { skillStacks } from "../app/data.ts";
import { searchOntology } from "../app/search/ontologySearch.ts";
import { projects } from "../app/resume/projects.js";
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

test("each line preserves its exact projects and roles across natural phrasing", () => {
  for (const line of thoughts) {
    for (const [scope, expected] of [
      ["projects", line.projectIds.map(id => "resume-project-" + id)],
      ["roles", line.experienceIds.filter(id => id !== roles.degree).map(id => "resume-timeline-" + id)],
    ]) {
      for (const verb of ["demonstrate", "involve", "involves", "involving", "show", "use", "cover", "relate to"]) {
        const query = "Which " + scope + " " + verb + " " + line.title + "?";
        const result = searchResume(query);
        assert.equal(result.line?.id, line.id, query);
        assert.deepEqual(ids(result.hits), expected, query);
      }
    }
  }
  const rolesOnly = ids(searchResume("Which roles demonstrate practice?").hits);
  for (const query of ["Roles involving practice", "What roles covered practice?", "Which role relates to practice?"]) {
    assert.deepEqual(ids(searchResume(query).hits), rolesOnly, query);
  }
});

test("two names keep both records and identify a line only if it is unique", () => {
  for (const [query, pair, line] of [
    ["What connects CHORUS and Lattice?", ["CHORUS", "Lattice"], "verification"],
    ["CHORUS and FOG OF SEA", ["CHORUS", "FOG OF SEA"], "judgment"],
    ["From OhioLINK to Tartu", ["OhioLINK Luminary", "Student Researcher, Student"], undefined],
    ["What do IN KEEPING and Lattice have in common?", ["IN KEEPING", "Lattice"], "verification"],
    ["OCS and Corrections", ["Officer Candidate", "Corrections Officer"], undefined],
    ["Corrections and USN OCS", ["Corrections Officer", "Officer Candidate"], undefined],
    ["How does OCS relate to Corrections?", ["Officer Candidate", "Corrections Officer"], undefined],
    ["Navy OCS & CO", ["Officer Candidate", "Corrections Officer"], undefined],
    ["What connects Officer Candidate School and OhioLINK?", ["Officer Candidate", "OhioLINK Luminary"], "verification"],
    ["What connects Information Studies and Digital Citizenship and OhioLINK?", ["Information Studies and Digital Citizenship", "OhioLINK Luminary"], "civic"],
  ]) {
    const result = searchResume(query);
    assert.deepEqual(result.hits.map(hit => hit.record.title), pair, query);
    assert.equal(result.line?.id, line, query);
  }
});

test("ambiguous names, absent intersections and incompatible scopes do not elect a line", () => {
  for (const query of [
    "What connects Substitute Teacher and OCS?",
    "Where do CPO and OhioLINK overlap?",
    "What connects OCS and unknown?",
    "Which roles connect CHORUS and Lattice?",
    "Which projects involve OCS and Corrections?",
    "OCS and access",
  ]) {
    const result = searchResume(query);
    assert.equal(result.line, undefined, query);
    assert.deepEqual(result.hits, [], query);
  }
  const constrained = searchResume("OCS and judgment");
  assert.deepEqual(ids(constrained.hits), ["resume-timeline-" + roles.navy]);
  assert.equal(constrained.line?.id, "judgment");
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
    ["Which projects relate to evidence and continuity?", [custody]],
    ["Roles involving evidence and practice", [navy]],
    ["Which roles cover both evidence and judgment?", [navy]],
    ["Which roles connect evidence and continuity?", [library]],
    ["evidence and practice", [navy]],
    ["Which roles connect judgment and practice?", [navy, "resume-timeline-" + roles.custody]],
  ]) {
    const result = searchResume(query);
    assert.deepEqual(ids(result.hits), shared, query);
    assert.equal(result.line, undefined, query);
  }
});

test("fieldwork, its timing and travel mode lead to the Tartu role", () => {
  for (const query of [
    "Building Digital Governments", "Which roles involve research in Tartu?",
    "Where was the Building Digital Governments research conducted?",
    "On foot in Tartu", "on-foot research", "Where did you do fieldwork on foot?",
    "Estonia August 2022", "Russia’s full-scale invasion of Ukraine",
  ]) {
    assert.deepEqual(ids(searchResume(query).hits), ["resume-timeline-" + roles.research], query);
  }
  assert.deepEqual(ids(searchResume("King’s College London").hits), ["resume-timeline-" + roles.strategy]);
  assert.deepEqual(ids(searchResume("Which projects involve fieldwork in Estonia?").hits), []);
});

test("specific artifacts and named skills lead to their existing project documentation", () => {
  for (const [query, project, label] of [
    ["Where can I see the service blueprint?", "lattice", "Service Blueprint"],
    ["Show me CHORUS’s CSD matrix", "chorus", "CSD Matrix"],
    ["CHORUS player guide", "chorus", "Player Guide"],
    ["CHORUS license", "chorus", "License"],
    ["Systems Atlas", "fog-of-sea", "Systems Atlas"],
    ["Show me the architecture for Fog of Sea", "fog-of-sea", "Systems Atlas"],
    ["Where is the proposal summary?", "lms-reimplementation-proposal", "Proposal summary"],
  ]) {
    const { hits } = searchResume(query);
    assert.deepEqual(ids(hits), ["resume-project-" + project], query);
    assert.equal(hits[0].highlightLabel, label);
  }
  const threatExamples = searchResume("Which projects demonstrate threat modelling?").hits;
  assert.deepEqual(threatExamples.map(hit => [hit.record.id, hit.highlightLabel]), [
    ["resume-project-lattice", "Security Model"],
    ["resume-project-in-keeping", "Sharing safeguards"],
  ]);
  const { hits } = searchResume("Show me examples of state modeling");
  assert.ok(ids(hits).includes("resume-skill-systems-architecture"));
  assert.equal(hits.find(hit => hit.record.id === "resume-project-fog-of-sea")?.highlightLabel, "Systems Atlas");
  assert.equal(new Set(ids(hits)).size, hits.length);
  assert.deepEqual(ids(searchResume("Which roles involve contract analysis?").hits), ["resume-timeline-" + roles.luminary]);
});

test("a skill’s short form reaches the same document as its full name", () => {
  for (const [query, label] of [
    ["recovery runbooks", "Recovery decision tree"],
    ["Which projects involve recovery testing?", "Storage fault injection"],
    ["metadata crosswalk", "ArchivesSpace crosswalk"],
    ["Show me interoperability", "ArchivesSpace crosswalk"],
    ["SBOM", "Release checks"],
    ["CI/CD", "Release Qualification"],
    ["CSP", "Security Model"],
  ]) assert.equal(searchResume(query).hits[0]?.highlightLabel, label, query);
  assert.equal(searchResume("recovery").line?.id, "continuity");
  assert.deepEqual(ids(searchResume("State Modeling").hits), ids(searchResume("Show me State Modeling").hits));
});

test("specialist documents are discoverable by label and by owner plus label", () => {
  const documents = projects.find(project => project.id === "in-keeping").resources;
  assert.ok(documents.some(resource => resource.kind === "skill-evidence"));
  for (const { cardLabel } of documents) {
    for (const query of [cardLabel, "Show me IN KEEPING’s " + cardLabel]) {
      const { hits } = searchResume(query);
      assert.deepEqual(ids(hits), ["resume-project-in-keeping"], query);
      assert.equal(hits[0].highlightLabel, cardLabel, query);
    }
  }
});

test("literal project and skill names survive conversational framing", () => {
  for (const project of projects) {
    assert.deepEqual(ids(searchResume("Show me " + project.name).hits), ["resume-project-" + project.id], project.name);
  }
  for (const stack of skillStacks) {
    for (const skill of [...stack.items, ...stack.sections.flatMap(section => section.items)]) {
      assert.ok(ids(searchResume("Show me " + skill).hits).includes("resume-skill-" + stack.id), skill);
    }
  }
  const direct = ids(searchResume("IN KEEPING").hits);
  assert.equal(direct[0], "resume-project-in-keeping");
  assert.deepEqual(new Set(direct), new Set(ids(searchOntology(resumeSearchIndex, "IN KEEPING"))));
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
