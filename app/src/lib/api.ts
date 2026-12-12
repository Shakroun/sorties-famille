import type { Window } from './dates';
import { childAges } from './dates';
import { matchesDays, type Prefs } from './prefs';
import { readSavedCache } from './saved';
import { supabase } from './supabase';

export type EventItem = {
  id: string; source: string; title: string; summary: string | null;
  starts_at: string; ends_at: string;
  address: string | null; commune: string | null; postcode: string | null;
  price_min: number | null; is_free: boolean | null; age_min: number | null; age_max: number | null;
  category: string; organizer: string | null; is_municipal: boolean;
  source_url: string; image_url: string | null;
  booking_required?: boolean; booking_url?: string | null; likes?: number;
  event_lat: number; event_lon: number; distance_km: number;
};

export async function fetchEvents(p: Prefs, win: Window, radiusKm = p.radiusKm): Promise<EventItem[]> {
  if (!p.place) return [];
  const { data, error } = await supabase.rpc('events_near', {
    lat: p.place.lat, lon: p.place.lon, radius_km: radiusKm,
    date_from: win.from.toISOString(), date_to: win.to.toISOString(),
    max_price: p.maxPrice, child_ages: childAges(p.birthYears, new Date()), categories: p.categories,
  });
  if (error) throw error;
  return ((data ?? []) as EventItem[]).filter((e) => matchesDays(e, p.days));
}

/** Nombre de familles qui ont aimé chaque sortie (0 si l'information n'est pas encore disponible). */
export async function fetchLikes(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  try {
    const { data, error } = await supabase.rpc('event_likes', { ids: ids.slice(0, 200) });
    if (error) return {};
    return Object.fromEntries(((data ?? []) as { id: string; likes: number }[]).map((r) => [r.id, r.likes]));
  } catch {
    return {};
  }
}

/** Sans réseau : la sortie telle que le téléphone l'a gardée (« Mes sorties »). */
async function offlineEvent(id: string): Promise<EventItem | null> {
  const s = (await readSavedCache()).find((x) => x.event_id === id);
  if (!s) return null;
  return {
    id: s.event_id, source: '', title: s.title, summary: null, starts_at: s.starts_at, ends_at: s.ends_at,
    address: s.address, commune: s.commune, postcode: null, price_min: null, is_free: null, age_min: null, age_max: null,
    category: s.category ?? 'autre', organizer: null, is_municipal: false, source_url: s.source_url ?? '', image_url: null,
    event_lat: NaN, event_lon: NaN, distance_km: NaN,
  };
}

export async function fetchEvent(id: string): Promise<EventItem | null> {
  // « * » : les nouvelles colonnes (réservation…) arrivent dès qu'elles existent dans la base.
  let data: any = null;
  let error: any = null;
  try {
    ({ data, error } = await supabase.from('events').select('*').eq('id', id).maybeSingle());
  } catch (e) { error = e; }
  if (error) return offlineEvent(id);
  if (!data) return (await offlineEvent(id));
  const likes = await fetchLikes([id]);
  return { ...(data as EventItem), likes: likes[id] ?? 0 };
}
