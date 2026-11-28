import { isPushSupported, subscribePush } from '../src/lib/push';

it('subscribePush returns null when PushManager missing', async () => {
  delete (globalThis as any).PushManager;
  expect(isPushSupported()).toBe(false);
  expect(await subscribePush()).toBeNull();
});
