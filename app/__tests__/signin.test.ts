import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_PREFS, loadPrefs, savePrefs } from '../src/lib/prefs';
import { onSignedIn } from '../src/lib/sync';

const mockRpc = jest.fn();
const mockUpsert = jest.fn().mockResolvedValue({ error: null });
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: (t: string) => t === 'profiles'
      ? { upsert: (...a: any[]) => mockUpsert(...a) }
      : { delete: () => ({ eq: async () => ({}) }), insert: async () => ({ error: null }) },
  },
}));

beforeEach(() => { AsyncStorage.clear(); mockRpc.mockReset(); mockUpsert.mockClear(); });

it('new device without commune pulls the saved profile and does not overwrite it', async () => {
  mockRpc.mockResolvedValue({ data: [{ commune: 'Houilles', commune_insee: '78311', lat: 48.92, lon: 2.18, max_price: 10, radius_km: 20, categories: ['atelier'], days: [3, 6], birth_years: [2019] }], error: null });
  await onSignedIn();
  expect(mockUpsert).not.toHaveBeenCalled();
  const p = await loadPrefs();
  expect(p.place).toEqual({ label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18 });
  expect(p).toMatchObject({ maxPrice: 10, radiusKm: 20, categories: ['atelier'], days: [3, 6], birthYears: [2019] });
});

it('device with a commune pushes its prefs up', async () => {
  await savePrefs({ ...DEFAULT_PREFS, place: { label: 'Sartrouville', insee: '78586', lat: 48.93, lon: 2.16 } });
  mockRpc.mockResolvedValue({ data: [], error: null });
  await onSignedIn();
  expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ commune: 'Sartrouville' }));
});

it('no commune anywhere: nothing is pushed', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });
  await onSignedIn();
  expect(mockUpsert).not.toHaveBeenCalled();
});
