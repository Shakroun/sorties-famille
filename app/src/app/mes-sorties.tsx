import { Stack } from 'expo-router';
import { fr } from '../i18n/fr';
import { MesSortiesScreen } from '../screens/MesSortiesScreen';

export default function MesSortiesRoute() {
  return (
    <>
      <Stack.Screen options={{ title: fr.mine.title, headerRight: () => null }} />
      <MesSortiesScreen />
    </>
  );
}
