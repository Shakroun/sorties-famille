import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { fullDay, hourLabel } from '../lib/dates';
import { listSaved, type SavedOuting } from '../lib/saved';

function Item({ s, past }: { s: SavedOuting; past?: boolean }) {
  const mood = s.attended === true ? (s.rating === 'bien' ? ' · 😊' : s.rating === 'moyen' ? ' · 😐' : ' · ✓') : s.attended === false ? ' · non' : '';
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: s.event_id } }} asChild>
      <Pressable style={[styles.item, past && styles.past]}>
        <Text style={styles.title}>{s.title}</Text>
        <Text style={styles.meta}>{fullDay(s.starts_at)} à {hourLabel(s.starts_at)}{s.commune ? `, ${s.commune}` : ''}{past ? mood : ''}</Text>
        {!past && s.remind?.length ? <Text style={styles.meta}>🔔 {s.remind.map((c) => fr.event.remind[c]).join(', ')}</Text> : null}
      </Pressable>
    </Link>
  );
}

export function MesSortiesScreen() {
  const [items, setItems] = useState<SavedOuting[] | null>(null);
  useEffect(() => { listSaved().then(setItems).catch(() => setItems([])); }, []);
  if (!items) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.ink} />;

  const now = new Date().toISOString();
  const upcoming = items.filter((s) => s.ends_at >= now);
  const past = items.filter((s) => s.ends_at < now).reverse();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={{ fontSize: 44 }}>⭐</Text>
          <Text style={styles.emptyText}>{fr.mine.empty}</Text>
        </View>
      ) : null}
      {upcoming.length ? <Text style={styles.h}>{fr.mine.upcoming}</Text> : null}
      {upcoming.map((s) => <Item key={s.id} s={s} />)}
      {past.length ? <Text style={styles.h}>{fr.mine.past}</Text> : null}
      {past.map((s) => <Item key={s.id} s={s} past />)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pad: { padding: 18, gap: 10, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  h: { fontFamily: fonts.display, fontSize: 20, color: colors.ink, marginTop: 8 },
  item: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 2 },
  past: { opacity: 0.7 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.inkSoft, textAlign: 'center', maxWidth: 360 },
});
