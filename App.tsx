import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Settings, StyleSheet, Text, View } from 'react-native';
import {
  activeEvents, addExtra, cadenceDayHalves, dayView, fixCount, formatHalves, localDateOf, monthView, refill, scheduleOn,
  setDayAmount, todayInfo, undo,
  type DayView, type Med, type MedEvent,
} from './src/logic/doses';
import { deviceLanguage, formatDate, formatDay, formatToday, t, type Lang } from './src/i18n';
import { loadData, newId, saveData, type AppData } from './src/store';
import { demoData, scene as loadScene } from './src/demo';
import { signatureExpiry } from './src/signature';
import { daysLeft } from './src/provision';
import { Calendar } from './src/ui/Calendar';
import { SupplyCard, TodayCard } from './src/ui/TodayCard';
import { DaySheet, type DayChanges } from './src/ui/DaySheet';
import { ConfirmSheet, FixSheet, RefillSheet } from './src/ui/Sheets';
import { color, size } from './src/ui/theme';

type SheetState =
  | null
  | { kind: 'day'; date: string }
  | { kind: 'confirm'; facts: string[]; question: string; onYes: () => void }
  | { kind: 'refill' }
  | { kind: 'fix' };

type Toast = { text: string; undo?: () => void } | null;

// Screenshot scenes are only reachable from the simulator's launch arguments.
const sceneName = Platform.OS === 'ios' ? (Settings.get('demoScene') as string | undefined) : undefined;
const sceneScroll = Platform.OS === 'ios' ? Number(Settings.get('demoScroll') ?? 0) || 0 : 0;

