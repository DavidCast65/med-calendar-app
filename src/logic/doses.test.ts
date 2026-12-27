// Run with: npm test   (made-up medicines only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, WEEKDAYS, WEEKENDS,
  addDays, addExtra, consume, dayView, daysBetween, fixCount, formatHalves, monthView, normalizeDoses, refill,
  setDayAmount, setSchedule, stockNow, supplyLastsUntil, todayInfo, undo, validateMed, weekdayOf,
  type Med, type MedEvent, type Result,
} from './doses.ts';

// Made-up meds. Amounts are in halves: 2 = 1, 3 = 1½, 1 = ½.
const oneA: Med = { id: 'a', name: 'Capsule A', days: WEEKDAYS, doses: [{ time: '08:00', halves: 2 }], halfStep: true, lowWarningDays: 7 };
const onceF: Med = { id: 'f', name: 'Capsule F', days: WEEKDAYS, doses: [{ time: '08:00', halves: 3 }], halfStep: true, lowWarningDays: 7 }; // 1½ at once
const splitE: Med = {
  id: 'e', name: 'Capsule E', days: WEEKDAYS, halfStep: true, lowWarningDays: 7,
  doses: [{ time: '08:00', halves: 2 }, { time: '13:00', halves: 1 }], // 1 in the morning + ½ later
};
const nightlyB: Med = { id: 'b', name: 'Tablet B', days: EVERY_DAY, doses: [{ time: '21:00', halves: 2 }], halfStep: false, lowWarningDays: 7 };
const weekendC: Med = { id: 'c', name: 'Tablet C', days: WEEKENDS, doses: [{ time: '09:00', halves: 2 }], halfStep: false, lowWarningDays: 7 };

// Local times (tests work in any time zone). 2027-01-04 is a Monday.
const at = (day: number, h: number, m = 0) => new Date(2027, 0, day, h, m);
const MON = 4, TUE = 5, WED = 6, THU = 7, SAT = 9;
const date = (day: number) => `2027-01-${String(day).padStart(2, '0')}`;

function diary() {
  const events: MedEvent[] = [];
  let n = 0;
  const nextId = () => `e${++n}`;
  const add = <T extends MedEvent>(r: Result<T>): T => {
    assert.ok(r.ok, `expected ok, got ${!r.ok && r.reason}`);
    events.push(r.event);
    return r.event;
  };
  return { events, nextId, add };
}

// She enters her count on Monday at 7:00, before the first dose.
function withStock(wholes: number, savedHalves = 0, when = at(MON, 7)) {
  const d = diary();
  d.add(fixCount(when, wholes, savedHalves, d.nextId()));
  return d;
}

const reason = (r: Result<unknown>) => (r.ok ? 'ok' : r.reason);

// ---------- basics ----------

test('dates: weekdays, adding days across month and year, distances', () => {
  assert.equal(weekdayOf('2027-01-04'), 1);
  assert.equal(weekdayOf('2027-01-10'), 0);
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysBetween('2027-01-04', '2027-01-15'), 11);
});

test('amounts are shown as 1, 1½, ½', () => {
  assert.equal(formatHalves(2), '1');
  assert.equal(formatHalves(3), '1½');
  assert.equal(formatHalves(1), '½');
  assert.equal(formatHalves(17), '8½');
});

test('half capsules: 1½ opens one and saves the other half; the next ½ uses it', () => {
  assert.deepEqual(consume({ wholes: 10, savedHalves: 0 }, 3), { wholes: 8, savedHalves: 1 });
  assert.deepEqual(consume({ wholes: 8, savedHalves: 1 }, 3), { wholes: 7, savedHalves: 0 });
  assert.deepEqual(consume({ wholes: 8, savedHalves: 1 }, 2), { wholes: 7, savedHalves: 1 });
});

test('her settings are checked only for data mistakes', () => {
  assert.deepEqual(validateMed(oneA), []);
  assert.deepEqual(validateMed(splitE), []);
  assert.deepEqual(validateMed({ ...oneA, doses: [{ time: '08:00', halves: 6 }] }), []); // 3 capsules: her choice
  assert.deepEqual(validateMed({ ...oneA, name: ' ' }), ['name']);
  assert.deepEqual(validateMed({ ...oneA, doses: [{ time: '25:00', halves: 2 }] }), ['times']);
  assert.deepEqual(validateMed({ ...oneA, doses: [{ time: '08:00', halves: 2 }, { time: '08:00', halves: 1 }] }), ['times']);
  assert.deepEqual(validateMed({ ...oneA, doses: [{ time: '08:00', halves: 0 }] }), ['amounts']);
  assert.deepEqual(normalizeDoses([{ time: '21:00', halves: 2 }, { time: '8:5', halves: 1 }]), [
    { time: '08:05', halves: 1 },
    { time: '21:00', halves: 2 },
  ]);
});

