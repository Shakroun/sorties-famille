import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { markInstalled } from '../lib/freshInstall';
import { installState, type InstallState } from '../lib/install';

/** Bandeau en bas d'écran : installer l'application, ou l'ouvrir si elle l'est déjà. Absent dans l'application installée. */
export function InstallBanner() {
  const [state, setState] = useState<InstallState>('none');
  const [prompt, setPrompt] = useState<any>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const nav = window.navigator as any;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
    const ios = /iphone|ipad|ipod/i.test(nav.userAgent) && !/crios|fxios/i.test(nav.userAgent);
    let deferred: any = null;
    let installed = false;
    const update = () => setState(installState({ standalone, ios, canPrompt: !!deferred, installed }));
    const onPrompt = (e: any) => { e.preventDefault(); deferred = e; setPrompt(e); update(); };
    const onInstalled = () => { installed = true; deferred = null; setPrompt(null); markInstalled(); update(); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    nav.getInstalledRelatedApps?.().then((apps: unknown[]) => { installed = apps.length > 0; update(); }).catch(() => undefined);
    update();
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (state === 'none' || closed) return null;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{state === 'installed' ? fr.install.installedTitle : fr.install.title}</Text>
        <Text style={styles.text}>
          {state === 'ios' ? fr.install.ios : state === 'installed' ? fr.install.installedText : fr.install.android}
        </Text>
      </View>
      {state === 'prompt' && prompt ? (
        <Pressable style={styles.btn} onPress={async () => { prompt.prompt(); await prompt.userChoice?.catch?.(() => undefined); }}>
          <Text style={styles.btnText}>{fr.install.button}</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={() => setClosed(true)} accessibilityLabel={fr.install.close} style={styles.close}>
        <Text style={styles.closeText}>✕</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.ink,
    margin: 12, padding: 14, borderRadius: 18, maxWidth: 696, width: '94%', alignSelf: 'center',
  },
  title: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: '#DCE3F5' },
  btn: { backgroundColor: colors.sun, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999 },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  close: { padding: 6 },
  closeText: { color: '#DCE3F5', fontSize: 16 },
});
