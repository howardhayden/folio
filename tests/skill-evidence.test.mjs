import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { searchResume } from "../app/resume/thoughtSearch.ts";
import { SITE_ORIGIN } from "../app/content/siteContent.js";
import { projectLicenses, projects } from "../app/resume/projects.js";
import { proofFor, proofURL, roleProofFor, skills } from "../app/resume/skillEvidence.ts";

const labels = [...new Set(skills)];
const all = labels.flatMap(label => proofFor(label) ?? []);

test("the named operating, recovery and crosswalk skills point to distinct supporting sections", () => {
  const locations = new Set();
  for (const [skill, section] of [
    ["Failure-Mode and Recovery Testing", "TESTING.md#storage-fault-injection"],
    ["Standard Operating Procedures and Recovery Runbooks", "OPERATIONS.md#recovery-decision-tree"],
    ["Incident Response and Continuity Planning", "OPERATIONS.md#incident-response"],
    ["Metadata Crosswalks and Interoperability", "INTEROPERABILITY.md#archivesspace-archival-object-csv-crosswalk"],
    ["IndexedDB", "ARCHITECTURE.md#save-and-recovery-sequence"],
    ["Data-Flow Diagrams", "ARCHITECTURE.md#import-sequence"],
    ["Entity-Relationship Modeling", "DATA_MODEL.md#workspace"],
  ]) {
    const example = proofFor(skill)?.find(item => item.project.id === "in-keeping");
    assert.ok(example?.note && example.artifact, skill);
    const href = proofURL(example);
    assert.ok(href.endsWith("/docs/" + section), skill);
    assert.ok(!locations.has(href), skill);
    locations.add(href);
  }

  const project = projects.find(item => item.id === "in-keeping");
  for (const resource of project.resources) {
    if (resource.kind === "skill-evidence") {
      assert.ok(all.some(item => item.project === project && proofURL(item) === resource.url), resource.label);
    }
  }
  assert.ok(project.evidence.includes("https://inkeep.ing/?view=reports"));
  assert.ok(project.resources.find(resource => resource.cardLabel === "Technical Report").url.endsWith("#technical-report"));
  assert.ok(project.resources.find(resource => resource.cardLabel === "Public Notice").url.endsWith("#public-notice"));
});

test("every skill has a documented example or remains unlinked, including role-only claims", () => {
  for (const proof of all) {
    const url = new URL(proofURL(proof));
    assert.equal(url.protocol, "https:");
    assert.notEqual(url.hostname, "www.linkedin.com", proof.project.name);
    if (url.hostname === "github.com") assert.match(url.pathname, /^\/howardhayden\/[\w-]+\/blob\/[a-f0-9]{40}\//u);
    if (!proof.note) assert.equal(url.hash, "#technologies");
  }
  assert.equal(proofFor("Contract Analysis"), undefined);
  assert.ok(roleProofFor("Contract Analysis").details.includes("Contract Analysis and CLM"));
  const [proposal] = proofFor("Proposal Development");
  assert.match(proposal.note, /approval.*MUDEC.*internal/u);
  assert.equal(proofURL(proposal), SITE_ORIGIN + "/projects/lms-reimplementation-proposal/#summary");
  for (const skill of ["Git", "Python", "Business Process Modeling (BPMN) and Flowcharts"]) {
    assert.ok(proofFor(skill).some(example => example.note && proofURL(example).endsWith("/#summary")));
  }
});

test("all first-party proof destinations and their anchors are present in the published files", async () => {
  const destinations = new Set(all.map(proofURL));
  for (const href of destinations) {
    const url = new URL(href);
    if (url.origin !== SITE_ORIGIN) continue;
    const path = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
    const contents = await readFile(new URL("../site" + path, import.meta.url), "utf8");
    if (url.hash) assert.ok(contents.includes(`id="${url.hash.slice(1)}"`), href);
  }
});

test("direct skill searches retain specific proof and distinguish technology-only matches", () => {
  for (const label of labels) {
    const { hits } = searchResume("Show me " + label);
    for (const example of proofFor(label) ?? []) {
      const hit = hits.find(item => item.record.id === "resume-project-" + example.project.id);
      assert.equal(hit?.proof, example, label + " · " + example.project.name);
      assert.equal(hit.highlightLabel, example.artifact);
    }
  }
});

test("IN KEEPING pairs the published documentation and license with actionable skill examples", () => {
  const project = projects.find(item => item.id === "in-keeping");
  const visible = project.resources.filter(item => item.kind === "documentation");
  const license = projectLicenses.get(project.id).url;
  assert.equal(visible.find(item => item.cardLabel === "Software license").url, license);
  const release = license.slice(0, -"LICENSE".length);
  assert.match(release, /^https:\/\/github\.com\/howardhayden\/inkeeping\/blob\/[a-f0-9]{40}\/$/u);
  for (const item of project.resources) assert.ok(item.url.startsWith(release), item.label);
  assert.ok(visible.some(item => item.url.endsWith("/docs/STAFF_GUIDE.md")));
  assert.ok(visible.some(item => item.url.endsWith("/docs/ROOMS.md#working-on-different-devices")));
  for (const [label, path] of [
    ["Data Synchronization and Conflict Resolution", "TEAM.md#when-copies-differ"],
    ["Web Workers", "LARGE-BATCHES.md#local-operation"],
    ["Web Crypto API", "ROOMS.md#boundaries"],
    ["WebSockets", "ROOMS.md#hosted-relay-limits"],
    ["Cloudflare Durable Objects", "DEPLOYMENT.md#rooms-release"],
    ["Playwright", "TESTING.md#cross-browser-rooms"],
    ["VoiceOver", "ACCESSIBILITY.md#room-and-workbench-retest"],
  ]) {
    const example = proofFor(label).find(item => item.project === project);
    assert.ok(example?.note, label);
    assert.equal(proofURL(example), release + "docs/" + path);
  }
  assert.doesNotMatch(JSON.stringify(all.filter(item => item.project === project).map(item => item.note)), /(?:twenty|20) revisions/iu);
});
