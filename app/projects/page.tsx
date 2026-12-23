import { SiteHeader } from "../components/SiteChrome";
import ResumeView from "../resume/ResumeView";
import { JsonLd } from "../semantic/JsonLd";
import { semanticMetadata } from "../semantic/metadata";
import { jsonLdForPage } from "../semantic/portfolio.js";

export const metadata = semanticMetadata(
  "Projects",
  "Public projects and their explicit relationships, capabilities, evidence, and limitations.",
  "/projects/",
);

export default function ProjectsPage() {
  return (
    <>
      <JsonLd value={jsonLdForPage("/projects/")} />
      <SiteHeader current="resume" />
      <ResumeView />
    </>
  );
}
