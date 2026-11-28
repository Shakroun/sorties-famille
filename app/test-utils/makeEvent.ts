import type { EventItem } from '../src/lib/api';

export function makeEvent(over: Partial<EventItem> = {}): EventItem {
  return {
    id: 'oa:1', source: 'openagenda', title: 'Atelier peinture', summary: 'Peinture pour petits',
    starts_at: '2026-12-05T09:00:00Z', ends_at: '2026-12-05T11:00:00Z',
    address: '1 rue de Paris', commune: 'Houilles', postcode: '78800',
    price_min: null, is_free: null, age_min: null, age_max: null,
    category: 'atelier', organizer: 'Médiathèque', is_municipal: false,
    source_url: 'https://ex.org/e', image_url: null, event_lat: 48.92, event_lon: 2.18, distance_km: 2.1,
    ...over,
  };
}
