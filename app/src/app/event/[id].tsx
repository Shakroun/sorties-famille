import { useLocalSearchParams } from 'expo-router';
import { EventScreen } from '../../screens/EventScreen';

export default function EventRoute() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  return <EventScreen id={String(id)} from={from} />;
}
