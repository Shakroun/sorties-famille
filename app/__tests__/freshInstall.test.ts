import AsyncStorage from '@react-native-async-storage/async-storage';
import { markInstalled, resetIfFreshInstall, shouldReset } from '../src/lib/freshInstall';

const mockSignOut = jest.fn().mockResolvedValue({});
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { signOut: (...a: any[]) => mockSignOut(...a) } } }));

beforeEach(() => { AsyncStorage.clear(); mockSignOut.mockClear(); });

it('never resets in the browser', () => {
  expect(shouldReset({ standalone: false, freshFlag: true, seen: false })).toBe(false);
});
it('resets on the first launch from the icon', () => {
  expect(shouldReset({ standalone: true, freshFlag: false, seen: false })).toBe(true);
});
it('resets after a reinstall (Android keeps the storage, the install event sets the flag)', () => {
  expect(shouldReset({ standalone: true, freshFlag: true, seen: true })).toBe(true);
});
it('does not reset on normal launches', () => {
  expect(shouldReset({ standalone: true, freshFlag: false, seen: true })).toBe(false);
});

it('a fresh install clears prefs and the session, then normal launches keep them', async () => {
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2019] }));
  await markInstalled();
  expect(await resetIfFreshInstall(true)).toBe(true);
  expect(await AsyncStorage.getItem('prefs.v1')).toBeNull();
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  await AsyncStorage.setItem('prefs.v1', JSON.stringify({ birthYears: [2020] }));
  expect(await resetIfFreshInstall(true)).toBe(false);
  expect(await AsyncStorage.getItem('prefs.v1')).not.toBeNull();
});
