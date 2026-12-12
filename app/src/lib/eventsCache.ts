import AsyncStorage from '@react-native-async-storage/async-storage';
import type { EventItem } from './api';
import type { Place } from './prefs';

/** Dernière liste affichée, par mode / lieu / rayon : montrée tout de suite à l'ouverture, puis rafraîchie. */
export function cacheKey(mode: string, place: Place, radiusKm: number): string {
  return `events.cache.v1:${mode}:${place.lat.toFixed(3)},${place.lon.toFixed(3)}:${radiusKm}`;
}

export async function readCache(key: string): Promise<EventItem[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const now = new Date().toISOString();
    return (JSON.parse(raw) as EventItem[]).filter((e) => e.ends_at >= now);
  } catch {
    return null;
  }
}

export async function writeCache(key: string, events: EventItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(events.slice(0, 200)));
  } catch {
    // stockage plein : pas grave, on affichera juste un peu moins vite
  }
}
