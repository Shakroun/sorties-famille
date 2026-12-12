import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { HomeScreen } from '../src/screens/HomeScreen';
import { DEFAULT_PREFS } from '../src/lib/prefs';

const mockFetch = jest.fn();
let mockPrefsOver: any = {};
beforeEach(() => { mockPrefsOver = {}; mockParams = {}; mockRouterReplace.mockReset(); require('@react-native-async-storage/async-storage').clear(); });
jest.mock('../src/lib/api', () => ({ fetchEvents: (...a: any[]) => mockFetch(...a) }));
jest.mock('../src/lib/prefs', () => {
  const real = jest.requireActual('../src/lib/prefs');
  return { ...real, loadPrefs: async () => ({ ...real.DEFAULT_PREFS, place: { label: 'Houilles', lat: 48.9, lon: 2.1 }, ...mockPrefsOver }) };
});
jest.mock('../src/components/FeedbackCard', () => ({ FeedbackCard: () => null }));
jest.mock('../src/components/EventsMap', () => ({
  EventsMap: ({ events, center }: any) => { const { Text: T } = require('react-native'); return <T>{`Carte : ${events.length} sorties autour de ${center.label}`}</T>; },
}));
jest.mock('../src/lib/activity', () => ({ logActivity: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }) } } }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn() }));
jest.mock('../src/components/GoogleButton', () => ({ GoogleButton: () => null }));
let mockParams: any = {};
const mockRouterReplace = jest.fn();
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { push: jest.fn(), replace: (...a: any[]) => mockRouterReplace(...a) }, Stack: { Screen: () => null }, useLocalSearchParams: () => mockParams }));

it('empty list shows widen button and refetches with radius+20', async () => {
  mockFetch.mockResolvedValue([]);
  await render(<HomeScreen />);
  const btn = await screen.findByText(`Élargir à ${DEFAULT_PREFS.radiusKm + 20} km`);
  await fireEvent.press(btn);
  await waitFor(() => expect(mockFetch).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), 50));
});

it('shows the last known outings instantly, then refreshes them', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const { makeEvent } = require('../test-utils/makeEvent');
  const { cacheKey } = require('../src/lib/eventsCache');
  const place = { label: 'Houilles', lat: 48.9, lon: 2.1 };
  await AsyncStorage.setItem(cacheKey('weekend', place, 30), JSON.stringify([makeEvent({ id: 'old', title: 'Sortie déjà connue', starts_at: '2099-01-03T10:00:00Z', ends_at: '2099-01-03T12:00:00Z' })]));
  let resolve: (v: any) => void = () => undefined;
  mockFetch.mockImplementation(() => new Promise((r) => { resolve = r; }));
  await render(<HomeScreen />);
  expect(await screen.findByText('Sortie déjà connue')).toBeTruthy();
  const { act } = require('@testing-library/react-native');
  await act(async () => { resolve([makeEvent({ id: 'new', title: 'Sortie toute fraîche' })]); });
  expect(await screen.findByText('Sortie toute fraîche')).toBeTruthy();
  expect(screen.queryByText('Sortie déjà connue')).toBeNull();
});

it('offers Today and Tomorrow, and asks for the right dates', async () => {
  mockFetch.mockResolvedValue([]);
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText("Aujourd'hui"));
  expect(await screen.findByText("Aujourd'hui près de chez vous")).toBeTruthy();
  const win = mockFetch.mock.calls[mockFetch.mock.calls.length - 1][1];
  expect(win.to.getTime() - win.from.getTime()).toBeLessThanOrEqual(24 * 3600 * 1000);
  await fireEvent.press(screen.getByText('Demain'));
  expect(await screen.findByText('Demain près de chez vous')).toBeTruthy();
});

it('search box and the Free chip narrow the list; clearing the search brings everything back', async () => {
  const { makeEvent } = require('../test-utils/makeEvent');
  mockFetch.mockResolvedValue([
    makeEvent({ id: 'a', title: 'Conte de Noël', is_free: true }),
    makeEvent({ id: 'b', title: 'Balade à poney', is_free: false, price_min: 6 }),
  ]);
  await render(<HomeScreen />);
  await screen.findByText('Balade à poney');
  await fireEvent.changeText(screen.getByPlaceholderText('Rechercher : Noël, poney, conte…'), 'poney');
  expect(screen.queryByText('Conte de Noël')).toBeNull();
  expect(screen.getByText('Balade à poney')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('Rechercher : Noël, poney, conte…'), 'cirque');
  expect(await screen.findByText('Aucune sortie pour « cirque »')).toBeTruthy();
  await fireEvent.press(screen.getByText('Effacer la recherche'));
  expect(await screen.findByText('Conte de Noël')).toBeTruthy();
  await fireEvent.press(screen.getByText('🆓 Gratuit'));
  expect(screen.queryByText('Balade à poney')).toBeNull();
  expect(screen.getByText('Conte de Noël')).toBeTruthy();
});

it('saved places appear as one-tap switches and the list follows the chosen place', async () => {
  mockPrefsOver = { places: [{ name: 'Chez mamie', label: 'Rouen', lat: 49.44, lon: 1.1 }] };
  mockFetch.mockResolvedValue([]);
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText('📍 Chez mamie'));
  await waitFor(() => expect(mockFetch.mock.calls[mockFetch.mock.calls.length - 1][0].place).toMatchObject({ label: 'Rouen' }));
  expect(await screen.findByText(/Autour de Rouen/)).toBeTruthy();
  await fireEvent.press(screen.getByText('🏠 Houilles'));
  await waitFor(() => expect(mockFetch.mock.calls[mockFetch.mock.calls.length - 1][0].place).toMatchObject({ label: 'Houilles' }));
});

it('no saved places: no place switch is shown', async () => {
  mockFetch.mockResolvedValue([]);
  await render(<HomeScreen />);
  await screen.findByText(/Autour de Houilles/);
  expect(screen.queryByText('🏠 Houilles')).toBeNull();
});

it('Map view shows the same (filtered) outings around the chosen place, and back to the list', async () => {
  const { makeEvent } = require('../test-utils/makeEvent');
  mockFetch.mockResolvedValue([
    makeEvent({ id: 'a', title: 'Conte de Noël', is_free: true }),
    makeEvent({ id: 'b', title: 'Balade à poney', is_free: false, price_min: 6 }),
  ]);
  await render(<HomeScreen />);
  await screen.findByText('Balade à poney');
  await fireEvent.press(screen.getByText('🆓 Gratuit'));
  await fireEvent.press(screen.getByText('🗺️ Carte'));
  expect(await screen.findByText('Carte : 1 sorties autour de Houilles')).toBeTruthy();
  expect(screen.queryByText('Conte de Noël')).toBeNull();
  await fireEvent.press(screen.getByText('📋 Liste'));
  expect(await screen.findByText('Conte de Noël')).toBeTruthy();
});

it('a shared link (/?sortie=…) opens that outing directly', async () => {
  mockParams = { sortie: 'oa:1' };
  mockFetch.mockResolvedValue([]);
  await render(<HomeScreen />);
  await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith({ pathname: '/event/[id]', params: { id: 'oa:1', from: 'share' } }));
});
