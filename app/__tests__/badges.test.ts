import { computeBadges } from '../src/lib/badges';

const NOW = new Date('2026-12-20T12:00:00Z');
const out = (i: number, o: any = {}) => ({
  id: i, event_id: `e${i}`, title: `Sortie ${i}`, starts_at: '2026-12-06T13:00:00Z', ends_at: '2026-12-06T15:00:00Z',
  address: null, commune: 'Houilles', source_url: null, attended: null, rating: null, remind: [], category: 'atelier', ...o,
});
const get = (b: any[], id: string) => b.find((x) => x.id === id);

it('no outing yet: every badge is still to win, with its progress', () => {
  const b = computeBadges([], NOW);
  expect(b.every((x) => !x.earned)).toBe(true);
  expect(get(b, 'first').progress).toBe('0/1');
});

it('past outings count unless the family said they did not go; future ones do not count', () => {
  const b = computeBadges([
    out(1), out(2, { attended: false }), out(3, { starts_at: '2099-01-01T10:00:00Z', ends_at: '2099-01-01T12:00:00Z' }),
  ], NOW);
  expect(get(b, 'first').earned).toBe(true);
  expect(get(b, 'artists').progress).toBe('1/3');
});

it('5 outings this month (Paris time) earn the monthly badge; last month does not count', () => {
  const list = [1, 2, 3, 4].map((i) => out(i)).concat([out(5, { starts_at: '2026-11-30T23:30:00Z', ends_at: '2026-12-01T00:30:00Z' })]);
  expect(get(computeBadges(list, NOW), 'month').earned).toBe(true);  // 30/11 23h30 UTC = 1er décembre 0h30 à Paris
  expect(get(computeBadges(list.slice(0, 4), NOW), 'month').progress).toBe('4/5');
});

it('three outings of a kind earn its badge (libraries = culture)', () => {
  const b = computeBadges([1, 2, 3].map((i) => out(i, { category: 'culture' })), NOW);
  expect(get(b, 'libraries').earned).toBe(true);
  expect(get(b, 'libraries').name).toBe('Explorateurs de médiathèques');
  expect(get(b, 'artists').earned).toBe(false);
});

it('an outing late on 30 November in Paris counts for November, not December', () => {
  const list = [1, 2, 3, 4].map((i) => out(i)).concat([out(5, { starts_at: '2026-11-30T21:30:00Z', ends_at: '2026-11-30T22:30:00Z' })]);
  expect(get(computeBadges(list, NOW), 'month').progress).toBe('4/5');
});
