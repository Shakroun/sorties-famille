import { groupByPlace } from '../src/lib/mapPins';
import { makeEvent } from '../test-utils/makeEvent';

it('outings at the same place share one pin, soonest first; other places get their own pin', () => {
  const pins = groupByPlace([
    makeEvent({ id: 'b', event_lat: 48.92001, event_lon: 2.18001, starts_at: '2026-12-13T10:00:00Z' }),
    makeEvent({ id: 'a', event_lat: 48.92, event_lon: 2.18, starts_at: '2026-12-12T10:00:00Z' }),
    makeEvent({ id: 'c', event_lat: 48.95, event_lon: 2.2 }),
  ]);
  expect(pins).toHaveLength(2);
  const shared = pins.find((p) => p.events.length === 2)!;
  expect(shared.events.map((e) => e.id)).toEqual(['a', 'b']);
});

it('outings without coordinates are left out of the map', () => {
  expect(groupByPlace([makeEvent({ event_lat: null as any, event_lon: null as any })])).toEqual([]);
});
