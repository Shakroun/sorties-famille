import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { EventCard } from '../components/EventCard';
import { EventsMap } from '../components/EventsMap';
import { FeedbackCard } from '../components/FeedbackCard';
import { GoogleButton } from '../components/GoogleButton';
import { GuidedTour } from '../components/GuidedTour';
import { LogoMark } from '../components/Logo';
import { catStyle, colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { logActivity } from '../lib/activity';
import { fetchEvents, type EventItem } from '../lib/api';
import { dayKey, fullDay, nextDaysWindow, todayWindow, tomorrowWindow, weekendWindow, type Window } from '../lib/dates';
import { applyFilters } from '../lib/filters';
import { cacheKey, readCache, writeCache } from '../lib/eventsCache';
import { activePlace, loadActivePlaceName, loadPrefs, saveActivePlaceName, type Prefs } from '../lib/prefs';
import { supabase } from '../lib/supabase';
import { onSignedIn } from '../lib/sync';

type Mode = 'today' | 'tomorrow' | 'weekend' | 'next';
const MODES: Mode[] = ['today', 'tomorrow', 'weekend', 'next'];
const WINDOWS: Record<Mode, (now: Date) => Window> = { today: todayWindow, tomorrow: tomorrowWindow, weekend: weekendWindow, next: nextDaysWindow };
const FILTERS = ['atelier', 'spectacle', 'fete', 'nature', 'culture', 'sport'];

export function HomeScreen() {
  const { sortie } = useLocalSearchParams<{ sortie?: string }>();
  const [session, setSession] = useState<'unknown' | 'none' | 'ok'>('unknown');

  // Lien partagé (/?sortie=…) : on ouvre directement la sortie, connecté ou non.
  useEffect(() => {
    if (typeof sortie === 'string' && sortie) router.replace({ pathname: '/event/[id]', params: { id: sortie, from: 'share' } });
  }, [sortie]);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [mode, setMode] = useState<Mode>('weekend');
  const [radius, setRadius] = useState<number | null>(null);
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [error, setError] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ? 'ok' : 'none'), () => setSession('none'));
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        // Déconnexion ou compte supprimé : plus de sorties affichées, retour à la connexion Google.
        setSession('none'); setEvents(null); setFilter(null);
        loadPrefs().then((p) => { setPrefs(p); setRadius(p.radiusKm); });
      }
    });
    loadActivePlaceName().then(setPlaceName);
    loadPrefs().then((p) => { setPrefs(p); setRadius(p.radiusKm); });
    logActivity('visit');
    return () => sub.subscription.unsubscribe();
  }, []);

  const afterSignIn = useCallback(async () => {
    await onSignedIn().catch(() => undefined);
    setSession('ok');
    // Après la connexion, on passe toujours par les préférences (pré-remplies si le compte en avait).
    router.replace('/preferences');
  }, []);

  const place = prefs ? activePlace(prefs, placeName) : null;

  const choosePlace = (name: string | null) => {
    setPlaceName(name);
    saveActivePlaceName(name);
    if (prefs) setRadius(prefs.radiusKm);
  };

  const load = useCallback(async () => {
    if (!prefs || radius == null || !place) return;
    setError(false);
    const key = cacheKey(mode, place, radius);
    const cached = await readCache(key);
    setEvents(cached && cached.length ? cached : null);  // affichage immédiat si on a déjà une liste
    const now = new Date();
    try {
      const fresh = await fetchEvents({ ...prefs, place }, WINDOWS[mode](now), radius);
      setEvents(fresh);
      writeCache(key, fresh);
    } catch {
      if (!cached?.length) { setError(true); setEvents([]); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, mode, radius, place?.lat, place?.lon, place?.label]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => applyFilters(events ?? [], { category: filter, freeOnly, query }), [events, filter, freeOnly, query]);
  const searching = query.trim().length > 0;
  const sections = useMemo(() => {
    const byDay = new Map<string, EventItem[]>();
    for (const e of visible) {
      const k = dayKey(e.starts_at);
      byDay.set(k, [...(byDay.get(k) ?? []), e]);
    }
    return [...byDay.values()].map((data) => ({ title: fullDay(data[0].starts_at), data }));
  }, [visible]);

  if (session === 'unknown') return <View style={styles.welcome}><ActivityIndicator color={colors.ink} /></View>;

  if (session === 'none') {
    return (
      <View style={styles.welcome}>
        <Stack.Screen options={{ headerRight: () => null }} />
        <LogoMark size={110} />
        <Text style={styles.welcomeTitle}>{fr.home.welcomeTitle}</Text>
        <Text style={styles.welcomeText}>{fr.home.welcomeText}</Text>
        <Text style={styles.welcomeText}>{fr.home.welcomeSignIn}</Text>
        <GoogleButton onSignedIn={afterSignIn} />
      </View>
    );
  }

  if (prefs && !prefs.place) {
    return (
      <View style={styles.welcome}>
        <LogoMark size={96} />
        <Text style={styles.welcomeTitle}>{fr.home.welcomeTitle}</Text>
        <Text style={styles.welcomeText}>{fr.home.welcomeText}</Text>
        <Link href="/preferences" asChild>
          <Pressable style={styles.cta}><Text style={styles.ctaText}>{fr.home.welcomeCta}</Text></Pressable>
        </Link>
      </View>
    );
  }

  const header = (
    <View>
      <FeedbackCard />
      <Text style={styles.title}>{fr.home.titles[mode]}</Text>
      {prefs && prefs.places.length > 0 && prefs.place ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.places} style={styles.placesWrap}>
          {[{ key: null as string | null, text: `🏠 ${prefs.place.label}` }, ...prefs.places.map((x) => ({ key: x.name as string | null, text: `📍 ${x.name}` }))].map(({ key, text }) => {
            const activeKey = placeName && prefs.places.some((x) => x.name === placeName) ? placeName : null;
            const on = key === activeKey;
            return (
              <Pressable key={key ?? 'home'} onPress={() => choosePlace(key)} style={[styles.placeChip, on && styles.placeChipOn]} accessibilityState={{ selected: on }}>
                <Text style={[styles.placeText, on && styles.placeTextOn]}>{text}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {place ? <Text style={styles.sub}>{fr.home.around(place.label, radius ?? prefs!.radiusKm)}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segment} style={styles.segmentWrap}>
        {MODES.map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.segmentItem, mode === m && styles.segmentOn]} accessibilityState={{ selected: mode === m }}>
            <Text style={[styles.segmentText, mode === m && styles.segmentTextOn]}>{fr.home.modes[m]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {events && events.length > 0 ? (
        <View style={styles.viewSwitch}>
          {(['list', 'map'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} style={[styles.viewItem, view === v && styles.viewOn]} accessibilityState={{ selected: view === v }}>
              <Text style={[styles.viewText, view === v && styles.viewTextOn]}>{v === 'list' ? fr.map.list : fr.map.map}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {events && events.length > 0 ? (
        <View style={styles.search}>
          <Text style={styles.searchIcon}>🔎</Text>
          <TextInput
            value={query} onChangeText={setQuery} placeholder={fr.home.searchPlaceholder}
            placeholderTextColor={colors.inkSoft} style={styles.searchInput} returnKeyType="search"
            autoCorrect={false} accessibilityLabel={fr.home.searchPlaceholder} maxLength={60}
          />
          {searching ? (
            <Pressable onPress={() => setQuery('')} accessibilityLabel={fr.home.clearSearch} hitSlop={10}>
              <Text style={styles.searchClear}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {events && events.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <Pressable onPress={() => setFilter(null)} style={[styles.filter, !filter && styles.filterOn]}>
            <Text style={[styles.filterText, !filter && styles.filterTextOn]}>{fr.home.all(events.length)}</Text>
          </Pressable>
          {events.some((e) => e.is_free) ? (
            <Pressable onPress={() => setFreeOnly(!freeOnly)} style={[styles.filter, freeOnly ? styles.freeOn : styles.free]} accessibilityState={{ selected: freeOnly }}>
              <Text style={styles.filterText}>{fr.home.freeOnly}</Text>
            </Pressable>
          ) : null}
          {FILTERS.filter((c) => events.some((e) => e.category === c)).map((c) => {
            const s = catStyle(c);
            const on = filter === c;
            return (
              <Pressable key={c} onPress={() => setFilter(on ? null : c)} style={[styles.filter, { backgroundColor: on ? s.color : s.tint }]}>
                <Text style={styles.filterText}>{s.emoji} {fr.prefs.categoryNames[c]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <GuidedTour />
      {events == null ? (
        <View style={styles.pad}>{header}<ActivityIndicator style={{ marginTop: 48 }} color={colors.ink} /></View>
      ) : view === 'map' && events.length > 0 && place ? (
        <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
          {header}
          <EventsMap events={visible} center={place} radiusKm={radius ?? prefs!.radiusKm} />
        </ScrollView>
      ) : (
        <SectionList
          contentContainerStyle={styles.pad}
          sections={sections}
          keyExtractor={(e) => e.id}
          ListHeaderComponent={header}
          renderSectionHeader={({ section }) => <Text style={styles.day}>{section.title}</Text>}
          renderItem={({ item }) => <EventCard event={item} />}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={(searching || freeOnly || filter) && events.length > 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>🔎</Text>
              <Text style={styles.emptyTitle}>{searching ? fr.home.noMatch(query.trim()) : fr.home.noMatchFilters}</Text>
              <Pressable style={styles.cta} onPress={() => { setQuery(''); setFreeOnly(false); setFilter(null); }}>
                <Text style={styles.ctaText}>{searching ? fr.home.clearSearch : fr.home.clearFilters}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>🎈</Text>
              <Text style={styles.emptyTitle}>{error ? fr.home.error : fr.home.emptyFor[mode]}</Text>
              {!error && radius != null ? (
                <>
                  <Text style={styles.emptyText}>{fr.home.emptyHint}</Text>
                  <Pressable style={styles.cta} onPress={() => setRadius(radius + 20)}>
                    <Text style={styles.ctaText}>{fr.home.widen(radius + 20)}</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pad: { padding: 18, paddingBottom: 40, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, marginTop: 4 },
  placesWrap: { marginTop: 10, flexGrow: 0 },
  places: { gap: 8 },
  placeChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line },
  placeChipOn: { backgroundColor: colors.sun, borderColor: colors.ink },
  placeText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  placeTextOn: { fontFamily: fonts.bodyBold },
  segmentWrap: { marginTop: 16, flexGrow: 0 },
  segment: { flexDirection: 'row', backgroundColor: '#E6ECFB', borderRadius: 999, padding: 4 },
  viewSwitch: { flexDirection: 'row', alignSelf: 'flex-start', marginTop: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 999, backgroundColor: '#FFFFFF', padding: 3 },
  viewItem: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  viewOn: { backgroundColor: colors.ink },
  viewText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  viewTextOn: { color: '#FFFFFF' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 14, marginTop: 14 },
  searchIcon: { fontSize: 15 },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, paddingVertical: 10, minWidth: 0 },
  searchClear: { fontSize: 16, color: colors.inkSoft, paddingHorizontal: 4 },
  free: { backgroundColor: '#DDF3EA', borderColor: '#BFE6D4' },
  freeOn: { backgroundColor: '#7FD1AE', borderColor: '#1D7A57' },
  segmentItem: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  segmentOn: { backgroundColor: colors.ink },
  segmentText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  segmentTextOn: { color: '#FFFFFF' },
  filters: { gap: 8, paddingVertical: 14 },
  filter: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line },
  filterOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  filterTextOn: { color: '#FFFFFF' },
  day: { fontFamily: fonts.displaySemi, fontSize: 19, color: colors.ink, marginTop: 10, marginBottom: 8 },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, gap: 8 },
  emptyEmoji: { fontSize: 48 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.ink, textAlign: 'center' },
  emptyText: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, textAlign: 'center', marginBottom: 8 },
  cta: { backgroundColor: colors.ink, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 999, marginTop: 8 },
  ctaText: { fontFamily: fonts.bodyBold, color: '#FFFFFF', fontSize: 15 },
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12, backgroundColor: colors.paper },
  welcomeTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.ink, textAlign: 'center', marginTop: 8 },
  welcomeText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.inkSoft, textAlign: 'center', maxWidth: 420 },
});
