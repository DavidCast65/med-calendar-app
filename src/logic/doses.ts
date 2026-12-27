// Pill-counting logic. Pure functions, no imports, so it can be tested anywhere.
//
// ASSUMED LOGGING (David's decision, 2026-12-26; CLAUDE.md "Assumed logging"):
//  - Every scheduled dose counts as taken at its planned time and amount, with no tap,
//    today included. She only acts when what she took was different: she changes that
//    day (any amount, including none), or adds an extra dose.
//  - The app cannot know whether she really took today's dose; screens must say
//    "as scheduled", never "confirmed".
//
// Her control (CLAUDE.md "Her control over doses"):
//  - Any amount, schedule or count can be set. Nothing is hard-locked.
//  - Raising a day above her usual amount asks first, and is marked in the diary.
//  - The app never suggests a dose, an extra dose or a make-up dose.
//  - Every action is a diary entry; undo crosses an entry out, nothing is lost.
//
// Amounts are counted in HALVES (2 = 1 capsule, 3 = 1½). Days are local calendar days
// "YYYY-MM-DD" from the phone's clock, ending at midnight.
//
// Her schedule: `med.days` / `med.doses` is the schedule from the start. A change is a
// `schedule` diary entry that applies from its day on, so past days keep the schedule
// they had. (Settings must add a schedule entry, never edit med.days / med.doses.)

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, like Date.getDay()
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
export const WEEKENDS: Weekday[] = [0, 6];
export const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export type Dose = { time: string; halves: number }; // "HH:MM" and her usual amount then
export type Schedule = { days: Weekday[]; doses: Dose[] };

export type Med = {
  id: string;
  name: string;
  days: Weekday[]; // schedule at the start (see above)
  doses: Dose[]; // earliest first
  halfStep: boolean; // can be split in halves: − / + move by ½ (otherwise by 1)
  lowWarningDays: number; // warn when the supply lasts fewer days than this
};

export const MAX_HALVES = 100; // data sanity only (a typing slip), not a medical limit

const pad = (n: number) => String(n).padStart(2, '0');
const okTime = (t: string) => /^\d{2}:\d{2}$/.test(t) && Number(t.slice(0, 2)) < 24 && Number(t.slice(3)) < 60;
const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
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
// An extra dose (beyond her schedule). `takenAt` is when it counts.
export type TakeEvent = Base & { kind: 'take'; takenAt: string; halves: number; scheduled: boolean; extra: boolean };
// What she took (or will take) at one dose time on one day: 0 = none. Only that day changes.
export type DayChoiceEvent = Base & { kind: 'dayChoice'; date: string; slot: number; halves: number; aboveUsual: boolean };
export type RefillEvent = Base & { kind: 'refill'; wholes: number };
export type SetCountEvent = Base & { kind: 'setCount'; wholes: number; savedHalves: number };
export type ScheduleEvent = Base & { kind: 'schedule'; from: string; days: Weekday[]; doses: Dose[] };
export type UndoEvent = Base & { kind: 'undo'; targetId: string };
export type MedEvent = TakeEvent | DayChoiceEvent | RefillEvent | SetCountEvent | ScheduleEvent | UndoEvent;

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

// The local moment of a dose time on a day.
export function instantOf(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

// ---------- amounts ----------

export function formatHalves(halves: number): string {
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (whole === 0) return half ? '½' : '0';
  return `${whole}${half ? '½' : ''}`;
}

export const halvesOf = (s: Stock) => s.wholes * 2 + s.savedHalves;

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

// ---------- the diary ----------

export function activeEvents(events: MedEvent[]): MedEvent[] {
  const undone = new Set(events.filter((e) => e.kind === 'undo').map((e) => (e as UndoEvent).targetId));
  return events.filter((e) => e.kind !== 'undo' && !undone.has(e.id));
}

// Everything needed to answer questions about one med, built once.
type Ctx = {
  med: Med;
  choices: Map<string, DayChoiceEvent>; // "date|slot" → latest change
  schedules: ScheduleEvent[]; // by `from`, then diary order
  stockEvents: (RefillEvent | SetCountEvent)[];
  takes: TakeEvent[];
  start: number | null; // when counting started (first refill or count), ms
};

function buildCtx(med: Med, events: MedEvent[]): Ctx {
  const active = activeEvents(events);
  const choices = new Map<string, DayChoiceEvent>();
  const schedules: ScheduleEvent[] = [];
  const stockEvents: (RefillEvent | SetCountEvent)[] = [];
  const takes: TakeEvent[] = [];
  for (const e of active) {
    if (e.kind === 'dayChoice') choices.set(`${e.date}|${e.slot}`, e);
    else if (e.kind === 'schedule') schedules.push(e);
    else if (e.kind === 'refill' || e.kind === 'setCount') stockEvents.push(e);
    else if (e.kind === 'take') takes.push(e);
  }
  schedules.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)); // stable: diary order on ties
  const starts = stockEvents.map((e) => Date.parse(e.at));
  return { med, choices, schedules, stockEvents, takes, start: starts.length ? Math.min(...starts) : null };
}

