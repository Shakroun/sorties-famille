import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ageLabel, priceLabel } from '../components/EventCard';
import { categoryEmoji, colors } from '../constants/ui';
import { fr } from '../i18n/fr';
import { logActivity, reportEvent, type ReportReason } from '../lib/activity';
import { fetchEvent, type EventItem } from '../lib/api';
import { hourLabel, shortDay } from '../lib/dates';

export function EventScreen({ id, from }: { id: string; from?: string }) {
  const [event, setEvent] = useState<EventItem | null | undefined>(undefined);
  const [attended, setAttended] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchEvent(id).then(setEvent);
    if (from === 'weekly') logActivity('weekly_click', id);
  }, [id, from]);

  if (event === undefined) return null;
  if (event === null) return <Text style={styles.pad}>{fr.event.notFound}</Text>;

  const sameDay = shortDay(event.starts_at) === shortDay(event.ends_at);
  const when = sameDay
    ? `${shortDay(event.starts_at)} · ${hourLabel(event.starts_at)} – ${hourLabel(event.ends_at)}`
    : `${shortDay(event.starts_at)} → ${shortDay(event.ends_at)}`;
  const place = [event.address, event.postcode, event.commune].filter(Boolean).join(', ');
  const mapQuery = encodeURIComponent(place || event.commune || '');

  const report = async (reason: ReportReason) => {
    const r = await reportEvent(event.id, reason);
    setMessage(r === 'ok' ? fr.event.reported : fr.event.alreadyReported);
    setReporting(false);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <Text style={styles.emoji}>{categoryEmoji[event.category] ?? '✨'}</Text>
      <Text style={styles.title}>{event.title}</Text>
      <Text style={styles.line}>🗓️ {when}</Text>
      {place ? (
        <Pressable onPress={() => Linking.openURL(`https://www.openstreetmap.org/search?query=${mapQuery}`)}>
          <Text style={[styles.line, styles.link]}>📍 {place} · {fr.event.map}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.line}>💶 {priceLabel(event)}   👧 {ageLabel(event)}</Text>
      {event.organizer ? <Text style={styles.line}>{fr.event.organizer} {event.organizer}</Text> : null}
      {event.summary ? <Text style={styles.summary}>{event.summary}</Text> : null}

      <Pressable style={styles.primary} onPress={() => { logActivity('source_click', event.id); Linking.openURL(event.source_url); }}>
        <Text style={styles.primaryText}>{fr.event.source}</Text>
      </Pressable>
      <Pressable style={styles.secondary} disabled={attended} onPress={() => { setAttended(true); logActivity('attended', event.id); }}>
        <Text style={styles.secondaryText}>{attended ? fr.event.attendedDone : fr.event.attended}</Text>
      </Pressable>
      <Pressable onPress={() => setReporting(!reporting)}>
        <Text style={styles.reportLink}>{fr.event.report}</Text>
      </Pressable>
      {reporting ? (
        <View style={{ gap: 6 }}>
          {(Object.keys(fr.event.reasons) as ReportReason[]).map((r) => (
            <Pressable key={r} style={styles.reason} onPress={() => report(r)}>
              <Text>{fr.event.reasons[r]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, gap: 8 },
  emoji: { fontSize: 40 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  line: { color: colors.text, fontSize: 15 },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  summary: { color: colors.muted, marginVertical: 8, lineHeight: 20 },
  primary: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: { borderColor: colors.primary, borderWidth: 1, padding: 12, borderRadius: 12, alignItems: 'center' },
  secondaryText: { color: colors.primary, fontWeight: '700' },
  reportLink: { color: colors.muted, textAlign: 'center', marginTop: 12, textDecorationLine: 'underline' },
  reason: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, padding: 10, borderRadius: 10 },
  message: { color: colors.primary, textAlign: 'center', marginTop: 8 },
});
