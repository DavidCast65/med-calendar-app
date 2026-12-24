// Pill-counting logic. Pure functions, no imports, so it can be tested anywhere.
//
// Rules (from the project brief, CLAUDE.md "Her control over doses"):
//  - It's her app: any amount, schedule or count can be set. Nothing is hard-locked.
//  - A second dose for the same dose time, or more than her usual daily amount,
//    needs her confirmation first, and is marked "extra" in the diary.
//  - It never suggests a dose, an extra dose or a make-up dose.
//  - Every action is a diary entry; undo crosses an entry out, nothing is lost.
//
// Amounts are counted in HALVES (2 = 1 capsule, 3 = 1½) so there are no rounding errors.
// Dates are local calendar days "YYYY-MM-DD" from the phone's clock. A day ends at midnight
// (David's decision, 2026-12-24). A dose belongs to the day and time it was TAKEN, which is
// "now" for a normal tap, or the time she gives with "I took it earlier".

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, like Date.getDay()
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
export const WEEKENDS: Weekday[] = [0, 6];
export const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export type Med = {
  id: string;
  name: string;
  days: Weekday[]; // days it is scheduled
  times: string[]; // "HH:MM" dose times on those days (one entry per dose)
  usualHalves: number; // usual amount per dose, in halves (2 = 1, 3 = 1½)
  halfStep: boolean; // show the one-tap 1 / 1½ switch; 1½ then counts as usual
  lowWarningDays: number; // warn when the supply lasts fewer days than this
};

export const MAX_HALVES = 100; // data sanity only (a typing slip), not a medical limit

const pad2 = (n: number) => String(n).padStart(2, '0');

// Checks her settings make sense as data. Medical choices are hers.
export function validateMed(med: Med): string[] {
  const errors: string[] = [];
  if (!med.name.trim()) errors.push('name');
  if (!med.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) errors.push('days');
  const okTime = (t: string) => /^\d{2}:\d{2}$/.test(t) && Number(t.slice(0, 2)) < 24 && Number(t.slice(3)) < 60;
  if (!med.times.every(okTime)) errors.push('times');
  const sorted = [...med.times].sort();
  if (sorted.some((t, i) => i > 0 && t === sorted[i - 1])) errors.push('times');
  if (!Number.isInteger(med.usualHalves) || med.usualHalves < 1 || med.usualHalves > MAX_HALVES) errors.push('usualHalves');
  if (!Number.isInteger(med.lowWarningDays) || med.lowWarningDays < 0 || med.lowWarningDays > 90) errors.push('lowWarningDays');
  return [...new Set(errors)];
}

export function normalizeTimes(times: string[]): string[] {
  return [...times].map((t) => {
    const [h, m] = t.split(':').map(Number);
    return `${pad2(h)}:${pad2(m)}`;
  }).sort();
}

export type Stock = { wholes: number; savedHalves: number };

type Base = { id: string; at: string; localDate: string };
// `at` is when the entry was made; `takenAt` is when she took it (the same unless she
// used "I took it earlier"); `localDate` is the day it was taken.
export type TakeEvent = Base & { kind: 'take'; takenAt: string; halves: number; slot: number; scheduled: boolean; extra: boolean };
export type DayChoiceEvent = Base & { kind: 'dayChoice'; date: string; halves: number };
export type RefillEvent = Base & { kind: 'refill'; wholes: number };
export type SetCountEvent = Base & { kind: 'setCount'; wholes: number; savedHalves: number };
export type UndoEvent = Base & { kind: 'undo'; targetId: string };
export type MedEvent = TakeEvent | DayChoiceEvent | RefillEvent | SetCountEvent | UndoEvent;

// ---------- dates ----------

const pad = (n: number) => String(n).padStart(2, '0');

export function localDateOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateToUtc(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, n: number): string {
  const t = new Date(dateToUtc(date) + n * 86_400_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateToUtc(to) - dateToUtc(from)) / 86_400_000);
}