export function scheduleOn(med: Med, events: MedEvent[], date: string): Schedule {
  return scheduleAt(buildCtx(med, events), date);
}

function scheduleAt(c: Ctx, date: string): Schedule {
  for (let i = c.schedules.length - 1; i >= 0; i--) {
    if (c.schedules[i].from <= date) return { days: c.schedules[i].days, doses: c.schedules[i].doses };
  }
  return { days: c.med.days, doses: c.med.doses };
}

export const cadenceDayHalves = (s: Schedule) => s.doses.reduce((sum, d) => sum + d.halves, 0);

export type SlotView = {
  time: string;
  usualHalves: number; // her set amount
  halves: number; // that day's amount (0 = none)
  changed: boolean; // she changed this day
  passed: boolean; // its time has come (counts as taken)
};

function slotsOn(c: Ctx, date: string, now: Date): SlotView[] {
  const sched = scheduleAt(c, date);
  if (!sched.days.includes(weekdayOf(date))) return [];
  return sched.doses.map((d, slot) => {
    const choice = c.choices.get(`${date}|${slot}`);
    return {
      time: d.time,
      usualHalves: d.halves,
      halves: choice ? choice.halves : d.halves,
      changed: !!choice,
      passed: instantOf(date, d.time).getTime() <= now.getTime(),
    };
  });
}

// ---------- the count, day by day ----------

type Item = { t: number; order: number; apply: (s: Stock) => { stock: Stock; short: boolean } };

type DayAgg = { leftAfter: number; short: boolean; refill: boolean };

type Sim = { days: Map<string, DayAgg>; stockNow: Stock; shortBeforeNow: boolean };

// Walks from the day counting started to `toDate`, applying refills, counts, extra
// doses and every scheduled dose in time order. Past and future use the same rules.
function simulate(c: Ctx, now: Date, toDate: string): Sim {
  const days = new Map<string, DayAgg>();
  if (c.start === null) return { days, stockNow: { wholes: 0, savedHalves: 0 }, shortBeforeNow: false };
  const nowMs = now.getTime();
  const startDate = localDateOf(new Date(c.start));
  const byDate = new Map<string, Item[]>();
  const add = (date: string, item: Item) => {
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date)!.push(item);
  };
  for (const e of c.stockEvents) {
    const t = Date.parse(e.at);
    add(localDateOf(new Date(t)), {
      t, order: 0,
      apply: (s) => ({ stock: e.kind === 'refill' ? { ...s, wholes: s.wholes + e.wholes } : { wholes: e.wholes, savedHalves: e.savedHalves }, short: false }),
    });
  }
  const take = (halves: number) => (s: Stock) => ({ stock: consume(s, halves), short: !canCover(s, halves) });
  for (const e of c.takes) {
    const t = Date.parse(e.takenAt);
    if (t >= c.start) add(e.localDate, { t, order: 1, apply: take(e.halves) });
  }

  let stock: Stock = { wholes: 0, savedHalves: 0 };
  let stockNow: Stock | null = null;
  let shortBeforeNow = false;
  const last = toDate < localDateOf(now) ? localDateOf(now) : toDate;
  for (let date = startDate, i = 0; date <= last && i <= 3000; date = addDays(date, 1), i++) {
    const items = [...(byDate.get(date) ?? [])];
    for (const slot of slotsOn(c, date, now)) {
      const t = instantOf(date, slot.time).getTime();
      if (slot.halves > 0 && t >= c.start) items.push({ t, order: 2, apply: take(slot.halves) });
    }
    items.sort((a, b) => a.t - b.t || a.order - b.order);
    let short = false;
    let refill = false;
    for (const item of items) {
      if (stockNow === null && item.order === 2 && item.t > nowMs) stockNow = stock; // entries she made are never "later"
      const r = item.apply(stock);
      stock = r.stock;
      if (r.short) {
        short = true;
        if (item.t <= nowMs) shortBeforeNow = true;
      }
      if (item.order === 0) refill = true;
    }
    days.set(date, { leftAfter: halvesOf(stock), short, refill });
  }
  return { days, stockNow: stockNow ?? stock, shortBeforeNow };
}

