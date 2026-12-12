import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { fullDay } from '../lib/dates';
import { answerFeedback, pendingFeedback, type SavedOuting } from '../lib/saved';

/** Après une sortie gardée : « Vous y êtes allés ? » puis « C'était bien ? ». */
export function FeedbackCard() {
  const [item, setItem] = useState<SavedOuting | null>(null);
  const [step, setStep] = useState<'ask' | 'rate' | 'thanks'>('ask');

  useEffect(() => { pendingFeedback().then((p) => setItem(p[0] ?? null)).catch(() => undefined); }, []);

  if (!item) return null;
  if (step === 'thanks') return <View style={styles.card}><Text style={styles.title}>{fr.feedback.thanks}</Text></View>;

  const day = fullDay(item.starts_at).toLowerCase();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{step === 'ask' ? fr.feedback.question(item.title, day) : fr.feedback.rate}</Text>
      <View style={styles.row}>
        {step === 'ask' ? (
          <>
            <Pressable style={styles.btn} onPress={() => setStep('rate')}><Text style={styles.btnText}>{fr.feedback.yes}</Text></Pressable>
            <Pressable style={styles.btnLight} onPress={async () => { await answerFeedback(item.id, false); setStep('thanks'); }}><Text style={styles.btnLightText}>{fr.feedback.no}</Text></Pressable>
          </>
        ) : (
          <>
            <Pressable style={styles.btn} onPress={async () => { await answerFeedback(item.id, true, 'bien'); setStep('thanks'); }}><Text style={styles.btnText}>{fr.feedback.good}</Text></Pressable>
            <Pressable style={styles.btnLight} onPress={async () => { await answerFeedback(item.id, true, 'moyen'); setStep('thanks'); }}><Text style={styles.btnLightText}>{fr.feedback.meh}</Text></Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF4D6', borderRadius: 20, padding: 16, gap: 12, marginTop: 14, borderWidth: 1, borderColor: '#FFE2A0' },
  title: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, color: colors.ink },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  btn: { backgroundColor: colors.ink, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  btnText: { fontFamily: fonts.bodyBold, color: '#FFFFFF', fontSize: 14 },
  btnLight: { backgroundColor: '#FFFFFF', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
  btnLightText: { fontFamily: fonts.bodyBold, color: colors.ink, fontSize: 14 },
});
