import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import type { EventItem } from '../lib/api';
import type { Place } from '../lib/prefs';

/** Version téléphone (appli native, plus tard) : la carte n'existe pour l'instant que sur la version web. */
export function EventsMap(_: { events: EventItem[]; center: Place; radiusKm: number }) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{fr.map.webOnly}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 24, alignItems: 'center' },
  text: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSoft, textAlign: 'center' },
});
