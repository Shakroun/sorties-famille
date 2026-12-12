import { fetchEvent } from '../src/lib/api';

const mockSelect = jest.fn();
let mockOffline = false;
let mockLikes: any = { data: [{ id: 'oa:1', likes: 3 }], error: null };
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: (cols: string) => { mockSelect(cols); return { eq: () => ({ maybeSingle: async () => (mockOffline ? { data: null, error: { message: 'Failed to fetch' } } : { data: { id: 'oa:1', title: 'Atelier' } }) }) }; } }),
    rpc: async (name: string) => (name === 'event_likes' ? mockLikes : { data: null }),
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  },
}));

it('fetchEvent reads every column (new ones too) and adds the families who liked it', async () => {
  const e = await fetchEvent('oa:1');
  expect(mockSelect).toHaveBeenCalledWith('*');
  expect(e).toMatchObject({ id: 'oa:1', likes: 3 });
});

it('fetchEvent still works when likes are not available yet', async () => {
  mockLikes = { data: null, error: { message: 'function event_likes does not exist' } };
  const e = await fetchEvent('oa:1');
  expect(e).toMatchObject({ id: 'oa:1', likes: 0 });
});

it('without network, a saved outing still opens from what the phone remembers', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.setItem('saved.cache.v1:u1', JSON.stringify([{ id: 1, event_id: 'oa:9', title: 'Conte de Noël', starts_at: '2099-01-01T10:00:00Z', ends_at: '2099-01-01T11:00:00Z', address: '1 rue', commune: 'Houilles', source_url: 'https://ex.org', category: 'culture' }]));
  mockOffline = true;
  const e = await fetchEvent('oa:9');
  expect(e).toMatchObject({ id: 'oa:9', title: 'Conte de Noël', commune: 'Houilles', category: 'culture' });
  expect(await fetchEvent('unknown')).toBeNull();
  mockOffline = false;
});
