import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Settings, StyleSheet, Text, View } from 'react-native';
import {
  cadenceDayHalves, chooseDayAmount, fixCount, formatHalves, refill, supplyLastsUntil, takeDose, todayStatus, undo,
  type Med, type MedEvent, type TakeEvent,
} from './src/logic/doses';
import { deviceLanguage, formatDate, formatTime, t, type Lang } from './src/i18n';
import { loadData, newId, saveData, type AppData } from './src/store';
import { demoData, scene as loadScene, type SceneUi } from './src/demo';
import { signatureExpiry } from './src/signature';
import { daysLeft } from './src/provision';
import { MedCard } from './src/ui/MedCard';
import { ConfirmSheet, FixSheet, RefillSheet, TakeSheet } from './src/ui/Sheets';
import { color, size } from './src/ui/theme';

type SheetState =
  | null
  | { kind: 'confirm'; takes: TakeEvent[]; question: string; yes: string; onYes: () => void }
  | { kind: 'take'; medId: string; askTime: boolean }
  | { kind: 'refill'; medId: string }
  | { kind: 'fix'; medId: string };

type Toast = { text: string; medId?: string; eventId?: string } | null;

// Screenshot scenes are only reachable from the simulator's launch arguments.
const sceneName = Platform.OS === 'ios' ? (Settings.get('demoScene') as string | undefined) : undefined;

