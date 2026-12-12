import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';

const KEY = 'tour.seen';

/** Première visite : trois écrans très courts, puis plus jamais (sauf réinstallation). */
export function GuidedTour() {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setStep(v ? null : 0)).catch(() => setStep(null));
  }, []);

  const done = () => { setStep(null); AsyncStorage.setItem(KEY, '1').catch(() => undefined); };
  if (step === null) return null;
  const s = fr.tour.steps[step];
  const last = step === fr.tour.steps.length - 1;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={done}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{s.title}</Text>
          <Text style={styles.text}>{s.text}</Text>
          <View style={styles.dots}>
            {fr.tour.steps.map((_, i) => <View key={i} style={[styles.dot, i === step && styles.dotOn]} />)}
          </View>
          <View style={styles.row}>
            {!last ? (
              <Pressable onPress={done} hitSlop={8}><Text style={styles.skip}>{fr.tour.skip}</Text></Pressable>
            ) : <View />}
            <Pressable style={styles.next} onPress={() => (last ? done() : setStep(step + 1))}>
              <Text style={styles.nextText}>{last ? fr.tour.start : fr.tour.next}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(30,42,90,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 22, gap: 12, width: '100%', maxWidth: 380 },
  title: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center', marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { backgroundColor: colors.ink, width: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  skip: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.inkSoft },
  next: { backgroundColor: colors.ink, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 },
  nextText: { fontFamily: fonts.bodyBold, fontSize: 15, color: '#FFFFFF' },
});
