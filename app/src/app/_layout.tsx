import { Baloo2_600SemiBold, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { NunitoSans_400Regular, NunitoSans_600SemiBold, NunitoSans_700Bold } from '@expo-google-fonts/nunito-sans';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { isStandalone, resetIfFreshInstall } from '../lib/freshInstall';
import { registerServiceWorker } from '../lib/push';
import { Link, Stack } from 'expo-router';
import { Platform, Pressable, Text, View } from 'react-native';
import { isFramed } from '../lib/frame';
import { InstallBanner } from '../components/InstallBanner';
import { LogoMark } from '../components/Logo';
import { colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';

function Brand() {
  return (
    <Link href="/" asChild>
      <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="link">
        <LogoMark size={34} />
        <Text style={{ fontFamily: fonts.display, fontSize: 21, color: colors.ink, marginTop: 3 }}>{fr.appName}</Text>
      </Pressable>
    </Link>
  );
}

function HeaderLinks() {
  const btn = { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginRight: 4 }}>
      <Link href="/mes-sorties" asChild>
        <Pressable style={btn} accessibilityLabel={fr.mine.title}><Text style={{ fontSize: 18 }}>⭐</Text></Pressable>
      </Link>
      <Link href="/preferences" asChild>
        <Pressable style={btn} accessibilityLabel={fr.prefs.title}><Text style={{ fontSize: 18 }}>⚙️</Text></Pressable>
      </Link>
      <Link href="/compte" asChild>
        <Pressable style={btn} accessibilityLabel={fr.account.title}><Text style={{ fontSize: 18 }}>👤</Text></Pressable>
      </Link>
    </View>
  );
}

export default function RootLayout() {
  // Sur le web, les polices allégées sont déclarées dans la page (font-display: swap) : rien à attendre.
  const [loaded] = useFonts(Platform.OS === 'web' ? {} : { Baloo2_600SemiBold, Baloo2_700Bold, NunitoSans_400Regular, NunitoSans_600SemiBold, NunitoSans_700Bold });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Affichée dans le cadre d'un autre site : on reste vide (personne ne peut nous faire cliquer à l'aveugle).
    if (Platform.OS === 'web' && isFramed()) return;
    resetIfFreshInstall(isStandalone()).finally(() => setReady(true)); registerServiceWorker(); }, []);
  if (!loaded || !ready) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.paper },
        headerShadowVisible: false,
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
        contentStyle: { backgroundColor: colors.paper },
        headerRight: () => <HeaderLinks />,
      }}
    >
      <Stack.Screen name="index" options={{ headerTitle: () => <Brand />, title: fr.appName }} />
      <Stack.Screen name="event/[id]" options={{ title: '' }} />
    </Stack>
    <InstallBanner />
    </View>
  );
}