export default function App() {
  const startScene = useMemo(() => (sceneName ? loadScene(sceneName, deviceLanguage()) : null), []);
  const [data, setData] = useState<AppData | null>(startScene?.data ?? null);
  const [now, setNow] = useState<Date>(startScene?.now ?? new Date());
  const [selected, setSelected] = useState<string | null>(startScene?.selected ?? null);
  const [view, setView] = useState(() => ({ year: now.getFullYear(), month: now.getMonth() + 1 }));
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
      setNow(new Date());
      setData(d);
    });
  }, [startScene]);

  // Keep "now" current: doses count as their times pass.
  useEffect(() => {
    if (startScene) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [startScene]);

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
    (medId: string, evs: MedEvent[]) => {
      const d = dataRef.current!;
      persist({ ...d, events: { ...d.events, [medId]: [...(d.events[medId] ?? []), ...evs] } });
    },
    [persist],
  );

  const eventsOf = (medId: string) => dataRef.current?.events[medId] ?? [];
  const clock = () => (startScene ? now : new Date());

  // Crossing out entries she just made (the undo button).
  const undoIds = (medId: string, ids: string[]) => {
    const evs: MedEvent[] = [];
    for (const id of ids) {
      const r = undo([...eventsOf(medId), ...evs], id, clock(), newId());
      if (r.ok) evs.push(r.event);
    }
    append(medId, evs);
    setToast({ text: s.undone });
  };

  const factsOf = (day: DayView): string[] => [
    ...day.slots.filter((x) => x.halves > 0).map((x) => s.doseLine(x.time, formatHalves(x.halves))),
    ...day.extras.map((e) => s.extraLine(formatHalves(e.halves))),
  ];

  // ---------- actions ----------

  const saveDay = (med: Med, date: string, changes: DayChanges, confirmed = false) => {
    const at = clock();
    const before = dayView(med, eventsOf(med.id), at, date);
    const ev = [...eventsOf(med.id)];
    const made: MedEvent[] = [];
    const ask = (question: string) =>
      setSheet({ kind: 'confirm', facts: factsOf(before), question, onYes: () => saveDay(med, date, changes, true) });
    const newTotal =
      before.slots.reduce((sum, x, i) => sum + (changes.slots.find((c) => c.slot === i)?.halves ?? x.halves), 0) +
      before.extras.reduce((sum, e) => sum + e.halves, 0) +
      changes.extraHalves;
    const usual = formatHalves(cadenceDayHalves(scheduleOn(med, ev, date)));

    for (const c of changes.slots) {
      const r = setDayAmount(med, ev, at, date, c.slot, c.halves, newId(), { confirmed });
      if (!r.ok) {
        if (r.reason === 'needsConfirm') ask(s.askRaise(formatHalves(newTotal), usual));
        return;
      }
      ev.push(r.event);
      made.push(r.event);
    }
    if (changes.extraHalves > 0) {
      const r = addExtra(med, ev, at, date, changes.extraHalves, newId(), { confirmed });
      if (!r.ok) {
        if (r.reason === 'needsConfirm' && 'caution' in r) ask(r.caution === 'alreadyTaken' ? s.askAnother : s.askRaise(formatHalves(newTotal), usual));
        return;
      }
      made.push(r.event);
    }
    append(med.id, made);
    setSheet(null);
    const ids = made.map((e) => e.id);
    setToast({ text: s.savedDay(formatDay(date, lang)), undo: () => undoIds(med.id, ids) });
  };

  const removeExtra = (med: Med, id: string) => {
    const r = undo(eventsOf(med.id), id, clock(), newId());
    if (!r.ok) return;
    const removed = eventsOf(med.id).find((e) => e.id === id);
    append(med.id, [r.event]);
    setToast({
      text: s.undone,
      undo: removed ? () => append(med.id, [{ ...removed, id: newId() }]) : undefined,
    });
  };

  const backToSchedule = (med: Med, date: string) => {
    const choices = activeEvents(eventsOf(med.id)).filter((e) => e.kind === 'dayChoice' && e.date === date);
    undoIds(med.id, choices.map((e) => e.id));
    setSheet(null);
    setToast({ text: s.savedDay(formatDay(date, lang)), undo: () => append(med.id, choices.map((e) => ({ ...e, id: newId() }))) });
  };

  const switchLanguage = () => {
    if (data) persist({ ...data, lang: lang === 'es' ? 'en' : 'es' });
  };

  const shiftMonth = (delta: number) =>
    setView((v) => {
      const m = v.month + delta;
      return m < 1 ? { year: v.year - 1, month: 12 } : m > 12 ? { year: v.year + 1, month: 1 } : { year: v.year, month: m };
    });

  // Scenes for screenshots: open the right panel once.
  const sceneDone = useRef(false);
  useEffect(() => {
    if (!startScene || !data || sceneDone.current) return;
    sceneDone.current = true;
    const ui = startScene.ui;
    const med = data.meds.find((m) => m.id === startScene.selected);
    if (ui.open === 'day') setSheet({ kind: 'day', date: ui.date });
    if (ui.open === 'raise' && med) saveDay(med, ui.date, { slots: [{ slot: 0, halves: ui.halves }], extraHalves: 0 });
  });

  if (!data) return <View style={styles.screen} />;

  const med = data.meds.find((m) => m.id === selected) ?? data.meds[0];
  const events = med ? data.events[med.id] ?? [] : [];
  const info = med ? todayInfo(med, events, now) : null;
  const days = med ? monthView(med, events, now, view.year, view.month) : [];
  const isCurrentMonth = view.year === now.getFullYear() && view.month === now.getMonth() + 1;
  const sheetDay = sheet?.kind === 'day' && med ? dayView(med, events, now, sheet.date) : null;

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
      <ScrollView contentContainerStyle={styles.content} contentOffset={{ x: 0, y: startScene ? sceneScroll : 0 }}>
        <View style={styles.header}>
          <Text style={styles.date} accessibilityRole="header">{formatToday(now, lang)}</Text>
          <Pressable accessibilityRole="button" onPress={switchLanguage} style={({ pressed }) => [styles.lang, pressed && styles.pressed]}>
            <Text style={styles.langText}>{s.switchTo}</Text>
          </Pressable>
        </View>
        {data.demo ? <Text style={styles.demo}>{s.demoNote}</Text> : null}

        {data.meds.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
            {data.meds.map((m) => {
              const on = m.id === med?.id;
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setSelected(m.id)}
                  style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.tabText, on && styles.tabTextOn]}>{m.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {med && info ? (
          <>
            <TodayCard info={info} s={s} onChange={() => setSheet({ kind: 'day', date: localDateOf(now) })} />
            <Calendar
              year={view.year}
              month={view.month}
              days={days}
              lastDay={info.supply.lastDay}
              s={s}
              isCurrentMonth={isCurrentMonth}
              onPrev={() => shiftMonth(-1)}
              onNext={() => shiftMonth(1)}
              onThisMonth={() => setView({ year: now.getFullYear(), month: now.getMonth() + 1 })}
              onPickDay={(date) => setSheet({ kind: 'day', date })}
            />
            <SupplyCard info={info} lang={lang} s={s} />
            <View style={styles.actions}>
              <Big label={s.refill} onPress={() => setSheet({ kind: 'refill' })} />
              <Big label={s.fixCount} onPress={() => setSheet({ kind: 'fix' })} />
            </View>
          </>
        ) : null}

        <View style={styles.refresh}>
          <Text style={styles.refreshText}>{refreshLine}</Text>
          {refreshDetail ? <Text style={styles.refreshDetail}>{refreshDetail}</Text> : null}
        </View>
      </ScrollView>

      {toast ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Text style={styles.toastText}>{toast.text}</Text>
          {toast.undo ? (
            <Pressable accessibilityRole="button" onPress={toast.undo} style={({ pressed }) => [styles.undo, pressed && styles.pressed]}>
              <Text style={styles.undoText}>{s.undo}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {sheetDay && med ? (
        <DaySheet
          key={sheetDay.date}
          day={sheetDay}
          halfStep={med.halfStep}
          lang={lang}
          s={s}
          onSave={(changes) => saveDay(med, sheetDay.date, changes)}
          onRemoveExtra={(id) => removeExtra(med, id)}
          onBackToSchedule={() => backToSchedule(med, sheetDay.date)}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'confirm' ? (
        <ConfirmSheet s={s} facts={sheet.facts} question={sheet.question} onYes={sheet.onYes} onNo={() => setSheet(null)} />
      ) : null}
      {sheet?.kind === 'refill' && med ? (
        <RefillSheet
          s={s}
          onSave={(n) => {
            const r = refill(clock(), n, newId());
            if (!r.ok) return false;
            append(med.id, [r.event]);
            setSheet(null);
            setToast({ text: s.savedRefill(n), undo: () => undoIds(med.id, [r.event.id]) });
            return true;
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'fix' && med && info ? (
        <FixSheet
          s={s}
          wholes={info.stock.wholes}
          savedHalves={info.stock.savedHalves}
          halfStep={med.halfStep}
          onSave={(w, h) => {
            const r = fixCount(clock(), w, h, newId());
            if (!r.ok) return false;
            append(med.id, [r.event]);
            setSheet(null);
            setToast({ text: s.savedCount(w), undo: () => undoIds(med.id, [r.event.id]) });
            return true;
          }}
          onCancel={() => setSheet(null)}
        />
      ) : null}

      <StatusBar style="dark" />
    </View>
  );
}

function Big({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.big, pressed && styles.pressed]}>
      <Text style={styles.bigText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 12, paddingTop: 64, paddingBottom: 160, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 4 },
  date: { flex: 1, fontSize: size.title, fontWeight: '700', color: color.text },
  lang: {
    minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  langText: { fontSize: size.small, fontWeight: '700', color: color.primary },
  demo: { fontSize: size.small, color: color.soft, paddingHorizontal: 4 },
  tabs: { flexDirection: 'row', gap: 8, paddingRight: 12 },
  tab: {
    minHeight: size.touchSmall, paddingHorizontal: 16, borderRadius: 26, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF',
  },
  tabOn: { backgroundColor: color.primary },
  tabText: { fontSize: size.body, fontWeight: '700', color: color.primary },
  tabTextOn: { color: color.primaryText },
  actions: { flexDirection: 'row', gap: 10 },
  big: {
    flex: 1, minHeight: size.touch, borderRadius: 16, backgroundColor: color.primary, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 8,
  },
  bigText: { fontSize: size.body, fontWeight: '700', color: color.primaryText, textAlign: 'center' },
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
