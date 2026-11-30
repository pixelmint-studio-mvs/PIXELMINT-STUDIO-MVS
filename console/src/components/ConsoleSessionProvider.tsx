'use client';

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import { apiRequest, ConsoleApiError } from '../lib/api';
import {
  isFirebaseConfigured,
  logoutFirebase,
  subscribeFirebaseUser,
} from '../lib/firebase';
import type { AdminSession, Permission } from '../lib/types';

interface ConsoleSessionContextValue {
  firebaseReady: boolean;
  firebaseUser: User | null;
  session: AdminSession | null;
  loading: boolean;
  error: string | null;
  canBootstrapHint: boolean;
  getToken: () => Promise<string | null>;
  refreshSession: () => Promise<void>;
  bootstrapOwner: (turnstileToken?: string) => Promise<void>;
  signOut: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
}

const ConsoleSessionContext = createContext<ConsoleSessionContextValue | null>(null);

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_REVERIFY_INTERVAL_MS = 15 * 60 * 1000;

function summarizeLocalTokenDiagnostics(token: string): string {
  if (typeof window === 'undefined' || !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return '';
  }
  try {
    const part = token.split('.')[1];
    if (!part) return '';
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64)) as {
      aud?: unknown;
      email_verified?: unknown;
      exp?: unknown;
      firebase?: { sign_in_provider?: unknown };
    };
    const ttl = typeof json.exp === 'number' ? Math.round(json.exp - Date.now() / 1000) : null;
    const aud = typeof json.aud === 'string' ? json.aud : 'unknown';
    const provider = typeof json.firebase?.sign_in_provider === 'string' ? json.firebase.sign_in_provider : 'unknown';
    const verified = String(Boolean(json.email_verified));
    return ` [client token: aud=${aud}, provider=${provider}, verified=${verified}, ttl=${ttl ?? '?'}s]`;
  } catch {
    return '';
  }
}

export function ConsoleSessionProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [session, setSession] = useState<AdminSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canBootstrapHint, setCanBootstrapHint] = useState(false);

  const firebaseReady = isFirebaseConfigured();

  const getToken = useCallback(async () => {
    if (!firebaseUser) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  const loadSession = useCallback(
    async (user: User | null, forceRefresh = false) => {
      if (!user) {
        setSession(null);
        setError(null);
        setCanBootstrapHint(false);
        setSessionLoading(false);
        return;
      }

      setSessionLoading(true);
      setError(null);
      setCanBootstrapHint(false);

      let lastToken = '';
      const verifyWithToken = async (refresh: boolean) => {
        const idToken = await user.getIdToken(refresh);
        lastToken = idToken;
        return apiRequest<AdminSession>('/console/auth/session', async () => idToken);
      };

      try {
        let data: AdminSession;
        try {
          data = await verifyWithToken(forceRefresh);
        } catch (err) {
          if (err instanceof ConsoleApiError && err.status === 401 && !forceRefresh) {
            data = await verifyWithToken(true);
          } else {
            throw err;
          }
        }
        setSession(data);
      } catch (err) {
        setSession(null);
        if (err instanceof ConsoleApiError) {
          if (err.code === 'ADMIN_ACCESS_DENIED') {
            setCanBootstrapHint(true);
          }
          if (err.status === 401 && lastToken) {
            const staleNotice = !err.message.includes('(ERR_') && !err.message.includes('(')
              ? ' (Worker on 127.0.0.1:8879 is still running the old un-restarted process; restart it to load the fix.)'
              : '';
            setError(`${err.message}${summarizeLocalTokenDiagnostics(lastToken)}${staleNotice}`);
          } else {
            setError(err.message);
          }
        } else if (err && typeof err === 'object' && 'code' in err && String((err as { code?: unknown }).code).startsWith('auth/')) {
          await logoutFirebase().catch(() => {});
          setFirebaseUser(null);
          setError('Your browser session expired or was invalidated (for example after a password reset). Please sign in again.');
        } else {
          setError('Unable to reach PixelMint Worker API.');
        }
      } finally {
        setSessionLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = subscribeFirebaseUser((user) => {
      setFirebaseUser(user);
      setAuthInitialized(true);
      void loadSession(user);
    });
    return unsubscribe;
  }, [loadSession]);

  const refreshSession = useCallback(async () => {
    await loadSession(firebaseUser, true);
  }, [firebaseUser, loadSession]);

  const bootstrapOwner = useCallback(
    async (turnstileToken?: string) => {
      if (!firebaseUser) return;
      setSessionLoading(true);
      setError(null);
      try {
        await apiRequest('/console/auth/bootstrap', () => firebaseUser.getIdToken(), {
          method: 'POST',
          body: JSON.stringify(turnstileToken ? { turnstileToken } : {}),
        });
        await loadSession(firebaseUser);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bootstrap request failed.');
      } finally {
        setSessionLoading(false);
      }
    },
    [firebaseUser, loadSession]
  );

  const signOutHandler = useCallback(async () => {
    await logoutFirebase();
    setSession(null);
    setError(null);
  }, []);

  // Automatically lock the Console after 30 minutes of inactivity and periodically re-verify admin privileges.
  useEffect(() => {
    if (!firebaseUser) return;

    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        void logoutFirebase().finally(() => {
          setSession(null);
          setError('Session locked after 30 minutes of inactivity. Sign in again to continue.');
        });
      }, IDLE_TIMEOUT_MS);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'focus'];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    const reverifyTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSession(firebaseUser, true);
      }
    }, SESSION_REVERIFY_INTERVAL_MS);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      clearInterval(reverifyTimer);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [firebaseUser, loadSession]);

  const hasPermission = useCallback(
    (permission: Permission) => {
      if (!session) return false;
      return session.permissions.includes(permission);
    },
    [session]
  );

  const value = useMemo<ConsoleSessionContextValue>(
    () => ({
      firebaseReady,
      firebaseUser,
      session,
      loading: !authInitialized || sessionLoading,
      error,
      canBootstrapHint,
      getToken,
      refreshSession,
      bootstrapOwner,
      signOut: signOutHandler,
      hasPermission,
    }),
    [
      authInitialized,
      bootstrapOwner,
      canBootstrapHint,
      error,
      firebaseReady,
      firebaseUser,
      getToken,
      hasPermission,
      refreshSession,
      session,
      sessionLoading,
      signOutHandler,
    ]
  );

  return <ConsoleSessionContext value={value}>{children}</ConsoleSessionContext>;
}

export function useConsoleSession(): ConsoleSessionContextValue {
  const ctx = use(ConsoleSessionContext);
  if (!ctx) {
    throw new Error('useConsoleSession must be used inside ConsoleSessionProvider.');
  }
  return ctx;
}
