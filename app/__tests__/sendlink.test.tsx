import { fireEvent, render, screen } from '@testing-library/react-native';
import { CompteScreen } from '../src/screens/CompteScreen';

const mockOtp = jest.fn();
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithOtp: (...a: any[]) => mockOtp(...a),
    },
  },
}));
jest.mock('../src/lib/push', () => ({ isPushSupported: () => false, subscribePush: async () => null }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { replace: jest.fn() } }));

it('shows an error instead of "lien envoyé" when the magic link fails', async () => {
  mockOtp.mockResolvedValue({ error: { message: 'rate limit' } });
  await render(<CompteScreen />);
  await fireEvent.changeText(await screen.findByPlaceholderText('Votre e-mail'), 'a@b.fr');
  await fireEvent.press(screen.getByText('Recevoir un lien de connexion'));
  expect(await screen.findByText(/Impossible d'envoyer le lien/)).toBeTruthy();
  expect(screen.queryByText('Lien envoyé ! Ouvrez votre boîte mail.')).toBeNull();
});
