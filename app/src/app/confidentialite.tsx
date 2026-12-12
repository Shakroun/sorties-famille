import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../constants/ui';

const CONTACT = process.env.EXPO_PUBLIC_CONTACT_EMAIL ?? '';

const SECTIONS: [string, string][] = [
  ['Responsable du traitement', 'Slim Chakroun, à titre personnel, dans le cadre d\'une phase de test privée.'],
  ['Données traitées', 'Si vous créez un compte : votre nom et votre adresse e-mail transmis par Google lors de la connexion (aucun e-mail ne vous est jamais envoyé), les années de naissance des enfants (jamais leur nom), la commune choisie (jamais votre adresse exacte), vos préférences de sortie et l\'abonnement aux notifications de vos appareils. Pour tout le monde : des compteurs d\'usage anonymes (visites, clics, « J\'y suis allé »).'],
  ['Finalités', 'Vous proposer des sorties adaptées, vous connecter, vous envoyer la notification du jeudi si vous l\'avez activée (jamais par e-mail), et mesurer si le service est utile.'],
  ['Position', 'Votre position n\'est utilisée qu\'au moment où vous la demandez, et elle est immédiatement ramenée au centre de votre commune. Aucun suivi en arrière-plan.'],
  ['Durée de conservation', 'Jusqu\'à la suppression de votre compte. Sans compte, vos préférences restent uniquement sur votre téléphone.'],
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
