import { formatInTimeZone } from 'date-fns-tz';
import { TZ } from './dates';
import type { SavedOuting } from './saved';

export type Badge = { id: string; emoji: string; name: string; earned: boolean; progress: string };

type Rule = { id: string; emoji: string; name: string; goal: number; count: (done: SavedOuting[], now: Date) => number };

const ofKind = (cat: string) => (done: SavedOuting[]) => done.filter((s) => s.category === cat).length;
const month = (iso: string | Date) => formatInTimeZone(new Date(iso), TZ, 'yyyy-MM');

const RULES: Rule[] = [
  { id: 'first', emoji: '🌟', name: 'Première sortie', goal: 1, count: (d) => d.length },
  { id: 'month', emoji: '🏅', name: '5 sorties ce mois-ci', goal: 5, count: (d, now) => d.filter((s) => month(s.starts_at) === month(now)).length },
  { id: 'artists', emoji: '🎨', name: 'Petits artistes', goal: 3, count: ofKind('atelier') },
  { id: 'libraries', emoji: '📚', name: 'Explorateurs de médiathèques', goal: 3, count: ofKind('culture') },
  { id: 'shows', emoji: '🎭', name: 'Fans de spectacles', goal: 3, count: ofKind('spectacle') },
  { id: 'nature', emoji: '🌳', name: 'Aventuriers nature', goal: 3, count: ofKind('nature') },
  { id: 'party', emoji: '🎉', name: 'Rois de la fête', goal: 3, count: ofKind('fete') },
];

/** Sorties « faites » : passées, sauf si la famille a répondu qu'elle n'y était pas allée. */
export function computeBadges(saved: SavedOuting[], now = new Date()): Badge[] {
  const done = saved.filter((s) => new Date(s.ends_at) < now && s.attended !== false);
  return RULES.map((r) => {
    const n = Math.min(r.count(done, now), r.goal);
    return { id: r.id, emoji: r.emoji, name: r.name, earned: n >= r.goal, progress: `${n}/${r.goal}` };
  });
}
