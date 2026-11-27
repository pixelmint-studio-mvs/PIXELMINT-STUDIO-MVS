'use client';

import { useState, type FormEvent } from 'react';
import { Lock, LogIn, ShieldAlert, KeyRound } from 'lucide-react';
import { loginWithEmail, loginWithGoogle } from '../lib/firebase';
import { useConsoleSession } from './ConsoleSessionProvider';

export function ConsoleLoginGate() {
  const {
    firebaseReady,
    firebaseUser,
    loading,
    error,
    canBootstrapHint,
    bootstrapOwner,
    refreshSession,
    signOut,
  } = useConsoleSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleEmailSignIn(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    try {
      await loginWithEmail(email, password);
      await refreshSession();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setAuthError(null);
    setBusy(true);
    try {
      await loginWithGoogle();
      await refreshSession();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: 'var(--press-ink)',
        color: 'var(--paper)',
      }}
    >
      <section
        className="pm-card"
        style={{
          width: 'min(460px, 100%)',
          padding: '28px',
          background: 'var(--paper)',
          color: 'var(--ink)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: 'var(--press-ink)',
              color: 'var(--lime)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Lock size={19} />
          </div>
          <div>
            <div className="pm-mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--muted)' }}>
              PRIVATE ADMINISTRATION WORKSPACE
            </div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
              PIXELMINT CONSOLE
            </h1>
          </div>
        </div>

        {!firebaseReady && (
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: '#fef3c7',
              color: '#92400e',
              marginBottom: 16,
              fontSize: 13.5,
            }}
          >
            <strong>Firebase Web SDK not configured yet.</strong> Set{' '}
            <code className="pm-mono">NEXT_PUBLIC_FIREBASE_API_KEY</code>,{' '}
            <code className="pm-mono">NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>, and{' '}
            <code className="pm-mono">NEXT_PUBLIC_FIREBASE_PROJECT_ID</code> on this Vercel project.
          </div>
        )}

        {firebaseUser ? (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--stock)', fontSize: 13.5 }}>
              Signed in as <strong>{firebaseUser.email}</strong>
            </div>

            {error && (
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  padding: 12,
                  borderRadius: 10,
                  background: '#fee2e2',
                  color: '#991b1b',
                  fontSize: 13.5,
                }}
              >
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            {canBootstrapHint && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid var(--line)',
                  background: 'var(--stock)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>First-Time Owner Setup</div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  If this Console database has no admins yet and your email matches{' '}
                  <code className="pm-mono">OWNER_BOOTSTRAP_EMAIL</code>, initialize your{' '}
                  <code className="pm-mono">SUPER_ADMIN</code> role now.
                </p>
                <button
                  type="button"
                  className="pm-btn pm-btn-lime"
                  disabled={loading}
                  onClick={() => void bootstrapOwner()}
                >
                  <KeyRound size={15} />
                  Bootstrap Owner Access
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="pm-btn"
                disabled={loading}
                onClick={() => void refreshSession()}
              >
                Retry Verification
              </button>
              <button
                type="button"
                className="pm-btn pm-btn-ghost"
                onClick={() => void signOut()}
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleEmailSignIn(e)} style={{ display: 'grid', gap: 12 }}>
            {(authError || error) && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: '#fee2e2',
                  color: '#991b1b',
                  fontSize: 13.5,
                }}
              >
                {authError ?? error}
              </div>
            )}

            <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>
              <span>Admin Email</span>
              <input
                className="pm-input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@pixelmintstudiomvs.com"
                disabled={!firebaseReady || busy}
              />
            </label>

            <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>
              <span>Password</span>
              <input
                className="pm-input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!firebaseReady || busy}
              />
            </label>

            <button
              type="submit"
              className="pm-btn"
              disabled={!firebaseReady || busy}
              style={{ marginTop: 4 }}
            >
              <LogIn size={16} />
              {busy ? 'Signing in...' : 'Sign in to PIXELMINT CONSOLE'}
            </button>

            <button
              type="button"
              className="pm-btn pm-btn-ghost"
              disabled={!firebaseReady || busy}
              onClick={() => void handleGoogleSignIn()}
            >
              Continue with Google
            </button>
          </form>
        )}

        <p style={{ marginTop: 16, marginBottom: 0, fontSize: 12, color: 'var(--muted)' }}>
          Protected by Firebase ID Token JWKS & server-side RBAC. Indexed search engines blocked.
        </p>
      </section>
    </main>
  );
}
