import { getLocales } from 'expo-localization';

export type Lang = 'es' | 'en';

export function deviceLanguage(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'es';
  return code === 'en' ? 'en' : 'es';
}

// Plain, adult wording. No praise, no exclamation marks, no warnings in red.
// Doses are assumed: say "as scheduled", never "confirmed".
const es = {
  switchTo: 'English',
  demoNote: 'Ejemplo con medicinas inventadas',
  weekdays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], // calendar starts on Monday
  months: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  thisMonth: 'Hoy',
  legend: 'El número de cada día es cuántas quedan esa noche.',
  legendLast: 'Último día',
  legendChanged: 'Día cambiado',
  // today
  today: 'Hoy',
  notScheduled: 'Hoy no toca.',
  asScheduled: 'según tu horario',
  changedNote: 'cambiado',
  upcoming: (time: string) => `a las ${time}`,
  doseLine: (time: string, amt: string) => `${time} · ${amt}`,
  none: 'nada',
  extraLine: (amt: string) => `${amt} extra`,
  changeToday: 'Cambiar hoy',
  left: (amt: string) => `Quedan ${amt}`,
  savedHalf: '(con ½ guardada: usa esa primero)',
  lastsUntil: (d: string) => `Alcanza hasta el ${d}`,
  low: 'Queda poco.',
  empty: 'Ya no quedan. Al recibir más, toca «Me surtieron».',
  beyond: 'Alcanza para más de 2 años',
  needsFix: 'El conteo no cuadra con lo que tienes. Toca «Corregir conteo».',
  noCount: 'Para empezar, toca «Corregir conteo» y pon cuántas tienes.',
  refill: 'Me surtieron',
  fixCount: 'Corregir conteo',
  // a day
  dayHint: 'Cuenta según tu horario. Si tomaste otra cantidad, cámbiala aquí.',
  dayHintFuture: 'Puedes cambiar lo que tomarás ese día.',
  dayOff: 'Ese día no toca.',
  extras: 'Dosis extra',
  addExtra: 'Agregar dosis extra',
  remove: 'Quitar',
  backToSchedule: 'Volver a tu horario',
  less: 'Menos',
  more: 'Más',
  save: 'Guardar',
  cancel: 'Cancelar',
  close: 'Cerrar',
  // confirmation
  beforeSaving: 'Antes de guardar',
  dayCounts: 'Ese día ya cuenta:',
  askRaise: (amt: string, usual: string) => `Tu cantidad de siempre es ${usual} al día. ¿Guardar ${amt} en total para ese día?`,
  askAnother: 'Ese día ya tiene una dosis extra. ¿Agregar otra?',
  yesSave: 'Sí, guardar',
  no: 'No',
  // undo bar
  savedDay: (d: string) => `Guardado: ${d}`,
  savedRefill: (n: number) => `Anotado: ${n} más`,
  savedCount: (n: number) => `Conteo: ${n}`,
  undo: 'Deshacer',
  undone: 'Deshecho. Todo quedó como antes.',
  saveFailed: 'No se pudo guardar el último cambio. Inténtalo otra vez.',
  // refill / count
  howMany: '¿Cuántas te dieron?',
  add: 'Sumar',
  wholes: 'Enteras',
  halves: 'Mitades guardadas',
  saveCount: 'Guardar',
  badNumber: 'Revisa el número.',
  // refresh
  refreshBy: 'Renovar la app antes del',
  daysLeft: (n: number) => (n === 1 ? 'Queda 1 día' : `Quedan ${n} días`),
  expired: 'La firma ya venció. Hay que renovar la app.',
  unsigned: 'Sin firma (versión de prueba)',
};

const en: typeof es = {
  switchTo: 'Español',
  demoNote: 'Example with made-up medicines',
  weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  thisMonth: 'Today',
  legend: "Each day's number is how many are left that night.",
  legendLast: 'Last day',
  legendChanged: 'Changed day',
  today: 'Today',
  notScheduled: 'Not scheduled today.',
  asScheduled: 'as scheduled',
  changedNote: 'changed',
  upcoming: (time) => `at ${time}`,
  doseLine: (time, amt) => `${time} · ${amt}`,
  none: 'none',
  extraLine: (amt) => `${amt} extra`,
  changeToday: 'Change today',
  left: (amt) => `${amt} left`,
  savedHalf: '(with ½ saved: use it first)',
  lastsUntil: (d) => `Lasts until ${d}`,
  low: 'Running low.',
  empty: 'None left. When you get more, tap “I got a refill”.',
  beyond: 'Lasts more than 2 years',
  needsFix: 'The count does not match what you have. Tap “Fix my count”.',
  noCount: 'To start, tap “Fix my count” and enter how many you have.',
  refill: 'I got a refill',
  fixCount: 'Fix my count',
  dayHint: 'This counts as scheduled. If you took a different amount, change it here.',
  dayHintFuture: 'You can change what you will take that day.',
  dayOff: 'Not scheduled that day.',
  extras: 'Extra doses',
  addExtra: 'Add an extra dose',
  remove: 'Remove',
  backToSchedule: 'Back to your schedule',
  less: 'Less',
  more: 'More',
  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  beforeSaving: 'Before saving',
  dayCounts: 'That day already counts:',
  askRaise: (amt, usual) => `Your usual amount is ${usual} a day. Save ${amt} in total for that day?`,
  askAnother: 'That day already has an extra dose. Add another?',
  yesSave: 'Yes, save',
  no: 'No',
  savedDay: (d) => `Saved: ${d}`,
  savedRefill: (n) => `Recorded: ${n} more`,
  savedCount: (n) => `Count: ${n}`,
  undo: 'Undo',
  undone: 'Undone. Everything is as it was.',
  saveFailed: 'The last change could not be saved. Please try again.',
  howMany: 'How many did you get?',
  add: 'Add',
  wholes: 'Whole',
  halves: 'Saved halves',
  saveCount: 'Save',
  badNumber: 'Check the number.',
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

// "Lunes 4 de enero" / "Monday, January 4" from a Date (no year)
export function formatToday(d: Date, lang: Lang): string {
  const s = d.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' });
  const out = lang === 'es' ? s.replace(',', '') : s;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// "viernes 15 de enero" from "2027-01-15"
export function formatDay(date: string, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' });
  return lang === 'es' ? s.replace(',', '') : s;
}

// "8:05" (24-hour, which reads the same in both languages)
export function formatTime(d: Date): string {
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
