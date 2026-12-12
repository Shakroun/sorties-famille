import type { EventItem } from './api';

/** Minuscules, sans accents : « Noël » et « noel » se valent. */
export function normalize(s: string | null | undefined): string {
  return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').toLowerCase();
}

/** Tous les mots tapés doivent se trouver dans le titre, la description, le lieu ou la commune. */
export function matchesQuery(e: Pick<EventItem, 'title' | 'summary' | 'organizer' | 'commune'>, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = normalize([e.title, e.summary, e.organizer, e.commune].join(' '));
  return words.every((w) => hay.includes(w));
}

export type Filters = { category?: string | null; freeOnly?: boolean; query?: string };

export function applyFilters<T extends EventItem>(events: T[], f: Filters): T[] {
  return events.filter((e) =>
    (!f.category || e.category === f.category)
    && (!f.freeOnly || e.is_free === true)
    && matchesQuery(e, f.query ?? ''));
}
