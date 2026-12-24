import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatHalves, type TakeEvent } from '../logic/doses';
import { formatTime, type Strings } from '../i18n';
import { Capsules } from './Capsule';
import { color, size } from './theme';

function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.shade}>
        <View style={styles.sheet}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Button({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.btn, primary ? styles.btnPrimary : styles.btnPlain, pressed && styles.pressed]}
    >
      <Text style={[styles.btnText, primary && styles.btnTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

function Stepper({ label, value, onLess, onMore }: { label: string; value: ReactNode; onLess: () => void; onMore: () => void }) {
  return (
    <View style={styles.stepRow}>
      <Text style={styles.stepLabel}>{label}</Text>
      <View style={styles.stepControls}>
        <Pressable accessibilityRole="button" accessibilityLabel={`− ${label}`} onPress={onLess} style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <View style={styles.stepValue}>{typeof value === 'string' ? <Text style={styles.value}>{value}</Text> : value}</View>
        <Pressable accessibilityRole="button" accessibilityLabel={`+ ${label}`} onPress={onMore} style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------- "Are you sure?": facts first, neutral wording ----------

export function ConfirmSheet(props: {
  s: Strings;
  takes: TakeEvent[];
  question: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
}) {
  const { s, takes } = props;
  return (
    <Sheet title={s.beforeSaving} onClose={props.onNo}>
      {takes.length > 0 ? (
        <View style={styles.facts}>
          <Text style={styles.factsLabel}>{s.alreadyToday}</Text>
          {takes.map((t) => (
            <Text key={t.id} style={styles.factsText}>
              {s.at(formatHalves(t.halves), formatTime(new Date(t.takenAt)))}
              {t.extra ? ` (${s.extra})` : ''}
            </Text>
          ))}
        </View>
      ) : null}
      <Text style={styles.question}>{props.question}</Text>
      <View style={styles.buttons}>
        <Button label={props.yes} onPress={props.onYes} primary />
        <Button label={s.no} onPress={props.onNo} />
      </View>
    </Sheet>
  );
}

// ---------- "I took it earlier" (and "I took it" when nothing is planned now) ----------

export function TakeSheet(props: {
  s: Strings;
  title: string;
  now: Date;
  askTime: boolean;
  initialHalves: number;
  amountAt?: (when: Date) => number; // her planned amount at that time (0 = none)
  step: number;
  onSave: (takenAt: Date, halves: number) => string | null; // returns an error message, or null
  onCancel: () => void;
}) {
  const { s, now } = props;
  const [yesterday, setYesterday] = useState(false);
  const [minutes, setMinutes] = useState(() => Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5);
  const [halves, setHalves] = useState(Math.max(1, props.initialHalves));
  const [amountTouched, setAmountTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const when = () => {
    if (!props.askTime) return now;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (yesterday ? 1 : 0), Math.floor(minutes / 60), minutes % 60);
    return d;
  };
  const shift = (delta: number) => setMinutes((m) => (m + delta + 1440) % 1440);

  // Until she changes the amount herself, it follows the dose time she picks.
  useEffect(() => {
    if (!props.askTime || amountTouched || !props.amountAt) return;
    const planned = props.amountAt(when());
    if (planned > 0) setHalves(planned);
  }, [minutes, yesterday]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

  return (
    <Sheet title={props.title} onClose={props.onCancel}>
      {props.askTime ? (
        <>
          <View style={styles.stepRow}>
            <Text style={styles.stepLabel}>{s.day}</Text>
            <View style={styles.toggle}>
              {[false, true].map((y) => (
                <Pressable
                  key={String(y)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: yesterday === y }}
                  onPress={() => setYesterday(y)}
                  style={[styles.toggleBtn, yesterday === y && styles.toggleOn]}
                >
                  <Text style={[styles.toggleText, yesterday === y && styles.toggleTextOn]}>{y ? s.yesterday : s.today}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Stepper label={s.time} value={shown} onLess={() => shift(-5)} onMore={() => shift(5)} />
          <View style={styles.hourRow}>
            <Button label="− 1 h" onPress={() => shift(-60)} />
            <Button label="+ 1 h" onPress={() => shift(60)} />
          </View>
        </>
      ) : null}
      <Stepper
        label={s.amount}
        value={
          <View style={styles.amountValue}>
            <Capsules halves={halves} />
            <Text style={styles.value}>{formatHalves(halves)}</Text>
          </View>
        }
        onLess={() => {
          setAmountTouched(true);
          setHalves((h) => Math.max(props.step, h - props.step));
        }}
        onMore={() => {
          setAmountTouched(true);
          setHalves((h) => Math.min(100, h + props.step));
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        <Button label={s.save} primary onPress={() => setError(props.onSave(when(), halves))} />
        <Button label={s.cancel} onPress={props.onCancel} />
      </View>
    </Sheet>
  );
}

// ---------- "I got a refill" ----------

export function RefillSheet(props: { s: Strings; onSave: (wholes: number) => boolean; onCancel: () => void }) {
  const { s } = props;
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  return (
    <Sheet title={s.refill} onClose={props.onCancel}>
      <Text style={styles.stepLabel}>{s.howMany}</Text>
      <TextInput
        value={text}
        onChangeText={(v) => setText(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        autoFocus
        maxLength={4}
        style={styles.input}
        accessibilityLabel={s.howMany}
      />
      {error ? <Text style={styles.error}>{s.badNumber}</Text> : null}
      <View style={styles.buttons}>
        <Button label={s.add} primary onPress={() => setError(!props.onSave(Number(text)))} />
        <Button label={s.cancel} onPress={props.onCancel} />
      </View>
    </Sheet>
  );
}

// ---------- "Fix my count" ----------

export function FixSheet(props: {
  s: Strings;
  wholes: number;
  savedHalves: number;
  halfStep: boolean;
  onSave: (wholes: number, savedHalves: number) => boolean;
  onCancel: () => void;
}) {
  const { s } = props;
  const [text, setText] = useState(String(Math.max(0, props.wholes)));
  const [halves, setHalves] = useState(Math.max(0, props.savedHalves));
  const [error, setError] = useState(false);
  return (
    <Sheet title={s.fixCount} onClose={props.onCancel}>
      <Text style={styles.stepLabel}>{s.wholes}</Text>
      <TextInput
        value={text}
        onChangeText={(v) => setText(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={4}
        style={styles.input}
        accessibilityLabel={s.wholes}
      />
      {props.halfStep ? (
        <Stepper label={s.halves} value={String(halves)} onLess={() => setHalves((h) => Math.max(0, h - 1))} onMore={() => setHalves((h) => Math.min(10, h + 1))} />
      ) : null}
      {error ? <Text style={styles.error}>{s.badNumber}</Text> : null}
      <View style={styles.buttons}>
        <Button label={s.saveCount} primary onPress={() => setError(!props.onSave(text === '' ? NaN : Number(text), halves))} />
        <Button label={s.cancel} onPress={props.onCancel} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: color.sheetShade, justifyContent: 'flex-end' },
  sheet: { backgroundColor: color.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, gap: 16 },
  title: { fontSize: size.title, fontWeight: '700', color: color.text },
  facts: { backgroundColor: color.takenBg, borderRadius: 12, padding: 14, gap: 4 },
  factsLabel: { fontSize: size.small, color: color.soft },
  factsText: { fontSize: size.big, fontWeight: '700', color: color.text },
  question: { fontSize: size.big, color: color.text },
  buttons: { gap: 12, marginTop: 4 },
  btn: { minHeight: size.touch, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, flexGrow: 1 },
  btnPrimary: { backgroundColor: color.primary },
  btnPlain: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: color.primary },
  btnText: { fontSize: size.button, fontWeight: '700', color: color.primary },
  btnTextPrimary: { color: color.primaryText },
  pressed: { opacity: 0.75 },
  stepRow: { gap: 8 },
  stepLabel: { fontSize: size.body, color: color.soft, fontWeight: '600' },
  stepControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: {
    width: size.touch, height: size.touch, borderRadius: 16, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  stepText: { fontSize: 34, fontWeight: '700', color: color.primary, lineHeight: 38 },
  stepValue: { flex: 1, alignItems: 'center' },
  value: { fontSize: 32, fontWeight: '700', color: color.text },
  amountValue: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hourRow: { flexDirection: 'row', gap: 12 },
  toggle: { flexDirection: 'row', gap: 12 },
  toggleBtn: {
    flex: 1, minHeight: size.touchSmall, borderRadius: 14, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  toggleOn: { backgroundColor: color.primary },
  toggleText: { fontSize: size.body, fontWeight: '700', color: color.primary },
  toggleTextOn: { color: color.primaryText },
  input: {
    fontSize: 32, fontWeight: '700', color: color.text, borderWidth: 2, borderColor: color.line, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 10, minHeight: size.touch,
  },
  error: { fontSize: size.body, color: color.text, backgroundColor: color.lowBg, borderRadius: 10, padding: 10 },
});
