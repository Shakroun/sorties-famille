import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { EventScreen } from '../src/screens/EventScreen';
import { makeEvent } from '../test-utils/makeEvent';

const mockLog = jest.fn();
const mockInsert = jest.fn();
let mockOver: any = {};
jest.mock('../src/lib/api', () => ({ fetchEvent: async () => require('../test-utils/makeEvent').makeEvent(mockOver) }));
jest.mock('../src/lib/supabase', () => ({
  supabase: { from: () => ({ insert: (...a: any[]) => mockInsert(...a) }), auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) } },
}));
const mockSave = jest.fn().mockResolvedValue(undefined);
const mockUnsave = jest.fn().mockResolvedValue(undefined);
const mockSetRem = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/lib/saved', () => ({
  getSaved: async () => null,
  saveEvent: (...a: any[]) => mockSave(...a),
  unsaveEvent: (...a: any[]) => mockUnsave(...a),
  setReminders: (...a: any[]) => mockSetRem(...a),
  defaultReminders: async () => ['2h'],
  REMIND_CODES: ['30m', '1h', '2h', '3h', 'veille'],
}));
jest.mock('../src/lib/activity', () => {
  const real = jest.requireActual('../src/lib/activity');
  return { ...real, logActivity: (...a: any[]) => mockLog(...a) };
});

beforeEach(() => { mockLog.mockReset(); mockInsert.mockReset(); mockOver = {}; });

it('opening event with from=weekly logs weekly_click', async () => {
  await render(<EventScreen id="oa:1" from="weekly" />);
  await screen.findByText('Atelier peinture');
  expect(mockLog).toHaveBeenCalledWith('weekly_click', 'oa:1');
});

it('reports are filed under the signed-in user id (one per person)', async () => {
  const { reportEvent } = jest.requireActual('../src/lib/activity');
  mockInsert.mockResolvedValueOnce({ error: null });
  await reportEvent('oa:1', 'annule');
  expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ device_id: 'u1' }));
});

it('report twice returns deja_signale', async () => {
  const { reportEvent } = jest.requireActual('../src/lib/activity');
  mockInsert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: '23505' } });
  expect(await reportEvent('oa:1', 'annule')).toBe('ok');
  expect(await reportEvent('oa:1', 'annule')).toBe('deja_signale');
});

it('pressing source button logs source_click', async () => {
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText("Voir sur le site de l'organisateur"));
  await waitFor(() => expect(mockLog).toHaveBeenCalledWith('source_click', 'oa:1'));
});

it('"Ça nous tente !" saves the outing with the default reminder and becomes "On y vaaaa !"', async () => {
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('😍 Ça nous tente !'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'oa:1' }), ['2h']));
  expect(await screen.findByText('💛 On y vaaaa !')).toBeTruthy();
  expect(screen.getByText('🔔 Me prévenir :')).toBeTruthy();
});

it('several reminders can be ticked at once', async () => {
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('😍 Ça nous tente !'));
  await fireEvent.press(await screen.findByText('la veille au soir'));
  await waitFor(() => expect(mockSetRem).toHaveBeenLastCalledWith('oa:1', ['2h', 'veille']));
  await fireEvent.press(screen.getByText('30 min avant'));
  await waitFor(() => expect(mockSetRem).toHaveBeenLastCalledWith('oa:1', ['30m', '2h', 'veille']));
  await fireEvent.press(screen.getByText('2 h avant'));
  await waitFor(() => expect(mockSetRem).toHaveBeenLastCalledWith('oa:1', ['30m', 'veille']));
});

it('"Ajouter à mon agenda" opens a prefilled Google Calendar event', async () => {
  const { Linking } = require('react-native');
  const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('📅 Ajouter à mon agenda'));
  expect(spy.mock.calls.some(([u]: any) => String(u).startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'))).toBe(true);
});

it('a dangerous link from a source (javascript:) is never opened', async () => {
  const api = require('../src/lib/api');
  const original = api.fetchEvent;
  api.fetchEvent = async () => ({ ...require('../test-utils/makeEvent').makeEvent(), source_url: 'javascript:alert(1)' });
  const { Linking } = require('react-native');
  const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<EventScreen id="oa:1" />);
  await screen.findByText('Atelier peinture');
  expect(screen.queryByText("Voir sur le site de l'organisateur")).toBeNull();
  expect(spy).not.toHaveBeenCalledWith('javascript:alert(1)');
  api.fetchEvent = original;
});

it('booking required: clearly said, with a button to book online', async () => {
  const { Linking } = require('react-native');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockOver = { booking_required: true, booking_url: 'https://billetterie.ville.fr/atelier' };
  await render(<EventScreen id="oa:1" />);
  expect(await screen.findByText('Réservation obligatoire')).toBeTruthy();
  await fireEvent.press(screen.getByText('Réserver en ligne'));
  expect(open).toHaveBeenCalledWith('https://billetterie.ville.fr/atelier');
});

it('a dangerous booking link is never offered', async () => {
  mockOver = { booking_required: true, booking_url: 'javascript:alert(1)' };
  await render(<EventScreen id="oa:1" />);
  expect(await screen.findByText('Réservation obligatoire')).toBeTruthy();
  expect(screen.queryByText('Réserver en ligne')).toBeNull();
});

it('shows how many families liked it', async () => {
  mockOver = { likes: 4 };
  await render(<EventScreen id="oa:1" />);
  expect(await screen.findByText('😊 4 familles ont aimé')).toBeTruthy();
});
