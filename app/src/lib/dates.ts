import { addDays } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

export const TZ = 'Europe/Paris';

export type Window = { from: Date; to: Date };

/** Jour de la semaine à Paris : 1 = lundi … 7 = dimanche. */
export function parisWeekday(d: Date): number {
  return Number(formatInTimeZone(d, TZ, 'i'));
}

function parisDay(d: Date): string {
  return formatInTimeZone(d, TZ, 'yyyy-MM-dd');
}

/** Week-end à venir (ou en cours si on est samedi/dimanche), du samedi 00:00 au dimanche 23:59:59, heure de Paris. */
export function weekendWindow(now: Date): Window {
  const wd = parisWeekday(now);
  const offset = wd === 7 ? -1 : 6 - wd;
  const noonToday = fromZonedTime(`${parisDay(now)}T12:00:00`, TZ);
  const saturday = parisDay(addDays(noonToday, offset));
  const sunday = parisDay(addDays(noonToday, offset + 1));
  return {
    from: fromZonedTime(`${saturday}T00:00:00`, TZ),
    to: fromZonedTime(`${sunday}T23:59:59`, TZ),
  };
}

export function nextDaysWindow(now: Date, days = 14): Window {
  return { from: now, to: new Date(now.getTime() + days * 24 * 3600 * 1000) };
}

export function childAges(birthYears: number[], today: Date): number[] {
  const y = Number(formatInTimeZone(today, TZ, 'yyyy'));
  return birthYears.map((b) => y - b);
}

/** Libellé court en français, ex. « Sam. 6 déc. ». */
export function shortDay(iso: string): string {
  const d = new Date(iso);
  const days = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
  const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const day = Number(formatInTimeZone(d, TZ, 'd'));
  const month = Number(formatInTimeZone(d, TZ, 'M'));
  return `${days[parisWeekday(d) - 1]} ${day} ${months[month - 1]}`;
}

export function hourLabel(iso: string): string {
  return formatInTimeZone(new Date(iso), TZ, "HH'h'mm");
}
