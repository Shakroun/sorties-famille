import * as Location from 'expo-location';
import type { Place } from './prefs';

const API = 'https://api-adresse.data.gouv.fr';

type Feature = { geometry: { coordinates: [number, number] }; properties: { city?: string; name?: string; citycode?: string } };

function toPlace(f: Feature): Place {
  const [lon, lat] = f.geometry.coordinates;
  return { label: f.properties.city || f.properties.name || '', insee: f.properties.citycode, lat, lon };
}

async function get(url: string): Promise<Feature[]> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return ((await r.json()).features ?? []) as Feature[];
}

/** Position actuelle ramenée au centre de la commune (jamais les coordonnées exactes). */
export async function getCurrentPlace(): Promise<Place | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const [here] = await get(`${API}/reverse/?lat=${coords.latitude}&lon=${coords.longitude}&limit=1`);
    if (!here?.properties.citycode) return null;
    const { city, citycode } = here.properties;
    const [centre] = await get(`${API}/search/?q=${encodeURIComponent(city || '')}&type=municipality&citycode=${citycode}&limit=1`);
    return centre ? toPlace(centre) : null;
  } catch {
    return null;
  }
}

export async function searchCommunes(q: string): Promise<Place[]> {
  if (q.trim().length < 2) return [];
  try {
    return (await get(`${API}/search/?q=${encodeURIComponent(q)}&type=municipality&limit=5`)).map(toPlace);
  } catch {
    return [];
  }
}
