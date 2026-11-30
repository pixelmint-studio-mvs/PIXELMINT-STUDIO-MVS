import { ConsoleShell } from '../../components/ConsoleShell';
import { ArenaView } from '../../components/ArenaView';

export default function ConsoleArenaPage() {
  return (
    <ConsoleShell
      title="PixelMint Creative Arena"
      subtitle="Manage human-created briefs, score entries with the 100-point rubric, respond to appeals, and curate public exhibition."
      requiredPermission="arena.moderate"
    >
      <ArenaView />
    </ConsoleShell>
  );
}
