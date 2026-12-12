import 'leaflet/dist/leaflet.css';
import './eventsMap.css';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { catStyle, colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import type { EventItem } from '../lib/api';
import { fullDay, hourLabel } from '../lib/dates';
import { groupByPlace } from '../lib/mapPins';
import type { Place } from '../lib/prefs';

const MAX_IN_POPUP = 5;

/** Bulle d'une épingle, construite élément par élément (jamais de HTML recopié depuis les sources). */
function popupContent(events: EventItem[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'sef-pop';
  for (const e of events.slice(0, MAX_IN_POPUP)) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'sef-pop-item';
    const title = document.createElement('strong');
    title.textContent = `${catStyle(e.category).emoji} ${e.title}`;
    const when = document.createElement('span');
    when.textContent = `${fullDay(e.starts_at)}, ${hourLabel(e.starts_at)}${e.is_free ? ` · ${fr.card.free}` : ''}`;
    item.append(title, when);
    item.addEventListener('click', () => router.push({ pathname: '/event/[id]', params: { id: e.id } }));
    box.append(item);
  }
  if (events.length > MAX_IN_POPUP) {
    const more = document.createElement('span');
    more.className = 'sef-pop-more';
    more.textContent = fr.map.more(events.length - MAX_IN_POPUP);
    box.append(more);
  }
  return box;
}

export function EventsMap({ events, center, radiusKm }: { events: EventItem[]; center: Place; radiusKm: number }) {
  const holder = useRef<any>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const [failed, setFailed] = useState(false);

  // Création de la carte (Leaflet est chargé seulement à ce moment-là).
  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      const L = (mod as any).default ?? mod;
      const el = holder.current as unknown as HTMLElement | null;
      if (cancelled || !el) return;
      map.current = L.map(el, { zoomControl: true, attributionControl: true });
      map.current.attributionControl.setPrefix('Leaflet');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, attribution: '© OpenStreetMap',
      }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      map.current.setView([center.lat, center.lon], 12);
      draw(L);
    }).catch(() => setFailed(true));
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = (L: any) => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    L.circleMarker([center.lat, center.lon], { radius: 8, color: '#FFFFFF', weight: 3, fillColor: colors.ink, fillOpacity: 1 })
      .bindTooltip(document.createTextNode(center.label)).addTo(layer.current);
    const pins = groupByPlace(events);
    for (const pin of pins) {
      const cat = catStyle(pin.events[0].category);
      L.circleMarker([pin.lat, pin.lon], {
        radius: pin.events.length > 1 ? 12 : 9, color: colors.ink, weight: 2, fillColor: cat.color, fillOpacity: 0.95,
      }).bindPopup(() => popupContent(pin.events), { maxWidth: 260 }).addTo(layer.current);
    }
    if (pins.length) {
      const bounds = L.latLngBounds([[center.lat, center.lon], ...pins.map((p) => [p.lat, p.lon])]);
      map.current.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    } else {
      map.current.setView([center.lat, center.lon], radiusKm <= 10 ? 13 : 11);
    }
  };

  // Mise à jour des épingles quand la liste ou le lieu change.
  useEffect(() => {
    if (!map.current) return;
    import('leaflet').then((mod) => draw((mod as any).default ?? mod)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, center.lat, center.lon]);

  if (failed) return <Text style={styles.fail}>{fr.map.error}</Text>;
  return (
    <View>
      <View ref={holder} style={styles.map} accessibilityLabel={fr.map.label(events.length)} />
      <Text style={styles.hint}>{fr.map.hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 460, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: '#E8EEF9', marginTop: 4 },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, textAlign: 'center', marginTop: 8 },
  fail: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, textAlign: 'center', padding: 24 },
});
