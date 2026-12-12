import AsyncStorage from '@react-native-async-storage/async-storage';
import { logActivity } from './activity';
import type { EventItem } from './api';
import { supabase } from './supabase';

export const REMIND_CODES = ['30m', '1h', '2h', '3h', 'veille'] as const;
export type RemindCode = (typeof REMIND_CODES)[number];
const DEFAULT_KEY = 'reminders.default';

/** Dernier choix de rappels de l'utilisateur (2 h avant par défaut). */
export async function defaultReminders(): Promise<RemindCode[]> {
  try {
    const raw = await AsyncStorage.getItem(DEFAULT_KEY);
    return raw ? (JSON.parse(raw) as RemindCode[]) : ['2h'];
  } catch {
    return ['2h'];
  }
}

const sortCodes = (codes: RemindCode[]) => REMIND_CODES.filter((c) => codes.includes(c));

export type SavedOuting = {
  id: number; event_id: string; title: string; starts_at: string; ends_at: string;
  address: string | null; commune: string | null; source_url: string | null;
  attended: boolean | null; rating: 'bien' | 'moyen' | null; remind: RemindCode[];
  category?: string | null;
};

export const SAVED_CACHE_PREFIX = 'saved.cache.v1:';

/** Dernière liste connue de « Mes sorties » du compte connecté (lisible sans réseau, jamais par un autre compte). */
export async function readSavedCache(uid?: string | null): Promise<SavedOuting[]> {
  const id = uid === undefined ? await userId().catch(() => null) : uid;
  if (!id) return [];
  try {
    const raw = await AsyncStorage.getItem(SAVED_CACHE_PREFIX + id);
    return raw ? (JSON.parse(raw) as SavedOuting[]) : [];
  } catch {
    return [];
  }
}

async function userId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data?.user?.id ?? null;
}

/** « Ça nous tente ! » : on recopie ce qu'il faut pour les rappels et pour « Mes sorties ». */
export async function saveEvent(e: EventItem, remind?: RemindCode[]): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  const codes = sortCodes(remind ?? (await defaultReminders()));
  const row = {
    user_id: uid, event_id: e.id, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at,
    address: e.address, commune: e.commune, source_url: e.source_url, remind: codes, category: e.category,
  };
  const { error } = await supabase.from('saved_events').upsert(row, { onConflict: 'user_id,event_id' } as any);
  if (error && /category/.test(error.message ?? '')) {
    // Base pas encore mise à jour (migration 0009) : on garde la sortie sans son type.
    const { category: _c, ...rest } = row;
    await supabase.from('saved_events').upsert(rest, { onConflict: 'user_id,event_id' } as any);
  }
}

/** Change les rappels d'une sortie gardée ; le choix devient le choix par défaut. */
export async function setReminders(eventId: string, remind: RemindCode[]): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  const codes = sortCodes(remind);
  await supabase.from('saved_events').update({ remind: codes }).eq('user_id', uid).eq('event_id', eventId);
  await AsyncStorage.setItem(DEFAULT_KEY, JSON.stringify(codes));
}

export async function getSaved(eventId: string): Promise<SavedOuting | null> {
  const { data } = await supabase.from('saved_events').select('*').eq('event_id', eventId);
  return ((data ?? [])[0] as SavedOuting) ?? null;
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
  const uid = await userId().catch(() => null);
  if (!uid) return [];
  const { data, error } = await supabase.from('saved_events').select('*').order('starts_at', { ascending: true });
  if (error) return readSavedCache(uid);
  const rows = (data ?? []) as SavedOuting[];
  AsyncStorage.setItem(SAVED_CACHE_PREFIX + uid, JSON.stringify(rows.slice(-200))).catch(() => undefined);
  return rows;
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
