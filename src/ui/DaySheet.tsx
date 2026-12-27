import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatHalves, type DayView } from '../logic/doses';
import { formatDay, type Lang, type Strings } from '../i18n';
import { Capsules } from './Capsule';
import { color, size } from './theme';

export type DayChanges = { slots: { slot: number; halves: number }[]; extraHalves: number };

type Props = {
  day: DayView;
  halfStep: boolean;
  lang: Lang;
  s: Strings;
  onSave: (changes: DayChanges) => void;
  onRemoveExtra: (id: string) => void;
  onBackToSchedule: () => void;
  onClose: () => void;
};

// One day: what counts for it, and a way to change it. Nothing needs saving if it
// went as scheduled.
export function DaySheet({ day, halfStep, lang, s, onSave, onRemoveExtra, onBackToSchedule, onClose }: Props) {
  const step = halfStep ? 1 : 2;
  const [amounts, setAmounts] = useState(day.slots.map((x) => x.halves));
  const [extra, setExtra] = useState(0);
  const future = !day.isPast && !day.isToday;
  const title = formatDay(day.date, lang);
  const dirty = amounts.some((h, i) => h !== day.slots[i].halves) || extra > 0;
  const anyChanged = day.slots.some((x) => x.changed);

  const save = () => {
    const slots = amounts.map((halves, slot) => ({ slot, halves })).filter((x) => x.halves !== day.slots[x.slot].halves);
    onSave({ slots, extraHalves: extra });
  };

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={styles.shade}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title} accessibilityRole="header">{title.charAt(0).toUpperCase() + title.slice(1)}</Text>
            <Text style={styles.hint}>{day.scheduled ? (future ? s.dayHintFuture : s.dayHint) : s.dayOff}</Text>

            {day.slots.map((slot, i) => (
              <View key={slot.time} style={styles.row}>
                <Text style={styles.time}>{slot.time}</Text>
                <View style={styles.stepper}>
                  <Step label="−" a11y={`${s.less} ${slot.time}`} disabled={amounts[i] === 0} onPress={() => setAmounts((a) => a.map((h, j) => (j === i ? Math.max(0, h - step) : h)))} />
                  <View style={styles.value}>
                    {amounts[i] > 0 ? <Capsules halves={amounts[i]} outline={future} /> : null}
                    <Text style={styles.valueText}>{amounts[i] > 0 ? formatHalves(amounts[i]) : s.none}</Text>
                  </View>
                  <Step label="+" a11y={`${s.more} ${slot.time}`} onPress={() => setAmounts((a) => a.map((h, j) => (j === i ? Math.min(100, h + step) : h)))} />
                </View>
              </View>
            ))}

            {!future ? (
              <View style={styles.extras}>
                <Text style={styles.label}>{s.extras}</Text>
                {day.extras.map((e) => (
                  <View key={e.id} style={styles.extraRow}>
                    <Capsules halves={e.halves} />
                    <Text style={styles.valueText}>{formatHalves(e.halves)}</Text>
                    <Pressable accessibilityRole="button" onPress={() => onRemoveExtra(e.id)} style={({ pressed }) => [styles.small, pressed && styles.pressed]}>
                      <Text style={styles.smallText}>{s.remove}</Text>
                    </Pressable>
                  </View>
                ))}
                <View style={styles.stepper}>
                  <Step label="−" a11y={`${s.less} ${s.extras}`} disabled={extra === 0} onPress={() => setExtra((h) => Math.max(0, h - step))} />
                  <View style={styles.value}>
                    {extra > 0 ? <Capsules halves={extra} /> : null}
                    <Text style={styles.valueText}>{extra > 0 ? formatHalves(extra) : s.addExtra}</Text>
                  </View>
                  <Step label="+" a11y={`${s.more} ${s.extras}`} onPress={() => setExtra((h) => Math.min(100, h + step))} />
                </View>
              </View>
            ) : null}

            {anyChanged ? (
              <Pressable accessibilityRole="button" onPress={onBackToSchedule} style={({ pressed }) => [styles.btn, styles.btnPlain, pressed && styles.pressed]}>
                <Text style={styles.btnText}>{s.backToSchedule}</Text>
              </Pressable>
            ) : null}

            {dirty ? (
              <Pressable accessibilityRole="button" onPress={save} style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && styles.pressed]}>
                <Text style={[styles.btnText, styles.btnTextPrimary]}>{s.save}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.btn, styles.btnPlain, pressed && styles.pressed]}>
              <Text style={styles.btnText}>{dirty ? s.cancel : s.close}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Step({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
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

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: color.sheetShade, justifyContent: 'flex-end' },
  sheet: { backgroundColor: color.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  content: { padding: 24, paddingBottom: 40, gap: 14 },
  title: { fontSize: size.title, fontWeight: '700', color: color.text },
  hint: { fontSize: size.body, color: color.soft },
  row: { gap: 6 },
  time: { fontSize: size.body, fontWeight: '700', color: color.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: {
    width: size.touch, height: size.touch, borderRadius: 16, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  stepText: { fontSize: 34, fontWeight: '700', color: color.primary, lineHeight: 38 },
  disabled: { opacity: 0.3 },
  value: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  valueText: { fontSize: size.big, fontWeight: '700', color: color.text },
  extras: { gap: 8, borderTopWidth: 1, borderTopColor: '#E0E0E0', paddingTop: 12 },
  label: { fontSize: size.body, fontWeight: '600', color: color.soft },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  small: { marginLeft: 'auto', minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, borderColor: color.primary, justifyContent: 'center' },
  smallText: { fontSize: size.small, fontWeight: '700', color: color.primary },
  btn: { minHeight: size.touch, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPrimary: { backgroundColor: color.primary },
  btnPlain: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: color.primary },
  btnText: { fontSize: size.button, fontWeight: '700', color: color.primary },
  btnTextPrimary: { color: color.primaryText },
  pressed: { opacity: 0.75 },
});
