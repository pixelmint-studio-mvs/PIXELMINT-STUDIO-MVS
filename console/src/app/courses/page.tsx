import { ConsoleShell } from '../../components/ConsoleShell';
import { CoursesExamsView } from '../../components/CoursesExamsView';

export default function ConsoleCoursesPage() {
  return (
    <ConsoleShell
      title="Courses, Cohorts & Exams"
      subtitle="Manage learning tracks, cohort enrollment availability, entrance question banks, and announcements."
      requiredPermission="society.courses"
    >
      <CoursesExamsView />
    </ConsoleShell>
  );
}
