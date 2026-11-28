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

export async function fetchEvent(id: string): Promise<EventItem | null> {
  const { data } = await supabase
    .from('events')
    .select('id,source,title,summary,starts_at,ends_at,address,commune,postcode,price_min,is_free,age_min,age_max,category,organizer,is_municipal,source_url,image_url')
    .eq('id', id)
    .maybeSingle();
  return (data as EventItem) ?? null;
}
