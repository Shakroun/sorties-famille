import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CompteScreen } from '../src/screens/CompteScreen';

const mockRpc = jest.fn().mockResolvedValue({ error: null });
const mockSignOut = jest.fn().mockResolvedValue({});
const mockOtp = jest.fn().mockResolvedValue({ error: null });
const mockVerify = jest.fn();
const mockUpdate = jest.fn().mockResolvedValue({ error: null });
let mockSession: any = null;
let mockProfileSub: any = null;
const mockPush = jest.fn();
let mockSupported = true;

jest.mock('../src/lib/supabase', () => ({
  supabase: {
    rpc: (...a: any[]) => mockRpc(...a),
    auth: {
      getSession: async () => ({ data: { session: mockSession } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut: (...a: any[]) => mockSignOut(...a),
      signInWithOtp: (...a: any[]) => mockOtp(...a),
      verifyOtp: (...a: any[]) => mockVerify(...a),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { push_subscription: mockProfileSub } }) }) }),
      update: (v: any) => ({ eq: async () => mockUpdate(v) }),
    }),
  },
}));
jest.mock('../src/lib/push', () => ({ isPushSupported: () => mockSupported, subscribePush: (...a: any[]) => mockPush(...a) }));
jest.mock('../src/lib/sync', () => ({ onSignedIn: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children, router: { replace: jest.fn() } }));

const signedIn = () => { mockSession = { user: { id: 'u1', email: 'a@b.fr' } }; };

beforeEach(() => {
  mockSession = null; mockProfileSub = null; mockSupported = true;
  [mockRpc, mockSignOut, mockOtp, mockUpdate, mockPush].forEach((m) => m.mockClear());
  AsyncStorage.clear();
});

it('signed out: sends a 6-digit code by e-mail, then signs in inside the app with that code', async () => {
  mockVerify.mockImplementation(async () => { mockSession = { user: { id: 'u1', email: 'a@b.fr' } }; return { data: { session: mockSession, user: mockSession.user }, error: null }; });
  await render(<CompteScreen />);
  await fireEvent.changeText(await screen.findByPlaceholderText('Votre e-mail'), 'a@b.fr');
  await fireEvent.press(screen.getByText('Recevoir mon code'));
  await waitFor(() => expect(mockOtp).toHaveBeenCalledWith(expect.objectContaining({ email: 'a@b.fr' })));
  await fireEvent.changeText(await screen.findByPlaceholderText('Code à 6 chiffres'), '123456');
  await fireEvent.press(screen.getByText('Me connecter'));
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith({ email: 'a@b.fr', token: '123456', type: 'email' }));
  expect(await screen.findByText('a@b.fr')).toBeTruthy();
});

it('wrong code shows an error and stays on the code step', async () => {
  mockVerify.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid' } });
  await render(<CompteScreen />);
  await fireEvent.changeText(await screen.findByPlaceholderText('Votre e-mail'), 'a@b.fr');
  await fireEvent.press(screen.getByText('Recevoir mon code'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Code à 6 chiffres'), '000000');
  await fireEvent.press(screen.getByText('Me connecter'));
  expect(await screen.findByText(/Code incorrect ou expiré/)).toBeTruthy();
  expect(screen.getByPlaceholderText('Code à 6 chiffres')).toBeTruthy();
});

it('code sending error is shown and the code step does not open', async () => {
  mockOtp.mockResolvedValueOnce({ error: { message: 'rate limit' } });
  await render(<CompteScreen />);
  await fireEvent.changeText(await screen.findByPlaceholderText('Votre e-mail'), 'a@b.fr');
  await fireEvent.press(screen.getByText('Recevoir mon code'));
  expect(await screen.findByText(/Impossible d'envoyer le code/)).toBeTruthy();
  expect(screen.queryByPlaceholderText('Code à 6 chiffres')).toBeNull();
});

it('signed in: enabling notifications subscribes this phone — the weekly selection is never e-mailed', async () => {
  signedIn();
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  mockPush.mockResolvedValue({ endpoint: 'https://push.example/1' });
  await render(<CompteScreen />);
  expect(await screen.findByText('a@b.fr')).toBeTruthy();
  await fireEvent.press(screen.getByText('Activer les notifications'));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  expect(await screen.findByText(/Notifications activées/)).toBeTruthy();
  expect(screen.queryByText(/par e-mail/)).toBeNull();
});

it('refused permission keeps the button and explains', async () => {
  signedIn();
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  mockPush.mockResolvedValue(null);
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Activer les notifications'));
  expect(await screen.findByText(/n'ont pas été autorisées/)).toBeTruthy();
});

it('asks to choose a commune first', async () => {
  signedIn();
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Activer les notifications'));
  expect(await screen.findByText(/Choisissez d'abord votre commune/)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it('without push support (iPhone in Safari) explains how to install the app', async () => {
  signedIn(); mockSupported = false;
  await render(<CompteScreen />);
  expect(await screen.findByText("Installez d'abord l'application sur votre écran d'accueil")).toBeTruthy();
  expect(screen.queryByText('Activer les notifications')).toBeNull();
});

it('turning notifications off only removes the subscription, the account stays', async () => {
  signedIn(); mockProfileSub = { endpoint: 'x' };
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Ne plus recevoir la sélection'));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith({ push_subscription: null }));
  expect(mockRpc).not.toHaveBeenCalled();
  expect(await screen.findByText('Activer les notifications')).toBeTruthy();
});

it('delete account calls rpc then clears local prefs', async () => {
  signedIn();
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2019] }));
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Supprimer mon compte'));
  await fireEvent.press(await screen.findByText('Confirmer la suppression'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('delete_my_account'));
  await waitFor(async () => expect(await AsyncStorage.getItem('prefs.v1')).toBeNull());
  expect(mockSignOut).toHaveBeenCalled();
});

it('failed deletion keeps the user signed in and shows an error', async () => {
  signedIn();
  mockRpc.mockResolvedValueOnce({ error: { message: 'boom' } });
  await render(<CompteScreen />);
  await fireEvent.press(await screen.findByText('Supprimer mon compte'));
  await fireEvent.press(await screen.findByText('Confirmer la suppression'));
  expect(await screen.findByText(/La suppression a échoué/)).toBeTruthy();
  expect(mockSignOut).not.toHaveBeenCalled();
});
