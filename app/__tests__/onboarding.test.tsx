import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { HomeScreen } from '../src/screens/HomeScreen';

let mockSession: any = null;
const mockReplace = jest.fn();
const mockOnSignedIn = jest.fn().mockResolvedValue(undefined);
let mockAuthListener: any = null;
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: mockSession } }),
  onAuthStateChange: (cb: any) => { mockAuthListener = cb; return { data: { subscription: { unsubscribe: () => undefined } } }; },
} } }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: (...a: any[]) => mockOnSignedIn(...a) }));
jest.mock('../src/lib/api', () => ({ fetchEvents: async () => [] }));
jest.mock('../src/components/FeedbackCard', () => ({ FeedbackCard: () => null }));
jest.mock('../src/lib/activity', () => ({ logActivity: jest.fn() }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { replace: (...a: any[]) => mockReplace(...a), push: jest.fn() }, Stack: { Screen: () => null }, useLocalSearchParams: () => ({}) }));
jest.mock('../src/components/GoogleButton', () => ({
  GoogleButton: ({ onSignedIn }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => { mockSession = { user: { id: 'u1' } }; onSignedIn(); }}><T>Se connecter avec Google</T></P>;
  },
}));

beforeEach(() => { mockSession = null; mockReplace.mockClear(); mockOnSignedIn.mockClear(); AsyncStorage.clear(); });

it('first screen is the Google sign-in, before anything else', async () => {
  await render(<HomeScreen />);
  expect(await screen.findByText('Se connecter avec Google')).toBeTruthy();
  expect(screen.queryByText('Ce week-end près de chez vous')).toBeNull();
});

it('after signing in without a saved commune, goes to the preferences', async () => {
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText('Se connecter avec Google'));
  await waitFor(() => expect(mockOnSignedIn).toHaveBeenCalled());
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/preferences'));
});

it('already signed in with a commune: shows the outings directly (sign-in only once)', async () => {
  mockSession = { user: { id: 'u1' } };
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Houilles', lat: 48.9, lon: 2.1 } }));
  await render(<HomeScreen />);
  expect(await screen.findByText('Ce week-end près de chez vous')).toBeTruthy();
  expect(screen.queryByText('Se connecter avec Google')).toBeNull();
});

it('after signing in, always goes to the preferences (prefilled if the account had some)', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Houilles', lat: 48.9, lon: 2.1 } }));
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText('Se connecter avec Google'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/preferences'));
});

it('when the user signs out, the outings disappear and the sign-in page comes back', async () => {
  mockSession = { user: { id: 'u1' } };
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Houilles', lat: 48.9, lon: 2.1 } }));
  await render(<HomeScreen />);
  expect(await screen.findByText('Ce week-end près de chez vous')).toBeTruthy();
  mockSession = null;
  const { act } = require('@testing-library/react-native');
  await act(async () => { mockAuthListener('SIGNED_OUT', null); });
  expect(await screen.findByText('Se connecter avec Google')).toBeTruthy();
  expect(screen.queryByText('Ce week-end près de chez vous')).toBeNull();
});
