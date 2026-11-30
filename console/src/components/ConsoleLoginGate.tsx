'use client';

import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { formatFirebaseAuthError, loginWithEmail, requestPasswordReset } from '../lib/firebase';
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
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleEmailSignIn(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setBusy(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Sign-in failed.'));
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset() {
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Enter your admin email above first, then click Forgot password.');
      return;
    }
    setBusy(true);
    try {
      await requestPasswordReset(cleanEmail);
      setAuthNotice(
        `If an admin account exists for ${cleanEmail}, a Firebase password-reset email has been sent. Check your inbox or spam folder.`
      );
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not send password-reset email.'));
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
                role="alert"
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
                role="alert"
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

            {authNotice && (
              <div
                role="status"
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: '#e3f8ec',
                  color: '#115e38',
                  fontSize: 13.5,
                }}
              >
                {authNotice}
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
                placeholder="pixelmintstudiomvs@gmail.com"
                disabled={!firebaseReady || busy}
              />
            </label>

            <div style={{ display: 'grid', gap: 5, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <label htmlFor="console-password">Password</label>
                <button
                  type="button"
                  disabled={!firebaseReady || busy}
                  onClick={() => void handlePasswordReset()}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: '4px 0',
                    color: 'var(--deep-mint)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    textDecoration: 'underline',
                    textUnderlineOffset: 3,
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="console-password"
                  className="pm-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!firebaseReady || busy}
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  disabled={!firebaseReady || busy}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    padding: 6,
                    display: 'grid',
                    placeItems: 'center',
                    color: 'var(--muted)',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="pm-btn"
              disabled={!firebaseReady || busy}
              style={{ marginTop: 4 }}
            >
              <LogIn size={16} />
              {busy ? 'Signing in...' : 'Sign in to PIXELMINT CONSOLE'}
            </button>
          </form>
        )}

        <p style={{ marginTop: 16, marginBottom: 0, fontSize: 12, color: 'var(--muted)' }}>
          Email &amp; password session-locked auth with Firebase JWKS verification, auto-lock, and server-side RBAC.
        </p>
      </section>
    </main>
  );
}
