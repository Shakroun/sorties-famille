import AsyncStorage from '@react-native-async-storage/async-storage';
import { answerFeedback, defaultReminders, isSaved, listSaved, pendingFeedback, saveEvent, setReminders, unsaveEvent } from '../src/lib/saved';
import { makeEvent } from '../test-utils/makeEvent';

const rows: any[] = [];
const mockState: { offline: boolean; oldDb: boolean; uid: string | null } = { offline: false, oldDb: false, uid: 'u1' };
const mockLog = jest.fn();
jest.mock('../src/lib/activity', () => ({ logActivity: (...a: any[]) => mockLog(...a) }));
jest.mock('../src/lib/supabase', () => {
  const q = (filterFn: (r: any) => boolean = () => true) => {
    const filters: ((r: any) => boolean)[] = [filterFn];
    const api: any = {
      eq: (c: string, v: any) => { filters.push((r) => r[c] === v); return api; },
      is: (c: string, v: any) => { filters.push((r) => r[c] === v || (v === null && r[c] == null)); return api; },
      lt: (c: string, v: any) => { filters.push((r) => r[c] < v); return api; },
      order: () => api,
      then: (res: any) => res(mockState.offline ? { data: null, error: { message: 'Failed to fetch' } } : { data: rows.filter((r) => filters.every((f) => f(r))), error: null }),
    };
    return api;
  };
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: mockState.uid ? { id: mockState.uid } : null } }) },
      from: () => ({
        upsert: async (r: any) => {
          if (mockState.oldDb && 'category' in r) return { error: { message: "Could not find the 'category' column of 'saved_events'" } };
          rows.push({ id: rows.length + 1, attended: null, ...r }); return { error: null };
        },
        delete: () => ({ eq: (_c: string, uid: string) => ({ eq: async (_c2: string, eid: string) => { const i = rows.findIndex((r) => r.user_id === uid && r.event_id === eid); if (i >= 0) rows.splice(i, 1); return { error: null }; } }) }),
        select: () => q(),
        update: (v: any) => ({ eq: (c: string, val: any) => {
          const apply = (pred: (r: any) => boolean) => { rows.filter(pred).forEach((r) => Object.assign(r, v)); return { error: null }; };
          if (c === 'id') return Promise.resolve(apply((r) => r.id === val));
          return { eq: async (_c2: string, eid: string) => apply((r) => r.user_id === val && r.event_id === eid) };
        } }),
      }),
    },
  };
});

beforeEach(() => { rows.length = 0; mockLog.mockClear(); AsyncStorage.clear(); mockState.offline = false; mockState.oldDb = false; mockState.uid = 'u1'; });

it('saving keeps the chosen reminders, and the last choice becomes the default', async () => {
  expect(await defaultReminders()).toEqual(['2h']);
  await saveEvent(makeEvent({ id: 'x' }), ['1h', 'veille']);
  expect(rows[0].remind).toEqual(['1h', 'veille']);
  await setReminders('x', ['30m']);
  expect(rows[0].remind).toEqual(['30m']);
  expect(await defaultReminders()).toEqual(['30m']);
});

it('saving an outing copies what the reminder and the calendar need', async () => {
  await saveEvent(makeEvent({ id: 'oa:1', title: 'Atelier' }));
  expect(rows[0]).toMatchObject({ user_id: 'u1', event_id: 'oa:1', title: 'Atelier', commune: 'Houilles', source_url: 'https://ex.org/e' });
  expect(await isSaved('oa:1')).toBe(true);
  await unsaveEvent('oa:1');
  expect(await isSaved('oa:1')).toBe(false);
});

it('pendingFeedback lists finished saved outings not yet answered', async () => {
  await saveEvent(makeEvent({ id: 'past', ends_at: '2026-12-05T11:00:00Z' }));
  await saveEvent(makeEvent({ id: 'future', ends_at: '2026-12-20T11:00:00Z' }));
  const p = await pendingFeedback(new Date('2026-12-12T10:00:00Z'));
  expect(p.map((r) => r.event_id)).toEqual(['past']);
  await answerFeedback(p[0].id, true, 'bien');
  expect(rows.find((r) => r.event_id === 'past')).toMatchObject({ attended: true, rating: 'bien' });
  expect(mockLog).toHaveBeenCalledWith('attended', 'past');
  expect(await pendingFeedback(new Date('2026-12-12T10:00:00Z'))).toEqual([]);
});

it('listSaved returns all saved outings', async () => {
  await saveEvent(makeEvent({ id: 'a' }));
  await saveEvent(makeEvent({ id: 'b' }));
  expect((await listSaved()).map((r) => r.event_id)).toEqual(['a', 'b']);
});

it('saving copies the kind of outing (for badges), and still works before the database knows that column', async () => {
  await saveEvent(makeEvent({ id: 'e1', category: 'culture' }));
  expect(rows[0].category).toBe('culture');
  mockState.oldDb = true;
  await saveEvent(makeEvent({ id: 'e2', category: 'nature' }));
  expect(rows[1].event_id).toBe('e2');
  expect(rows[1].category).toBeUndefined();
});

it('without network, Mes sorties shows the last known list', async () => {
  await saveEvent(makeEvent({ id: 'e1', title: 'Conte' }));
  expect((await listSaved()).map((r) => r.title)).toEqual(['Conte']);
  mockState.offline = true;
  expect((await listSaved()).map((r) => r.title)).toEqual(['Conte']);
});

it('the offline copy belongs to one account: signed out or another account never sees it', async () => {
  await saveEvent(makeEvent({ id: 'e1', title: 'Conte' }));
  await listSaved();
  mockState.offline = true;
  mockState.uid = null;
  expect(await listSaved()).toEqual([]);
  mockState.uid = 'u2';
  expect(await listSaved()).toEqual([]);
  mockState.uid = 'u1';
  expect((await listSaved()).map((r) => r.title)).toEqual(['Conte']);
});