// ---------- assumed: doses count by themselves ----------

test('before the dose time nothing is counted', () => {
  const d = withStock(10);
  assert.deepEqual(stockNow(onceF, d.events, at(MON, 7, 30)), { wholes: 10, savedHalves: 0 });
});

test('at the dose time it counts by itself, with no tap', () => {
  const d = withStock(10);
  assert.deepEqual(stockNow(onceF, d.events, at(MON, 8)), { wholes: 8, savedHalves: 1 });
  assert.deepEqual(stockNow(onceF, d.events, at(MON, 9)), { wholes: 8, savedHalves: 1 });
});

test('days later: every scheduled dose has counted, weekends skipped', () => {
  const d = withStock(10);
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9)), { wholes: 4, savedHalves: 0 }); // Mon–Thu
  assert.deepEqual(stockNow(onceF, d.events, at(11, 7)), { wholes: 2, savedHalves: 1 }); // + Fri, not Sat/Sun
});

test('split: the morning 1 counts at 8:00, the ½ at 13:00', () => {
  const d = withStock(10);
  assert.deepEqual(stockNow(splitE, d.events, at(MON, 10)), { wholes: 9, savedHalves: 0 });
  assert.deepEqual(stockNow(splitE, d.events, at(MON, 13)), { wholes: 8, savedHalves: 1 });
});

test('today shows each dose as scheduled: passed or still to come, never "confirmed"', () => {
  const d = withStock(10);
  const before = todayInfo(splitE, d.events, at(MON, 10)).day;
  assert.equal(before.slots[0].passed, true);
  assert.equal(before.slots[1].passed, false);
  assert.equal(before.slots[0].changed, false);
  assert.equal(before.totalHalves, 3);
});

test('a night dose at 21:00 counts that day; after midnight it is the next day', () => {
  const d = withStock(10);
  assert.deepEqual(stockNow(nightlyB, d.events, at(MON, 23, 30)), { wholes: 9, savedHalves: 0 });
  assert.equal(todayInfo(nightlyB, d.events, at(TUE, 0, 30)).day.slots[0].passed, false);
});

// ---------- correcting a day ----------

test('she changes a past day to none: the capsule comes back', () => {
  const d = withStock(10);
  const c = d.add(setDayAmount(onceF, d.events, at(THU, 9), date(TUE), 0, 0, d.nextId()));
  assert.equal(c.aboveUsual, false);
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9)), { wholes: 5, savedHalves: 1 });
  assert.equal(dayView(onceF, d.events, at(THU, 9), date(TUE)).slots[0].changed, true);
});

test('one tap down to 1 today changes only today', () => {
  const d = withStock(10);
  d.add(setDayAmount(onceF, d.events, at(MON, 7), date(MON), 0, 2, d.nextId()));
  assert.deepEqual(stockNow(onceF, d.events, at(MON, 9)), { wholes: 9, savedHalves: 0 });
  assert.equal(dayView(onceF, d.events, at(MON, 9), date(TUE)).slots[0].halves, 3);
});

test('raising a day above her usual asks first, showing that day; after yes it is marked', () => {
  const d = withStock(10);
  const ask = setDayAmount(oneA, d.events, at(MON, 9), date(MON), 0, 3, d.nextId());
  assert.equal(reason(ask), 'needsConfirm');
  assert.ok(!ask.ok && 'day' in ask && ask.caution === 'aboveUsual' && ask.day.slots[0].halves === 2);
  const c = d.add(setDayAmount(oneA, d.events, at(MON, 9), date(MON), 0, 3, d.nextId(), { confirmed: true }));
  assert.equal(c.aboveUsual, true);
  assert.deepEqual(stockNow(oneA, d.events, at(MON, 9)), { wholes: 8, savedHalves: 1 });
});

test('lowering a raised day never asks', () => {
  const d = withStock(10);
  d.add(setDayAmount(oneA, d.events, at(MON, 7), date(MON), 0, 4, d.nextId(), { confirmed: true }));
  assert.equal(setDayAmount(oneA, d.events, at(MON, 7), date(MON), 0, 3, d.nextId()).ok, true);
});

test('undo a change: back to her schedule', () => {
  const d = withStock(10);
  const c = d.add(setDayAmount(onceF, d.events, at(THU, 9), date(TUE), 0, 0, d.nextId()));
  d.add(undo(d.events, c.id, at(THU, 9, 1), d.nextId()));
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9, 2)), { wholes: 4, savedHalves: 0 });
  assert.equal(undo(d.events, c.id, at(THU, 9, 3), d.nextId()).ok, false); // already undone
});

