import { ConsoleShell } from '../../components/ConsoleShell';
import { KeysCertificatesView } from '../../components/KeysCertificatesView';

export default function ConsoleCertificatesPage() {
  return (
    <ConsoleShell
      title="Access Keys & Certificates"
      subtitle="Verify, issue, download PDF/QR certificates, revoke credentials, and monitor masked student keys."
      requiredPermission="society.certificates"
    >
      <KeysCertificatesView />
    </ConsoleShell>
  );
}
