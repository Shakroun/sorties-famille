import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { computeBadges } from '../lib/badges';
import { fullDay, hourLabel } from '../lib/dates';
import { listSaved, type SavedOuting } from '../lib/saved';

function Item({ s, past }: { s: SavedOuting; past?: boolean }) {
  const mood = s.attended === true ? (s.rating === 'bien' ? ' · 😊' : s.rating === 'moyen' ? ' · 😐' : ' · ✓') : s.attended === false ? ' · non' : '';
  // Style « aplati » : un lien (asChild) ne sait pas transmettre une liste de styles sur le web (écran blanc).
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: s.event_id } }} asChild>
      <Pressable style={StyleSheet.flatten([styles.item, past && styles.past])}>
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
      {items.length > 0 ? (
        <View style={styles.badgeBox}>
          <Text style={styles.h2}>{fr.mine.badges}</Text>
          <View style={styles.badges}>
            {computeBadges(items).map((b) => (
              <View key={b.id} style={[styles.badge, !b.earned && styles.badgeLocked]} accessibilityLabel={`${b.name}${b.earned ? '' : `, ${b.progress}`}`}>
                <Text style={[styles.badgeEmoji, !b.earned && { opacity: 0.35 }]}>{b.emoji}</Text>
                <Text style={styles.badgeName}>{b.name}</Text>
                {!b.earned ? <Text style={styles.badgeProgress}>{b.progress}</Text> : null}
              </View>
            ))}
          </View>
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
  badgeBox: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  h2: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { width: 96, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, backgroundColor: '#FFF6DA' },
  badgeLocked: { backgroundColor: '#F1F4FB' },
  badgeEmoji: { fontSize: 28 },
  badgeName: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 15, color: colors.ink, textAlign: 'center' },
  badgeProgress: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.inkSoft },
  item: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 2 },
  past: { opacity: 0.7 },
  title: { fontFamily: fonts.display, fontSize: 17, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.inkSoft, textAlign: 'center', maxWidth: 360 },
});
