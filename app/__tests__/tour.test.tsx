import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GuidedTour } from '../src/components/GuidedTour';

beforeEach(() => AsyncStorage.clear());

it('first visit: three short screens, then never again', async () => {
  await render(<GuidedTour />);
  expect(await screen.findByText('😍 Ça nous tente !')).toBeTruthy();
  await fireEvent.press(screen.getByText('Suivant'));
  expect(await screen.findByText('🔔 Les rappels')).toBeTruthy();
  await fireEvent.press(screen.getByText('Suivant'));
  expect(await screen.findByText('⭐ Mes sorties')).toBeTruthy();
  await fireEvent.press(screen.getByText("C'est parti !"));
  await waitFor(() => expect(screen.queryByText('⭐ Mes sorties')).toBeNull());
  expect(await AsyncStorage.getItem('tour.seen')).toBe('1');
  await render(<GuidedTour />);
  await new Promise((r) => setTimeout(r, 10));
  expect(screen.queryByText('😍 Ça nous tente !')).toBeNull();
});

it('can be skipped at any step', async () => {
  await render(<GuidedTour />);
  await fireEvent.press(await screen.findByText('Passer'));
  await waitFor(async () => expect(await AsyncStorage.getItem('tour.seen')).toBe('1'));
  expect(screen.queryByText('😍 Ça nous tente !')).toBeNull();
});
