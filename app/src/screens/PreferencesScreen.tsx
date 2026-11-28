import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../constants/ui';
import { fr } from '../i18n/fr';
import { getCurrentPlace, searchCommunes } from '../lib/location';
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Place, type Prefs } from '../lib/prefs';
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

  useEffect(() => { loadPrefs().then((loaded) => { setP(loaded); setSearching(!loaded.place); }); }, []);
  useEffect(() => {
    let alive = true;
    searchCommunes(query).then((r) => alive && setResults(r));
    return () => { alive = false; };
  }, [query]);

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
    router.replace('/');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <Text style={styles.h}>{fr.prefs.place}</Text>
      {p.place ? <Text style={styles.value}>📍 {p.place.label}</Text> : null}
      <View style={styles.row}>
        <Chip label={fr.prefs.useLocation} on={false} onPress={useLocation} />
        <Chip label={fr.prefs.chooseCommune} on={searching} onPress={() => setSearching(true)} />
      </View>
      {denied ? <Text style={styles.warn}>{fr.prefs.locationDenied}</Text> : null}
      {searching ? (
        <View>
          <TextInput style={styles.input} placeholder={fr.prefs.searchPlaceholder} value={query} onChangeText={setQuery} />
          {results.map((r) => (
            <Pressable key={`${r.insee}-${r.label}`} onPress={() => { setP({ ...p, place: r }); setSearching(false); setQuery(''); }}>
              <Text style={styles.result}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.h}>{fr.prefs.children}</Text>
      <View style={styles.row}>
        {p.birthYears.map((y, i) => (
          <Chip key={`${y}-${i}`} label={`${y} ✕`} on onPress={() => setP({ ...p, birthYears: p.birthYears.filter((_, j) => j !== i) })} />
        ))}
      </View>
      <View style={styles.row}>
        <TextInput style={[styles.input, { flex: 1 }]} placeholder="2019" keyboardType="number-pad" value={year} onChangeText={setYear} maxLength={4} />
        <Chip label={fr.prefs.addChild} on={false} onPress={addChild} />
      </View>

      <Text style={styles.h}>{fr.prefs.budget}</Text>
      <View style={styles.row}>
        {BUDGETS.map((b) => <Chip key={b} label={b === 0 ? 'Gratuit' : `${b} €`} on={p.maxPrice === b} onPress={() => setP({ ...p, maxPrice: b })} />)}
      </View>

      <Text style={styles.h}>{fr.prefs.distance}</Text>
      <View style={styles.row}>
        {DISTANCES.map((d) => <Chip key={d} label={`${d} km`} on={p.radiusKm === d} onPress={() => setP({ ...p, radiusKm: d })} />)}
      </View>

      <Text style={styles.h}>{fr.prefs.categories}</Text>
      <View style={styles.row}>
        {CATEGORIES.map((c) => <Chip key={c} label={fr.prefs.categoryNames[c]} on={p.categories.includes(c)} onPress={() => setP({ ...p, categories: toggle(p.categories, c) })} />)}
      </View>

      <Text style={styles.h}>{fr.prefs.days}</Text>
      <View style={styles.row}>
        {fr.prefs.dayNames.map((name, i) => <Chip key={name} label={name} on={p.days.includes(i + 1)} onPress={() => setP({ ...p, days: toggle(p.days, i + 1) })} />)}
      </View>

      <Pressable style={[styles.save, !p.place && { opacity: 0.5 }]} disabled={!p.place} onPress={save}>
        <Text style={styles.saveText}>{fr.prefs.save}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, gap: 10 },
  h: { fontWeight: '700', color: colors.text, marginTop: 12, fontSize: 16 },
  value: { color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.primarySoft },
  chipOn: { backgroundColor: colors.primary },
  chipText: { color: colors.primary },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  input: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', borderRadius: 10, padding: 10 },
  result: { padding: 10, borderBottomWidth: 1, borderColor: colors.border, color: colors.text },
  warn: { color: colors.accent },
  save: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  saveText: { color: '#fff', fontWeight: '700' },
});
