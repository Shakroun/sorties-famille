import { applyFilters, matchesQuery } from '../src/lib/filters';
import { todayWindow, tomorrowWindow } from '../src/lib/dates';
import { makeEvent } from '../test-utils/makeEvent';

it('search ignores accents and case, and looks in title, description, place and town', () => {
  const e = makeEvent({ title: 'Marché de Noël des enfants', summary: 'Balades à poney', organizer: 'Médiathèque', commune: 'Houilles' });
  expect(matchesQuery(e, 'noel')).toBe(true);
  expect(matchesQuery(e, 'PONEY')).toBe(true);
  expect(matchesQuery(e, 'mediatheque')).toBe(true);
  expect(matchesQuery(e, 'houilles noël')).toBe(true);   // tous les mots
  expect(matchesQuery(e, 'noël cirque')).toBe(false);
  expect(matchesQuery(e, '   ')).toBe(true);
});

it('filters combine: category, free only, and words', () => {
  const list = [
    makeEvent({ id: 'a', title: 'Conte de Noël', category: 'culture', is_free: true }),
    makeEvent({ id: 'b', title: 'Atelier Noël', category: 'atelier', is_free: false, price_min: 5 }),
    makeEvent({ id: 'c', title: 'Conte du soir', category: 'culture', is_free: null }),
  ];
  const ids = (f: any) => applyFilters(list, f).map((e) => e.id);
  expect(ids({})).toEqual(['a', 'b', 'c']);
  expect(ids({ freeOnly: true })).toEqual(['a']);
  expect(ids({ category: 'culture' })).toEqual(['a', 'c']);
  expect(ids({ query: 'noel' })).toEqual(['a', 'b']);
  expect(ids({ query: 'noel', category: 'atelier', freeOnly: true })).toEqual([]);
});

it('today = from now until midnight in Paris; tomorrow = the whole next Paris day', () => {
  const now = new Date('2026-12-09T15:30:00Z'); // mercredi 16h30 à Paris
  const t = todayWindow(now);
  expect(t.from).toEqual(now);
  expect(t.to.toISOString()).toBe('2026-12-09T22:59:59.000Z');
  const d = tomorrowWindow(now);
  expect(d.from.toISOString()).toBe('2026-12-09T23:00:00.000Z');
  expect(d.to.toISOString()).toBe('2026-12-10T22:59:59.000Z');
});

it('late evening in Paris: "today" still ends at Paris midnight, not UTC midnight', () => {
  const now = new Date('2026-12-09T23:30:00Z'); // jeudi 0h30 à Paris
  expect(todayWindow(now).to.toISOString()).toBe('2026-12-10T22:59:59.000Z');
});
