'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export function getFirebaseClientConfig(): FirebaseClientConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '';
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? '';

  if (!apiKey || !authDomain || !projectId) {
    return null;
  }
  return { apiKey, authDomain, projectId, appId };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseClientConfig() !== null;
}

let cachedAuth: Auth | null = null;
let persistencePromise: Promise<void> | null = null;

function ensureSessionPersistence(auth: Auth): Promise<void> {
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserSessionPersistence).catch(() => {});
  }
  return persistencePromise;
}

export function getFirebaseAuthInstance(): Auth | null {
  if (typeof window === 'undefined') return null;
  if (cachedAuth) return cachedAuth;
  const cfg = getFirebaseClientConfig();
  if (!cfg) return null;

  const existing: FirebaseApp | undefined = getApps()[0];
  const app = existing ?? initializeApp(cfg);
  cachedAuth = getAuth(app);
  const emuUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL?.trim();
  if (emuUrl && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    connectAuthEmulator(cachedAuth, emuUrl, { disableWarnings: true });
  }
  void ensureSessionPersistence(cachedAuth);
  return cachedAuth;
}

/** Map Firebase Auth client errors to clear, safe Console security messages. */
export function formatFirebaseAuthError(err: unknown, fallback = 'Authentication failed.'): string {
  if (err && typeof err === 'object' && 'code' in err) {
    switch (String((err as { code?: unknown }).code)) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid admin email or password. Double-check your credentials or use Forgot password?.';
      case 'auth/invalid-email':
        return 'Enter a valid admin email address.';
      case 'auth/too-many-requests':
        return 'Too many failed sign-in attempts. Wait a few minutes or reset your password before trying again.';
      case 'auth/user-disabled':
        return 'This Firebase account has been disabled.';
      case 'auth/network-request-failed':
        return 'Network error contacting Firebase Authentication. Check your connection and retry.';
      default:
        break;
    }
  }
  return err instanceof Error ? err.message : fallback;
}

export function subscribeFirebaseUser(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase Web SDK environment variables are not configured.');
  }
  await ensureSessionPersistence(auth);
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

/** Send a Firebase password-reset email for the provided admin email address. */
export async function requestPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase Web SDK environment variables are not configured.');
  }
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Enter your admin email address first.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function logoutFirebase(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth) return;
  await signOut(auth);
}
