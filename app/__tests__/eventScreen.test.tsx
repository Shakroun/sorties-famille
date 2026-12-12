import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { EventScreen } from '../src/screens/EventScreen';
import { makeEvent } from '../test-utils/makeEvent';

const mockLog = jest.fn();
const mockInsert = jest.fn();
jest.mock('../src/lib/api', () => ({ fetchEvent: async () => require('../test-utils/makeEvent').makeEvent() }));
jest.mock('../src/lib/supabase', () => ({
  supabase: { from: () => ({ insert: (...a: any[]) => mockInsert(...a) }), auth: { getUser: async () => ({ data: { user: null } }) } },
}));
const mockSave = jest.fn().mockResolvedValue(undefined);
const mockUnsave = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/lib/saved', () => ({ isSaved: async () => false, saveEvent: (...a: any[]) => mockSave(...a), unsaveEvent: (...a: any[]) => mockUnsave(...a) }));
jest.mock('../src/lib/activity', () => {
  const real = jest.requireActual('../src/lib/activity');
  return { ...real, logActivity: (...a: any[]) => mockLog(...a) };
});

beforeEach(() => { mockLog.mockReset(); mockInsert.mockReset(); });

it('opening event with from=weekly logs weekly_click', async () => {
  await render(<EventScreen id="oa:1" from="weekly" />);
  await screen.findByText('Atelier peinture');
  expect(mockLog).toHaveBeenCalledWith('weekly_click', 'oa:1');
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

it('"Je garde" saves the outing and the button switches to "Gardée"', async () => {
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('⭐ Je garde'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'oa:1' })));
  expect(await screen.findByText('⭐ Gardée dans mes sorties')).toBeTruthy();
  expect(screen.queryByText("J'y suis allé")).toBeNull();
});

it('"Ajouter à mon agenda" opens a prefilled Google Calendar event', async () => {
  const { Linking } = require('react-native');
  const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await render(<EventScreen id="oa:1" />);
  await fireEvent.press(await screen.findByText('📅 Ajouter à mon agenda'));
  expect(spy.mock.calls.some(([u]: any) => String(u).startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'))).toBe(true);
});
