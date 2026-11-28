import { Stack } from 'expo-router';
import { fr } from '../i18n/fr';
import { CompteScreen } from '../screens/CompteScreen';

export default function CompteRoute() {
  return (
    <>
      <Stack.Screen options={{ title: fr.account.title, headerRight: () => null }} />
      <CompteScreen />
    </>
  );
}
