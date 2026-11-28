import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { EventCard } from '../components/EventCard';
import { colors } from '../constants/ui';
import { fr } from '../i18n/fr';
import { logActivity } from '../lib/activity';
import { fetchEvents, type EventItem } from '../lib/api';
import { nextDaysWindow, weekendWindow } from '../lib/dates';
import { loadPrefs, type Prefs } from '../lib/prefs';

type Mode = 'weekend' | 'next';

export function HomeScreen() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [mode, setMode] = useState<Mode>('weekend');
  const [radius, setRadius] = useState<number | null>(null);
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadPrefs().then((p) => { setPrefs(p); setRadius(p.radiusKm); });
    logActivity('visit');
  }, []);

  const load = useCallback(async () => {
    if (!prefs || radius == null) return;
    setEvents(null); setError(false);
    const now = new Date();
    try {
      setEvents(await fetchEvents(prefs, mode === 'weekend' ? weekendWindow(now) : nextDaysWindow(now), radius));
    } catch {
      setError(true); setEvents([]);
    }
  }, [prefs, mode, radius]);

  useEffect(() => { load(); }, [load]);

  if (prefs && !prefs.place) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>{fr.home.title}</Text>
        <Link href="/preferences"><Text style={styles.button}>{fr.prefs.place}</Text></Link>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{fr.home.title}</Text>
      {prefs?.place ? <Text style={styles.sub}>📍 {prefs.place.label} · {radius} km</Text> : null}
      <View style={styles.tabs}>
        {(['weekend', 'next'] as Mode[]).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.tab, mode === m && styles.tabOn]}>
            <Text style={mode === m ? styles.tabTextOn : styles.tabText}>
              {m === 'weekend' ? fr.home.thisWeekend : fr.home.nextDays}
            </Text>
          </Pressable>
        ))}
      </View>
      {events == null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => <EventCard event={item} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.sub}>{error ? fr.home.error : fr.home.empty}</Text>
              {!error && radius != null ? (
                <Pressable style={styles.button} onPress={() => setRadius(radius + 20)}>
                  <Text style={styles.buttonText}>{fr.home.widen(radius + 20)}</Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  center: { alignItems: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, marginTop: 4, textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 8, marginVertical: 14 },
  tab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.primarySoft },
  tabOn: { backgroundColor: colors.primary },
  tabText: { color: colors.primary },
  tabTextOn: { color: '#fff', fontWeight: '700' },
  button: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, color: '#fff' },
  buttonText: { color: '#fff', fontWeight: '700' },
});
