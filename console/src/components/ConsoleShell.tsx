'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Award,
  BookOpen,
  FileEdit,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Permission } from '../lib/types';
import { ConsoleLoginGate } from './ConsoleLoginGate';
import { useConsoleSession } from './ConsoleSessionProvider';

interface NavItem {
  href: string;
  label: string;
  permission?: Permission;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/society/', label: 'Society & Students', permission: 'society.review', icon: GraduationCap },
  { href: '/certificates/', label: 'Keys & Certificates', permission: 'society.certificates', icon: Award },
  { href: '/courses/', label: 'Courses & Exams', permission: 'society.courses', icon: BookOpen },
  { href: '/arena/', label: 'PixelMint Creative Arena', permission: 'arena.moderate', icon: Sparkles },
  { href: '/cms/', label: 'Website CMS', permission: 'cms.write', icon: FileEdit },
  { href: '/inquiries/', label: 'Inquiries & Talent', permission: 'cms.write', icon: Inbox },
  { href: '/admins/', label: 'Admins & Audit Log', permission: 'audit.read', icon: ShieldCheck },
];

export function ConsoleShell({
  title,
  subtitle,
  requiredPermission,
  children,
}: {
  title: string;
  subtitle?: string;
  requiredPermission?: Permission;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { session, loading, hasPermission, signOut } = useConsoleSession();

  if (loading) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--stock)' }}>
        <div className="pm-card" style={{ padding: '24px 30px' }}>
          <strong>PIXELMINT CONSOLE</strong> — verifying admin session...
        </div>
      </main>
    );
  }

  if (!session) {
    return <ConsoleLoginGate />;
  }

  const permittedNav = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  return (
    <div className="pm-shell">
      <aside className="pm-rail">
        <div>
          <div className="pm-mono" style={{ fontSize: 11, color: 'var(--lime)', letterSpacing: '0.08em' }}>
            PIXELMINT STUDIO MVS
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>PIXELMINT CONSOLE</div>
        </div>

        <nav style={{ display: 'grid', gap: 4 }}>
          {permittedNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href.replace(/\/$/, ''));
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 12px',
                  borderRadius: 10,
                  textDecoration: 'none',
                  fontSize: 13.5,
                  fontWeight: active ? 600 : 400,
                  background: active ? 'var(--lime)' : 'transparent',
                  color: active ? 'var(--press-ink)' : 'var(--paper)',
                }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: 16,
            borderTop: '1px solid var(--line-dark)',
            display: 'grid',
            gap: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{session.user.fullName}</div>
            <div style={{ fontSize: 12, color: '#b8c3bc', wordBreak: 'break-all' }}>
              {session.user.email}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {session.roles.map((r) => (
                <span
                  key={r}
                  className="pm-mono"
                  style={{
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'rgba(198, 244, 50, 0.16)',
                    color: 'var(--lime)',
                  }}
                >
                  {r}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="pm-btn"
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'var(--line-dark)',
              color: 'var(--paper)',
              justifyContent: 'flex-start',
            }}
            onClick={() => void signOut()}
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="pm-main">
        <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 26, letterSpacing: '-0.02em' }}>{title}</h1>
            {subtitle && (
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>{subtitle}</p>
            )}
          </div>
          <a
            href={process.env.NEXT_PUBLIC_PUBLIC_SITE_URL || 'https://pixelmintstudiomvs.com'}
            target="_blank"
            rel="noreferrer"
            className="pm-btn pm-btn-ghost"
            style={{ textDecoration: 'none' }}
          >
            Open Public Site
          </a>
        </header>

        {requiredPermission && !hasPermission(requiredPermission) ? (
          <section className="pm-card" style={{ borderColor: '#fca5a5', background: '#fef2f2' }}>
            <h2 style={{ marginTop: 0, fontSize: 17, color: '#991b1b' }}>Permission Required</h2>
            <p style={{ marginBottom: 0, fontSize: 14 }}>
              Your assigned roles do not include <code className="pm-mono">{requiredPermission}</code>.
            </p>
          </section>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
