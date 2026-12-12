import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export type ActivityKind = 'visit' | 'weekly_click' | 'source_click' | 'attended' | 'share' | 'share_open';
export type ReportReason = 'erreur' | 'annule' | 'pas_enfants';

const DEVICE_KEY = 'device.id';
const VISIT_KEY = 'activity.lastVisit';

export async function deviceId(): Promise<string> {
  let id = await AsyncStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await AsyncStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export async function logActivity(kind: ActivityKind, eventId?: string): Promise<void> {
  try {
    if (kind === 'visit') {
      const today = new Date().toISOString().slice(0, 10);
      if ((await AsyncStorage.getItem(VISIT_KEY)) === today) return;
      await AsyncStorage.setItem(VISIT_KEY, today);
    }
    const { data } = await supabase.auth.getUser();
    await supabase.from('activity').insert({
      kind, event_id: eventId ?? null, device_id: await deviceId(), user_id: data?.user?.id ?? null,
    });
  } catch {
    // les compteurs ne doivent jamais gêner l'utilisateur
  }
}

export async function reportEvent(eventId: string, reason: ReportReason): Promise<'ok' | 'deja_signale'> {
  // Un signalement par personne connectée (la base refuse tout autre identifiant).
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) throw new Error('non connecté');
  const { error } = await supabase.from('reports').insert({ event_id: eventId, reason, device_id: uid });
  if (error && error.code === '23505') return 'deja_signale';
  if (error) throw error;
  return 'ok';
}
