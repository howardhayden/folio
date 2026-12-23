import ResumeExperience from "./ResumeExperience";
import ResumeProjects from "./ResumeProjects";
import ResumeSearch from "./ResumeSearch";
import SkillStacks from "./SkillStacks";

export default function ResumeView() {
  return (
    <main className="page-view page-view--resume" data-page-view="resume" id="view-resume" tabIndex={-1}>
      <h1 className="sr-only">Resume</h1>
      <ResumeSearch>
        <ResumeExperience>
          <ResumeProjects />
        </ResumeExperience>
        <SkillStacks />
      </ResumeSearch>
    </main>
  );
}
