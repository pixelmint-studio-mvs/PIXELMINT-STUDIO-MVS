'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export function getFirebasePublicConfig(): FirebasePublicConfig | null {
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
  return getFirebasePublicConfig() !== null;
}

let cachedAuth: Auth | null = null;

export function getFirebaseClientAuth(): Auth | null {
  if (typeof window === 'undefined') return null;
  if (cachedAuth) return cachedAuth;
  const cfg = getFirebasePublicConfig();
  if (!cfg) return null;

  const existing: FirebaseApp | undefined = getApps()[0];
  const app = existing ?? initializeApp(cfg);
  cachedAuth = getAuth(app);
  const emuUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL?.trim();
  if (emuUrl && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    connectAuthEmulator(cachedAuth, emuUrl, { disableWarnings: true });
  }
  return cachedAuth;
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInMemberEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    throw new Error('Firebase authentication is not configured for this environment.');
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerMemberEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    throw new Error('Firebase authentication is not configured for this environment.');
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Verification email can be retried cleanly from the portal notice.
  }
  return cred.user;
}

export async function signInMemberGoogle(): Promise<User> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    throw new Error('Firebase authentication is not configured for this environment.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function resendMemberVerification(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function signOutMember(): Promise<void> {
  const auth = getFirebaseClientAuth();
  if (!auth) return;
  await signOut(auth);
}
