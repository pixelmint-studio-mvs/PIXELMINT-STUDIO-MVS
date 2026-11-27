'use client';

import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { MailCheck, LogIn, UserPlus, LogOut } from 'lucide-react';
import {
  isFirebaseConfigured,
  registerMemberEmail,
  resendMemberVerification,
  signInMemberEmail,
  signInMemberGoogle,
  signOutMember,
} from '@/lib/firebase-client';
import { studio } from '@/config/site';

export function MemberAuthPanel({
  user,
  title,
  subtitle,
  onAuthChange,
}: {
  user: User | null;
  title?: string;
  subtitle?: string;
  onAuthChange?: () => void;
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const configured = isFirebaseConfigured();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'signin') {
        await signInMemberEmail(email, password);
        setNotice('Signed in.');
      } else {
        await registerMemberEmail(email, password);
        setNotice('Account created. Check your inbox to verify your email address.');
      }
      onAuthChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInMemberGoogle();
      onAuthChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <div className="record-panel" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <strong>Signed in as {user.email}</strong>
            <div style={{ fontSize: 13, opacity: 0.8 }}>
              {user.emailVerified
                ? 'Verified identity — existing PixelMint records matching this email bind automatically.'
                : 'Email not yet verified — verify your inbox before claiming legacy records or recovering access keys.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!user.emailVerified && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await resendMemberVerification(user);
                    setNotice('Verification email sent.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not resend email.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <MailCheck size={15} /> Resend verification
              </button>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={async () => {
                await signOutMember();
                onAuthChange?.();
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="record-panel">
      <h2>{title ?? 'Sign in to PixelMint'}</h2>
      <p>{subtitle ?? 'Use Email & Password or Google Sign-In. No passwords are stored in the studio database.'}</p>

      {!configured ? (
        <div style={{ padding: 12, borderRadius: 8, border: '1px solid currentColor' }}>
          <p style={{ marginTop: 0 }}>
            Firebase authentication is not yet configured on this deployment build. Add{' '}
            <code>NEXT_PUBLIC_FIREBASE_*</code> environment variables or contact{' '}
            <a href={`mailto:${studio.email}`}>{studio.email}</a>.
          </p>
        </div>
      ) : (
        <>
          <div className="desk-tabs">
            <button type="button" aria-pressed={mode === 'signin'} onClick={() => setMode('signin')}>
              Sign in
            </button>
            <button type="button" aria-pressed={mode === 'signup'} onClick={() => setMode('signup')}>
              Create account
            </button>
          </div>

          <form className="flow-form" onSubmit={handleSubmit}>
            <label>
              Email address
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <div className="actions">
              <button type="submit" className="button primary" disabled={busy}>
                {mode === 'signin' ? <LogIn size={15} /> : <UserPlus size={15} />}
                {busy ? 'Working…' : mode === 'signin' ? 'Sign in with email' : 'Create verified account'}
              </button>
              <button type="button" className="button secondary" disabled={busy} onClick={handleGoogle}>
                Continue with Google
              </button>
            </div>
          </form>
        </>
      )}

      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
