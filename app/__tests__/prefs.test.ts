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
