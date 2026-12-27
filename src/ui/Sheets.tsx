import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Strings } from '../i18n';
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

// ---------- "Before saving": facts first, neutral wording ----------

export function ConfirmSheet(props: { s: Strings; facts: string[]; question: string; onYes: () => void; onNo: () => void }) {
  const { s } = props;
  return (
    <Sheet title={s.beforeSaving} onClose={props.onNo}>
      {props.facts.length > 0 ? (
        <View style={styles.facts}>
          <Text style={styles.factsLabel}>{s.dayCounts}</Text>
          {props.facts.map((f, i) => (
            <Text key={i} style={styles.factsText}>{f}</Text>
          ))}
        </View>
      ) : null}
      <Text style={styles.question}>{props.question}</Text>
      <View style={styles.buttons}>
        <Button label={s.yesSave} onPress={props.onYes} primary />
        <Button label={s.no} onPress={props.onNo} />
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
      <Text style={styles.label}>{s.howMany}</Text>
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
      <Text style={styles.label}>{s.wholes}</Text>
      <TextInput
        value={text}
        onChangeText={(v) => setText(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={4}
        style={styles.input}
        accessibilityLabel={s.wholes}
      />
      {props.halfStep ? (
        <View style={styles.stepRow}>
          <Text style={styles.label}>{s.halves}</Text>
          <View style={styles.stepControls}>
            <Pressable accessibilityRole="button" accessibilityLabel={`− ${s.halves}`} onPress={() => setHalves((h) => Math.max(0, h - 1))} style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.value}>{halves}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`+ ${s.halves}`} onPress={() => setHalves((h) => Math.min(10, h + 1))} style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        </View>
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
  btn: { minHeight: size.touch, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnPrimary: { backgroundColor: color.primary },
  btnPlain: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: color.primary },
  btnText: { fontSize: size.button, fontWeight: '700', color: color.primary },
  btnTextPrimary: { color: color.primaryText },
  pressed: { opacity: 0.75 },
  label: { fontSize: size.body, color: color.soft, fontWeight: '600' },
  stepRow: { gap: 8 },
  stepControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: {
    width: size.touch, height: size.touch, borderRadius: 16, borderWidth: 2, borderColor: color.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  stepText: { fontSize: 34, fontWeight: '700', color: color.primary, lineHeight: 38 },
  value: { flex: 1, textAlign: 'center', fontSize: 32, fontWeight: '700', color: color.text },
  input: {
    fontSize: 32, fontWeight: '700', color: color.text, borderWidth: 2, borderColor: color.line, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 10, minHeight: size.touch,
  },
  error: { fontSize: size.body, color: color.text, backgroundColor: color.lowBg, borderRadius: 10, padding: 10 },
});