test('a future day can be planned, e.g. none during a trip; "lasts until" moves later', () => {
  const d = withStock(10);
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-11');
  d.add(setDayAmount(onceF, d.events, at(MON, 7), date(WED), 0, 0, d.nextId()));
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-12');
});

// ---------- extra doses ----------

test('an extra dose on a scheduled day asks first and is marked extra', () => {
  const d = withStock(10);
  const ask = addExtra(onceF, d.events, at(MON, 13), date(MON), 1, d.nextId());
  assert.ok(!ask.ok && 'day' in ask && ask.caution === 'aboveUsual' && ask.day.totalHalves === 3);
  const e = d.add(addExtra(onceF, d.events, at(MON, 13), date(MON), 1, d.nextId(), { confirmed: true }));
  assert.equal(e.extra, true);
  assert.deepEqual(stockNow(onceF, d.events, at(MON, 14)), { wholes: 8, savedHalves: 0 }); // used the saved half
});

test('a dose on a day off: the first is recorded without asking; a second asks', () => {
  const d = withStock(10);
  const e = d.add(addExtra(oneA, d.events, at(SAT, 10), date(SAT), 2, d.nextId()));
  assert.equal(e.extra, false);
  assert.equal(e.scheduled, false);
  const again = addExtra(oneA, d.events, at(SAT, 18), date(SAT), 2, d.nextId());
  assert.ok(!again.ok && 'caution' in again && again.caution === 'alreadyTaken');
});

test('an extra dose can be added to an earlier day, not a future one', () => {
  const d = withStock(10);
  const e = d.add(addExtra(oneA, d.events, at(WED, 9), date(MON), 1, d.nextId(), { confirmed: true }));
  assert.equal(e.localDate, date(MON));
  assert.equal(new Date(e.takenAt).getDate(), MON);
  assert.equal(reason(addExtra(oneA, d.events, at(WED, 9), date(THU), 1, d.nextId())), 'futureTime');
});

// ---------- count, refills, schedule changes ----------

test('a refill adds; a count fix resets and earlier doses are not counted again', () => {
  const d = withStock(10);
  d.add(fixCount(at(WED, 12), 20, 0, d.nextId()));
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9)), { wholes: 18, savedHalves: 1 });
  d.add(refill(at(THU, 10), 30, d.nextId()));
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 10)), { wholes: 48, savedHalves: 1 });
  assert.equal(refill(at(THU, 10), 0, 'x').ok, false);
  assert.equal(fixCount(at(THU, 10), -1, 0, 'x').ok, false);
});

test('counting starts with her first count: nothing before it is counted', () => {
  const none = diary();
  const info = todayInfo(onceF, none.events, at(MON, 9));
  assert.equal(info.counting, false);
  assert.equal(info.day.leftAfter, null);
  assert.equal(info.supply.noCount, true);
  const d = withStock(10, 0, at(WED, 12));
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9)), { wholes: 8, savedHalves: 1 }); // Mon–Wed ignored
});

test('a schedule change applies from its day; past days keep the old schedule', () => {
  const d = withStock(10);
  d.add(setSchedule(onceF, at(WED, 6), WEEKDAYS, [{ time: '08:00', halves: 2 }], d.nextId()));
  assert.deepEqual(stockNow(onceF, d.events, at(THU, 9)), { wholes: 5, savedHalves: 0 }); // 1½, 1½, 1, 1
  assert.equal(dayView(onceF, d.events, at(THU, 9), date(MON)).slots[0].usualHalves, 3);
  assert.equal(dayView(onceF, d.events, at(THU, 9), date(THU)).slots[0].usualHalves, 2);
  assert.equal(reason(setSchedule(onceF, at(WED, 6), WEEKDAYS, [{ time: '25:00', halves: 2 }], 'x')), 'times');
});

test('when the count goes below zero, it is flagged for fixing, not hidden', () => {
  const d = withStock(1);
  assert.equal(todayInfo(nightlyB, d.events, at(MON, 22)).needsCountFix, false);
  assert.equal(todayInfo(nightlyB, d.events, at(TUE, 22)).needsCountFix, true);
});

test('typing slips are caught as data errors, not medical limits', () => {
  const d = withStock(10);
  assert.equal(reason(setDayAmount(oneA, d.events, at(MON, 7), date(MON), 0, 2.5, 'x')), 'badNumber');
  assert.equal(reason(setDayAmount(oneA, d.events, at(MON, 7), date(MON), 0, 500, 'x')), 'badNumber');
  assert.equal(reason(setDayAmount(oneA, d.events, at(MON, 7), date(MON), 0, -1, 'x')), 'badNumber');
  assert.equal(reason(setDayAmount(oneA, d.events, at(MON, 7), date(SAT), 0, 2, 'x')), 'badSlot'); // no dose that day
  assert.equal(reason(setDayAmount(oneA, d.events, at(MON, 7), 'x', 0, 2, 'x')), 'badDate');
  assert.equal(reason(addExtra(oneA, d.events, at(MON, 7), date(MON), 0, 'x')), 'badNumber');
});

