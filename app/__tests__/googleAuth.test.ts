import { makeNonce, signInWithGoogleCredential } from '../src/lib/googleAuth';

const mockIdToken = jest.fn().mockResolvedValue({ data: { session: { user: { id: 'u1' } } }, error: null });
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { signInWithIdToken: (...a: any[]) => mockIdToken(...a) } } }));

it('makeNonce returns a raw nonce and its SHA-256 hex digest (sent to Google)', async () => {
  const { raw, hashed } = await makeNonce();
  expect(raw).toMatch(/^[a-f0-9]{32,}$/);
  const { createHash } = require('crypto');
  expect(hashed).toBe(createHash('sha256').update(raw).digest('hex'));
});

it('signs in to Supabase with the Google ID token and the raw nonce — no redirect through supabase.co', async () => {
  const ok = await signInWithGoogleCredential('google-jwt', 'raw-nonce');
  expect(mockIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'google-jwt', nonce: 'raw-nonce' });
  expect(ok).toBe(true);
});

it('returns false when Supabase refuses the token', async () => {
  mockIdToken.mockResolvedValueOnce({ data: {}, error: { message: 'bad' } });
  expect(await signInWithGoogleCredential('x', 'y')).toBe(false);
});
