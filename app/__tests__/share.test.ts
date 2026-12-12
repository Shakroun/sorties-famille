import { shareEvent, shareText, shareUrl, smsUrl, whatsappUrl } from '../src/lib/share';
import { makeEvent } from '../test-utils/makeEvent';

const APP = 'https://sortiesenfamille.github.io';
const e = makeEvent({ id: 'openagenda:555:101:2026', title: 'Atelier peinture', starts_at: '2026-12-12T13:00:00Z', commune: 'Houilles' });

it('the shared link opens a real page (home with the outing id), so link previews work', () => {
  expect(shareUrl(e, APP)).toBe('https://sortiesenfamille.github.io/?sortie=openagenda%3A555%3A101%3A2026');
});

it('the message says what, when, where, and carries the link', () => {
  const t = shareText(e, APP);
  expect(t).toContain('Atelier peinture');
  expect(t).toContain('Samedi 12 décembre');
  expect(t).toContain('14h00');
  expect(t).toContain('Houilles');
  expect(t).toContain(shareUrl(e, APP));
});

it('WhatsApp and SMS links carry the whole message, safely encoded', () => {
  const t = shareText(e, APP);
  expect(decodeURIComponent(whatsappUrl(t).replace('https://wa.me/?text=', ''))).toBe(t);
  expect(smsUrl(t).startsWith('sms:?&body=')).toBe(true);
  expect(decodeURIComponent(smsUrl(t).replace('sms:?&body=', ''))).toBe(t);
});

it('uses the phone share sheet when there is one, otherwise asks the app to offer WhatsApp/SMS', async () => {
  const share = jest.fn().mockResolvedValue(undefined);
  (globalThis as any).navigator.share = share;
  expect(await shareEvent(e, APP)).toBe('shared');
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: shareUrl(e, APP) }));
  share.mockRejectedValueOnce(Object.assign(new Error('cancel'), { name: 'AbortError' }));
  expect(await shareEvent(e, APP)).toBe('cancelled');
  delete (globalThis as any).navigator.share;
  expect(await shareEvent(e, APP)).toBe('fallback');
});
