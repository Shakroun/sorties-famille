import { installState } from '../src/lib/install';

it('no banner inside the installed app', () => {
  expect(installState({ standalone: true, ios: false, canPrompt: true, installed: false })).toBe('none');
});
it('Android, not installed: one-tap install button', () => {
  expect(installState({ standalone: false, ios: false, canPrompt: true, installed: false })).toBe('prompt');
});
it('Android, already installed: invite to open the app', () => {
  expect(installState({ standalone: false, ios: false, canPrompt: false, installed: true })).toBe('installed');
});
it('iPhone in Safari: show the share-sheet instructions', () => {
  expect(installState({ standalone: false, ios: true, canPrompt: false, installed: false })).toBe('ios');
});
it('other browser without install support: no banner', () => {
  expect(installState({ standalone: false, ios: false, canPrompt: false, installed: false })).toBe('none');
});
