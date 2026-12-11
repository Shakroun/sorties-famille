import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { loadPrefs } from '../lib/prefs';
import { isPushSupported, subscribePush } from '../lib/push';
import { supabase } from '../lib/supabase';
import { onSignedIn } from '../lib/sync';

type State = 'loading' | 'off' | 'on' | 'working';

/** « Ma sélection du jeudi » : notifications seulement, profil anonyme (aucun e-mail). */
export function CompteScreen() {
  const [state, setState] = useState<State>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const supported = isPushSupported();

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) return setState('off');
      const { data: profile } = await supabase.from('profiles').select('push_subscription').eq('user_id', user.id).maybeSingle();
      setState((profile as any)?.push_subscription ? 'on' : 'off');
    })().catch(() => setState('off'));
  }, []);

  const enable = async () => {
    setMessage(null);
    if (!(await loadPrefs()).place) return setMessage(fr.account.needCommune);
    setState('working');
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
      }
      await onSignedIn();
      const sub = await subscribePush();
      if (!sub) {
        setMessage(fr.account.pushRefused);
        return setState('off');
      }
      setState('on');
    } catch {
      setMessage(fr.account.pushError);
      setState('off');
    }
  };

  const disable = async () => {
    setMessage(null);
    setState('working');
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setMessage(fr.account.deleteError);
      return setState('on');
    }
    await supabase.auth.signOut();
    setState('off');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <View style={styles.section}>
        <Text style={styles.h}>{fr.account.weekly}</Text>
        <Text style={styles.muted}>{fr.account.pitch}</Text>
        {state === 'loading' || state === 'working' ? (
          <ActivityIndicator color={colors.ink} />
        ) : !supported && state === 'off' ? (
          <View style={styles.hint}>
            <Text style={styles.hintTitle}>{fr.account.installTitle}</Text>
            <Text style={styles.muted}>{fr.account.installIphone}</Text>
            <Text style={styles.muted}>{fr.account.installAndroid}</Text>
          </View>
        ) : state === 'on' ? (
          <>
            <Text style={styles.ok}>{fr.account.pushOn}</Text>
            <Pressable onPress={disable}><Text style={styles.link}>{fr.account.pushOff}</Text></Pressable>
          </>
        ) : (
          <Pressable style={styles.primary} onPress={enable}>
            <Text style={styles.primaryText}>{fr.account.enablePush}</Text>
          </Pressable>
        )}
        {message ? <Text style={styles.danger}>{message}</Text> : null}
      </View>
      <Text style={styles.muted}>{fr.account.noEmail}</Text>
      <Link href="/confidentialite"><Text style={styles.link}>{fr.account.privacy}</Text></Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pad: { padding: 18, gap: 16, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  section: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 },
  h: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  hint: { backgroundColor: colors.paper, borderRadius: 14, padding: 12, gap: 6 },
  hintTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  primary: { backgroundColor: colors.ink, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' },
  ok: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#1D7A57' },
  link: { fontFamily: fonts.bodySemi, color: colors.ink, textDecorationLine: 'underline' },
  danger: { fontFamily: fonts.bodySemi, color: '#B42318' },
});
