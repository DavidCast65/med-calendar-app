import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatHalves, type DayView } from '../logic/doses';
import type { Strings } from '../i18n';
import { Capsules } from './Capsule';
import { color, size } from './theme';

type Props = {
  year: number;
  month: number; // 1–12
  days: DayView[];
  lastDay: string | null; // "lasts until"
  s: Strings;
  isCurrentMonth: boolean;
  onPrev: () => void;
  onNext: () => void;
  onThisMonth: () => void;
  onPickDay: (date: string) => void;
};

// A month grid like her hand-drawn ones: capsules for each day (filled once the
// dose time has come, outlined when still to come) and how many are left that night.
export function Calendar({ year, month, days, lastDay, s, isCurrentMonth, onPrev, onNext, onThisMonth, onPickDay }: Props) {
  const lead = days.length ? (days[0].weekday + 6) % 7 : 0; // Monday first
  const cells: (DayView | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks: (DayView | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <View style={styles.box}>
      <View style={styles.nav}>
        <NavButton label="‹" a11y={s.prevMonth} onPress={onPrev} />
        <View style={styles.navTitle}>
          <Text style={styles.month} accessibilityRole="header">{`${s.months[month - 1]} ${year}`}</Text>
          {!isCurrentMonth ? (
            <Pressable accessibilityRole="button" onPress={onThisMonth} style={({ pressed }) => [styles.todayBtn, pressed && styles.pressed]}>
              <Text style={styles.todayBtnText}>{s.thisMonth}</Text>
            </Pressable>
          ) : null}
        </View>
        <NavButton label="›" a11y={s.nextMonth} onPress={onNext} />
      </View>

      <View style={styles.week}>
        {s.weekdays.map((w) => (
          <Text key={w} style={styles.weekday}>{w}</Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.week}>
          {week.map((d, di) => (d ? <Cell key={d.date} d={d} last={d.date === lastDay} onPress={() => onPickDay(d.date)} /> : <View key={`x${di}`} style={styles.cellEmpty} />))}
        </View>
      ))}

      <View style={styles.legend}>
        <Text style={styles.legendText}>{s.legend}</Text>
        <View style={styles.legendRow}>
          <View style={[styles.legendSwatch, styles.cellLast]} />
          <Text style={styles.legendText}>{s.legendLast}</Text>
          <View style={styles.dot} />
          <Text style={styles.legendText}>{s.legendChanged}</Text>
        </View>
      </View>
    </View>
  );
}

function Cell({ d, last, onPress }: { d: DayView; last: boolean; onPress: () => void }) {
  const dayNum = Number(d.date.slice(8));
  const hasDoses = d.tracked && d.totalHalves > 0; // nothing before counting started
  const done = d.isPast || (d.isToday && d.slots.length > 0 && d.slots.every((x) => x.passed));
  const changed = d.slots.some((x) => x.changed) || d.extras.length > 0;
  const runsOut = d.short && !d.isPast && !d.isToday;
  const showLeft = d.leftAfter !== null && (hasDoses || d.refill || d.isToday) && !(runsOut && d.leftAfter === 0 && !hasDoses);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${dayNum}${hasDoses ? `, ${formatHalves(d.totalHalves)}` : ''}${d.leftAfter !== null ? `, ${formatHalves(d.leftAfter)}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        d.refill && styles.cellRefill,
        runsOut && styles.cellOut,
        last && styles.cellLast,
        d.isToday && styles.cellToday,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cellTop}>
        <Text style={[styles.dayNum, d.isToday && styles.dayNumToday]}>{dayNum}</Text>
        {changed ? <View style={styles.dot} /> : null}
      </View>
      <View style={styles.cellIcons}>{hasDoses ? <Capsules halves={d.totalHalves} scale={0.55} outline={!done} /> : null}</View>
      <Text style={[styles.left, runsOut && styles.leftOut]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {showLeft ? formatHalves(d.leftAfter!) : ' '}
      </Text>
    </Pressable>
  );
}

function NavButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}>
      <Text style={styles.navBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 2, borderColor: color.line, borderRadius: 20, padding: 8, gap: 4, backgroundColor: color.card },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  navBtn: {
    width: size.touchSmall, height: size.touchSmall, borderRadius: 14, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  navBtnText: { fontSize: 32, fontWeight: '700', color: color.primary, lineHeight: 36 },
  navTitle: { flex: 1, alignItems: 'center', gap: 4 },
  month: { fontSize: size.big, fontWeight: '700', color: color.text },
  todayBtn: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, borderWidth: 2, borderColor: color.primary },
  todayBtnText: { fontSize: 16, fontWeight: '700', color: color.primary },
  week: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: color.soft, paddingVertical: 2 },
  cell: {
    flex: 1, height: 76, borderRadius: 8, borderWidth: 1, borderColor: '#D6D6D6', paddingHorizontal: 3, paddingVertical: 2,
    justifyContent: 'space-between', backgroundColor: '#FFFFFF',
  },
  cellEmpty: { flex: 1, height: 76 },
  cellToday: { borderWidth: 3, borderColor: color.text },
  cellLast: { borderWidth: 3, borderColor: color.capsuleB, backgroundColor: '#FFF4EA' },
  cellRefill: { backgroundColor: color.takenBg },
  cellOut: { backgroundColor: '#EDEDED' },
  cellTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayNum: { fontSize: 14, color: color.soft, fontWeight: '600' },
  dayNumToday: { color: color.text, fontWeight: '800' },
  cellIcons: { alignItems: 'center', minHeight: 18 },
  left: { fontSize: 16, fontWeight: '800', color: color.text, textAlign: 'center' },
  leftOut: { color: color.soft },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: color.capsuleB, borderWidth: 1, borderColor: '#222' },
  legend: { paddingTop: 6, paddingHorizontal: 4, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSwatch: { width: 22, height: 18, borderRadius: 4 },
  legendText: { fontSize: 15, color: color.soft },
  pressed: { opacity: 0.7 },
});