export function stockNow(med: Med, events: MedEvent[], now: Date): Stock {
  return simulate(buildCtx(med, events), now, localDateOf(now)).stockNow;
}

// ---------- one day (for the calendar and "today") ----------

export type DayView = {
  date: string;
  weekday: Weekday;
  isToday: boolean;
  isPast: boolean;
  tracked: boolean; // counting had started by this day
  scheduled: boolean;
  slots: SlotView[];
  extras: TakeEvent[];
  totalHalves: number; // everything that counts for the day (passed or not)
  leftAfter: number | null; // halves left at the end of the day; null before counting started
  short: boolean; // not enough for that day's doses (past: count is off; future: runs out)
  refill: boolean; // a refill or a count fix that day
};

function dayFrom(c: Ctx, sim: Sim, date: string, now: Date): DayView {
  const today = localDateOf(now);
  const slots = slotsOn(c, date, now);
  const extras = c.takes.filter((e) => e.localDate === date).sort((a, b) => (a.takenAt < b.takenAt ? -1 : 1));
  const agg = sim.days.get(date);
  return {
    date,
    weekday: weekdayOf(date),
    isToday: date === today,
    isPast: date < today,
    tracked: !!agg,
    scheduled: slots.length > 0,
    slots,
    extras,
    totalHalves: slots.reduce((s, x) => s + x.halves, 0) + extras.reduce((s, x) => s + x.halves, 0),
    leftAfter: agg ? Math.max(0, agg.leftAfter) : null,
    short: agg?.short ?? false,
    refill: agg?.refill ?? false,
  };
}

export function dayView(med: Med, events: MedEvent[], now: Date, date: string): DayView {
  const c = buildCtx(med, events);
  return dayFrom(c, simulate(c, now, date), date, now);
}

