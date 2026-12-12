import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { getCurrentPlace, searchCommunes } from '../lib/location';
import { DEFAULT_PREFS, loadPrefs, MAX_PLACES, savePrefs, type Place, type Prefs } from '../lib/prefs';
import { takeReturnTo } from '../lib/returnTo';
import { syncPrefsToAccount } from '../lib/sync';

const DISTANCES = [5, 10, 20, 30, 50, 100];
const BUDGETS = [0, 5, 10, 15, 20, 30, 50];
const CATEGORIES = ['atelier', 'spectacle', 'fete', 'sport', 'nature', 'culture'];

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={on ? styles.chipTextOn : styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export function PreferencesScreen() {
  const [p, setP] = useState<Prefs>(DEFAULT_PREFS);
  const [year, setYear] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [denied, setDenied] = useState(false);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQuery, setNewQuery] = useState('');
  const [newResults, setNewResults] = useState<Place[]>([]);

  useEffect(() => { loadPrefs().then((loaded) => { setP(loaded); setSearching(!loaded.place); }); }, []);
  useEffect(() => {
    let alive = true;
    searchCommunes(query).then((r) => alive && setResults(r));
    return () => { alive = false; };
  }, [query]);

  useEffect(() => {
    let alive = true;
    searchCommunes(newQuery).then((r) => alive && setNewResults(r));
    return () => { alive = false; };
  }, [newQuery]);

  const addPlace = (r: Place) => {
    const name = newName.trim().slice(0, 30) || r.label;
    const others = p.places.filter((x) => x.name !== name);
    setP({ ...p, places: [...others, { ...r, name }].slice(0, MAX_PLACES) });
    setAdding(false); setNewName(''); setNewQuery('');
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const thisYear = new Date().getFullYear();

  const addChild = () => {
    const y = Number(year);
    if (Number.isInteger(y) && y >= thisYear - 18 && y <= thisYear) setP({ ...p, birthYears: [...p.birthYears, y] });
    setYear('');
  };

  const useLocation = async () => {
    const place = await getCurrentPlace();
    if (place) { setP({ ...p, place }); setDenied(false); setSearching(false); } else { setDenied(true); setSearching(true); }
  };

  const save = async () => {
    await savePrefs(p);
    syncPrefsToAccount(p).catch(() => undefined);
    // Nouveau venu arrivé par une sortie partagée : on le ramène sur cette sortie.
    router.replace((await takeReturnTo()) ?? '/');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <Text style={styles.intro}>{fr.prefs.intro}</Text>
      <View style={styles.section}>
      <Text style={styles.h}>{fr.prefs.place}</Text>
      {p.place ? <Text style={styles.value}>📍 {p.place.label}</Text> : null}
      <View style={styles.row}>
        <Chip label={fr.prefs.useLocation} on={false} onPress={useLocation} />
        <Chip label={fr.prefs.chooseCommune} on={searching} onPress={() => setSearching(true)} />
      </View>
      {denied ? <Text style={styles.warn}>{fr.prefs.locationDenied}</Text> : null}
      {searching ? (
        <View>
          <TextInput placeholderTextColor="#9AA7C7" style={styles.input} placeholder={fr.prefs.searchPlaceholder} value={query} onChangeText={setQuery} />
          {results.map((r) => (
            <Pressable key={`${r.insee}-${r.label}`} onPress={() => { setP({ ...p, place: r }); setSearching(false); setQuery(''); }}>
              <Text style={styles.result}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={[styles.h, styles.hGap]}>{fr.prefs.otherPlaces}</Text>
      <Text style={styles.hint}>{fr.prefs.otherPlacesHint}</Text>
      {p.places.map((x) => (
        <View key={x.name} style={styles.placeRow}>
          <Text style={[styles.value, { flex: 1 }]}>📍 {x.name} · {x.label}</Text>
          <Pressable onPress={() => setP({ ...p, places: p.places.filter((y) => y.name !== x.name) })}
            accessibilityLabel={`Retirer ${x.name}`} hitSlop={10}>
            <Text style={styles.remove}>✕</Text>
          </Pressable>
        </View>
      ))}
      {adding ? (
        <View style={{ gap: 8 }}>
          <TextInput placeholderTextColor="#9AA7C7" style={styles.input} placeholder={fr.prefs.placeName} value={newName} onChangeText={setNewName} maxLength={30} />
          <TextInput placeholderTextColor="#9AA7C7" style={styles.input} placeholder={fr.prefs.placeCommune} value={newQuery} onChangeText={setNewQuery} />
          {newResults.map((r) => (
            <Pressable key={`n-${r.insee}-${r.label}`} onPress={() => addPlace(r)}>
              <Text style={styles.result}>{r.label}</Text>
            </Pressable>
          ))}
          <Chip label={fr.prefs.cancel} on={false} onPress={() => { setAdding(false); setNewName(''); setNewQuery(''); }} />
        </View>
      ) : p.places.length < MAX_PLACES ? (
        <View style={styles.row}><Chip label={fr.prefs.addPlace} on={false} onPress={() => setAdding(true)} /></View>
      ) : null}

      </View>
      <View style={styles.section}>
      <Text style={styles.h}>{fr.prefs.children}</Text>
      <Text style={styles.hint}>{fr.prefs.childrenHint}</Text>
      <View style={styles.row}>
        {p.birthYears.map((y, i) => (
          <Chip key={`${y}-${i}`} label={`${y} ✕`} on onPress={() => setP({ ...p, birthYears: p.birthYears.filter((_, j) => j !== i) })} />
        ))}
      </View>
      <View style={styles.row}>
        <TextInput placeholderTextColor="#9AA7C7" style={[styles.input, { flex: 1 }]} placeholder="2019" keyboardType="number-pad" value={year} onChangeText={setYear} maxLength={4} />
        <Chip label={fr.prefs.addChild} on={false} onPress={addChild} />
      </View>

      </View>
      <View style={styles.section}>
      <Text style={styles.h}>{fr.prefs.budget}</Text>
      <View style={styles.row}>
        {BUDGETS.map((b) => <Chip key={b} label={b === 0 ? 'Gratuit' : `${b} €`} on={p.maxPrice === b} onPress={() => setP({ ...p, maxPrice: b })} />)}
      </View>

      <Text style={[styles.h, styles.hGap]}>{fr.prefs.distance}</Text>
      <Text style={styles.hint}>{fr.prefs.distanceHint}</Text>
      <View style={styles.row}>
        {DISTANCES.map((d) => <Chip key={d} label={`${d} km`} on={p.radiusKm === d} onPress={() => setP({ ...p, radiusKm: d })} />)}
      </View>

      </View>
      <View style={styles.section}>
      <Text style={styles.h}>{fr.prefs.categories}</Text>
      <View style={styles.row}>
        {CATEGORIES.map((c) => <Chip key={c} label={fr.prefs.categoryNames[c]} on={p.categories.includes(c)} onPress={() => setP({ ...p, categories: toggle(p.categories, c) })} />)}
      </View>

      <Text style={[styles.h, styles.hGap]}>{fr.prefs.days}</Text>
      <View style={styles.row}>
        {fr.prefs.dayNames.map((name, i) => <Chip key={name} label={name} on={p.days.includes(i + 1)} onPress={() => setP({ ...p, days: toggle(p.days, i + 1) })} />)}
      </View>

      </View>
      <Pressable style={[styles.save, !p.place && { opacity: 0.5 }]} disabled={!p.place} onPress={save}>
        <Text style={styles.saveText}>{fr.prefs.save}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  pad: { padding: 18, gap: 14, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  intro: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.inkSoft },
  section: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  h: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  hGap: { marginTop: 8 },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, marginTop: -6 },
  value: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: '#EEF2FC' },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  chipTextOn: { fontFamily: fonts.bodyBold, fontSize: 14, color: '#FFFFFF' },
  input: { fontFamily: fonts.body, fontSize: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, color: colors.ink },
  result: { fontFamily: fonts.bodySemi, fontSize: 15, paddingVertical: 11, paddingHorizontal: 4, borderBottomWidth: 1, borderColor: colors.line, color: colors.ink },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  remove: { fontSize: 16, color: colors.inkSoft, paddingHorizontal: 6 },
  warn: { fontFamily: fonts.bodySemi, color: '#C2410C' },
  save: { backgroundColor: colors.ink, paddingVertical: 15, borderRadius: 999, alignItems: 'center', marginTop: 4 },
  saveText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#FFFFFF' },
});
