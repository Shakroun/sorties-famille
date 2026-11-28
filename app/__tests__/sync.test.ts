import { syncPrefsToAccount } from '../src/lib/sync';
import { DEFAULT_PREFS } from '../src/lib/prefs';

const mockUpsert = jest.fn().mockResolvedValue({ error: null });
const mockDelete = jest.fn();
const mockInsert = jest.fn().mockResolvedValue({ error: null });
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: (t: string) => t === 'profiles'
      ? { upsert: (...a: any[]) => mockUpsert(...a) }
      : { delete: () => ({ eq: async (...a: any[]) => mockDelete(...a) }), insert: (...a: any[]) => mockInsert(...a) },
  },
}));

it('first sign-in uploads local prefs with commune only', async () => {
  await syncPrefsToAccount({ ...DEFAULT_PREFS, birthYears: [2019], place: { label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18 } });
  const row = mockUpsert.mock.calls[0][0];
  expect(row).toMatchObject({ user_id: 'u1', commune: 'Houilles', commune_insee: '78311', home: 'SRID=4326;POINT(2.18 48.92)', max_price: 15, radius_km: 30 });
  expect(Object.keys(row).filter((k) => /lat|lon/.test(k))).toEqual([]);
  expect(mockInsert).toHaveBeenCalledWith([{ user_id: 'u1', birth_year: 2019 }]);
});
