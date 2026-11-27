import { ConsoleShell } from '../../components/ConsoleShell';
import { SocietyStudentsView } from '../../components/SocietyStudentsView';

export default function ConsoleSocietyPage() {
  return (
    <ConsoleShell
      title="Society & Student Records"
      subtitle="Full enrollment timeline, document verification, exam overrides, access keys, coursework & certificates."
      requiredPermission="society.review"
    >
      <SocietyStudentsView />
    </ConsoleShell>
  );
}
