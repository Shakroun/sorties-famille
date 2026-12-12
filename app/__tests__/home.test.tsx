import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { HomeScreen } from '../src/screens/HomeScreen';
import { DEFAULT_PREFS } from '../src/lib/prefs';

const mockFetch = jest.fn();
jest.mock('../src/lib/api', () => ({ fetchEvents: (...a: any[]) => mockFetch(...a) }));
jest.mock('../src/lib/prefs', () => {
  const real = jest.requireActual('../src/lib/prefs');
  return { ...real, loadPrefs: async () => ({ ...real.DEFAULT_PREFS, place: { label: 'Houilles', lat: 48.9, lon: 2.1 } }) };
});
jest.mock('../src/components/FeedbackCard', () => ({ FeedbackCard: () => null }));
jest.mock('../src/lib/activity', () => ({ logActivity: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }) } } }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn() }));
jest.mock('../src/components/GoogleButton', () => ({ GoogleButton: () => null }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { push: jest.fn() }, Stack: { Screen: () => null } }));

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
