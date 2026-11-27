import { ConsoleShell } from '../../components/ConsoleShell';
import { ArenaView } from '../../components/ArenaView';

export default function ConsoleArenaPage() {
  return (
    <ConsoleShell
      title="AI Creative Arena"
      subtitle="Manage challenges, review artwork entries securely, approve public gallery exhibition, and publish results."
      requiredPermission="arena.moderate"
    >
      <ArenaView />
    </ConsoleShell>
  );
}
