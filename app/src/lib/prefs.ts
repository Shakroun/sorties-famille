import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays } from 'date-fns';
import { parisWeekday } from './dates';

export type Place = { label: string; insee?: string; lat: number; lon: number };
/** Lieu enregistré en plus du lieu principal : « Chez mamie », « Vacances »… */
export type NamedPlace = Place & { name: string };
export const MAX_PLACES = 3;

export type Prefs = {
  birthYears: number[];
  maxPrice: number;
  radiusKm: number;
  categories: string[];
  days: number[];
  schoolHolidays: boolean;
  place: Place | null;
  places: NamedPlace[];
};

export const DEFAULT_PREFS: Prefs = {
  birthYears: [],
  maxPrice: 15,
  radiusKm: 30,
  categories: [],
  days: [6, 7],
  schoolHolidays: false,
  place: null,
  places: [],
};

const KEY = 'prefs.v1';

export async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function savePrefs(p: Prefs): Promise<void> {
  const clean: Prefs = {
    birthYears: p.birthYears, maxPrice: p.maxPrice, radiusKm: p.radiusKm,
    categories: p.categories, days: p.days, schoolHolidays: p.schoolHolidays, place: p.place,
    places: cleanPlaces(p.places),
  };
  await AsyncStorage.setItem(KEY, JSON.stringify(clean));
}

/** Déconnexion, suppression du compte ou nouvelle installation : on oublie tout ce qui concerne la famille
 *  (préférences, lieux, sorties gardées hors connexion, listes en cache), pas les réglages de l'appli. */
export async function clearPrefs(): Promise<void> {
  const all = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  const family = all.filter((k) => k.startsWith('events.cache.') || k.startsWith('saved.cache.'));
  await AsyncStorage.multiRemove([KEY, 'place.active', 'return.to', 'reminders.default', ...family]);
}

/** Vrai si l'événement chevauche au moins un des jours choisis (heure de Paris). Aucun jour choisi = tous. */
export function matchesDays(e: { starts_at: string; ends_at: string }, days: number[]): boolean {
  if (!days.length) return true;
  const start = new Date(e.starts_at);
  const end = new Date(e.ends_at);
  for (let d = start, i = 0; d <= end && i < 62; d = addDays(d, 1), i++) {
    if (days.includes(parisWeekday(d))) return true;
  }
  return days.includes(parisWeekday(end));
}

export function cleanPlaces(places: NamedPlace[] | undefined): NamedPlace[] {
  if (!Array.isArray(places)) return [];
  return places
    .filter((x) => x && Number.isFinite(x.lat) && Number.isFinite(x.lon) && typeof x.lat === 'number' && typeof x.lon === 'number')
    .slice(0, MAX_PLACES)
    .map((x) => {
      const label = String(x.label ?? '').slice(0, 80);
      return {
        name: String(x.name ?? '').trim().slice(0, 30) || label,
        label, ...(x.insee ? { insee: String(x.insee).slice(0, 10) } : {}), lat: x.lat, lon: x.lon,
      };
    });
}

/** Lieu utilisé pour la liste : le lieu enregistré choisi, sinon le lieu principal. */
export function activePlace(p: Prefs, name: string | null): Place | null {
  return (name && p.places.find((x) => x.name === name)) || p.place;
}

const ACTIVE_KEY = 'place.active';
export async function loadActivePlaceName(): Promise<string | null> {
  try { return await AsyncStorage.getItem(ACTIVE_KEY); } catch { return null; }
}
export async function saveActivePlaceName(name: string | null): Promise<void> {
  try {
    if (name) await AsyncStorage.setItem(ACTIVE_KEY, name); else await AsyncStorage.removeItem(ACTIVE_KEY);
  } catch { /* sans importance */ }
}
