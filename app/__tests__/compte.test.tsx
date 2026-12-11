import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CompteScreen } from '../src/screens/CompteScreen';

const mockRpc = jest.fn().mockResolvedValue({ error: null });
const mockSignOut = jest.fn().mockResolvedValue({});
const mockAnon = jest.fn();
let mockSession: any = null;
const mockPush = jest.fn();
let mockSupported = true;
const mockOnSignedIn = jest.fn().mockResolvedValue(undefined);

jest.mock('../src/lib/supabase', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    auth: {
      getSession: async () => ({ data: { session: mockSession } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut: (...a: any[]) => mockSignOut(...a),
      signInAnonymously: (...a: any[]) => mockAnon(...a),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { push_subscription: mockSession ? { endpoint: 'x' } : null } }) }) }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));
jest.mock('../src/lib/push', () => ({ isPushSupported: () => mockSupported, subscribePush: (...a: any[]) => mockPush(...a) }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: (...a: any[]) => mockOnSignedIn(...a) }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { replace: jest.fn() } }));

beforeEach(() => {
  mockSession = null; mockSupported = true;
  [mockRpc, mockSignOut, mockAnon, mockPush, mockOnSignedIn].forEach((m) => m.mockClear());
  AsyncStorage.clear();
});

it('enabling notifications creates an anonymous profile, syncs prefs, then subscribes — no e-mail asked', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  mockAnon.mockImplementation(async () => { mockSession = { user: { id: 'anon-1' } }; return { data: { session: mockSession }, error: null }; });
  mockPush.mockResolvedValue({ endpoint: 'https://push.example/1' });
  await render(<CompteScreen />);
  expect(screen.queryByPlaceholderText(/e-mail/i)).toBeNull();
  await fireEvent.press(await screen.findByText('Activer les notifications'));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  expect(mockAnon).toHaveBeenCalled();
  expect(mockOnSignedIn).toHaveBeenCalled();
  expect(await screen.findByText(/Notifications activées/)).toBeTruthy();
});

it('when push is not available, explains how to install the app instead of offering the button', async () => {
  mockSupported = false;
  await render(<CompteScreen />);
  expect(await screen.findByText("Installez d'abord l'application sur votre écran d'accueil")).toBeTruthy();
  expect(screen.queryByText('Activer les notifications')).toBeNull();
});

it('refused permission shows a message and keeps the button', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  mockAnon.mockResolvedValue({ data: { session: { user: { id: 'anon-1' } } }, error: null });
  mockPush.mockResolvedValue(null);
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Activer les notifications'));
  expect(await screen.findByText(/n'ont pas été autorisées/)).toBeTruthy();
  expect(screen.getByText('Activer les notifications')).toBeTruthy();
});

it('turning off deletes the anonymous profile but keeps the prefs on the phone', async () => {
  mockSession = { user: { id: 'anon-1' } };
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2019] }));
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Ne plus recevoir la sélection'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('delete_my_account'));
  expect(mockSignOut).toHaveBeenCalled();
  expect(await AsyncStorage.getItem('prefs.v1')).not.toBeNull();
  expect(await screen.findByText('Activer les notifications')).toBeTruthy();
});

it('failed deletion keeps the profile and shows an error', async () => {
  mockSession = { user: { id: 'anon-1' } };
  mockRpc.mockResolvedValueOnce({ error: { message: 'boom' } });
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Ne plus recevoir la sélection'));
  expect(await screen.findByText(/a échoué/)).toBeTruthy();
  expect(mockSignOut).not.toHaveBeenCalled();
});

it('asks to choose a commune first when none is saved on the phone', async () => {
  mockAnon.mockResolvedValue({ data: { session: { user: { id: 'anon-1' } } }, error: null });
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Activer les notifications'));
  expect(await screen.findByText(/Choisissez d'abord votre commune/)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});
