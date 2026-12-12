import { supabase } from './supabase';

const BASE = process.env.EXPO_PUBLIC_BASE_URL ?? '';

export function isPushSupported(): boolean {
  const g = globalThis as any;
  return typeof g.navigator !== 'undefined' && 'serviceWorker' in g.navigator && 'PushManager' in g;
}

function urlBase64ToUint8Array(b64: string): Uint8Array {
  const padding = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Service worker : notifications + cache des fichiers de l'appli (chargement quasi instantané ensuite). */
export function registerServiceWorker(): void {
  const nav = (globalThis as any).navigator;
  if (!nav?.serviceWorker) return;
  nav.serviceWorker.register(`${BASE}/sw.js`).catch(() => undefined);
}

/** Abonne le navigateur aux notifications web et enregistre l'abonnement sur le profil. */
export async function subscribePush(): Promise<PushSubscriptionJSON | null> {
  if (!isPushSupported()) return null;
  const key = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) return null;
  try {
    const reg = await navigator.serviceWorker.register(`${BASE}/sw.js`);
    if ((await Notification.requestPermission()) !== 'granted') return null;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) as BufferSource });
    const json = sub.toJSON();
    if (!json.endpoint?.startsWith('https://')) return null;
    const { data } = await supabase.auth.getUser();
    if (data?.user) await supabase.from('profiles').update({ push_subscription: json }).eq('user_id', data.user.id);
    return json;
  } catch {
    return null;
  }
}

/** Détache ce téléphone du compte (avant la déconnexion) : la personne suivante ne reçoit pas nos notifications. */
export async function forgetThisDevice(userId: string): Promise<void> {
  try {
    await supabase.from('profiles').update({ push_subscription: null }).eq('user_id', userId);
  } catch { /* la déconnexion ne doit jamais être bloquée */ }
  if (!isPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch { /* idem */ }
}
