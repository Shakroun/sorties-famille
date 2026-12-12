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
