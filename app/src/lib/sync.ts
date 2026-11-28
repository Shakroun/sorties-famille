import type { Prefs } from './prefs';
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
  await supabase.from('children').delete().eq('user_id', userId);
  if (p.birthYears.length) {
    await supabase.from('children').insert(p.birthYears.map((y) => ({ user_id: userId, birth_year: y })));
  }
}
