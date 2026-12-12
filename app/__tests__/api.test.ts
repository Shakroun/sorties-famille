import { fetchEvent } from '../src/lib/api';

const mockSelect = jest.fn();
let mockLikes: any = { data: [{ id: 'oa:1', likes: 3 }], error: null };
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: (cols: string) => { mockSelect(cols); return { eq: () => ({ maybeSingle: async () => ({ data: { id: 'oa:1', title: 'Atelier' } }) }) }; } }),
    rpc: async (name: string) => (name === 'event_likes' ? mockLikes : { data: null }),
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
