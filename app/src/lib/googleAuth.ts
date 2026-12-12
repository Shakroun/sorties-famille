import { supabase } from './supabase';

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Nonce anti-rejeu : la version hachée part chez Google, la brute chez Supabase qui vérifie la correspondance. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = hex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return { raw, hashed: hex(digest) };
}

/** Connexion Supabase avec le jeton renvoyé par le bouton Google affiché dans l'application (aucune redirection). */
export async function signInWithGoogleCredential(token: string, rawNonce: string): Promise<boolean> {
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce: rawNonce });
  return !error;
}
