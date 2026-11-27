'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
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

export function getFirebaseAuthInstance(): Auth | null {
  if (typeof window === 'undefined') return null;
  if (cachedAuth) return cachedAuth;
  const cfg = getFirebaseClientConfig();
  if (!cfg) return null;

  const existing: FirebaseApp | undefined = getApps()[0];
  const app = existing ?? initializeApp(cfg);
  cachedAuth = getAuth(app);
  return cachedAuth;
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
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase Web SDK environment variables are not configured.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function logoutFirebase(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth) return;
  await signOut(auth);
}
