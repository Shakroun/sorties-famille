import { forgetThisDevice, isPushSupported, subscribePush } from '../src/lib/push';

const mockUpdate = jest.fn();
jest.mock('../src/lib/supabase', () => ({
  supabase: { from: () => ({ update: (v: any) => ({ eq: async (k: string, id: string) => mockUpdate(v, k, id) }) }), auth: { getUser: async () => ({ data: {} }) } },
}));

it('subscribePush returns null when PushManager missing', async () => {
  delete (globalThis as any).PushManager;
  expect(isPushSupported()).toBe(false);
  expect(await subscribePush()).toBeNull();
});

it('forgetThisDevice removes the subscription from the account and stops this browser receiving pushes', async () => {
  const unsubscribe = jest.fn().mockResolvedValue(true);
  (globalThis as any).PushManager = function () {};
  (globalThis as any).navigator.serviceWorker = { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ unsubscribe }) } }) };
  await forgetThisDevice('u1');
  expect(mockUpdate).toHaveBeenCalledWith({ push_subscription: null }, 'user_id', 'u1');
  expect(unsubscribe).toHaveBeenCalled();
  delete (globalThis as any).navigator.serviceWorker;
});

it('forgetThisDevice never blocks sign-out when the browser has no push support', async () => {
  delete (globalThis as any).PushManager;
  await expect(forgetThisDevice('u1')).resolves.toBeUndefined();
});
