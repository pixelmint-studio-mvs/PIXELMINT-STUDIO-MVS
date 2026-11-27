'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ShieldPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AdminAccountRow, AuditLogRow, RoleCode } from '../lib/types';
import { useConsoleSession } from './ConsoleSessionProvider';

const ALL_ROLES: readonly RoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'SOCIETY_REVIEWER',
  'COURSE_MANAGER',
  'ARENA_MODERATOR',
  'CONTENT_EDITOR',
];

export function AdminsAuditView() {
  const { getToken, hasPermission } = useConsoleSession();
  const [admins, setAdmins] = useState<AdminAccountRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoles, setInviteRoles] = useState<RoleCode[]>(['SOCIETY_REVIEWER']);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const canManageAdmins = hasPermission('admin.manage');

  async function loadAll() {
    try {
      const [logsRes, adminsRes] = await Promise.all([
        apiRequest<{ logs: AuditLogRow[] }>('/console/audit-logs', getToken),
        canManageAdmins
          ? apiRequest<{ admins: AdminAccountRow[] }>('/console/admins', getToken)
          : Promise.resolve({ admins: [] }),
      ]);
      setErr(null);
      setLogs(logsRes.logs);
      setAdmins(adminsRes.admins);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load admin/audit records.');
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<{ logs: AuditLogRow[] }>('/console/audit-logs', getToken),
      canManageAdmins
        ? apiRequest<{ admins: AdminAccountRow[] }>('/console/admins', getToken)
        : Promise.resolve({ admins: [] }),
    ])
      .then(([logsRes, adminsRes]) => {
        if (!active) return;
        setErr(null);
        setLogs(logsRes.logs);
        setAdmins(adminsRes.admins);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load admin/audit records.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManageAdmins]);

  function toggleInviteRole(role: RoleCode) {
    setInviteRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await apiRequest('/console/admins/invite', getToken, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, fullName: inviteName, roles: inviteRoles }),
      });
      setInviteEmail('');
      setInviteName('');
      setMsg('Admin invited/assigned roles cleanly.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Admin invite failed.');
    }
  }

  async function handleAdminStatus(userId: string, status: string) {
    setErr(null);
    try {
      await apiRequest(`/console/admins/${encodeURIComponent(userId)}`, getToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMsg(`Admin status updated to ${status}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Status update failed.');
    }
  }

  const filteredLogs = logs.filter((l) =>
    actionFilter.trim() ? l.action.toLowerCase().includes(actionFilter.trim().toLowerCase()) : true
  );

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {(msg || err) && (
        <div
          className="pm-card"
          style={{
            borderColor: err ? '#fca5a5' : '#9be0bd',
            background: err ? '#fef2f2' : '#ecfdf5',
            color: err ? '#991b1b' : '#115e38',
            padding: '12px 16px',
          }}
        >
          {err ?? msg}
        </div>
      )}

      {canManageAdmins && (
        <section className="pm-card" style={{ display: 'grid', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Studio Administrators ({admins.length})</h2>
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Admin</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th>Last Login</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.user_id}>
                    <td>
                      <strong>{a.full_name ?? a.email}</strong>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{a.email}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {a.roles.map((r) => (
                          <span key={r} className="pm-badge">{r}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <select
                        className="pm-select"
                        style={{ width: 'auto' }}
                        value={a.status}
                        onChange={(e) => void handleAdminStatus(a.user_id, e.target.value)}
                      >
                        <option value="active">active</option>
                        <option value="suspended">suspended</option>
                        <option value="revoked">revoked</option>
                      </select>
                    </td>
                    <td className="pm-mono" style={{ fontSize: 12 }}>
                      {a.last_login_at ? a.last_login_at.slice(0, 19).replace('T', ' ') : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={(e) => void handleInvite(e)} style={{ display: 'grid', gap: 10, padding: 14, background: 'var(--stock)', borderRadius: 12 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <ShieldPlus size={16} />
              Invite / Assign Studio Admin
            </strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <input className="pm-input" type="email" required placeholder="Verified Firebase email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
              <input className="pm-input" required placeholder="Full name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12.5 }}>
              {ALL_ROLES.map((role) => (
                <label key={role} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={inviteRoles.includes(role)}
                    onChange={() => toggleInviteRole(role)}
                  />
                  <span className="pm-mono">{role}</span>
                </label>
              ))}
            </div>
            <button type="submit" className="pm-btn" style={{ justifySelf: 'start' }}>
              Grant Role Access
            </button>
          </form>
        </section>
      )}

      <section className="pm-card" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Immutable Security Audit Log ({filteredLogs.length})</h2>
          <input
            className="pm-input"
            style={{ maxWidth: 260 }}
            placeholder="Filter by action (e.g. cert., key.)"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
        </div>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Action</th>
                <th>Actor Role</th>
                <th>Target</th>
                <th>Metadata</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((row) => (
                <tr key={row.id}>
                  <td className="pm-mono" style={{ fontSize: 12 }}>
                    {row.created_at.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td><code className="pm-mono">{row.action}</code></td>
                  <td>{row.actor_role ?? 'system'}</td>
                  <td className="pm-mono" style={{ fontSize: 12 }}>{row.target_type}:{row.target_id}</td>
                  <td className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                    {row.metadata_json ?? '{}'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
