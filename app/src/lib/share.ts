import type { EventItem } from './api';
import { fullDay, hourLabel } from './dates';

type Shareable = Pick<EventItem, 'id' | 'title' | 'starts_at' | 'commune'>;

/** Lien partagé : la page d'accueil (vraie page, donc aperçu WhatsApp) qui ouvre ensuite la sortie. */
export function shareUrl(e: Pick<EventItem, 'id'>, appUrl: string): string {
  return `${appUrl.replace(/\/$/, '')}/?sortie=${encodeURIComponent(e.id)}`;
}

export function shareText(e: Shareable, appUrl: string): string {
  const where = e.commune ? ` · ${e.commune}` : '';
  return `🎈 ${e.title}\n${fullDay(e.starts_at)}, ${hourLabel(e.starts_at)}${where}\nÇa vous tente ? 👉 ${shareUrl(e, appUrl)}`;
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const smsUrl = (text: string) => `sms:?&body=${encodeURIComponent(text)}`;

/** Menu de partage du téléphone s'il existe ; sinon l'écran propose WhatsApp / SMS / Copier. */
export async function shareEvent(e: Shareable, appUrl: string): Promise<'shared' | 'cancelled' | 'fallback'> {
  const nav = (globalThis as any).navigator;
  if (!nav?.share) return 'fallback';
  try {
    await nav.share({ title: e.title, text: shareText(e, appUrl).replace(/\n[^\n]*$/, '\nÇa vous tente ?'), url: shareUrl(e, appUrl) });
    return 'shared';
  } catch (err: any) {
    return err?.name === 'AbortError' ? 'cancelled' : 'fallback';
  }
}

export async function copyLink(e: Pick<EventItem, 'id'>, appUrl: string): Promise<boolean> {
  try {
    await (globalThis as any).navigator.clipboard.writeText(shareUrl(e, appUrl));
    return true;
  } catch {
    return false;
  }
}
