import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { EventScreen } from '../src/screens/EventScreen';
import { makeEvent } from '../test-utils/makeEvent';

const mockLog = jest.fn();
const mockInsert = jest.fn();
let mockOver: any = {};
jest.mock('../src/lib/api', () => ({ fetchEvent: async () => require('../test-utils/makeEvent').makeEvent(mockOver) }));
let mockSession: any = { user: { id: 'u1' } };
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    from: () => ({ insert: (...a: any[]) => mockInsert(...a) }),
    auth: {
      getUser: async () => ({ data: { user: mockSession?.user ?? null } }),
      getSession: async () => ({ data: { session: mockSession } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
}));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...a: any[]) => mockReplace(...a), push: jest.fn() } }));
jest.mock('../src/components/GoogleButton', () => ({
  GoogleButton: ({ onSignedIn }: any) => { const { Text: T } = require('react-native'); return <T onPress={onSignedIn}>Bouton Google</T>; },
}));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn().mockResolvedValue(undefined) }));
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

beforeEach(() => { mockLog.mockReset(); mockInsert.mockReset(); mockOver = {}; mockSession = { user: { id: 'u1' } }; mockReplace.mockReset(); mockSave.mockClear(); delete (globalThis as any).navigator.share; require('@react-native-async-storage/async-storage').clear(); });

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

it('Share without a phone share sheet offers WhatsApp, SMS and copy, with the outing link in the message', async () => {
  const { Linking } = require('react-native');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('📤 Partager'));
  expect(screen.getByText('SMS')).toBeTruthy();
  expect(screen.getByText('Copier le lien')).toBeTruthy();
  await fireEvent.press(screen.getByText('WhatsApp'));
  const url = open.mock.calls[open.mock.calls.length - 1][0] as string;
  expect(url.startsWith('https://wa.me/?text=')).toBe(true);
  expect(decodeURIComponent(url)).toContain('/?sortie=oa%3A1');
  expect(mockLog).toHaveBeenCalledWith('share', 'oa:1');
});

it('opened from a shared link by someone not signed in: the outing is shown with a Google sign-in invitation', async () => {
  mockSession = null;
  await render(<EventScreen id="oa:1" from="share" />);
  expect(await screen.findByText('Atelier peinture')).toBeTruthy();
  expect(screen.getByText(/On vous a partagé cette sortie/)).toBeTruthy();
  expect(screen.getByText('Bouton Google')).toBeTruthy();
  expect(mockLog).toHaveBeenCalledWith('share_open', 'oa:1');
});

it('not signed in: "Ça nous tente" asks to sign in instead of pretending to save', async () => {
  mockSession = null;
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('😍 Ça nous tente !'));
  expect(mockSave).not.toHaveBeenCalled();
  expect(screen.queryByText('💛 On y vaaaa !')).toBeNull();
  expect(screen.getByText('Bouton Google')).toBeTruthy();
});

it('after signing in from a shared outing: preferences first, then straight back to this outing', async () => {
  mockSession = null;
  await render(<EventScreen id="oa:1" from="share" />);
  await fireEvent.press(await screen.findByText('Bouton Google'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/preferences'));
  const { takeReturnTo } = require('../src/lib/returnTo');
  expect(await takeReturnTo()).toBe('/event/oa%3A1');
  expect(await takeReturnTo()).toBeNull();
});
