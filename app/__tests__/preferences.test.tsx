import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PreferencesScreen } from '../src/screens/PreferencesScreen';

const mockPlace = jest.fn();
jest.mock('../src/lib/location', () => ({
  getCurrentPlace: (...a: any[]) => mockPlace(...a),
  searchCommunes: async () => [{ label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18 }],
}));
jest.mock('../src/lib/sync', () => ({ syncPrefsToAccount: jest.fn().mockResolvedValue(undefined) }));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...a: any[]) => mockReplace(...a) } }));

beforeEach(() => AsyncStorage.clear());

it('first launch with denied permission shows commune search', async () => {
  mockPlace.mockResolvedValue(null);
  await render(<PreferencesScreen />);
  await fireEvent.press(await screen.findByText('Ma position actuelle'));
  expect(await screen.findByText('Position indisponible : choisissez votre commune.')).toBeTruthy();
  expect(screen.getByPlaceholderText('Nom de la commune')).toBeTruthy();
});

it('saving prefs persists birth years only', async () => {
  mockPlace.mockResolvedValue(null);
  await render(<PreferencesScreen />);
  await fireEvent.changeText(await screen.findByPlaceholderText('2019'), '2019');
  await fireEvent.press(screen.getByText('Ajouter'));
  await fireEvent.changeText(screen.getByPlaceholderText('Nom de la commune'), 'houil');
  await fireEvent.press(await screen.findByText('Houilles'));
  await fireEvent.press(screen.getByText('Enregistrer'));
  await waitFor(async () => expect(await AsyncStorage.getItem('prefs.v1')).not.toBeNull());
  const saved = JSON.parse((await AsyncStorage.getItem('prefs.v1'))!);
  expect(saved.birthYears).toEqual([2019]);
  expect(Object.keys(saved).filter((k) => /child|name|enfant/i.test(k))).toEqual([]);
  expect(saved.place).toEqual({ label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18 });
});

it('adds a named extra place (up to 3) and removes it', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  await render(<PreferencesScreen />);
  await fireEvent.press(await screen.findByText('➕ Ajouter un lieu'));
  await fireEvent.changeText(screen.getByPlaceholderText('Nom du lieu (ex. Chez mamie)'), 'Chez mamie');
  await fireEvent.changeText(screen.getByPlaceholderText('Commune de ce lieu'), 'houil');
  await fireEvent.press(await screen.findByText('Houilles'));
  expect(await screen.findByText('📍 Chez mamie · Houilles')).toBeTruthy();
  await fireEvent.press(screen.getByText('Enregistrer'));
  await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem('prefs.v1'))!).places).toHaveLength(1));
  const saved = JSON.parse((await AsyncStorage.getItem('prefs.v1'))!);
  expect(saved.places[0]).toMatchObject({ name: 'Chez mamie', label: 'Houilles' });
  await fireEvent.press(screen.getByLabelText('Retirer Chez mamie'));
  expect(screen.queryByText('📍 Chez mamie · Houilles')).toBeNull();
});

it('after saving, goes back to the shared outing the newcomer came from', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ place: { label: 'Sartrouville', lat: 48.9, lon: 2.1 } }));
  await require('../src/lib/returnTo').setReturnTo('/event/oa%3A1');
  await render(<PreferencesScreen />);
  await fireEvent.press(await screen.findByText('Enregistrer'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/event/oa%3A1'));
});
