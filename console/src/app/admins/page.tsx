import { ConsoleShell } from '../../components/ConsoleShell';
import { AdminsAuditView } from '../../components/AdminsAuditView';

export default function ConsoleAdminsPage() {
  return (
    <ConsoleShell
      title="Admins & Audit Trail"
      subtitle="Manage least-privilege studio admin roles and inspect immutable sanitized audit events."
      requiredPermission="audit.read"
    >
      <AdminsAuditView />
    </ConsoleShell>
  );
}