// ---------- the calendar ----------

test('calendar: pills left each night, counted down, and the day it runs out', () => {
  const d = withStock(10);
  const days = monthView(onceF, d.events, at(MON, 9), 2027, 1);
  const left = (day: number) => days[day - 1].leftAfter;
  assert.equal(days.length, 31);
  assert.equal(days[0].tracked, false); // before counting started
  assert.equal(left(1), null);
  assert.equal(left(MON), 17); // 8½
  assert.equal(left(TUE), 14);
  assert.equal(left(8), 5); // Friday
  assert.equal(left(SAT), 5); // weekend: nothing taken
  assert.equal(days[SAT - 1].scheduled, false);
  assert.equal(left(11), 2);
  assert.equal(days[11].short, true); // Tue 12: not enough
  assert.equal(left(12), 0);
  assert.equal(days[MON - 1].refill, true); // the day the count was entered
  assert.equal(days[MON - 1].isToday, true);
  assert.equal(days[2].isPast, true);
});

test('calendar: a corrected day and an extra dose show on that day', () => {
  const d = withStock(10);
  d.add(setDayAmount(onceF, d.events, at(THU, 9), date(TUE), 0, 2, d.nextId()));
  d.add(addExtra(onceF, d.events, at(THU, 9), date(WED), 1, d.nextId(), { confirmed: true }));
  const days = monthView(onceF, d.events, at(THU, 9), 2027, 1);
  assert.equal(days[TUE - 1].totalHalves, 2);
  assert.equal(days[TUE - 1].slots[0].changed, true);
  assert.equal(days[WED - 1].extras.length, 1);
  assert.equal(days[WED - 1].totalHalves, 4);
});

// ---------- supply lasts until ----------

test('lasts until: 1 a weekday with 10 → Friday next week', () => {
  const d = withStock(10);
  const s = supplyLastsUntil(oneA, d.events, at(MON, 7));
  assert.equal(s.lastDay, '2027-01-15');
  assert.equal(s.daysLeft, 11);
  assert.equal(s.low, false);
});

test('lasts until: 1½ at once and 1 + ½ last the same; passing a dose time changes nothing', () => {
  const d = withStock(10);
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-11');
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 9)).lastDay, '2027-01-11');
  assert.equal(supplyLastsUntil(splitE, d.events, at(MON, 7)).lastDay, '2027-01-11');
  assert.equal(supplyLastsUntil(splitE, d.events, at(MON, 14)).lastDay, '2027-01-11');
});

test('lasts until: one tap down to 1 today moves the date later', () => {
  const d = withStock(4);
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-05');
  d.add(setDayAmount(onceF, d.events, at(MON, 7), date(MON), 0, 2, d.nextId()));
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7, 1)).lastDay, '2027-01-06');
});

test('lasts until: nightly with 3 → Wednesday, low; weekend-only skips weekdays', () => {
  const d = withStock(3);
  const s = supplyLastsUntil(nightlyB, d.events, at(MON, 7));
  assert.equal(s.lastDay, '2027-01-06');
  assert.equal(s.low, true);
  const w = withStock(2);
  assert.equal(supplyLastsUntil(weekendC, w.events, at(MON, 7)).lastDay, '2027-01-10');
});

test('lasts until: empty, last one today, beyond two years, no schedule', () => {
  const e = withStock(0);
  const empty = supplyLastsUntil(oneA, e.events, at(MON, 7));
  assert.equal(empty.empty, true);
  assert.equal(empty.lastDay, null);
  const one = withStock(1);
  const lastToday = supplyLastsUntil(oneA, one.events, at(MON, 9));
  assert.equal(lastToday.lastDay, '2027-01-04');
  assert.equal(lastToday.daysLeft, 0);
  assert.equal(lastToday.low, true);
  const big = withStock(1000);
  assert.equal(supplyLastsUntil(weekendC, big.events, at(MON, 7)).beyondHorizon, true);
  assert.equal(supplyLastsUntil({ ...oneA, days: [] }, big.events, at(MON, 7)).noSchedule, true);
});

test('a count entered a moment "after" the screen\'s clock still counts (first open)', () => {
  const d = diary();
  d.add(fixCount(new Date(2027, 0, 10, 9, 0, 5), 30, 0, d.nextId())); // Sunday, 5 seconds later
  assert.deepEqual(stockNow(oneA, d.events, new Date(2027, 0, 10, 9, 0, 0)), { wholes: 30, savedHalves: 0 });
  assert.equal(todayInfo(oneA, d.events, new Date(2027, 0, 10, 9, 0, 0)).supply.empty, false);
});
