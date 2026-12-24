import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatHalves, type Med, type Supply, type TodayStatus } from '../logic/doses';
import { formatDay, formatTime, type Lang, type Strings } from '../i18n';
import { Capsules } from './Capsule';
import { color, size } from './theme';

type Props = {
  med: Med;
  status: TodayStatus;
  supply: Supply;
  lang: Lang;
  s: Strings;
  onTake: () => void;
  onEarlier: () => void;
  onRefill: () => void;
  onFix: () => void;
  onStep: (slot: number, halves: number) => void;
};

export function MedCard({ med, status, supply, lang, s, onTake, onEarlier, onRefill, onFix, onStep }: Props) {
  const step = med.halfStep ? 1 : 2;
  const takenLine = status.takes
    .map((t) => `${s.at(formatHalves(t.halves), formatTime(new Date(t.takenAt)))}${t.extra ? ` (${s.extra})` : ''}`)
    .join(' · ');

  return (
    <View style={styles.card}>
      <Text style={styles.name} accessibilityRole="header">{med.name}</Text>

      {/* What she already took today, always visible */}
      <View style={[styles.today, status.takes.length > 0 && styles.todayTaken]}>
        {status.takes.length > 0 ? (
          <>
            <Text style={styles.todayLabel}>{s.todayTaken}</Text>
            <Text style={styles.todayText}>{takenLine}</Text>
          </>
        ) : (
          <Text style={styles.todayText}>{status.scheduled ? s.nothingYet : s.notScheduled}</Text>
        )}
      </View>

      {/* Today's dose times */}
      {status.scheduled
        ? status.slots.map((slot, i) => {
            const taken = slot.takes.length > 0;
            const past = i < status.currentSlot && !taken;
            let state = s.rowPending;
            if (taken) state = s.rowTaken(formatTime(new Date(slot.takes[0].takenAt)));
            else if (slot.halves === 0) state = s.rowNone;
            else if (past) state = s.rowNotRecorded;
            const canChange = !taken && !past;
            return (
              <View key={slot.time} style={styles.row}>
                <View style={styles.rowLeft}>
                  <Text style={styles.rowTime}>{slot.time}</Text>
                  <View style={styles.rowAmount}>
                    {slot.halves > 0 ? <Capsules halves={slot.halves} /> : null}
                    <Text style={styles.rowAmountText}>{slot.halves > 0 ? formatHalves(slot.halves) : ''}</Text>
                  </View>
                  <Text style={styles.rowState}>{state}</Text>
                </View>
                {canChange ? (
                  <View style={styles.stepper}>
                    <StepButton label="−" a11y={`${s.less} ${slot.time}`} disabled={slot.halves === 0} onPress={() => onStep(i, Math.max(0, slot.halves - step))} />
                    <StepButton label="+" a11y={`${s.more} ${slot.time}`} onPress={() => onStep(i, slot.halves + step)} />
                  </View>
                ) : null}
              </View>
            );
          })
        : null}

      <Pressable
        accessibilityRole="button"
        onPress={onTake}
        style={({ pressed }) => [styles.take, pressed && styles.pressed]}
      >
        <Text style={styles.takeText}>
          {status.nextHalves > 0 ? s.takeButton(formatHalves(status.nextHalves)) : s.takeButtonNoAmount}
        </Text>
      </Pressable>

      <View style={styles.secondaryRow}>
        <Secondary label={s.tookEarlier} onPress={onEarlier} />
        <Secondary label={s.refill} onPress={onRefill} />
        <Secondary label={s.fixCount} onPress={onFix} />
      </View>

      {/* Supply */}
      <View style={[styles.supply, supply.low && styles.supplyLow]}>
        <Text style={styles.supplyCount}>
          {s.left(Math.max(0, status.stock.wholes))}
          {status.stock.savedHalves > 0 ? `  ${s.savedHalf(status.stock.savedHalves)}` : ''}
        </Text>
        {status.needsCountFix ? <Text style={styles.supplyText}>{s.needsFix}</Text> : null}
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
        {status.savedHalfWaiting && med.halfStep ? <Text style={styles.supplyHint}>{s.useSavedFirst}</Text> : null}
      </View>
    </View>
  );
}

function StepButton({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

function Secondary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderColor: color.line, borderRadius: 20, padding: 18, gap: 12, backgroundColor: color.card },
  name: { fontSize: size.name, fontWeight: '700', color: color.text },
  today: { borderRadius: 12, padding: 12, backgroundColor: '#F2F2F2' },
  todayTaken: { backgroundColor: color.takenBg },
  todayLabel: { fontSize: size.small, color: color.soft },
  todayText: { fontSize: size.body, fontWeight: '600', color: color.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: '#E0E0E0', paddingTop: 10 },
  rowLeft: { flex: 1, gap: 2 },
  rowTime: { fontSize: size.body, fontWeight: '700', color: color.text },
  rowAmount: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  rowAmountText: { fontSize: size.big, fontWeight: '700', color: color.text },
  rowState: { fontSize: size.small, color: color.soft },
  stepper: { flexDirection: 'row', gap: 10 },
  step: {
    width: size.touchSmall, height: size.touchSmall, borderRadius: 14, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF',
  },
  stepText: { fontSize: 30, fontWeight: '700', color: color.primary, lineHeight: 34 },
  disabled: { opacity: 0.3 },
  take: { minHeight: size.touch, borderRadius: 16, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  takeText: { fontSize: size.button, fontWeight: '700', color: color.primaryText },
  pressed: { opacity: 0.75 },
  secondaryRow: { flexDirection: 'row', gap: 8 },
  secondary: {
    flex: 1, minHeight: size.touchSmall, borderRadius: 14, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 6,
  },
  secondaryText: { fontSize: size.small, fontWeight: '700', color: color.primary, textAlign: 'center' },
  supply: { borderRadius: 12, padding: 12, backgroundColor: '#F7F7F7', gap: 2 },
  supplyLow: { backgroundColor: color.lowBg, borderWidth: 2, borderColor: color.lowLine },
  supplyCount: { fontSize: size.big, fontWeight: '700', color: color.text },
  supplyText: { fontSize: size.body, color: color.text },
  supplyHint: { fontSize: size.small, color: color.soft, marginTop: 4 },
});
