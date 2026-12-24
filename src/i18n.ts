import { getLocales } from 'expo-localization';

export type Lang = 'es' | 'en';

export function deviceLanguage(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'es';
  return code === 'en' ? 'en' : 'es';
}

const strings = {
  es: {
    title: 'Prueba de instalación',
    refreshBy: 'Renovar antes del',
    daysLeft: (n: number) => (n === 1 ? 'Queda 1 día' : `Quedan ${n} días`),
    expired: 'La firma ya venció',
    unsigned: 'Sin firma (versión de prueba en el simulador)',
    firstOpened: 'Primera apertura',
    timesOpened: 'Veces abierta',
    dataNote: 'Si estos datos siguen aquí después de renovar, tus datos están a salvo.',
    switchTo: 'English',
  },
  en: {
    title: 'Install test',
    refreshBy: 'Refresh needed by',
    daysLeft: (n: number) => (n === 1 ? '1 day left' : `${n} days left`),
    expired: 'The signature has expired',
    unsigned: 'Not signed (simulator test build)',
    firstOpened: 'First opened',
    timesOpened: 'Times opened',
    dataNote: 'If these numbers are still here after a refresh, your data is safe.',
    switchTo: 'Español',
  },
} as const;

export function t(lang: Lang) {
  return strings[lang];
}

export function formatDate(d: Date, lang: Lang): string {
  return d.toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
