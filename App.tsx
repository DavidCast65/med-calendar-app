import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceLanguage, formatDate, t, type Lang } from './src/i18n';
import { recordOpen, signatureExpiry, type OpenRecord } from './src/installTest';
import { daysLeft } from './src/provision';

export default function App() {
  const [lang, setLang] = useState<Lang>(deviceLanguage());
  const [expiry, setExpiry] = useState<Date | null | undefined>(undefined);
  const [record, setRecord] = useState<OpenRecord | null>(null);
  const s = t(lang);

  useEffect(() => {
    signatureExpiry().then(setExpiry);
    recordOpen().then(setRecord).catch(() => setRecord(null));
  }, []);

  let refreshLine = '…';
  let refreshDetail = '';
  if (expiry === null) {
    refreshLine = s.unsigned;
  } else if (expiry) {
    const left = daysLeft(expiry);
    refreshLine = `${s.refreshBy} ${formatDate(expiry, lang)}`;
    refreshDetail = left < 0 ? s.expired : s.daysLeft(left);
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">{s.title}</Text>

      <View style={styles.card}>
        <Text style={styles.big}>{refreshLine}</Text>
        {refreshDetail ? <Text style={styles.detail}>{refreshDetail}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{s.firstOpened}</Text>
        <Text style={styles.big}>
          {record ? formatDate(new Date(record.firstOpened), lang) : '…'}
        </Text>
        <Text style={[styles.label, styles.spaced]}>{s.timesOpened}</Text>
        <Text style={styles.big}>{record ? String(record.opens) : '…'}</Text>
        <Text style={styles.note}>{s.dataNote}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setLang(lang === 'es' ? 'en' : 'es')}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>{s.switchTo}</Text>
      </Pressable>

      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 24, paddingTop: 72, gap: 20 },
  title: { fontSize: 34, fontWeight: '700', color: '#111111' },
  card: { borderWidth: 2, borderColor: '#D0D0D0', borderRadius: 16, padding: 20, gap: 6 },
  label: { fontSize: 18, color: '#444444' },
  spaced: { marginTop: 12 },
  big: { fontSize: 26, fontWeight: '600', color: '#111111' },
  detail: { fontSize: 20, color: '#333333' },
  note: { fontSize: 17, color: '#444444', marginTop: 12 },
  button: {
    marginTop: 'auto',
    marginBottom: 48,
    minHeight: 64,
    borderRadius: 16,
    backgroundColor: '#0B5C55',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.8 },
  buttonText: { fontSize: 22, fontWeight: '700', color: '#FFFFFF' },
});
