import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearPrefs } from './prefs';
import { supabase } from './supabase';

const FRESH = 'install.fresh';   // posé par l'événement « appinstalled » (dans le navigateur)
const SEEN = 'install.seen';     // posé au premier lancement depuis l'icône

/**
 * Chaque installation doit repartir de zéro (connexion Google puis préférences).
 * iPhone efface déjà les données à la suppression ; Android les garde (mémoire partagée avec Chrome),
 * d'où le drapeau posé à l'installation et lu au premier lancement depuis l'icône.
 */
export function shouldReset(s: { standalone: boolean; freshFlag: boolean; seen: boolean }): boolean {
  if (!s.standalone) return false;
  return s.freshFlag || !s.seen;
}

export async function markInstalled(): Promise<void> {
  await AsyncStorage.setItem(FRESH, '1');
}

/** À appeler au démarrage. Renvoie true si une remise à zéro a eu lieu. */
export async function resetIfFreshInstall(standalone: boolean): Promise<boolean> {
  const [fresh, seen] = await Promise.all([AsyncStorage.getItem(FRESH), AsyncStorage.getItem(SEEN)]);
  if (!shouldReset({ standalone, freshFlag: fresh === '1', seen: seen === '1' })) return false;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await clearPrefs();
  await AsyncStorage.multiRemove([FRESH]);
  await AsyncStorage.setItem(SEEN, '1');
  return true;
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as any).standalone);
}
