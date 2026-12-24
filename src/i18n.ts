import { getLocales } from 'expo-localization';

export type Lang = 'es' | 'en';

export function deviceLanguage(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'es';
  return code === 'en' ? 'en' : 'es';
}

// Plain, adult wording. No praise, no exclamation marks, no warnings in red.
const es = {
  switchTo: 'English',
  demoNote: 'Ejemplo con medicinas inventadas',
  takeButton: (amt: string) => `Ya la tomé · ${amt}`,
  takeButtonNoAmount: 'Ya la tomé',
  tookEarlier: 'La tomé antes',
  refill: 'Me surtieron',
  fixCount: 'Corregir conteo',
  todayTaken: 'Hoy ya tomaste:',
  nothingYet: 'Hoy: nada anotado todavía',
  notScheduled: 'Hoy no toca',
  at: (amt: string, time: string) => `${amt} a las ${time}`,
  extra: 'extra',
  rowTaken: (time: string) => `Tomada ${time}`,
  rowPending: 'Pendiente',
  rowNone: 'Hoy no',
  rowNotRecorded: 'No anotada',
  less: 'Menos',
  more: 'Más',
  left: (n: number) => (n === 1 ? 'Queda 1' : `Quedan ${n}`),
  savedHalf: (n: number) => (n === 1 ? '+ ½ guardada' : `+ ${n} mitades guardadas`),
  useSavedFirst: 'Hay ½ guardada: usa esa primero.',
  lastsUntil: (d: string) => `Alcanza hasta el ${d}`,
  low: 'Queda poco.',
  empty: 'Ya no quedan. Al recibir más, toca «Me surtieron».',
  beyond: 'Alcanza para más de 2 años',
  needsFix: 'El conteo no cuadra. Toca «Corregir conteo».',
  // confirmation
  beforeSaving: 'Antes de anotar',
  alreadyToday: 'Hoy ya anotaste:',
  askAnother: (amt: string) => `¿Anotar otra de ${amt} ahora?`,
  askAbove: (amt: string, usual: string) => `Tu cantidad de siempre es ${usual} al día. ¿Anotar ${amt} ahora?`,
  askRaise: (amt: string, usual: string) => `Tu cantidad de siempre es ${usual} al día. ¿Cambiar hoy a ${amt} en total?`,
  yesSave: 'Sí, anotar',
  yesChange: 'Sí, cambiar',
  no: 'No',
  // undo bar
  savedTook: (amt: string, time: string) => `Anotado: ${amt} a las ${time}`,
  savedDay: (time: string, amt: string) => `Hoy a las ${time}: ${amt}`,
  savedRefill: (n: number) => `Anotado: ${n} más`,
  savedCount: (n: number) => `Conteo: ${n}`,
  undo: 'Deshacer',
  undone: 'Deshecho. Todo quedó como antes.',
  // sheets
  whenTitle: 'La tomé antes',
  nowTitle: 'Ya la tomé',
  day: 'Día',
  today: 'Hoy',
  yesterday: 'Ayer',
  time: 'Hora',
  amount: 'Cantidad',
  save: 'Anotar',
  cancel: 'Cancelar',
  futureTime: 'Esa hora todavía no llega.',
  howMany: '¿Cuántas te dieron?',
  add: 'Sumar',
  wholes: 'Enteras',
  halves: 'Mitades guardadas',
  saveCount: 'Guardar',
  badNumber: 'Revisa el número.',
  saveFailed: 'No se pudo guardar el último cambio. Inténtalo otra vez.',
  // refresh
  refreshBy: 'Renovar la app antes del',
  daysLeft: (n: number) => (n === 1 ? 'Queda 1 día' : `Quedan ${n} días`),
  expired: 'La firma ya venció. Hay que renovar la app.',
  unsigned: 'Sin firma (versión de prueba)',
};

const en: typeof es = {
  switchTo: 'Español',
  demoNote: 'Example with made-up medicines',
  takeButton: (amt) => `I took it · ${amt}`,
  takeButtonNoAmount: 'I took it',
  tookEarlier: 'I took it earlier',
  refill: 'I got a refill',
  fixCount: 'Fix my count',
  todayTaken: 'Taken today:',
  nothingYet: 'Today: nothing recorded yet',
  notScheduled: 'Not scheduled today',
  at: (amt, time) => `${amt} at ${time}`,
  extra: 'extra',
  rowTaken: (time) => `Taken ${time}`,
  rowPending: 'Not yet',
  rowNone: 'None today',
  rowNotRecorded: 'Not recorded',
  less: 'Less',
  more: 'More',
  left: (n) => `${n} left`,
  savedHalf: (n) => (n === 1 ? '+ ½ saved' : `+ ${n} halves saved`),
  useSavedFirst: 'A saved ½ is waiting: use it first.',
  lastsUntil: (d) => `Lasts until ${d}`,
  low: 'Running low.',
  empty: 'None left. When you get more, tap “I got a refill”.',
  beyond: 'Lasts more than 2 years',
  needsFix: 'The count does not add up. Tap “Fix my count”.',
  beforeSaving: 'Before saving',
  alreadyToday: 'Already recorded today:',
  askAnother: (amt) => `Record another ${amt} now?`,
  askAbove: (amt, usual) => `Your usual amount is ${usual} a day. Record ${amt} now?`,
  askRaise: (amt, usual) => `Your usual amount is ${usual} a day. Change today to ${amt} in total?`,
  yesSave: 'Yes, record it',
  yesChange: 'Yes, change it',
  no: 'No',
  savedTook: (amt, time) => `Recorded: ${amt} at ${time}`,
  savedDay: (time, amt) => `Today at ${time}: ${amt}`,
  savedRefill: (n) => `Recorded: ${n} more`,
  savedCount: (n) => `Count: ${n}`,
  undo: 'Undo',
  undone: 'Undone. Everything is as it was.',
  whenTitle: 'I took it earlier',
  nowTitle: 'I took it',
  day: 'Day',
  today: 'Today',
  yesterday: 'Yesterday',
  time: 'Time',
  amount: 'Amount',
  save: 'Record',
  cancel: 'Cancel',
  futureTime: 'That time has not come yet.',
  howMany: 'How many did you get?',
  add: 'Add',
  wholes: 'Whole',
  halves: 'Saved halves',
  saveCount: 'Save',
  badNumber: 'Check the number.',
  saveFailed: 'The last change could not be saved. Please try again.',
  refreshBy: 'Refresh the app by',
  daysLeft: (n) => (n === 1 ? '1 day left' : `${n} days left`),
  expired: 'The signature has expired. The app needs a refresh.',
  unsigned: 'Not signed (test build)',
};

const strings = { es, en };
export type Strings = typeof es;

export function t(lang: Lang): Strings {
  return strings[lang];
}

const locale = (lang: Lang) => (lang === 'es' ? 'es-MX' : 'en-US');

// "lunes, 4 de enero de 2027"
export function formatDate(d: Date, lang: Lang): string {
  return d.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// "viernes 15 de enero" from "2027-01-15"
export function formatDay(date: string, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' });
  return s.replace(',', '');
}

// "8:05" (24-hour, which reads the same in both languages)
export function formatTime(d: Date): string {
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
