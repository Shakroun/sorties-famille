import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FeedbackCard } from '../src/components/FeedbackCard';
import { MesSortiesScreen } from '../src/screens/MesSortiesScreen';

const mockAnswer = jest.fn().mockResolvedValue(undefined);
let mockPending: any[] = [];
let mockSaved: any[] = [];
jest.mock('../src/lib/saved', () => ({
  pendingFeedback: async () => mockPending,
  listSaved: async () => mockSaved,
  answerFeedback: (...a: any[]) => mockAnswer(...a),
}));
jest.mock('expo-router', () => ({ Link: ({ children }: any) => children }));

const row = (o: any) => ({ id: 1, event_id: 'oa:1', title: 'Atelier peinture', starts_at: '2026-12-05T13:00:00Z', ends_at: '2026-12-05T15:00:00Z', commune: 'Houilles', address: null, source_url: null, attended: null, rating: null, ...o });

beforeEach(() => { mockAnswer.mockClear(); mockPending = []; mockSaved = []; });

it('after an outing, asks "Vous y êtes allés ?" then "C\'était bien ?"', async () => {
  mockPending = [row({})];
  await render(<FeedbackCard />);
  expect(await screen.findByText(/Vous aviez gardé « Atelier peinture » samedi 5 décembre/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Oui 👍'));
  await fireEvent.press(await screen.findByText('😊 C\'était bien'));
  await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith(1, true, 'bien'));
  expect(await screen.findByText('Merci pour votre avis !')).toBeTruthy();
});

it('"Non" records that the family did not go', async () => {
  mockPending = [row({})];
  await render(<FeedbackCard />);
  await fireEvent.press(await screen.findByText('Non'));
  await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith(1, false));
});

it('no card when nothing is pending', async () => {
  const r = await render(<FeedbackCard />);
  await waitFor(() => expect(r.toJSON()).toBeNull());
});

it('Mes sorties lists upcoming then past outings', async () => {
  mockSaved = [row({ id: 2, title: 'Marché de Noël', starts_at: '2099-12-20T10:00:00Z', ends_at: '2099-12-20T12:00:00Z' }), row({ attended: true, rating: 'bien' })];
  await render(<MesSortiesScreen />);
  expect(await screen.findByText('À venir')).toBeTruthy();
  expect(screen.getByText('Marché de Noël')).toBeTruthy();
  expect(screen.getByText('Passées')).toBeTruthy();
  expect(screen.getByText(/😊/)).toBeTruthy();
});

it('Mes sorties empty state explains how to save', async () => {
  await render(<MesSortiesScreen />);
  expect(await screen.findByText(/Ça nous tente/)).toBeTruthy();
});

it('shows the family badges: won ones and the next ones to win', async () => {
  mockSaved = [row({ id: 1, category: 'atelier' })];
  await render(<MesSortiesScreen />);
  expect(await screen.findByText('Nos badges')).toBeTruthy();
  expect(screen.getByText('Première sortie')).toBeTruthy();
  expect(screen.getByText('Petits artistes')).toBeTruthy();
  expect(screen.getByText('1/3')).toBeTruthy();
});
