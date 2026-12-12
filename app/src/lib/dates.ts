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
  const satStart = fromZonedTime(`${saturday}T00:00:00`, TZ);
  return {
    // Le dimanche après-midi, on ne montre plus ce qui est déjà terminé.
    from: now > satStart ? now : satStart,
    to: fromZonedTime(`${sunday}T23:59:59`, TZ),
  };
}

/** Aujourd'hui : de maintenant à minuit (heure de Paris). */
export function todayWindow(now: Date): Window {
  return { from: now, to: fromZonedTime(`${parisDay(now)}T23:59:59`, TZ) };
}

/** Demain : toute la journée de demain (heure de Paris). */
export function tomorrowWindow(now: Date): Window {
  const noonToday = fromZonedTime(`${parisDay(now)}T12:00:00`, TZ);
  const tomorrow = parisDay(addDays(noonToday, 1));
  return { from: fromZonedTime(`${tomorrow}T00:00:00`, TZ), to: fromZonedTime(`${tomorrow}T23:59:59`, TZ) };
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

const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « Samedi 12 décembre » (heure de Paris). */
export function fullDay(iso: string): string {
  const d = new Date(iso);
  const name = DAY_NAMES[parisWeekday(d) - 1];
  const day = Number(formatInTimeZone(d, TZ, 'd'));
  const month = MONTH_NAMES[Number(formatInTimeZone(d, TZ, 'M')) - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${day} ${month}`;
}

/** Morceaux pour la souche du ticket : « sam. », « 12 », « déc. ». */
export function stubParts(iso: string): { weekday: string; day: string; month: string } {
  const [weekday, day, month] = shortDay(iso).split(' ');
  return { weekday: weekday.toLowerCase(), day, month };
}

/** Clé de regroupement par jour (Paris). */
export function dayKey(iso: string): string {
  return formatInTimeZone(new Date(iso), TZ, 'yyyy-MM-dd');
}
