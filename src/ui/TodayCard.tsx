import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatHalves, halvesOf, type TodayInfo } from '../logic/doses';
import { formatDay, type Lang, type Strings } from '../i18n';
import { Capsules } from './Capsule';
import { color, size } from './theme';

// Today at a glance. Doses count as scheduled (no tap needed); she only changes the
// day if she took something different.
export function TodayCard({ info, s, onChange }: { info: TodayInfo; s: Strings; onChange: () => void }) {
  const { day } = info;
  return (
    <View style={styles.card}>
      {day.scheduled || day.extras.length ? (
        <View style={styles.doses}>
          {day.slots.map((slot) => (
            <View key={slot.time} style={styles.doseRow}>
              <View style={styles.icon}>{slot.halves > 0 ? <Capsules halves={slot.halves} outline={!slot.passed} /> : null}</View>
              <View style={styles.doseText}>
                <Text style={styles.doseMain}>{s.doseLine(slot.time, slot.halves > 0 ? formatHalves(slot.halves) : s.none)}</Text>
                <Text style={styles.doseSub}>
                  {slot.changed ? s.changedNote : slot.passed ? s.asScheduled : s.upcoming(slot.time)}
                </Text>
              </View>
            </View>
          ))}
          {day.extras.map((e) => (
            <View key={e.id} style={styles.doseRow}>
              <View style={styles.icon}><Capsules halves={e.halves} /></View>
              <Text style={styles.doseMain}>{s.extraLine(formatHalves(e.halves))}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.doseMain}>{s.notScheduled}</Text>
      )}

      <Pressable accessibilityRole="button" onPress={onChange} style={({ pressed }) => [styles.change, pressed && styles.pressed]}>
        <Text style={styles.changeText}>{s.changeToday}</Text>
      </Pressable>
    </View>
  );
}

// Pills left and how long they last.
export function SupplyCard({ info, lang, s }: { info: TodayInfo; lang: Lang; s: Strings }) {
  const { supply } = info;
  return (
    <View style={[styles.supplyCard, supply.low && info.counting && styles.supplyLow]}>
        {!info.counting ? (
          <Text style={styles.supplyText}>{s.noCount}</Text>
        ) : (
          <>
            <Text style={styles.supplyCount}>{s.left(formatHalves(Math.max(0, halvesOf(info.stock))))}</Text>
            {info.savedHalfWaiting ? <Text style={styles.supplyHint}>{s.savedHalf}</Text> : null}
            {info.needsCountFix ? <Text style={styles.supplyText}>{s.needsFix}</Text> : null}
            {supply.empty ? (
              <Text style={styles.supplyText}>{s.empty}</Text>
            ) : supply.beyondHorizon ? (
              <Text style={styles.supplyText}>{s.beyond}</Text>
            ) : supply.lastDay ? (
              <Text style={styles.supplyText}>
                {supply.low ? `${s.low} ` : ''}
                {s.lastsUntil(formatDay(supply.lastDay, lang))}
              </Text>
            ) : null}
          </>
        )}

    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderColor: color.line, borderRadius: 20, padding: 14, gap: 10, backgroundColor: color.card },
  supplyCard: { borderWidth: 2, borderColor: color.line, borderRadius: 20, padding: 14, gap: 2, backgroundColor: '#F7F7F7' },
  doses: { gap: 10 },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 70, alignItems: 'flex-start' },
  doseText: { flex: 1 },
  doseMain: { fontSize: size.big, fontWeight: '700', color: color.text },
  doseSub: { fontSize: size.small, color: color.soft },
  change: {
    minHeight: size.touchSmall, borderRadius: 16, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  changeText: { fontSize: size.button, fontWeight: '700', color: color.primary },
  supply: { borderRadius: 12, padding: 12, backgroundColor: '#F4F4F4', gap: 2 },
  supplyLow: { backgroundColor: color.lowBg, borderWidth: 2, borderColor: color.lowLine },
  supplyCount: { fontSize: size.big, fontWeight: '700', color: color.text },
  supplyText: { fontSize: size.body, color: color.text },
  supplyHint: { fontSize: size.small, color: color.soft },
  pressed: { opacity: 0.75 },
});
