import { ConsoleShell } from '../components/ConsoleShell';
import { DashboardView } from '../components/DashboardView';

export default function ConsoleHomePage() {
  return (
    <ConsoleShell
      title="Operations Overview"
      subtitle="Live Cloudflare D1 metrics, integration health, and recent administrative activity."
    >
      <DashboardView />
    </ConsoleShell>
  );
}