export default function App() {
  const startScene = useMemo(() => (sceneName ? loadScene(sceneName, deviceLanguage()) : null), []);
  const [data, setData] = useState<AppData | null>(startScene?.data ?? null);
  const [now, setNow] = useState<Date>(startScene?.now ?? new Date());
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [expiry, setExpiry] = useState<Date | null | undefined>(undefined);
  const dataRef = useRef<AppData | null>(data);
  dataRef.current = data;

  const lang: Lang = data?.lang ?? deviceLanguage();
  const s = t(lang);

  // Load her data (or the examples, the very first time).
  useEffect(() => {
    signatureExpiry().then(setExpiry);
    if (startScene) return;
    loadData().then(async (saved) => {
      const d = saved ?? demoData(deviceLanguage(), new Date());
      if (!saved) await saveData(d);
      setData(d);
    });
  }, [startScene]);

  // Keep "now" current, so the right dose time is shown.
  useEffect(() => {
    if (startScene) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [startScene]);

  // Undo stays on screen for a while after every change.
  useEffect(() => {
    if (!toast || startScene) return;
    const timer = setTimeout(() => setToast(null), 20_000);
    return () => clearTimeout(timer);
  }, [toast, startScene]);

  const persist = useCallback(
    (next: AppData) => {
      dataRef.current = next;
      setData(next);
      if (!startScene) saveData(next).catch(() => setToast({ text: s.saveFailed }));
    },
    [startScene, s],
  );

  const append = useCallback(
    (medId: string, event: MedEvent) => {
      const d = dataRef.current!;
      persist({ ...d, events: { ...d.events, [medId]: [...(d.events[medId] ?? []), event] } });
    },
    [persist],
  );

  const eventsOf = (medId: string) => dataRef.current?.events[medId] ?? [];
  const clock = () => (startScene ? now : new Date());

  // ---------- actions ----------

  const doTake = (med: Med, opts: { takenAt?: Date; halves?: number; confirmed?: boolean }): string | null => {
    const at = clock();
    const r = takeDose(med, eventsOf(med.id), at, newId(), opts);
    if (r.ok) {
      append(med.id, r.event);
      setSheet(null);
      setToast({ text: s.savedTook(formatHalves(r.event.halves), formatTime(new Date(r.event.takenAt))), medId: med.id, eventId: r.event.id });
      return null;
    }
    if (r.reason === 'needsConfirm' && 'caution' in r) {
      const amt = formatHalves(opts.halves ?? todayStatus(med, eventsOf(med.id), opts.takenAt ?? at).nextHalves);
      setSheet({
        kind: 'confirm',
        takes: r.takes,
        question: r.caution === 'alreadyTaken' ? s.askAnother(amt) : s.askAbove(amt, formatHalves(cadenceDayHalves(med))),
        yes: s.yesSave,
        onYes: () => doTake(med, { ...opts, confirmed: true }),
      });
      return null;
    }
    if (r.reason === 'chooseAmount') {
      setSheet({ kind: 'take', medId: med.id, askTime: false });
      return null;
    }
    return r.reason === 'futureTime' ? s.futureTime : s.badNumber;
  };

  const doStep = (med: Med, slot: number, halves: number, confirmed = false) => {
    const r = chooseDayAmount(med, eventsOf(med.id), clock(), slot, halves, newId(), { confirmed });
    if (r.ok) {
      append(med.id, r.event);
      setSheet(null);
      setToast({ text: s.savedDay(med.doses[slot].time, halves === 0 ? s.rowNone : formatHalves(halves)), medId: med.id, eventId: r.event.id });
    } else if (r.reason === 'needsConfirm' && 'caution' in r) {
      const st = todayStatus(med, eventsOf(med.id), clock());
      const newTotal = st.planDayHalves - st.slots[slot].halves + halves;
      setSheet({
        kind: 'confirm',
        takes: r.takes,
        question: s.askRaise(formatHalves(newTotal), formatHalves(cadenceDayHalves(med))),
        yes: s.yesChange,
        onYes: () => doStep(med, slot, halves, true),
      });
    }
  };

  const doUndo = () => {
    if (!toast?.medId || !toast.eventId) return;
    const r = undo(eventsOf(toast.medId), toast.eventId, clock(), newId());
    if (r.ok) append(toast.medId, r.event);
    setToast({ text: s.undone });
  };

  const switchLanguage = () => {
    if (data) persist({ ...data, lang: lang === 'es' ? 'en' : 'es' });
  };

  // Scenes for screenshots: open the right panel once.
  const sceneDone = useRef(false);
  useEffect(() => {
    if (!startScene || !data || sceneDone.current) return;
    sceneDone.current = true;
    const ui: SceneUi = startScene.ui;
    const med = data.meds.find((m) => 'medId' in ui && m.id === ui.medId);
    if (ui.open === 'confirmAgain' && med) doTake(med, {});
    if (ui.open === 'earlier' && med) setSheet({ kind: 'take', medId: med.id, askTime: true });
    if (ui.open === 'toast' && med) {
      const last = eventsOf(med.id).at(-1);
      if (last?.kind === 'take') setToast({ text: s.savedTook(formatHalves(last.halves), formatTime(new Date(last.takenAt))), medId: med.id, eventId: last.id });
      if (last?.kind === 'dayChoice') setToast({ text: s.savedDay(med.doses[last.slot].time, formatHalves(last.halves)), medId: med.id, eventId: last.id });
    }
  });

  if (!data) return <View style={styles.screen} />;

  const sheetMed = sheet && 'medId' in sheet ? data.meds.find((m) => m.id === sheet.medId) : undefined;
  const heading = formatDate(now, lang);

  let refreshLine = '';
  let refreshDetail = '';
  if (expiry === null) refreshLine = s.unsigned;
  else if (expiry) {
    const left = daysLeft(expiry);
    refreshLine = `${s.refreshBy} ${formatDate(expiry, lang)}`;
    refreshDetail = left < 0 ? s.expired : s.daysLeft(left);
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.date} accessibilityRole="header">
            {heading.charAt(0).toUpperCase() + heading.slice(1)}
          </Text>
          <Pressable accessibilityRole="button" onPress={switchLanguage} style={({ pressed }) => [styles.lang, pressed && styles.pressed]}>
            <Text style={styles.langText}>{s.switchTo}</Text>
          </Pressable>
        </View>
        {data.demo ? <Text style={styles.demo}>{s.demoNote}</Text> : null}

        {data.meds.map((med) => {
          const events = data.events[med.id] ?? [];
          return (
            <MedCard
              key={med.id}
              med={med}
              status={todayStatus(med, events, now)}
              supply={supplyLastsUntil(med, events, now)}
              lang={lang}
              s={s}
              onTake={() => doTake(med, {})}
              onEarlier={() => setSheet({ kind: 'take', medId: med.id, askTime: true })}
              onRefill={() => setSheet({ kind: 'refill', medId: med.id })}
              onFix={() => setSheet({ kind: 'fix', medId: med.id })}
              onStep={(slot, halves) => doStep(med, slot, halves)}
            />
          );
        })}

        <View style={styles.refresh}>
          <Text style={styles.refreshText}>{refreshLine}</Text>
          {refreshDetail ? <Text style={styles.refreshDetail}>{refreshDetail}</Text> : null}
        </View>
      </ScrollView>

      {toast ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Text style={styles.toastText}>{toast.text}</Text>
          {toast.eventId ? (
            <Pressable accessibilityRole="button" onPress={doUndo} style={({ pressed }) => [styles.undo, pressed && styles.pressed]}>
              <Text style={styles.undoText}>{s.undo}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {sheet?.kind === 'confirm' ? (
        <ConfirmSheet s={s} takes={sheet.takes} question={sheet.question} yes={sheet.yes} onYes={sheet.onYes} onNo={() => setSheet(null)} />
      ) : null}
      {sheet?.kind === 'take' && sheetMed ? (
        <TakeSheet
          s={s}
          title={sheet.askTime ? s.whenTitle : s.nowTitle}
          now={now}
          askTime={sheet.askTime}
          initialHalves={todayStatus(sheetMed, eventsOf(sheetMed.id), now).nextHalves || (sheetMed.doses[0]?.halves ?? 2)}
          amountAt={(when) => todayStatus(sheetMed, eventsOf(sheetMed.id), when).nextHalves}
          step={sheetMed.halfStep ? 1 : 2}
          onSave={(takenAt, halves) => doTake(sheetMed, { takenAt: sheet.askTime ? takenAt : undefined, halves })}
          onCancel={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'refill' && sheetMed ? (
        <RefillSheet
          s={s}
          onSave={(n) => {
            const r = refill(clock(), n, newId());
            if (!r.ok) return false;
            append(sheetMed.id, r.event);
            setSheet(null);
            setToast({ text: s.savedRefill(n), medId: sheetMed.id, eventId: r.event.id });
            return true;
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'fix' && sheetMed ? (
        <FixSheet
          s={s}
          {...todayStatus(sheetMed, eventsOf(sheetMed.id), now).stock}
          halfStep={sheetMed.halfStep}
          onSave={(w, h) => {
            const r = fixCount(clock(), w, h, newId());
            if (!r.ok) return false;
            append(sheetMed.id, r.event);
            setSheet(null);
            setToast({ text: s.savedCount(w), medId: sheetMed.id, eventId: r.event.id });
            return true;
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}

      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 16, paddingTop: 64, paddingBottom: 160, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  date: { flex: 1, fontSize: size.title, fontWeight: '700', color: color.text },
  lang: {
    minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  langText: { fontSize: size.small, fontWeight: '700', color: color.primary },
  demo: { fontSize: size.small, color: color.soft },
  pressed: { opacity: 0.75 },
  refresh: { borderRadius: 14, borderWidth: 2, borderColor: color.line, padding: 14, gap: 2 },
  refreshText: { fontSize: size.body, fontWeight: '600', color: color.text },
  refreshDetail: { fontSize: size.small, color: color.soft },
  toast: {
    position: 'absolute', left: 12, right: 12, bottom: 32, backgroundColor: '#1E1E1E', borderRadius: 16,
    padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  toastText: { flex: 1, fontSize: size.body, color: '#FFFFFF', fontWeight: '600' },
  undo: { minHeight: 52, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  undoText: { fontSize: size.body, fontWeight: '700', color: color.text },
});