// All days of a month (month 1–12), for the calendar.
export function monthView(med: Med, events: MedEvent[], now: Date, year: number, month: number): DayView[] {
  const c = buildCtx(med, events);
  const first = `${year}-${pad(month)}-01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  const lastDay = addDays(next, -1);
  const sim = simulate(c, now, lastDay);
  const out: DayView[] = [];
  for (let d = first; d <= lastDay; d = addDays(d, 1)) out.push(dayFrom(c, sim, d, now));
  return out;
}

// ---------- supply lasts until ----------

export type Supply = {
  lastDay: string | null; // last scheduled day with every dose covered
  daysLeft: number; // calendar days from today to lastDay (0 if empty)
  empty: boolean; // not enough for the next scheduled dose
  beyondHorizon: boolean; // lasts longer than we look ahead (2 years)
  noSchedule: boolean;
  noCount: boolean; // no starting count entered yet, so nothing to count from
  low: boolean;
};

const HORIZON_DAYS = 730;

export function supplyLastsUntil(med: Med, events: MedEvent[], now: Date): Supply {
  const c = buildCtx(med, events);
  const today = localDateOf(now);
  const none = { lastDay: null, daysLeft: 0, empty: false, beyondHorizon: false, noSchedule: false, noCount: false, low: false };
  if (c.start === null) return { ...none, noCount: true };
  const sched = scheduleAt(c, today);
  if (sched.days.length === 0 || cadenceDayHalves(sched) === 0) return { ...none, noSchedule: true };

  let stock = simulate(c, now, today).stockNow;
  let lastDay: string | null = null;
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const date = addDays(today, i);
    const slots = slotsOn(c, date, now);
    if (slots.length === 0) continue;
    let covered = true;
    for (const slot of slots) {
      if (slot.passed || slot.halves === 0) continue; // already counted / none that day
      if (!canCover(stock, slot.halves)) {
        covered = false;
        break;
      }
      stock = consume(stock, slot.halves);
    }
    if (!covered) break;
    lastDay = date;
  }
  if (lastDay !== null && daysBetween(today, lastDay) >= HORIZON_DAYS - 7) {
    return { ...none, lastDay, daysLeft: daysBetween(today, lastDay), beyondHorizon: true };
  }
  if (lastDay === null) return { ...none, empty: true, low: true };
  const daysLeft = daysBetween(today, lastDay);
  return { ...none, lastDay, daysLeft, low: daysLeft < med.lowWarningDays };
}

// ---------- today, for the top of the screen ----------

export type TodayInfo = {
  day: DayView;
  stock: Stock; // now
  savedHalfWaiting: boolean;
  needsCountFix: boolean; // the count went below zero: it no longer matches her pills
  counting: boolean; // a starting count has been entered
  supply: Supply;
};

export function todayInfo(med: Med, events: MedEvent[], now: Date): TodayInfo {
  const c = buildCtx(med, events);
  const today = localDateOf(now);
  const sim = simulate(c, now, today);
  return {
    day: dayFrom(c, sim, today, now),
    stock: sim.stockNow,
    savedHalfWaiting: sim.stockNow.savedHalves > 0,
    needsCountFix: sim.stockNow.wholes < 0 || sim.stockNow.savedHalves < 0 || sim.shortBeforeNow,
    counting: c.start !== null,
    supply: supplyLastsUntil(med, events, now),
  };
}

// ---------- actions (each returns a new diary entry, or a reason) ----------

// Why an action asks her first (never a refusal).
export type Caution = 'alreadyTaken' | 'aboveUsual';

export type Result<T> =
  | { ok: true; event: T }
  | { ok: false; reason: 'needsConfirm'; caution: Caution; day: DayView }
  | { ok: false; reason: string };

function base(id: string, now: Date): Base {
  return { id, at: now.toISOString(), localDate: localDateOf(now) };
}

// Change one dose time on one day: what she actually took (past or today), or a plan
// (a future day, e.g. none during a trip). Raising the day above her usual amount
// asks first, showing what counts for that day; lowering never asks.
export function setDayAmount(
  med: Med,
  events: MedEvent[],
  now: Date,
  date: string,
  slot: number,
  halves: number,
  id: string,
  opts: { confirmed?: boolean } = {},
): Result<DayChoiceEvent> {
  if (!okDate(date)) return { ok: false, reason: 'badDate' };
  if (!Number.isInteger(halves) || halves < 0 || halves > MAX_HALVES) return { ok: false, reason: 'badNumber' };
  const c = buildCtx(med, events);
  const day = dayFrom(c, simulate(c, now, date), date, now);
  if (!Number.isInteger(slot) || slot < 0 || slot >= day.slots.length) return { ok: false, reason: 'badSlot' };
  const usual = Math.max(1, cadenceDayHalves(scheduleAt(c, date)));
  const newTotal = day.totalHalves - day.slots[slot].halves + halves;
  const aboveUsual = newTotal > usual;
  if (aboveUsual && newTotal > day.totalHalves && !opts.confirmed) return { ok: false, reason: 'needsConfirm', caution: 'aboveUsual', day };
  return { ok: true, event: { ...base(id, now), kind: 'dayChoice', date, slot, halves, aboveUsual } };
}

// Add a dose beyond her schedule on a day (today or earlier). On a day off the
// schedule, the first one is simply recorded; anything above her usual amount, or a
// second one on a day off, asks first. Marked extra when it asked.
export function addExtra(
  med: Med,
  events: MedEvent[],
  now: Date,
  date: string,
  halves: number,
  id: string,
  opts: { confirmed?: boolean } = {},
): Result<TakeEvent> {
  if (!okDate(date)) return { ok: false, reason: 'badDate' };
  if (!validHalves(halves)) return { ok: false, reason: 'badNumber' };
  const today = localDateOf(now);
  if (date > today) return { ok: false, reason: 'futureTime' };
  const c = buildCtx(med, events);
  const day = dayFrom(c, simulate(c, now, date), date, now);
  const usual = Math.max(1, cadenceDayHalves(scheduleAt(c, date)));
  let caution: Caution | null = null;
  if (!day.scheduled && day.extras.length > 0) caution = 'alreadyTaken';
  else if (day.totalHalves + halves > usual) caution = 'aboveUsual';
  if (caution && !opts.confirmed) return { ok: false, reason: 'needsConfirm', caution, day };
  const takenAt = date === today ? now : instantOf(date, '12:00');
  return {
    ok: true,
    event: { ...base(id, now), localDate: date, kind: 'take', takenAt: takenAt.toISOString(), halves, scheduled: day.scheduled, extra: caution !== null },
  };
}

// A new schedule from today on. Past days keep the schedule they had.
export function setSchedule(med: Med, now: Date, days: Weekday[], doses: Dose[], id: string): Result<ScheduleEvent> {
  const tidy = normalizeDoses(doses);
  const errors = validateMed({ ...med, days, doses: tidy });
  if (errors.length) return { ok: false, reason: errors[0] };
  return { ok: true, event: { ...base(id, now), kind: 'schedule', from: localDateOf(now), days: [...days].sort(), doses: tidy } };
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
