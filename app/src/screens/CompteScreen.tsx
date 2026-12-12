import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { clearPrefs, loadPrefs } from '../lib/prefs';
import { isPushSupported, subscribePush } from '../lib/push';
import { supabase } from '../lib/supabase';
import { onSignedIn } from '../lib/sync';

const BASE = process.env.EXPO_PUBLIC_BASE_URL ?? '';
type User = { id: string; email?: string };
type Push = 'loading' | 'off' | 'on' | 'working';

/** Mon compte : connexion avec Google (une seule fois) ; la sélection du jeudi arrive uniquement en notification. */
export function CompteScreen() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [push, setPush] = useState<Push>('loading');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const supported = isPushSupported();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === 'SIGNED_IN') onSignedIn().catch(() => undefined);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('push_subscription').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => setPush((data as any)?.push_subscription ? 'on' : 'off'), () => setPush('off'));
  }, [user]);

  // Connexion avec Google : aucun e-mail n'est envoyé par l'application.
  const signInWithGoogle = async () => {
    setMessage(null);
    const origin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${origin}${BASE}/compte` },
    });
    if (error) setMessage(fr.account.googleError);
  };

  const enablePush = async () => {
    setMessage(null);
    if (!(await loadPrefs()).place) return setMessage(fr.account.needCommune);
    setPush('working');
    try {
      await onSignedIn();
      const sub = await subscribePush();
      if (!sub) { setMessage(fr.account.pushRefused); return setPush('off'); }
      setPush('on');
    } catch {
      setMessage(fr.account.pushError);
      setPush('off');
    }
  };

  const disablePush = async () => {
    if (!user) return;
    setMessage(null);
    setPush('working');
    await supabase.from('profiles').update({ push_subscription: null }).eq('user_id', user.id);
    setPush('off');
  };

  const deleteAccount = async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) { setMessage(fr.account.deleteError); setConfirmDelete(false); return; }
    await supabase.auth.signOut();
    await clearPrefs();
    setUser(null);
    router.replace('/');
  };

  if (user === undefined) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.ink} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      {!user ? (
        <View style={styles.section}>
          <Text style={styles.h}>{fr.account.signInTitle}</Text>
          <Text style={styles.muted}>{fr.account.signInPitch}</Text>
          <Pressable style={styles.google} onPress={signInWithGoogle} accessibilityRole="button">
            <Text style={styles.googleG}>G</Text>
            <Text style={styles.googleText}>{fr.account.google}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.section}>
            <Text style={styles.h}>{fr.account.weekly}</Text>
            <Text style={styles.muted}>{fr.account.pitch}</Text>
            {push === 'loading' || push === 'working' ? (
              <ActivityIndicator color={colors.ink} />
            ) : push === 'on' ? (
              <>
                <Text style={styles.ok}>{fr.account.pushOn}</Text>
                <Pressable onPress={disablePush}><Text style={styles.link}>{fr.account.pushOff}</Text></Pressable>
              </>
            ) : !supported ? (
              <View style={styles.hint}>
                <Text style={styles.hintTitle}>{fr.account.installTitle}</Text>
                <Text style={styles.muted}>{fr.account.installIphone}</Text>
                <Text style={styles.muted}>{fr.account.installAndroid}</Text>
              </View>
            ) : (
              <Pressable style={styles.primary} onPress={enablePush}>
                <Text style={styles.primaryText}>{fr.account.enablePush}</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.section}>
            <Text style={styles.value}>{user.email}</Text>
            <Pressable onPress={() => supabase.auth.signOut()}><Text style={styles.link}>{fr.account.signOut}</Text></Pressable>
            {!confirmDelete ? (
              <Pressable onPress={() => setConfirmDelete(true)}><Text style={styles.danger}>{fr.account.delete}</Text></Pressable>
            ) : (
              <View style={{ gap: 8 }}>
                <Text style={styles.muted}>{fr.account.deleteConfirm}</Text>
                <Pressable style={styles.dangerBtn} onPress={deleteAccount}>
                  <Text style={styles.primaryText}>{fr.account.deleteConfirmButton}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </>
      )}
      {message ? <Text style={styles.danger}>{message}</Text> : null}
      <Link href="/confidentialite"><Text style={styles.link}>{fr.account.privacy}</Text></Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pad: { padding: 18, gap: 16, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  section: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 },
  h: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  value: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, paddingVertical: 13, borderRadius: 999 },
  googleG: { fontFamily: fonts.bodyBold, fontSize: 18, color: '#4285F4' },
  googleText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  input: { fontFamily: fonts.body, fontSize: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: colors.ink },
  hint: { backgroundColor: colors.paper, borderRadius: 14, padding: 12, gap: 6 },
  hintTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  primary: { backgroundColor: colors.ink, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' },
  ok: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#1D7A57' },
  link: { fontFamily: fonts.bodySemi, color: colors.ink, textDecorationLine: 'underline' },
  danger: { fontFamily: fonts.bodySemi, color: '#B42318' },
  dangerBtn: { backgroundColor: '#B42318', paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
});
