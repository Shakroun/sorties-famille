import { logActivity } from './activity';
import type { EventItem } from './api';
import { supabase } from './supabase';

export type SavedOuting = {
  id: number; event_id: string; title: string; starts_at: string; ends_at: string;
  address: string | null; commune: string | null; source_url: string | null;
  attended: boolean | null; rating: 'bien' | 'moyen' | null;
};

async function userId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data?.user?.id ?? null;
}

/** « ⭐ Je garde » : on recopie ce qu'il faut pour le rappel 2 h avant et pour « Mes sorties ». */
export async function saveEvent(e: EventItem): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  await supabase.from('saved_events').upsert({
    user_id: uid, event_id: e.id, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at,
    address: e.address, commune: e.commune, source_url: e.source_url,
  }, { onConflict: 'user_id,event_id' } as any);
}

export async function unsaveEvent(eventId: string): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  await supabase.from('saved_events').delete().eq('user_id', uid).eq('event_id', eventId);
}

export async function isSaved(eventId: string): Promise<boolean> {
  const { data } = await supabase.from('saved_events').select('id').eq('event_id', eventId);
  return (data ?? []).length > 0;
}

export async function listSaved(): Promise<SavedOuting[]> {
  const { data } = await supabase.from('saved_events').select('*').order('starts_at', { ascending: true });
  return (data ?? []) as SavedOuting[];
}

/** Sorties gardées terminées, sans réponse à « Vous y êtes allés ? ». */
export async function pendingFeedback(now = new Date()): Promise<SavedOuting[]> {
  const { data } = await supabase.from('saved_events').select('*').is('answered_at', null).lt('ends_at', now.toISOString())
    .order('starts_at', { ascending: false });
  return (data ?? []) as SavedOuting[];
}

export async function answerFeedback(id: number, attended: boolean, rating?: 'bien' | 'moyen'): Promise<void> {
  const rows = await listSaved();
  const row = rows.find((r) => r.id === id);
  await supabase.from('saved_events').update({ attended, rating: rating ?? null, answered_at: new Date().toISOString() }).eq('id', id);
  if (attended && row) logActivity('attended', row.event_id);
}
