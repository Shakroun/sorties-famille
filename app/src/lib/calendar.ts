import type { EventItem } from './api';
import { safeUrl } from './safeUrl';

type Ev = Pick<EventItem, 'id' | 'title' | 'starts_at' | 'ends_at' | 'address' | 'postcode' | 'commune' | 'source_url' | 'organizer'>;

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function eventPageUrl(e: Pick<Ev, 'id'>, appUrl: string): string {
  return `${appUrl}/event/${encodeURIComponent(e.id)}`;
}

function location(e: Ev): string {
  return [e.organizer && !e.address ? e.organizer : null, e.address, [e.postcode, e.commune].filter(Boolean).join(' ')]
    .filter(Boolean).join(', ');
}

function details(e: Ev, appUrl: string): string {
  const src = safeUrl(e.source_url);
  return `Sortie trouvée avec Sorties en famille : ${eventPageUrl(e, appUrl)}` + (src ? `\nSite de l'organisateur : ${src}` : '');
}

/** Lien « Ajouter à Google Agenda » pré-rempli (l'utilisateur n'a plus qu'à enregistrer). */
export function googleCalendarUrl(e: Ev, appUrl: string): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${stamp(e.starts_at)}/${stamp(e.ends_at)}`,
    location: location(e),
    details: details(e, appUrl),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

// Retours chariot et caractères de contrôle retirés (un titre récupéré ne peut pas ajouter de lignes au fichier).
const esc = (s: string) => s
  .replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  .replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

/** Découpe les lignes à 75 caractères, comme l'exige le format iCalendar. */
function fold(line: string): string[] {
  const out: string[] = [];
  let rest = line;
  out.push(rest.slice(0, 75)); rest = rest.slice(75);
  while (rest.length) { out.push(' ' + rest.slice(0, 74)); rest = rest.slice(74); }
  return out;
}

/** Fichier .ics pour l'agenda de l'iPhone, avec un rappel 2 heures avant. */
export function icsContent(e: Ev, appUrl: string, now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sorties en famille//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id.replace(/[^A-Za-z0-9]/g, '')}@sortiesenfamille`,
    `DTSTAMP:${stamp(now.toISOString())}`,
    `DTSTART:${stamp(e.starts_at)}`,
    `DTEND:${stamp(e.ends_at)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(location(e))}`,
    `DESCRIPTION:${esc(details(e, appUrl))}`,
    `URL:${eventPageUrl(e, appUrl)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
