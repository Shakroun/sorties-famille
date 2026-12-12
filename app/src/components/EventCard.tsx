import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { catStyle, colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import type { EventItem } from '../lib/api';
import { fullDay, hourLabel, stubParts } from '../lib/dates';

const ADULT_AGE = 18; // au-delà, l'âge maximum veut dire « pas de maximum » (OpenAgenda met souvent 99)

export function priceLabel(e: Pick<EventItem, 'is_free' | 'price_min'>): string {
  if (e.is_free) return fr.card.free;
  if (e.price_min == null) return fr.card.priceUnknown;
  return `${String(e.price_min).replace('.', ',')} €`;
}

export function ageLabel(e: Pick<EventItem, 'age_min' | 'age_max'>): string {
  const max = e.age_max != null && e.age_max >= ADULT_AGE ? null : e.age_max;
  if (e.age_min != null && max != null) return fr.card.range(e.age_min, max);
  if (e.age_min != null) return fr.card.from(e.age_min);
  if (max != null) return fr.card.upTo(max);
  return fr.card.ageUnknown;
}

/** « de 14h00 à 16h00 », ou « jusqu'au dimanche 14 décembre » pour un événement sur plusieurs jours. */
function timeLabel(e: Pick<EventItem, 'starts_at' | 'ends_at'>): string {
  if (fullDay(e.starts_at) !== fullDay(e.ends_at)) return `jusqu'au ${fullDay(e.ends_at).toLowerCase()}`;
  return `de ${hourLabel(e.starts_at)} à ${hourLabel(e.ends_at)}`;
}

function Chip({ text, tone = 'plain' }: { text: string; tone?: 'plain' | 'good' | 'mairie' | 'unknown' | 'warn' | 'love' }) {
  return <Text style={[styles.chip, styles[`chip_${tone}`]]}>{text}</Text>;
}

export function EventCard({ event }: { event: EventItem }) {
  const cat = catStyle(event.category);
  const stub = stubParts(event.starts_at);
  const place = event.organizer || event.commune || '';
  const km = event.distance_km != null ? fr.card.distance(event.distance_km) : null;
  const price = priceLabel(event);
  const age = ageLabel(event);

  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable style={styles.ticket} accessibilityRole="link">
        <View style={[styles.stub, { backgroundColor: cat.color }]}>
          <Text style={styles.stubWeekday}>{stub.weekday}</Text>
          <Text style={styles.stubDay}>{stub.day}</Text>
          <Text style={styles.stubMonth}>{stub.month}</Text>
          <Text style={styles.stubEmoji}>{cat.emoji}</Text>
        </View>
        <View style={styles.perforation}>
          <View style={[styles.notch, styles.notchTop]} />
          <View style={styles.dashes} />
          <View style={[styles.notch, styles.notchBottom]} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
          <Text style={styles.when}>{timeLabel(event)}</Text>
          <Text style={styles.where} numberOfLines={1}>
            {place}{km ? `, ${km}` : ''}
          </Text>
          <View style={styles.chips}>
            {event.is_municipal ? <Chip text={fr.card.municipal} tone="mairie" /> : null}
            <Chip text={price} tone={event.is_free ? 'good' : event.price_min == null ? 'unknown' : 'plain'} />
            <Chip text={age} tone={age === fr.card.ageUnknown ? 'unknown' : 'plain'} />
            {event.booking_required ? <Chip text={fr.card.booking} tone="warn" /> : null}
            {event.likes ? <Chip text={fr.card.likes(event.likes)} tone="love" /> : null}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  ticket: {
    flexDirection: 'row', backgroundColor: colors.card, borderRadius: 18, marginBottom: 12,
    borderWidth: 1, borderColor: colors.line, overflow: 'hidden',
  },
  pressed: { transform: [{ scale: 0.99 }], borderColor: colors.inkSoft },
  stub: { width: 72, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  stubWeekday: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  stubDay: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.ink },
  stubMonth: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink },
  stubEmoji: { fontSize: 18, marginTop: 6 },
  perforation: { width: 12, alignItems: 'center' },
  notch: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, position: 'absolute', left: -8 },
  notchTop: { top: -9 },
  notchBottom: { bottom: -9 },
  dashes: { flex: 1, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.line, marginVertical: 12, marginLeft: -6 },
  body: { flex: 1, paddingVertical: 14, paddingRight: 14, paddingLeft: 2 },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22, color: colors.ink },
  when: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink, marginTop: 4 },
  where: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { fontFamily: fonts.bodySemi, fontSize: 12, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  chip_plain: { backgroundColor: '#EEF2FC', color: colors.ink },
  chip_good: { backgroundColor: '#DDF3EA', color: '#1D7A57' },
  chip_mairie: { backgroundColor: colors.ink, color: '#FFFFFF' },
  chip_warn: { backgroundColor: '#FFF1D6', color: '#8A5300' },
  chip_love: { backgroundColor: '#FDE7EF', color: '#9C2C55' },
  chip_unknown: { backgroundColor: 'transparent', color: colors.inkSoft, borderWidth: 1, borderColor: colors.line },
});
