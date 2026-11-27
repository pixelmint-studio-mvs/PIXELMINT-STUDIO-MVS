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
    async (user: User | null) => {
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

      try {
        const data = await apiRequest<AdminSession>(
          '/console/auth/session',
          () => user.getIdToken()
        );
        setSession(data);
      } catch (err) {
        setSession(null);
        if (err instanceof ConsoleApiError) {
          if (err.code === 'ADMIN_ACCESS_DENIED') {
            setCanBootstrapHint(true);
          }
          setError(err.message);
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
    await loadSession(firebaseUser);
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
