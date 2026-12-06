import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { clearPrefs } from '../lib/prefs';
import { isPushSupported, subscribePush } from '../lib/push';
import { supabase } from '../lib/supabase';
import { onSignedIn } from '../lib/sync';

const BASE = process.env.EXPO_PUBLIC_BASE_URL ?? '';

export function CompteScreen() {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [weekly, setWeekly] = useState(true);
  const [pushOn, setPushOn] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    supabase.from('profiles').select('weekly_opt_in').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => data && setWeekly(Boolean((data as any).weekly_opt_in)));
  }, [user]);

  const sendLink = async () => {
    const origin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const { error: err } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${origin}${BASE}/compte` } });
    setSent(!err);
    setError(err ? fr.account.linkError : null);
  };

  const toggleWeekly = async (v: boolean) => {
    setWeekly(v);
    if (user) await supabase.from('profiles').update({ weekly_opt_in: v }).eq('user_id', user.id);
  };

  const deleteAccount = async () => {
    const { error: err } = await supabase.rpc('delete_my_account');
    if (err) { setError(fr.account.deleteError); setConfirmDelete(false); return; }
    await supabase.auth.signOut();
    await clearPrefs();
    setUser(null);
    router.replace('/');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      {!user ? (
        <View style={styles.section}>
          <Text style={styles.h}>{fr.account.weekly}</Text>
          <Text style={styles.muted}>{fr.account.pitch}</Text>
          <TextInput placeholderTextColor="#9AA7C7" style={styles.input} placeholder={fr.account.email} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Pressable style={styles.primary} onPress={sendLink} disabled={!email.includes('@')}>
            <Text style={styles.primaryText}>{fr.account.sendLink}</Text>
          </Pressable>
          {sent ? <Text style={styles.ok}>{fr.account.linkSent}</Text> : null}
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.value}>{user.email}</Text>
          <View style={styles.row}>
            <Text style={styles.label}>{fr.account.weekly}</Text>
            <Switch value={weekly} onValueChange={toggleWeekly} />
          </View>
          {isPushSupported() ? (
            <Pressable style={styles.secondary} disabled={pushOn} onPress={async () => setPushOn(Boolean(await subscribePush()))}>
              <Text style={styles.secondaryText}>{pushOn ? fr.account.pushOn : fr.account.enablePush}</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>{fr.account.pushUnsupported}</Text>
          )}
          <Pressable onPress={() => supabase.auth.signOut()}>
            <Text style={styles.link}>{fr.account.signOut}</Text>
          </Pressable>
          {!confirmDelete ? (
            <Pressable onPress={() => setConfirmDelete(true)}>
              <Text style={styles.danger}>{fr.account.delete}</Text>
            </Pressable>
          ) : (
            <View style={{ gap: 8 }}>
              <Text style={styles.muted}>{fr.account.deleteConfirm}</Text>
              <Pressable style={styles.dangerBtn} onPress={deleteAccount}>
                <Text style={styles.primaryText}>{fr.account.deleteConfirmButton}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
      {error ? <Text style={styles.danger}>{error}</Text> : null}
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
  label: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { fontFamily: fonts.body, fontSize: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: colors.ink },
  primary: { backgroundColor: colors.ink, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' },
  secondary: { backgroundColor: colors.sun, paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
  secondaryText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  ok: { fontFamily: fonts.bodySemi, color: '#1D7A57' },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  link: { fontFamily: fonts.bodySemi, color: colors.ink, textDecorationLine: 'underline' },
  danger: { fontFamily: fonts.bodySemi, color: '#B42318', textDecorationLine: 'underline' },
  dangerBtn: { backgroundColor: '#B42318', paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
});
