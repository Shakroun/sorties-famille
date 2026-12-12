import { cleanPlaces, loadPrefs, savePrefs, type NamedPlace, type Prefs } from './prefs';
import { supabase } from './supabase';

/** Envoie les préférences locales vers le compte (si connecté). Adresse au niveau de la commune uniquement. */
export async function syncPrefsToAccount(p: Prefs): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const userId = data?.user?.id;
  if (!userId) return;
  await supabase.from('profiles').upsert({
    user_id: userId,
    commune: p.place?.label ?? null,
    commune_insee: p.place?.insee ?? null,
    home: p.place ? `SRID=4326;POINT(${p.place.lon} ${p.place.lat})` : null,
    max_price: p.maxPrice,
    radius_km: p.radiusKm,
    categories: p.categories,
    days: p.days,
    school_holidays: p.schoolHolidays,
  });
  try {
    // Colonne ajoutée en décembre (migration 0009) : un refus ne doit jamais bloquer le reste.
    await supabase.from('profiles').update({ extra_places: p.places ?? [] }).eq('user_id', userId);
  } catch { /* ignoré */ }
  await supabase.from('children').delete().eq('user_id', userId);
  if (p.birthYears.length) {
    await supabase.from('children').insert(p.birthYears.map((y) => ({ user_id: userId, birth_year: y })));
  }
}

type RemoteProfile = {
  commune: string | null; commune_insee: string | null; lat: number | null; lon: number | null;
  max_price: number; radius_km: number; categories: string[]; days: number[]; birth_years: number[];
};

/**
 * À la connexion : si cet appareil n'a pas encore de commune mais que le compte en a une,
 * on récupère les préférences du compte (nouvel appareil). Sinon, on envoie celles de l'appareil.
 * On n'écrase jamais un profil avec des préférences sans commune.
 */
export async function onSignedIn(): Promise<void> {
  const local = await loadPrefs();
  const { data } = await supabase.rpc('my_profile');
  const remote = ((data ?? []) as RemoteProfile[])[0];
  if (!local.place) {
    if (remote?.commune && remote.lat != null && remote.lon != null) {
      await savePrefs({
        ...local,
        place: { label: remote.commune, insee: remote.commune_insee ?? undefined, lat: remote.lat, lon: remote.lon },
        maxPrice: Number(remote.max_price), radiusKm: remote.radius_km,
        categories: remote.categories ?? [], days: remote.days ?? local.days,
        birthYears: remote.birth_years ?? [],
        places: await remotePlaces(),
      });
    }
    return;
  }
  await syncPrefsToAccount(local);
}

async function remotePlaces(): Promise<NamedPlace[]> {
  try {
    const { data: u } = await supabase.auth.getUser();
    if (!u?.user) return [];
    const { data } = await supabase.from('profiles').select('extra_places').eq('user_id', u.user.id).maybeSingle();
    return cleanPlaces(((data as any)?.extra_places ?? []) as NamedPlace[]);
  } catch {
    return [];
  }
}
