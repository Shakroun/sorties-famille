import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { colors } from '../constants/ui';
import { fr } from '../i18n/fr';

function HeaderLinks() {
  return (
    <View style={{ flexDirection: 'row', gap: 16, marginRight: 12 }}>
      <Link href="/preferences"><Text style={{ fontSize: 20 }}>⚙️</Text></Link>
      <Link href="/compte"><Text style={{ fontSize: 20 }}>👤</Text></Link>
    </View>
  );
}

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        contentStyle: { backgroundColor: colors.bg },
        headerRight: () => <HeaderLinks />,
      }}
    >
      <Stack.Screen name="index" options={{ title: fr.appName }} />
      <Stack.Screen name="event/[id]" options={{ title: '' }} />
    </Stack>
  );
}
