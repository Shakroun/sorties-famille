import { childAges, nextDaysWindow, weekendWindow } from '../src/lib/dates';

describe('weekendWindow', () => {
  it('on Wednesday gives the coming Saturday 00:00 → Sunday 23:59:59 Paris', () => {
    const w = weekendWindow(new Date('2026-12-02T12:00:00Z'));
    expect(w.from.toISOString()).toBe('2026-12-04T23:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-12-06T22:59:59.000Z');
  });

  it('on Sunday afternoon stays on the current weekend (ends Sunday night)', () => {
    const w = weekendWindow(new Date('2026-12-06T14:00:00Z'));
    expect(w.to.toISOString()).toBe('2026-12-06T22:59:59.000Z');
  });

  it('includes an event on Sunday 23:30 Paris (Monday in UTC)', () => {
    const w = weekendWindow(new Date('2026-12-02T12:00:00Z'));
    const t = new Date('2026-12-06T22:30:00Z');
    expect(t >= w.from && t <= w.to).toBe(true);
  });

  it('handles summer time (UTC+2)', () => {
    const w = weekendWindow(new Date('2026-07-01T12:00:00Z'));
    expect(w.from.toISOString()).toBe('2026-07-03T22:00:00.000Z');
  });
});

describe('nextDaysWindow', () => {
  it('spans 14 days from now by default', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    const w = nextDaysWindow(now);
    expect(w.from).toEqual(now);
    expect(w.to.getTime() - now.getTime()).toBe(14 * 24 * 3600 * 1000);
  });
});

describe('childAges', () => {
  it('computes ages from birth years', () => {
    expect(childAges([2019, 2022], new Date('2026-12-03'))).toEqual([7, 4]);
  });
});

describe('fullDay / stubParts', () => {
  it('formats a full French day in Paris time', () => {
    const { fullDay, stubParts } = require('../src/lib/dates');
    expect(fullDay('2026-12-06T22:30:00Z')).toBe('Dimanche 6 décembre');
    expect(stubParts('2026-12-05T09:00:00Z')).toEqual({ weekday: 'sam.', day: '5', month: 'déc.' });
  });
});

describe('weekendWindow on Sunday afternoon', () => {
  it("starts now, so Saturday's finished outings are not shown", () => {
    const now = new Date('2026-12-06T14:00:00Z');
    const w = weekendWindow(now);
    expect(w.from.toISOString()).toBe(now.toISOString());
    expect(w.to.toISOString()).toBe('2026-12-06T22:59:59.000Z');
  });
});
