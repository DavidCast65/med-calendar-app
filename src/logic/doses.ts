// Pill-counting logic. Pure functions, no imports, so it can be tested anywhere.
//
// Rules (from the project brief, CLAUDE.md "Her control over doses"):
//  - It's her app: any amount, schedule or count can be set. Nothing is hard-locked.
//  - A second dose for the same dose time, or more than her usual daily amount,
//    needs her confirmation first, and is marked "extra" in the diary.
//  - It never suggests a dose, an extra dose or a make-up dose.
//  - Every action is a diary entry; undo crosses an entry out, nothing is lost.
//
// Her "cadence" is the schedule she sets: which days, and at each dose time how much
// (e.g. 08:00 · 1½, or 08:00 · 1 and 13:00 · ½). A tap means that amount unless she
// changes it, and "lasts until" assumes she keeps to it (David's decision, 2026-12-24).
//
// Amounts are counted in HALVES (2 = 1 capsule, 3 = 1½) so there are no rounding errors.
// Dates are local calendar days "YYYY-MM-DD" from the phone's clock. A day ends at midnight
// (David's decision, 2026-12-24). A dose belongs to the day and time it was TAKEN, which is
// "now" for a normal tap, or the time she gives with "I took it earlier".

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, like Date.getDay()
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
export const WEEKENDS: Weekday[] = [0, 6];
export const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export type Dose = { time: string; halves: number }; // "HH:MM" and her usual amount then

export type Med = {
  id: string;
  name: string;
  days: Weekday[]; // days it is scheduled
  doses: Dose[]; // dose times on those days, earliest first, each with its usual amount
  halfStep: boolean; // can be split in halves: − / + move by ½ (otherwise by 1)
  lowWarningDays: number; // warn when the supply lasts fewer days than this
};

export const MAX_HALVES = 100; // data sanity only (a typing slip), not a medical limit

const pad = (n: number) => String(n).padStart(2, '0');

const okTime = (t: string) => /^\d{2}:\d{2}$/.test(t) && Number(t.slice(0, 2)) < 24 && Number(t.slice(3)) < 60;
const validHalves = (h: number) => Number.isInteger(h) && h >= 1 && h <= MAX_HALVES;

// Checks her settings make sense as data. Medical choices are hers.
export function validateMed(med: Med): string[] {
  const errors: string[] = [];
  if (!med.name.trim()) errors.push('name');
  if (!med.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) errors.push('days');
  if (!med.doses.every((d) => okTime(d.time))) errors.push('times');
  const sorted = med.doses.map((d) => d.time).sort();
  if (sorted.some((t, i) => i > 0 && t === sorted[i - 1])) errors.push('times');
  if (!med.doses.every((d) => validHalves(d.halves))) errors.push('amounts');
  if (!Number.isInteger(med.lowWarningDays) || med.lowWarningDays < 0 || med.lowWarningDays > 90) errors.push('lowWarningDays');
  return [...new Set(errors)];
}

// Tidies typed times ("8:5" → "08:05") and puts the doses in time order.
export function normalizeDoses(doses: Dose[]): Dose[] {
  return doses
    .map((d) => {
      const [h, m] = d.time.split(':').map(Number);
      return { ...d, time: `${pad(h)}:${pad(m)}` };
    })
    .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
}

export type Stock = { wholes: number; savedHalves: number };

type Base = { id: string; at: string; localDate: string };
// `at` is when the entry was made; `takenAt` is when she took it (the same unless she
// used "I took it earlier"); `localDate` is the day it was taken.
export type TakeEvent = Base & { kind: 'take'; takenAt: string; halves: number; slot: number; scheduled: boolean; extra: boolean };
// Her amount for one dose time on one day (0 = none that day). Only that day changes.
export type DayChoiceEvent = Base & { kind: 'dayChoice'; date: string; slot: number; halves: number; aboveUsual: boolean };
export type RefillEvent = Base & { kind: 'refill'; wholes: number };
export type SetCountEvent = Base & { kind: 'setCount'; wholes: number; savedHalves: number };
export type UndoEvent = Base & { kind: 'undo'; targetId: string };
export type MedEvent = TakeEvent | DayChoiceEvent | RefillEvent | SetCountEvent | UndoEvent;

