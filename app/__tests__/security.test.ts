import { safeUrl } from '../src/lib/safeUrl';

it('only http(s) links can be opened', () => {
  expect(safeUrl('https://ville.fr/atelier')).toBe('https://ville.fr/atelier');
  expect(safeUrl('http://ville.fr')).toBe('http://ville.fr/');
  expect(safeUrl('javascript:alert(1)')).toBeNull();
  expect(safeUrl('JaVaScRiPt:alert(1)')).toBeNull();
  expect(safeUrl('data:text/html,<script>')).toBeNull();
  expect(safeUrl('//evil.com')).toBeNull();
  expect(safeUrl('')).toBeNull();
  expect(safeUrl(null)).toBeNull();
});

it('a session pasted in a link (#access_token=…) is never picked up: no one can sign you into their account', () => {
  jest.isolateModules(() => {
    const createClient = jest.fn(() => ({}));
    jest.doMock('@supabase/supabase-js', () => ({ createClient }));
    jest.doMock('react-native', () => ({ Platform: { OS: 'web' } }));
    (globalThis as any).window = (globalThis as any).window ?? globalThis;
    require('../src/lib/supabase');
    const opts = (createClient.mock.calls[0] as any)[2];
    expect(opts.auth.detectSessionInUrl).toBe(false);
  });
});

it('the app refuses to run inside another site (no hidden-frame clicks)', () => {
  const { isFramed } = require('../src/lib/frame');
  expect(isFramed({ top: 1, self: 1 })).toBe(false);
  expect(isFramed({ top: 1, self: 2 })).toBe(true);
  expect(isFramed({ get top() { throw new Error('cross-origin'); }, self: 2 })).toBe(true);
  expect(isFramed(undefined)).toBe(false);
});
