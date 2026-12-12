import { setReturnTo, takeReturnTo } from '../src/lib/returnTo';

it('only an outing page of the app can be a return destination (no redirect elsewhere)', async () => {
  for (const bad of ['https://evil.example', '//evil.example', '/compte', 'javascript:alert(1)', '/event/../compte']) {
    await setReturnTo(bad);
    expect(await takeReturnTo()).toBeNull();
  }
  await setReturnTo('/event/oa%3A1');
  expect(await takeReturnTo()).toBe('/event/oa%3A1');
});
