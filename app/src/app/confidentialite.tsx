import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../constants/ui';

const CONTACT = process.env.EXPO_PUBLIC_CONTACT_EMAIL ?? '';

const SECTIONS: [string, string][] = [
  ['Responsable du traitement', 'Slim Chakroun, à titre personnel, dans le cadre d\'une phase de test privée.'],
  ['Données traitées', 'Adresse e-mail (si vous créez un compte), années de naissance des enfants (jamais leur nom), commune choisie (jamais votre adresse exacte), préférences de sortie, abonnement aux notifications, compteurs d\'usage anonymisés (visites, clics, « J\'y suis allé »).'],
  ['Finalités', 'Vous proposer des sorties adaptées, vous envoyer la sélection du jeudi si vous l\'avez demandée, et mesurer si le service est utile.'],
  ['Position', 'Votre position n\'est utilisée qu\'au moment où vous la demandez, et elle est immédiatement ramenée au centre de votre commune. Aucun suivi en arrière-plan.'],
  ['Durée de conservation', 'Jusqu\'à la suppression de votre compte. Sans compte, vos préférences restent uniquement sur votre appareil.'],
  ['Partage', 'Aucune vente ni partage de vos données. Aucune publicité, aucun outil de suivi tiers.'],
  ['Vos droits', `Vous pouvez supprimer votre compte à tout moment depuis « Mon compte ». Pour exercer vos droits d'accès, de rectification ou d'opposition : ${CONTACT || 'contactez le responsable du traitement'}.`],
];

export default function Confidentialite() {
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
      <Stack.Screen options={{ title: 'Confidentialité', headerRight: () => null }} />
      {SECTIONS.map(([h, t]) => (
        <Text key={h} style={styles.p}><Text style={styles.h}>{h}{'\n'}</Text>{t}</Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 20, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' },
  h: { fontFamily: fonts.display, fontSize: 17, color: colors.ink },
  p: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, lineHeight: 23 },
});
