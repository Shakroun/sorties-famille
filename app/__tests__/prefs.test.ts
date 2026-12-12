import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_PREFS, loadPrefs, matchesDays, savePrefs } from '../src/lib/prefs';

beforeEach(() => AsyncStorage.clear());

it('loadPrefs returns defaults on empty storage', async () => {
  const p = await loadPrefs();
  expect(p).toEqual(DEFAULT_PREFS);
  expect(p.maxPrice).toBe(15);
  expect(p.radiusKm).toBe(30);
});

it('savePrefs then loadPrefs round-trips', async () => {
  await savePrefs({ ...DEFAULT_PREFS, birthYears: [2020], radiusKm: 10 });
  expect((await loadPrefs()).radiusKm).toBe(10);
});

it('matchesDays keeps an event overlapping a chosen Paris weekday', () => {
  // samedi 5/12 10h-12h Paris
  const e = { starts_at: '2026-12-05T09:00:00Z', ends_at: '2026-12-05T11:00:00Z' };
  expect(matchesDays(e, [6, 7])).toBe(true);
  expect(matchesDays(e, [3])).toBe(false);
  expect(matchesDays(e, [])).toBe(true);
});


it('extra places: at most 3, names trimmed and kept short, nothing else stored', async () => {
  const { savePrefs, loadPrefs, DEFAULT_PREFS } = require('../src/lib/prefs');
  const pl = (name: string) => ({ name, label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18, extra: 'x' });
  await savePrefs({ ...DEFAULT_PREFS, places: [pl('  Chez mamie  '), pl('Vacances'), pl('Nounou'), pl('Trop')] });
  const p = await loadPrefs();
  expect(p.places.map((x: any) => x.name)).toEqual(['Chez mamie', 'Vacances', 'Nounou']);
  expect(Object.keys(p.places[0]).sort()).toEqual(['insee', 'label', 'lat', 'lon', 'name']);
});

it('active place: the main place by default, a saved one once chosen, back to main if it was removed', async () => {
  const { activePlace, DEFAULT_PREFS } = require('../src/lib/prefs');
  const home = { label: 'Sartrouville', lat: 48.9, lon: 2.1 };
  const mamie = { name: 'Chez mamie', label: 'Houilles', lat: 48.92, lon: 2.18 };
  const p = { ...DEFAULT_PREFS, place: home, places: [mamie] };
  expect(activePlace(p, null)).toEqual(home);
  expect(activePlace(p, 'Chez mamie')).toEqual(mamie);
  expect(activePlace(p, 'Vacances')).toEqual(home);
});

it('clearing on sign-out also forgets the family outings kept for offline use and the cached lists', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const { clearPrefs } = require('../src/lib/prefs');
  const keys = ['prefs.v1', 'place.active', 'saved.cache.v1:u1', 'return.to', 'events.cache.v1:weekend:48.900,2.100:30', 'reminders.default'];
  for (const k of keys) await AsyncStorage.setItem(k, 'x');
  await AsyncStorage.setItem('tour.seen', '1');
  await clearPrefs();
  for (const k of keys) expect(await AsyncStorage.getItem(k)).toBeNull();
  expect(await AsyncStorage.getItem('tour.seen')).toBe('1');
});

it('extra places coming back from the account are cleaned: text label, real coordinates only', () => {
  const { cleanPlaces } = require('../src/lib/prefs');
  const out = cleanPlaces([
    { name: 'A', label: 12345, lat: 48.9, lon: 2.1 },
    { name: 'B', label: 'Rouen', lat: 'x', lon: 1 },
    { name: 'C', label: 'x'.repeat(200), lat: 49, lon: 1 },
  ] as any);
  expect(out.map((p: any) => p.name)).toEqual(['A', 'C']);
  expect(out[0].label).toBe('12345');
  expect(out[1].label.length).toBe(80);
});
