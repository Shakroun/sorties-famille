import { googleCalendarUrl, icsContent } from '../src/lib/calendar';
import { makeEvent } from '../test-utils/makeEvent';

const APP = 'https://sortiesenfamille.github.io';
const e = makeEvent({ id: 'oa:1', title: 'Atelier peinture', starts_at: '2026-12-12T13:00:00Z', ends_at: '2026-12-12T15:00:00Z', address: '1 rue de Paris', postcode: '78800', commune: 'Houilles', source_url: 'https://ex.org/e' });

it('Google Calendar link is prefilled with title, UTC dates, address and links in the description', () => {
  const u = new URL(googleCalendarUrl(e, APP));
  expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(u.searchParams.get('action')).toBe('TEMPLATE');
  expect(u.searchParams.get('text')).toBe('Atelier peinture');
  expect(u.searchParams.get('dates')).toBe('20261212T130000Z/20261212T150000Z');
  expect(u.searchParams.get('location')).toBe('1 rue de Paris, 78800 Houilles');
  expect(u.searchParams.get('details')).toContain('https://sortiesenfamille.github.io/event/oa%3A1');
  expect(u.searchParams.get('details')).toContain('https://ex.org/e');
});

it('iPhone calendar file carries a 2-hour alarm, the address and the links', () => {
  const ics = icsContent(e, APP);
  expect(ics).toContain('BEGIN:VEVENT');
  expect(ics).toContain('DTSTART:20261212T130000Z');
  expect(ics).toContain('DTEND:20261212T150000Z');
  expect(ics).toContain('SUMMARY:Atelier peinture');
  expect(ics).toContain('LOCATION:1 rue de Paris\\, 78800 Houilles');
  expect(ics).toContain('TRIGGER:-PT2H');
  expect(ics).toContain('URL:https://sortiesenfamille.github.io/event/oa%3A1');
  expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
});

it('calendar file cannot be tampered with through a scraped title', () => {
  const evil = makeEvent({ ...e, title: 'Atelier\rBEGIN:VALARM\r\nATTACH:http://x;y' });
  const ics = icsContent(evil, APP);
  const summary = ics.split('\r\n').find((l) => l.startsWith('SUMMARY:'))!;
  expect(summary).not.toMatch(/\r/);
  expect(ics.split('\r\n').filter((l) => l.startsWith('BEGIN:VALARM'))).toHaveLength(1);
  expect(summary).toContain('x\\;y');
});
