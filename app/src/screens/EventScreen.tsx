import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ageLabel, priceLabel } from '../components/EventCard';
import { GoogleButton } from '../components/GoogleButton';
import { catStyle, colors, fonts } from '../constants/ui';
import { fr } from '../i18n/fr';
import { logActivity, reportEvent, type ReportReason } from '../lib/activity';
import { fetchEvent, type EventItem } from '../lib/api';
import { googleCalendarUrl, icsContent } from '../lib/calendar';
import { setReturnTo } from '../lib/returnTo';
import { safeUrl } from '../lib/safeUrl';
import { copyLink, shareEvent, shareText, smsUrl, whatsappUrl } from '../lib/share';
import { supabase } from '../lib/supabase';
import { onSignedIn } from '../lib/sync';
import { fullDay, hourLabel } from '../lib/dates';
import { defaultReminders, getSaved, REMIND_CODES, saveEvent, setReminders, unsaveEvent, type RemindCode } from '../lib/saved';

function Row({ icon, title, detail, onPress }: { icon: string; title: string; detail?: string | null; onPress?: () => void }) {
  const content = (
    <View style={styles.row}>
      <View style={styles.rowIcon}><Text style={{ fontSize: 18 }}>{icon}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, onPress && styles.rowLink]}>{title}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="link">{content}</Pressable> : content;
}

