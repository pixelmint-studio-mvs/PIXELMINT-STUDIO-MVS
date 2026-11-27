import { ConsoleShell } from '../../components/ConsoleShell';
import { InquiriesTalentView } from '../../components/InquiriesTalentView';

export default function ConsoleInquiriesPage() {
  return (
    <ConsoleShell
      title="Inquiries & Talent Intake"
      subtitle="Review contact planner submissions and track sealed studio talent applications."
      requiredPermission="cms.write"
    >
      <InquiriesTalentView />
    </ConsoleShell>
  );
}