// ---------- dates ----------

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

// Her set amount for a whole scheduled day (e.g. 1 + ½ = 3 halves).
export function cadenceDayHalves(med: Med): number {
  return med.doses.reduce((sum, d) => sum + d.halves, 0);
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

// ---------- the day ----------

export function isScheduled(med: Med, date: string): boolean {
  return med.days.includes(weekdayOf(date)) && med.doses.length > 0;
}

// Which dose time a moment belongs to. Each dose time "owns" the part of the day
// closest to it, so a dose taken a little early or late still counts for it.
// A missed dose is never offered again later; recording one needs confirmation.
export function slotAt(med: Med, minutes: number): number {
  const times = med.doses.map((d) => minutesOf(d.time));
  for (let i = 0; i < times.length - 1; i++) {
    if (minutes < (times[i] + times[i + 1]) / 2) return i;
  }
  return Math.max(0, times.length - 1);
}

// Her amount for one dose time on a day: her set amount, unless she changed that day.
export function amountFor(med: Med, events: MedEvent[], date: string, slot: number): number {
  let halves = med.doses[slot]?.halves ?? 0;
  for (const e of activeEvents(events)) {
    if (e.kind === 'dayChoice' && e.date === date && e.slot === slot) halves = e.halves;
  }
  return halves;
}

export function planDayHalves(med: Med, events: MedEvent[], date: string): number {
  return med.doses.reduce((sum, _d, slot) => sum + amountFor(med, events, date, slot), 0);
}

// Above this, a dose asks first: her set daily amount, or more if she already
// confirmed a higher amount for this day.
function usualMaxFor(med: Med, events: MedEvent[], date: string): number {
  return Math.max(1, cadenceDayHalves(med), planDayHalves(med, events, date));
}

// Why an action needs her confirmation before it is recorded (never a refusal).
export type Caution = 'alreadyTaken' | 'aboveUsual';

export type SlotStatus = {
  time: string;
  usualHalves: number; // her set amount
  halves: number; // today's amount (0 = none today)
  takes: TakeEvent[]; // recorded for this dose time today
};

export type TodayStatus = {
  date: string;
  scheduled: boolean;
  slots: SlotStatus[];
  currentSlot: number; // the dose time "now" belongs to
  nextHalves: number; // the amount "I took it" records now (0 = none planned)
  takes: TakeEvent[]; // everything taken today, oldest first (show takenAt: "already taken at…")
  halvesTakenToday: number;
  planDayHalves: number;
  usualMaxToday: number;
  caution: Caution | null; // for "I took it" now, at nextHalves
  stock: Stock;
  savedHalfWaiting: boolean;
  needsCountFix: boolean;
};

function cautionFor(takes: TakeEvent[], scheduled: boolean, slot: number, halves: number, usualMax: number): Caution | null {
  const taken = takes.reduce((sum, e) => sum + e.halves, 0);
  if (takes.some((t) => t.slot === slot) || (!scheduled && takes.length > 0)) return 'alreadyTaken';
  if (taken + halves > usualMax) return 'aboveUsual';
  return null;
}

const byTakenAt = (a: TakeEvent, b: TakeEvent) => (a.takenAt < b.takenAt ? -1 : a.takenAt > b.takenAt ? 1 : 0);

export function todayStatus(med: Med, events: MedEvent[], now: Date): TodayStatus {
  const date = localDateOf(now);
  const active = activeEvents(events);
  const takes = active.filter((e): e is TakeEvent => e.kind === 'take' && e.localDate === date).sort(byTakenAt);
  const scheduled = isScheduled(med, date);
  const currentSlot = scheduled ? slotAt(med, now.getHours() * 60 + now.getMinutes()) : 0;
  const slots = med.doses.map((d, slot) => ({
    time: d.time,
    usualHalves: d.halves,
    halves: amountFor(med, events, date, slot),
    takes: takes.filter((t) => t.slot === slot && t.scheduled),
  }));
  const nextHalves = slots[currentSlot]?.halves ?? 0;
  const usualMaxToday = usualMaxFor(med, events, date);
  const stock = stockFrom(events);
  return {
    date,
    scheduled,
    slots,
    currentSlot,
    nextHalves,
    takes,
    halvesTakenToday: takes.reduce((sum, e) => sum + e.halves, 0),
    planDayHalves: planDayHalves(med, events, date),
    usualMaxToday,
    caution: nextHalves > 0 ? cautionFor(takes, scheduled, currentSlot, nextHalves, usualMaxToday) : null,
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

// Record a dose. `halves` defaults to that dose time's amount for the day (her set
// cadence, unless she changed the day); any amount is allowed. `takenAt` records a
// dose she took earlier ("I took it earlier"): it counts for the day and dose time she
// took it, not when she tapped. If it is a second dose for that time, or above her
// usual daily amount, the first call returns needsConfirm (with what was already
// taken that day); calling again with confirmed: true records it, marked as extra.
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
  const halves = opts.halves ?? s.nextHalves;
  if (halves === 0 && opts.halves === undefined) return { ok: false, reason: 'chooseAmount' }; // none planned now
  if (!validHalves(halves)) return { ok: false, reason: 'badNumber' };
  const caution = cautionFor(s.takes, s.scheduled, s.currentSlot, halves, s.usualMaxToday);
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

// Change today's amount for one dose time: the − / + buttons, e.g. 1½ → 1, or the
// afternoon ½ → none today, or any amount her physician tells her. Only today
// changes; "lasts until" updates straight away. Raising the day above her set amount
// asks first (with what she already took today).
export function chooseDayAmount(
  med: Med,
  events: MedEvent[],
  now: Date,
  slot: number,
  halves: number,
  id: string,
  opts: { confirmed?: boolean } = {},
): Result<DayChoiceEvent> {
  if (!Number.isInteger(slot) || slot < 0 || slot >= med.doses.length) return { ok: false, reason: 'badSlot' };
  if (!Number.isInteger(halves) || halves < 0 || halves > MAX_HALVES) return { ok: false, reason: 'badNumber' };
  const s = todayStatus(med, events, now);
  const newTotal = s.planDayHalves - s.slots[slot].halves + halves;
  const aboveUsual = newTotal > cadenceDayHalves(med);
  if (aboveUsual && newTotal > s.planDayHalves && !opts.confirmed) {
    return { ok: false, reason: 'needsConfirm', caution: 'aboveUsual', takes: s.takes };
  }
  return { ok: true, event: { ...base(id, now), kind: 'dayChoice', date: s.date, slot, halves, aboveUsual } };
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

// Walks forward day by day. Today's remaining doses use today's amounts; later days
// use her set cadence.
export function supplyLastsUntil(med: Med, events: MedEvent[], now: Date): Supply {
  const s = todayStatus(med, events, now);
  const none = { lastDay: null, daysLeft: 0, empty: false, beyondHorizon: false, noSchedule: false, low: false };
  if (med.days.length === 0 || cadenceDayHalves(med) === 0) return { ...none, noSchedule: true };

  let stock = { ...s.stock };
  let lastDay: string | null = null;

  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const date = addDays(s.date, i);
    if (!isScheduled(med, date)) continue;
    let covered = true;
    for (let slot = 0; slot < med.doses.length; slot++) {
      if (i === 0 && s.slots[slot].takes.length > 0) continue; // already taken today
      if (i === 0 && slot < s.currentSlot) continue; // missed earlier today: no make-up
      const amount = i === 0 ? s.slots[slot].halves : med.doses[slot].halves;
      if (amount === 0) continue; // none that day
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
