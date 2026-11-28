import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CompteScreen } from '../src/screens/CompteScreen';

const mockRpc = jest.fn().mockResolvedValue({ error: null });
const mockSignOut = jest.fn().mockResolvedValue({});
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@b.fr' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut: (...a: any[]) => mockSignOut(...a),
      signInWithOtp: jest.fn(),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { weekly_opt_in: true } }) }) }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));
jest.mock('../src/lib/push', () => ({ isPushSupported: () => false, subscribePush: async () => null }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { replace: jest.fn() } }));

it('notifications button hidden and email notice shown when push unsupported', async () => {
  await render(<CompteScreen />);
  expect(await screen.findByText(/vous la recevrez par e-mail/)).toBeTruthy();
  expect(screen.queryByText('Activer les notifications')).toBeNull();
});

it('delete account calls rpc then clears local prefs', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2019] }));
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Supprimer mon compte'));
  await fireEvent.press(await screen.findByText('Confirmer la suppression'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('delete_my_account'));
  await waitFor(async () => expect(await AsyncStorage.getItem('prefs.v1')).toBeNull());
  expect(mockSignOut).toHaveBeenCalled();
});

it('failed deletion keeps the user signed in and shows an error', async () => {
  mockRpc.mockResolvedValueOnce({ error: { message: 'boom' } });
  mockSignOut.mockClear();
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2019] }));
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Supprimer mon compte'));
  await fireEvent.press(await screen.findByText('Confirmer la suppression'));
  expect(await screen.findByText(/La suppression a échoué/)).toBeTruthy();
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('prefs.v1')).not.toBeNull();
});
