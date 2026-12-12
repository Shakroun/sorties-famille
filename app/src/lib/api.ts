import type { Window } from './dates';
import { childAges } from './dates';
import { matchesDays, type Prefs } from './prefs';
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

export async function fetchEvent(id: string): Promise<EventItem | null> {
  // « * » : les nouvelles colonnes (réservation…) arrivent dès qu'elles existent dans la base.
  const { data } = await supabase.from('events').select('*').eq('id', id).maybeSingle();
  if (!data) return null;
  const likes = await fetchLikes([id]);
  return { ...(data as EventItem), likes: likes[id] ?? 0 };
}
