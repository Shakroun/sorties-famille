import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

// Pendant le rendu statique du site (Node), il n'y a ni `window` ni stockage : pas de session.
const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL as string,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string,
  {
    auth: {
      storage: isServer ? undefined : AsyncStorage,
      persistSession: !isServer,
      autoRefreshToken: !isServer,
      // La connexion Google passe par un jeton direct : on n'accepte jamais une session glissée dans un lien
      // (sinon quelqu'un pourrait vous connecter à SON compte et récupérer vos préférences).
      detectSessionInUrl: false,
    },
  },
);
