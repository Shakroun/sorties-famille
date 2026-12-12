import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'return.to';
// Seule une fiche de sortie de l'appli peut servir de retour (jamais une adresse extérieure).
const SAFE = /^\/event\/[A-Za-z0-9%._~-]+$/;

export async function setReturnTo(path: string): Promise<void> {
  try {
    if (SAFE.test(path) && !path.includes('..')) await AsyncStorage.setItem(KEY, path);
    else await AsyncStorage.removeItem(KEY);
  } catch { /* sans importance */ }
}

/** Renvoie la destination enregistrée (une seule fois), ou null. */
export async function takeReturnTo(): Promise<string | null> {
  try {
    const path = await AsyncStorage.getItem(KEY);
    await AsyncStorage.removeItem(KEY);
    return path && SAFE.test(path) && !path.includes('..') ? path : null;
  } catch {
    return null;
  }
}
