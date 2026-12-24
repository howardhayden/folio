import { projectBySlug } from "./projects.js";

/** All play links use the same public destination as the project record. */
export default function ProjectPlay({ slug }: { slug: string }) {
  const project = projectBySlug(slug);
  if (project?.type !== "VideoGame") return null;
  return (
    <a className="project-play" href={project.url}>
      <span aria-hidden="true" />{`Play ${project.name}`}
    </a>
  );
}
