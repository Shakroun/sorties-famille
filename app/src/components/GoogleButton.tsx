import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { makeNonce, signInWithGoogleCredential } from '../lib/googleAuth';

const SCRIPT = 'https://accounts.google.com/gsi/client';
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const g = globalThis as any;
    if (g.google?.accounts?.id) return resolve();
    const existing = document.querySelector(`script[src="${SCRIPT}"]`) as HTMLScriptElement | null;
    const s = existing ?? Object.assign(document.createElement('script'), { src: SCRIPT, async: true, defer: true });
    s.addEventListener('load', () => resolve());
    s.addEventListener('error', () => reject(new Error('gsi')));
    if (!existing) document.head.appendChild(s);
  });
}

/**
 * Bouton officiel « Se connecter avec Google », affiché dans la page :
 * Google présente la connexion pour sortiesenfamille.github.io (et non une adresse technique),
 * et l'utilisateur reste dans l'application, y compris sur iPhone.
 */
export function GoogleButton({ onSignedIn }: { onSignedIn: () => void }) {
  const holder = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !CLIENT_ID) return;
    let cancelled = false;
    (async () => {
      try {
        await loadScript();
        const { raw, hashed } = await makeNonce();
        if (cancelled) return;
        const gid = (globalThis as any).google.accounts.id;
        gid.initialize({
          client_id: CLIENT_ID,
          nonce: hashed,
          ux_mode: 'popup',
          use_fedcm_for_button: true,
          callback: async (resp: { credential: string }) => {
            setError(null);
            if (await signInWithGoogleCredential(resp.credential, raw)) onSignedIn();
            else setError(fr.account.googleError);
          },
        });
        gid.renderButton(holder.current as unknown as HTMLElement, {
          theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'fr', width: 300,
        });
      } catch {
        if (!cancelled) setError(fr.account.googleUnavailable);
      }
    })();
    return () => { cancelled = true; };
  }, [onSignedIn]);

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View ref={holder} style={{ minHeight: 44, alignItems: 'center' }} />
      {error ? <Text style={{ fontFamily: fonts.bodySemi, color: '#B42318', textAlign: 'center' }}>{error}</Text> : null}
      {!CLIENT_ID && Platform.OS === 'web' ? <Text style={{ color: colors.inkSoft }}>{fr.account.googleUnavailable}</Text> : null}
    </View>
  );
}
