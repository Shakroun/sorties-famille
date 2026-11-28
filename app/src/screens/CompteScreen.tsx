import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { colors } from '../constants/ui';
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
        <View style={{ gap: 10 }}>
          <Text style={styles.h}>{fr.account.weekly}</Text>
          <TextInput style={styles.input} placeholder={fr.account.email} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Pressable style={styles.primary} onPress={sendLink} disabled={!email.includes('@')}>
            <Text style={styles.primaryText}>{fr.account.sendLink}</Text>
          </Pressable>
          {sent ? <Text style={styles.ok}>{fr.account.linkSent}</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 14 }}>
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
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, gap: 16 },
  h: { fontWeight: '700', fontSize: 16, color: colors.text },
  value: { color: colors.text, fontWeight: '600' },
  label: { color: colors.text, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', borderRadius: 10, padding: 10 },
  primary: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: { borderColor: colors.primary, borderWidth: 1, padding: 12, borderRadius: 12, alignItems: 'center' },
  secondaryText: { color: colors.primary, fontWeight: '700' },
  ok: { color: colors.primary },
  muted: { color: colors.muted },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  danger: { color: '#C0392B', textDecorationLine: 'underline' },
  dangerBtn: { backgroundColor: '#C0392B', padding: 12, borderRadius: 12, alignItems: 'center' },
});