export function EventScreen({ id, from }: { id: string; from?: string }) {
  const [event, setEvent] = useState<EventItem | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [remind, setRemind] = useState<RemindCode[]>([]);
  const [reporting, setReporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [askSignIn, setAskSignIn] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);

  useEffect(() => {
    fetchEvent(id).then(setEvent);
    getSaved(id).then((row) => { setSaved(!!row); if (row) setRemind(row.remind ?? []); }).catch(() => undefined);
    if (from === 'weekly') logActivity('weekly_click', id);
    if (from === 'share') logActivity('share_open', id);
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session), () => setSignedIn(false));
  }, [id, from]);

  // Connexion depuis une sortie partagée : préférences d'abord, puis retour sur cette sortie.
  const afterSignIn = async () => {
    await onSignedIn().catch(() => undefined);
    await setReturnTo(`/event/${encodeURIComponent(id)}`);
    router.replace('/preferences');
  };

  if (event === undefined) return null;
  if (event === null) {
    return (
      <View style={styles.missing}>
        <Text style={{ fontSize: 44 }}>🎈</Text>
        <Text style={styles.missingText}>{fr.event.notFound}</Text>
      </View>
    );
  }

  const cat = catStyle(event.category);
  const sourceUrl = safeUrl(event.source_url);
  const bookingUrl = safeUrl(event.booking_url ?? null);
  const sameDay = fullDay(event.starts_at) === fullDay(event.ends_at);
  const when = sameDay ? fullDay(event.starts_at) : `${fullDay(event.starts_at)} au ${fullDay(event.ends_at).toLowerCase()}`;
  const hours = sameDay ? `de ${hourLabel(event.starts_at)} à ${hourLabel(event.ends_at)}` : null;
  const street = [event.address, [event.postcode, event.commune].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const mapQuery = encodeURIComponent(street || event.commune || '');

  const toggleSave = async () => {
    if (!signedIn) { setAskSignIn(true); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) {
        const codes = await defaultReminders();
        setRemind(codes);
        await saveEvent(event, codes);
      } else await unsaveEvent(event.id);
    } catch { setSaved(!next); }
  };

  const toggleRemind = (code: RemindCode) => {
    const next = REMIND_CODES.filter((c) => (c === code ? !remind.includes(c) : remind.includes(c)));
    setRemind(next);
    setReminders(event.id, next).catch(() => undefined);
  };

  const appUrl = typeof window !== 'undefined' && window.location ? window.location.origin + (process.env.EXPO_PUBLIC_BASE_URL ?? '') : 'https://sortiesenfamille.github.io';

  const addToCalendar = () => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (/iphone|ipad|ipod|macintosh/i.test(ua) && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
      // Agenda Apple : fichier .ics avec rappel 2 heures avant.
      const url = URL.createObjectURL(new Blob([icsContent(event, appUrl)], { type: 'text/calendar' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'sortie.ics' });
      document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    Linking.openURL(googleCalendarUrl(event, appUrl));
  };

  const share = async () => {
    logActivity('share', event.id);
    const r = await shareEvent(event, appUrl);
    if (r === 'fallback') setShareMenu(!shareMenu);
  };

  const signInBox = (text: string) => (
    <View style={styles.invite}>
      <Text style={styles.inviteText}>{text}</Text>
      <GoogleButton onSignedIn={afterSignIn} />
    </View>
  );

  const report = async (reason: ReportReason) => {
    try {
      const r = await reportEvent(event.id, reason);
      setMessage(r === 'ok' ? fr.event.reported : fr.event.alreadyReported);
    } catch {
      setMessage(fr.event.reportError);
    }
    setReporting(false);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {signedIn === false && from === 'share' ? signInBox(fr.event.sharedWelcome) : null}
      <View style={[styles.hero, { backgroundColor: cat.tint }]}>
        <View style={[styles.sticker, { backgroundColor: cat.color }]}><Text style={{ fontSize: 30 }}>{cat.emoji}</Text></View>
        <View style={styles.heroTags}>
          <Text style={[styles.tag, { backgroundColor: cat.color }]}>{cat.label}</Text>
          {event.is_municipal ? <Text style={[styles.tag, styles.tagMairie]}>{fr.card.municipal}</Text> : null}
        </View>
        <Text style={styles.title}>{event.title}</Text>
      </View>

      <View style={styles.card}>
        <Row icon="🗓️" title={when} detail={hours} />
        {street ? <Row icon="📍" title={event.organizer || event.commune || ''} detail={`${street} · ${fr.event.map}`} onPress={() => Linking.openURL(`https://www.openstreetmap.org/search?query=${mapQuery}`)} /> : null}
        <Row icon="💶" title={priceLabel(event)} />
        <Row icon="🧒" title={ageLabel(event)} />
        {event.booking_required || bookingUrl ? (
          <Row icon="📝" title={event.booking_required ? fr.event.bookingRequired : fr.event.bookingAdvised}
            detail={event.booking_required ? fr.event.bookingHint : null} />
        ) : null}
        {event.likes ? <Row icon="💛" title={fr.card.likes(event.likes)} /> : null}
      </View>

      {bookingUrl ? (
        <Pressable style={styles.book} onPress={() => Linking.openURL(bookingUrl)} accessibilityRole="link">
          <Text style={styles.bookText}>{fr.event.bookOnline}</Text>
        </Pressable>
      ) : null}

      {event.summary ? <Text style={styles.summary}>{event.summary}</Text> : null}

      {sourceUrl ? (
        <Pressable style={styles.primary} onPress={() => { logActivity('source_click', event.id); Linking.openURL(sourceUrl); }}>
          <Text style={styles.primaryText}>{fr.event.source}</Text>
        </Pressable>
      ) : null}
      <Pressable style={[styles.secondary, saved && styles.secondaryDone]} onPress={toggleSave}>
        <Text style={styles.secondaryText}>{saved ? fr.event.saved : fr.event.save}</Text>
      </Pressable>
      {askSignIn && !signedIn && from !== 'share' ? signInBox(fr.event.signInToSave) : null}
      {saved ? (
        <View style={styles.remindBox}>
          <Text style={styles.remindTitle}>{fr.event.remindTitle}</Text>
          <View style={styles.remindRow}>
            {REMIND_CODES.map((c) => {
              const on = remind.includes(c);
              return (
                <Pressable key={c} onPress={() => toggleRemind(c)} style={[styles.remindChip, on && styles.remindChipOn]} accessibilityState={{ checked: on }}>
                  <Text style={[styles.remindText, on && styles.remindTextOn]}>{fr.event.remind[c]}</Text>
                </Pressable>
              );
            })}
          </View>
          {remind.length === 0 ? <Text style={styles.hint}>{fr.event.remindNone}</Text> : null}
        </View>
      ) : null}
      <Pressable style={styles.outline} onPress={addToCalendar}>
        <Text style={styles.outlineText}>{fr.event.calendar}</Text>
      </Pressable>
      <Pressable style={styles.outline} onPress={share}>
        <Text style={styles.outlineText}>{fr.event.share}</Text>
      </Pressable>
      {shareMenu ? (
        <View style={styles.shareRow}>
          <Pressable style={[styles.shareBtn, { backgroundColor: '#25D366' }]} onPress={() => Linking.openURL(whatsappUrl(shareText(event, appUrl)))}>
            <Text style={[styles.shareText, { color: '#FFFFFF' }]}>{fr.event.shareWhatsapp}</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={() => Linking.openURL(smsUrl(shareText(event, appUrl)))}>
            <Text style={styles.shareText}>{fr.event.shareSms}</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={async () => { if (await copyLink(event, appUrl)) setMessage(fr.event.shareCopied); }}>
            <Text style={styles.shareText}>{fr.event.shareCopy}</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable onPress={() => setReporting(!reporting)} style={{ alignSelf: 'center', padding: 10 }}>
        <Text style={styles.reportLink}>{fr.event.report}</Text>
      </Pressable>
      {reporting ? (
        <View style={styles.reasons}>
          {(Object.keys(fr.event.reasons) as ReportReason[]).map((r) => (
            <Pressable key={r} style={styles.reason} onPress={() => report(r)}>
              <Text style={styles.reasonText}>{fr.event.reasons[r]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 18, paddingBottom: 48, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' },
  hero: { borderRadius: 24, padding: 20, gap: 12 },
  sticker: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  heroTags: { flexDirection: 'row', gap: 6 },
  tag: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.ink, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  tagMairie: { backgroundColor: colors.ink, color: '#FFFFFF' },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  rowLink: { textDecorationLine: 'underline' },
  rowDetail: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft, marginTop: 1 },
  summary: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.ink, paddingHorizontal: 4 },
  invite: { backgroundColor: '#FFF6DA', borderRadius: 20, borderWidth: 1, borderColor: '#F2D58A', padding: 16, gap: 12, alignItems: 'center' },
  inviteText: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, color: colors.ink, textAlign: 'center' },
  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  shareBtn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 999, backgroundColor: '#EEF2FC' },
  shareText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  book: { backgroundColor: '#FFF1D6', borderWidth: 1.5, borderColor: '#E0A23A', paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
  bookText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#8A5300' },
  primary: { backgroundColor: colors.ink, paddingVertical: 15, borderRadius: 999, alignItems: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 16, color: '#FFFFFF' },
  secondary: { backgroundColor: colors.sun, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
  secondaryDone: { backgroundColor: '#DDF3EA' },
  secondaryText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  remindBox: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  remindTitle: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  remindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  remindChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#EEF2FC' },
  remindChipOn: { backgroundColor: colors.ink },
  remindText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  remindTextOn: { color: '#FFFFFF' },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft, textAlign: 'center', marginTop: -6 },
  outline: { borderWidth: 1.5, borderColor: colors.ink, paddingVertical: 13, borderRadius: 999, alignItems: 'center' },
  outlineText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  reportLink: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft, textDecorationLine: 'underline' },
  reasons: { gap: 8 },
  reason: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: 12, borderRadius: 14 },
  reasonText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  message: { fontFamily: fonts.bodySemi, color: '#1D7A57', textAlign: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, backgroundColor: colors.paper },
  missingText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink, textAlign: 'center' },
});
