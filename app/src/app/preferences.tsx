import { Stack } from 'expo-router';
import { fr } from '../i18n/fr';
import { PreferencesScreen } from '../screens/PreferencesScreen';

export default function PreferencesRoute() {
  return (
    <>
      <Stack.Screen options={{ title: fr.prefs.title, headerRight: () => null }} />
      <PreferencesScreen />
    </>
  );
}