export function weekdayOf(date: string): Weekday {
  return new Date(dateToUtc(date)).getUTCDay() as Weekday;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// ---------- amounts ----------

export function formatHalves(halves: number): string {
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (whole === 0) return half ? '½' : '0';
  return `${whole}${half ? '½' : ''}`;
}

// Her usual top amount for ONE dose (1½ for a med with the 1 / 1½ switch).
// Going above it is allowed; it just asks her to confirm first.
export function usualMaxPerDose(med: Med): number {
  return med.halfStep ? Math.max(3, med.usualHalves) : med.usualHalves;
}

// ---------- the diary ----------

export function activeEvents(events: MedEvent[]): MedEvent[] {
  const undone = new Set(events.filter((e) => e.kind === 'undo').map((e) => (e as UndoEvent).targetId));
  return events.filter((e) => e.kind !== 'undo' && !undone.has(e.id));
}

// Take one dose from the stock. A half comes from a saved half if there is one,
// otherwise a new capsule is opened and its other half is saved.
export function consume(stock: Stock, halves: number): Stock {
  let { wholes, savedHalves } = stock;
  wholes -= Math.floor(halves / 2);
  if (halves % 2 === 1) {
    if (savedHalves > 0) savedHalves -= 1;
    else {
      wholes -= 1;
      savedHalves += 1;
    }
  }
  return { wholes, savedHalves };
}

export function canCover(stock: Stock, halves: number): boolean {
  const needWholes = Math.floor(halves / 2) + (halves % 2 === 1 && stock.savedHalves === 0 ? 1 : 0);
  return stock.wholes >= needWholes;
}

export function stockFrom(events: MedEvent[]): Stock {
  let stock: Stock = { wholes: 0, savedHalves: 0 };
  for (const e of activeEvents(events)) {
    if (e.kind === 'take') stock = consume(stock, e.halves);
    else if (e.kind === 'refill') stock = { ...stock, wholes: stock.wholes + e.wholes };
    else if (e.kind === 'setCount') stock = { wholes: e.wholes, savedHalves: e.savedHalves };
  }
  return stock;
}

// ---------- today ----------

export function isScheduled(med: Med, date: string): boolean {
  return med.days.includes(weekdayOf(date)) && med.times.length > 0;
}

// Which dose time a moment belongs to. Each dose time "owns" the part of the day
// closest to it, so a dose taken a little early or late still counts for it.
// A missed dose is never offered again later; recording one needs confirmation.
export function slotAt(med: Med, minutes: number): number {
  const times = med.times.map(minutesOf);
  for (let i = 0; i < times.length - 1; i++) {
    if (minutes < (times[i] + times[i + 1]) / 2) return i;
  }
  return Math.max(0, times.length - 1);
}

export function amountForDay(med: Med, events: MedEvent[], date: string): number {
  let halves = med.usualHalves;
  for (const e of activeEvents(events)) {
    if (e.kind === 'dayChoice' && e.date === date) halves = e.halves;
  }
  return halves;
}

// Why a dose needs her confirmation before it is recorded (never a refusal).
export type Caution = 'alreadyTaken' | 'aboveUsual';

export type TodayStatus = {
  date: string;
  scheduled: boolean;
  dayHalves: number; // amount set for today, per dose
  takes: TakeEvent[]; // what was already taken today (show takenAt for "already taken at…")
  halvesTakenToday: number;
  usualMaxToday: number;
  currentSlot: number;
  caution: Caution | null; // for the next dose at today's amount
  stock: Stock;
  savedHalfWaiting: boolean;
  needsCountFix: boolean;
};

function cautionFor(med: Med, takes: TakeEvent[], scheduled: boolean, slot: number, halves: number): Caution | null {
  const taken = takes.reduce((sum, e) => sum + e.halves, 0);
  const usualMaxToday = Math.max(1, med.times.length) * usualMaxPerDose(med);
  if (takes.some((t) => t.slot === slot) || (!scheduled && takes.length > 0)) return 'alreadyTaken';
  if (taken + halves > usualMaxToday) return 'aboveUsual';
  return null;
}

export function todayStatus(med: Med, events: MedEvent[], now: Date): TodayStatus {
  const date = localDateOf(now);
  const active = activeEvents(events);
  const takes = active.filter((e): e is TakeEvent => e.kind === 'take' && e.localDate === date);
  const scheduled = isScheduled(med, date);
  const dayHalves = amountForDay(med, events, date);
  const currentSlot = scheduled ? slotAt(med, now.getHours() * 60 + now.getMinutes()) : 0;
  const stock = stockFrom(events);
  return {
    date,
    scheduled,
    dayHalves,
    takes,
    halvesTakenToday: takes.reduce((sum, e) => sum + e.halves, 0),
    usualMaxToday: Math.max(1, med.times.length) * usualMaxPerDose(med),
    currentSlot,
    caution: cautionFor(med, takes, scheduled, currentSlot, dayHalves),
    stock,
    savedHalfWaiting: stock.savedHalves > 0,
    needsCountFix: stock.wholes < 0 || stock.savedHalves < 0,
  };
}

// ---------- actions (each returns a new diary entry, or a reason) ----------

export type Result<T> =
  | { ok: true; event: T }
  | { ok: false; reason: 'needsConfirm'; caution: Caution; takes: TakeEvent[] }
  | { ok: false; reason: string };

function base(id: string, now: Date): Base {
  return { id, at: now.toISOString(), localDate: localDateOf(now) };
}

const validHalves = (h: number) => Number.isInteger(h) && h >= 1 && h <= MAX_HALVES;

// Record a dose. `halves` defaults to that day's amount (her set cadence, unless she
// changed the day); any amount is allowed. `takenAt` records a dose she took earlier
// ("I took it earlier"): it counts for the day and dose time she took it, not when she
// tapped. If it is a second dose for that time, or above her usual daily amount, the
// first call returns needsConfirm (with what was already taken that day); calling
// again with confirmed: true records it, marked as extra.
export function takeDose(
  med: Med,
  events: MedEvent[],
  now: Date,
  id: string,
  opts: { halves?: number; confirmed?: boolean; takenAt?: Date } = {},
): Result<TakeEvent> {
  const when = opts.takenAt ?? now;
  if (Number.isNaN(when.getTime())) return { ok: false, reason: 'badTime' };
  if (when.getTime() > now.getTime() + 60_000) return { ok: false, reason: 'futureTime' };
  const s = todayStatus(med, events, when);
  const halves = opts.halves ?? s.dayHalves;
  if (!validHalves(halves)) return { ok: false, reason: 'badNumber' };
  const caution = cautionFor(med, s.takes, s.scheduled, s.currentSlot, halves);
  if (caution && !opts.confirmed) return { ok: false, reason: 'needsConfirm', caution, takes: s.takes };
  return {
    ok: true,
    event: {
      ...base(id, now),
      localDate: s.date,
      kind: 'take',
      takenAt: when.toISOString(),
      halves,
      slot: s.currentSlot,
      scheduled: s.scheduled,
      extra: caution !== null,
    },
  };
}

// Set today's amount (per dose), e.g. the one-tap 1 / 1½ switch, or any amount
// her physician tells her. Affects doses recorded after it, and the supply date.
export function chooseDayAmount(med: Med, events: MedEvent[], now: Date, halves: number, id: string): Result<DayChoiceEvent> {
  if (!validHalves(halves)) return { ok: false, reason: 'badNumber' };
  return { ok: true, event: { ...base(id, now), kind: 'dayChoice', date: localDateOf(now), halves } };
}

export function refill(now: Date, wholes: number, id: string): Result<RefillEvent> {
  if (!Number.isInteger(wholes) || wholes <= 0 || wholes > 1000) return { ok: false, reason: 'badNumber' };
  return { ok: true, event: { ...base(id, now), kind: 'refill', wholes } };
}

export function fixCount(now: Date, wholes: number, savedHalves: number, id: string): Result<SetCountEvent> {
  const okNum = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  if (!okNum(wholes, 1000) || !okNum(savedHalves, 10)) return { ok: false, reason: 'badNumber' };
  return { ok: true, event: { ...base(id, now), kind: 'setCount', wholes, savedHalves } };
}

export function undo(events: MedEvent[], targetId: string, now: Date, id: string): Result<UndoEvent> {
  const target = activeEvents(events).find((e) => e.id === targetId);
  if (!target) return { ok: false, reason: 'notFound' };
  return { ok: true, event: { ...base(id, now), kind: 'undo', targetId } };
}

// ---------- supply lasts until ----------

export type Supply = {
  lastDay: string | null; // last scheduled day with every dose covered
  daysLeft: number; // calendar days from today to lastDay (0 if empty)
  empty: boolean; // not enough for the next scheduled dose
  beyondHorizon: boolean; // lasts longer than we look ahead (2 years)
  noSchedule: boolean; // med has no scheduled days or times
  low: boolean;
};

const HORIZON_DAYS = 730;

// Walks forward day by day using the schedule. Today's remaining doses use today's
// chosen amount; later days use `futureHalves` (the usual amount unless overridden).
export function supplyLastsUntil(med: Med, events: MedEvent[], now: Date, futureHalves?: number): Supply {
  const s = todayStatus(med, events, now);
  const none = { lastDay: null, daysLeft: 0, empty: false, beyondHorizon: false, noSchedule: false, low: false };
  if (med.days.length === 0 || med.times.length === 0) return { ...none, noSchedule: true };

  let stock = { ...s.stock };
  const perDose = futureHalves ?? med.usualHalves;
  let lastDay: string | null = null;

  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const date = addDays(s.date, i);
    if (!isScheduled(med, date)) continue;
    const amount = i === 0 ? s.dayHalves : perDose;
    let covered = true;
    for (let slot = 0; slot < med.times.length; slot++) {
      if (i === 0 && s.takes.some((t) => t.slot === slot)) continue; // already taken today
      if (i === 0 && slot < s.currentSlot) continue; // missed earlier today: no make-up
      if (!canCover(stock, amount)) {
        covered = false;
        break;
      }
      stock = consume(stock, amount);
    }
    if (!covered) break;
    lastDay = date;
  }

  if (lastDay !== null && daysBetween(s.date, lastDay) >= HORIZON_DAYS - 7) {
    return { ...none, lastDay, daysLeft: daysBetween(s.date, lastDay), beyondHorizon: true };
  }
  if (lastDay === null) return { ...none, empty: true, low: true };
  const daysLeft = daysBetween(s.date, lastDay);
  return { ...none, lastDay, daysLeft, low: daysLeft < med.lowWarningDays };
}
