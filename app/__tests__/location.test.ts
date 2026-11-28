import * as Location from 'expo-location';
import { getCurrentPlace, searchCommunes } from '../src/lib/location';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

const feature = (city: string, lon: number, lat: number, citycode: string) => ({
  geometry: { coordinates: [lon, lat] }, properties: { city, name: city, citycode, label: city },
});

beforeEach(() => {
  (globalThis as any).fetch = jest.fn();
});

it('getCurrentPlace returns null when permission denied', async () => {
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied' });
  expect(await getCurrentPlace()).toBeNull();
});

it('getCurrentPlace returns municipality centroid not raw coords', async () => {
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
  (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue({ coords: { latitude: 48.9412, longitude: 2.1633 } });
  (globalThis.fetch as jest.Mock)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ features: [feature('Sartrouville', 2.1601, 48.9396, '78586')] }) }) // reverse
    .mockResolvedValueOnce({ ok: true, json: async () => ({ features: [feature('Sartrouville', 2.1644, 48.9372, '78586')] }) }); // centre
  const p = await getCurrentPlace();
  expect(p).toEqual({ label: 'Sartrouville', insee: '78586', lat: 48.9372, lon: 2.1644 });
  expect((globalThis.fetch as jest.Mock).mock.calls[0][0]).toContain('/reverse/');
});

it('searchCommunes maps municipality results', async () => {
  (globalThis.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ features: [feature('Houilles', 2.18, 48.92, '78311')] }) });
  expect(await searchCommunes('houil')).toEqual([{ label: 'Houilles', insee: '78311', lat: 48.92, lon: 2.18 }]);
});
