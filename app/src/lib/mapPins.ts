import type { EventItem } from './api';

export type Pin = { lat: number; lon: number; events: EventItem[] };

/** Une épingle par lieu (à ~10 m près) : les sorties d'une même médiathèque partagent la même épingle. */
export function groupByPlace(events: EventItem[]): Pin[] {
  const pins = new Map<string, Pin>();
  for (const e of events) {
    if (typeof e.event_lat !== 'number' || typeof e.event_lon !== 'number') continue;
    const key = `${e.event_lat.toFixed(4)},${e.event_lon.toFixed(4)}`;
    const pin = pins.get(key) ?? { lat: e.event_lat, lon: e.event_lon, events: [] };
    pin.events.push(e);
    pins.set(key, pin);
  }
  for (const pin of pins.values()) pin.events.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return [...pins.values()];
}
