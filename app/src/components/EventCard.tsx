import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryEmoji, colors } from '../constants/ui';
import { fr } from '../i18n/fr';
import type { EventItem } from '../lib/api';
import { shortDay } from '../lib/dates';

export function priceLabel(e: Pick<EventItem, 'is_free' | 'price_min'>): string {
  if (e.is_free) return fr.card.free;
  if (e.price_min == null) return fr.card.priceUnknown;
  return `${String(e.price_min).replace('.', ',')} €`;
}

const ADULT_AGE = 18; // au-delà, l'âge maximum veut dire « pas de maximum » (OpenAgenda met souvent 99)

export function ageLabel(e: Pick<EventItem, 'age_min' | 'age_max'>): string {
  const max = e.age_max != null && e.age_max >= ADULT_AGE ? null : e.age_max;
  e = { age_min: e.age_min, age_max: max };
  if (e.age_min != null && e.age_max != null) return fr.card.range(e.age_min, e.age_max);
  if (e.age_min != null) return fr.card.from(e.age_min);
  if (e.age_max != null) return fr.card.upTo(e.age_max);
  return fr.card.ageUnknown;
}

export function EventCard({ event }: { event: EventItem }) {
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable style={styles.card} accessibilityRole="link">
        <View style={styles.row}>
          <Text style={styles.emoji}>{categoryEmoji[event.category] ?? '✨'}</Text>
          <View style={styles.body}>
            <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
            <Text style={styles.meta}>
              {shortDay(event.starts_at)} · {event.organizer || event.commune}
            </Text>
            <View style={styles.tags}>
              <Text style={styles.tag}>{priceLabel(event)}</Text>
              <Text style={styles.tag}>{ageLabel(event)}</Text>
              {event.is_municipal ? <Text style={[styles.tag, styles.mairie]}>{fr.card.municipal}</Text> : null}
            </View>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: 12 },
  emoji: { fontSize: 28 },
  body: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, marginTop: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: { backgroundColor: colors.primarySoft, color: colors.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, fontSize: 12, overflow: 'hidden' },
  mairie: { backgroundColor: colors.accent, color: '#fff' },
});
