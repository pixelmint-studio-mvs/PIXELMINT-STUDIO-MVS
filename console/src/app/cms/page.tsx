import { ConsoleShell } from '../../components/ConsoleShell';
import { WebsiteCmsView } from '../../components/WebsiteCmsView';

export default function ConsoleCmsPage() {
  return (
    <ConsoleShell
      title="Website CMS"
      subtitle="Operate site settings, FAQs, portfolio items, and owner-verified testimonials & statistics."
      requiredPermission="cms.write"
    >
      <WebsiteCmsView />
    </ConsoleShell>
  );
}
