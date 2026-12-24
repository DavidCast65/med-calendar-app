// Run with: npm test   (made-up medicines only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, WEEKDAYS, WEEKENDS,
  addDays, chooseDayAmount, consume, daysBetween, fixCount, formatHalves, refill,
  normalizeTimes, stockFrom, supplyLastsUntil, takeDose, todayStatus, undo, validateMed, weekdayOf,
  type Med, type MedEvent, type Result,
} from './doses.ts';

// Made-up meds
const capsuleA: Med = { id: 'a', name: 'Capsule A', days: WEEKDAYS, times: ['08:00'], usualHalves: 2, halfStep: true, lowWarningDays: 7 };
const nightlyB: Med = { id: 'b', name: 'Tablet B', days: EVERY_DAY, times: ['21:00'], usualHalves: 2, halfStep: false, lowWarningDays: 7 };
const weekendC: Med = { id: 'c', name: 'Tablet C', days: WEEKENDS, times: ['09:00'], usualHalves: 2, halfStep: false, lowWarningDays: 7 };
const twiceD: Med = { id: 'd', name: 'Tablet D', days: EVERY_DAY, times: ['08:00', '20:00'], usualHalves: 2, halfStep: false, lowWarningDays: 7 };

// Local times (tests work in any time zone). 2027-01-04 is a Monday.
const at = (day: number, h: number, m = 0) => new Date(2027, 0, day, h, m);
const MON = 4, TUE = 5, SAT = 9;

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

function withStock(wholes: number, savedHalves = 0) {
  const d = diary();
  d.add(fixCount(at(1, 12), wholes, savedHalves, d.nextId()));
  return d;
}

// ---------- dates and amounts ----------

test('dates: weekdays, adding days across month and year, distances', () => {
  assert.equal(weekdayOf('2027-01-04'), 1); // Monday
  assert.equal(weekdayOf('2027-01-10'), 0); // Sunday
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); // leap year
  assert.equal(daysBetween('2027-01-04', '2027-01-15'), 11);
});

test('amounts are shown as 1, 1½, ½', () => {
  assert.equal(formatHalves(2), '1');
  assert.equal(formatHalves(3), '1½');
  assert.equal(formatHalves(1), '½');
  assert.equal(formatHalves(4), '2');
});

// ---------- half capsules ----------

test('1½ opens a capsule and saves the other half', () => {
  assert.deepEqual(consume({ wholes: 10, savedHalves: 0 }, 3), { wholes: 8, savedHalves: 1 });
});

test('the next 1½ uses the saved half instead of opening another capsule', () => {
  assert.deepEqual(consume({ wholes: 8, savedHalves: 1 }, 3), { wholes: 7, savedHalves: 0 });
});

test('a 1-capsule day leaves a saved half untouched', () => {
  assert.deepEqual(consume({ wholes: 8, savedHalves: 1 }, 2), { wholes: 7, savedHalves: 1 });
});

test('status shows when a saved half is waiting', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  const s = todayStatus(capsuleA, d.events, at(MON, 9));
  assert.equal(s.savedHalfWaiting, true);
  assert.deepEqual(s.stock, { wholes: 8, savedHalves: 1 });
});

// ---------- her choice: confirm, never refuse ----------

test('a second press for the same dose time asks to confirm, showing what was taken', () => {
  const d = withStock(10);
  const first = d.add(takeDose(capsuleA, d.events, at(MON, 8, 5), d.nextId()));
  assert.equal(first.extra, false);
  const again = takeDose(capsuleA, d.events, at(MON, 9), d.nextId());
  assert.equal(again.ok, false);
  assert.ok(!again.ok && again.reason === 'needsConfirm' && 'caution' in again);
  assert.equal(again.caution, 'alreadyTaken');
  assert.equal(again.takes.length, 1);
  assert.equal(again.takes[0].at, at(MON, 8, 5).toISOString()); // "already taken at 8:05"
});

test('after confirming, the second dose is recorded and marked extra', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  const extra = d.add(takeDose(capsuleA, d.events, at(MON, 9), d.nextId(), { confirmed: true }));
  assert.equal(extra.extra, true);
  assert.equal(stockFrom(d.events).wholes, 8);
});

test('her usual 1 or 1½ never needs confirming', () => {
  for (const halves of [2, 3]) {
    const d = withStock(10);
    d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), halves, d.nextId()));
    const s = todayStatus(capsuleA, d.events, at(MON, 8));
    assert.equal(s.caution, null);
    const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
    assert.equal(take.halves, halves);
    assert.equal(take.extra, false);
  }
});

test('a physician-directed amount (2 capsules) is allowed after confirming', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 4, d.nextId()));
  const s = todayStatus(capsuleA, d.events, at(MON, 8));
  assert.equal(s.dayHalves, 4);
  assert.equal(s.caution, 'aboveUsual');
  const ask = takeDose(capsuleA, d.events, at(MON, 8), d.nextId());
  assert.ok(!ask.ok && ask.reason === 'needsConfirm');
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId(), { confirmed: true }));
  assert.equal(take.halves, 4);
  assert.equal(take.extra, true);
  assert.equal(stockFrom(d.events).wholes, 8);
});

test('any amount can be recorded directly, e.g. an extra half later in the day', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId())); // 1
  const half = d.add(takeDose(capsuleA, d.events, at(MON, 13), d.nextId(), { halves: 1, confirmed: true }));
  assert.equal(half.halves, 1);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 }); // opened one, half saved
});

test('if she changes her usual dose, it stops asking for confirmation', () => {
  const d = withStock(10);
  const newUsual: Med = { ...capsuleA, usualHalves: 4 };
  const s = todayStatus(newUsual, d.events, at(MON, 8));
  assert.equal(s.dayHalves, 4);
  assert.equal(s.caution, null);
});

test('the day amount can be changed after a dose; earlier doses stay as recorded', () => {
  const d = withStock(10);
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 9), 3, d.nextId()));
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 9)).dayHalves, 3);
  assert.equal(take.halves, 2);
  assert.equal(stockFrom(d.events).wholes, 9);
});

test('switching to 1½ shows the new amount before taking, for that day only', () => {
  const d = withStock(10);
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 7)).dayHalves, 2);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 7)).dayHalves, 3);
  assert.equal(todayStatus(capsuleA, d.events, at(TUE, 7)).dayHalves, 2);
});

test('typing slips are caught as data errors, not medical limits', () => {
  const d = withStock(10);
  assert.equal(chooseDayAmount(capsuleA, d.events, at(MON, 7), 0, 'x').ok, false);
  assert.equal(chooseDayAmount(capsuleA, d.events, at(MON, 7), 2.5, 'x').ok, false);
  assert.equal(chooseDayAmount(capsuleA, d.events, at(MON, 7), 500, 'x').ok, false);
  assert.equal(takeDose(capsuleA, d.events, at(MON, 8), 'x', { halves: -1, confirmed: true }).ok, false);
});

// ---------- no make-up doses suggested ----------

test('a missed morning dose is not offered in the evening; recording one asks first', () => {
  const d = withStock(20);
  const evening = d.add(takeDose(twiceD, d.events, at(MON, 20), d.nextId()));
  assert.equal(evening.slot, 1);
  assert.equal(evening.extra, false);
  const more = takeDose(twiceD, d.events, at(MON, 20, 30), d.nextId());
  assert.ok(!more.ok && more.reason === 'needsConfirm');
});

test('a dose a little early or late counts for the nearest dose time', () => {
  const d = withStock(20);
  assert.equal(todayStatus(twiceD, d.events, at(MON, 13)).currentSlot, 0); // before 14:00 midpoint
  assert.equal(todayStatus(twiceD, d.events, at(MON, 15)).currentSlot, 1); // after it
  assert.equal(todayStatus(twiceD, d.events, at(MON, 6)).currentSlot, 0);
});

test("yesterday's missed dose is not carried over to today", () => {
  const d = withStock(10);
  const s = todayStatus(capsuleA, d.events, at(TUE, 8));
  assert.equal(s.halvesTakenToday, 0);
  assert.equal(s.dayHalves, 2); // the normal amount, not a doubled one
  d.add(takeDose(capsuleA, d.events, at(TUE, 8), d.nextId()));
  const again = takeDose(capsuleA, d.events, at(TUE, 12), d.nextId());
  assert.ok(!again.ok && again.reason === 'needsConfirm');
});

test('a dose on an unscheduled day is recorded without prompting; a second asks first', () => {
  const d = withStock(10);
  const s = todayStatus(capsuleA, d.events, at(SAT, 10));
  assert.equal(s.scheduled, false);
  assert.equal(s.caution, null);
  const take = d.add(takeDose(capsuleA, d.events, at(SAT, 10), d.nextId()));
  assert.equal(take.scheduled, false);
  const again = takeDose(capsuleA, d.events, at(SAT, 18), d.nextId());
  assert.ok(!again.ok && again.reason === 'needsConfirm');
});

test('"today" follows the date on the phone when the dose was recorded (travel)', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 23, 30), d.nextId()));
  assert.equal(d.events.at(-1)!.localDate, '2027-01-04');
  assert.equal(todayStatus(capsuleA, d.events, at(TUE, 8)).halvesTakenToday, 0);
});

// ---------- her settings ----------

test('her settings are checked only for data mistakes', () => {
  assert.deepEqual(validateMed(capsuleA), []);
  assert.deepEqual(validateMed({ ...capsuleA, usualHalves: 6 }), []); // 3 capsules: her choice
  assert.deepEqual(validateMed({ ...capsuleA, name: ' ' }), ['name']);
  assert.deepEqual(validateMed({ ...capsuleA, times: ['25:00'] }), ['times']);
  assert.deepEqual(validateMed({ ...capsuleA, times: ['08:00', '08:00'] }), ['times']);
  assert.deepEqual(validateMed({ ...capsuleA, usualHalves: 0 }), ['usualHalves']);
  assert.deepEqual(normalizeTimes(['21:00', '8:5']), ['08:05', '21:00']);
});

// ---------- undo, refill, fix my count ----------

test('undo puts the count back and allows the dose again', () => {
  const d = withStock(10);
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 9);
  d.add(undo(d.events, take.id, at(MON, 8, 1), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 10);
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 8, 2)).caution, null);
  assert.equal(undo(d.events, take.id, at(MON, 8, 3), d.nextId()).ok, false); // already undone
  assert.equal(undo(d.events, 'nope', at(MON, 8, 3), d.nextId()).ok, false);
});

test('undo a 1½ day, choose 1, take again', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  d.add(undo(d.events, take.id, at(MON, 8, 1), d.nextId()));
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 8, 2), 2, d.nextId()));
  d.add(takeDose(capsuleA, d.events, at(MON, 8, 3), d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 9, savedHalves: 0 });
});

test('refill adds capsules; silly numbers are refused', () => {
  const d = withStock(3, 1);
  d.add(refill(at(MON, 12), 30, d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 33, savedHalves: 1 });
  assert.equal(refill(at(MON, 12), 0, 'x').ok, false);
  assert.equal(refill(at(MON, 12), -5, 'x').ok, false);
  assert.equal(refill(at(MON, 12), 2.5, 'x').ok, false);
});

test('fix my count sets the exact count, and can be undone', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  const fix = d.add(fixCount(at(MON, 12), 12, 1, d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 12, savedHalves: 1 });
  d.add(undo(d.events, fix.id, at(MON, 12, 1), d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 9, savedHalves: 0 });
  assert.equal(fixCount(at(MON, 12), -1, 0, 'x').ok, false);
});

test('a count that goes below zero is flagged for fixing, not hidden', () => {
  const d = withStock(0);
  d.add(takeDose(nightlyB, d.events, at(MON, 21), d.nextId())); // she took one the app did not know about
  const s = todayStatus(nightlyB, d.events, at(MON, 22));
  assert.equal(s.needsCountFix, true);
});

// ---------- supply lasts until ----------

test('weekday capsule, 10 left on Monday morning: lasts until Friday next week', () => {
  const d = withStock(10);
  const sup = supplyLastsUntil(capsuleA, d.events, at(MON, 7));
  assert.equal(sup.lastDay, '2027-01-15');
  assert.equal(sup.daysLeft, 11);
  assert.equal(sup.low, false);
});

test('taking today does not change the date (it was already counted)', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  assert.equal(supplyLastsUntil(capsuleA, d.events, at(MON, 9)).lastDay, '2027-01-15');
});

test('if every day were 1½, the date comes sooner (saved halves counted)', () => {
  const d = withStock(10);
  // today 1, then 1½ every weekday: Tue..Fri, Mon, Tue
  assert.equal(supplyLastsUntil(capsuleA, d.events, at(MON, 7), 3).lastDay, '2027-01-12');
});

test('choosing 1½ today updates the date straight away', () => {
  const d = withStock(3);
  assert.equal(supplyLastsUntil(capsuleA, d.events, at(MON, 7)).lastDay, '2027-01-06'); // Mon, Tue, Wed
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  assert.equal(supplyLastsUntil(capsuleA, d.events, at(MON, 7, 1)).lastDay, '2027-01-05'); // 1½ + Tue, Wed impossible
});

test('nightly tablet, 3 left: lasts until Wednesday and warns it is low', () => {
  const d = withStock(3);
  const sup = supplyLastsUntil(nightlyB, d.events, at(MON, 7));
  assert.equal(sup.lastDay, '2027-01-06');
  assert.equal(sup.low, true);
});

test('weekend-only tablet: weekdays are skipped', () => {
  const d = withStock(2);
  assert.equal(supplyLastsUntil(weekendC, d.events, at(MON, 7)).lastDay, '2027-01-10');
});

test('missed earlier dose today is not counted as still to come', () => {
  const d = withStock(1);
  const sup = supplyLastsUntil(twiceD, d.events, at(MON, 20));
  assert.equal(sup.lastDay, '2027-01-04'); // only the evening dose is left today
});

test('nothing left: says empty and low', () => {
  const d = withStock(0);
  const sup = supplyLastsUntil(capsuleA, d.events, at(MON, 7));
  assert.equal(sup.empty, true);
  assert.equal(sup.low, true);
  assert.equal(sup.lastDay, null);
});

test('last one taken today: lasts until today, low', () => {
  const d = withStock(1);
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  const sup = supplyLastsUntil(capsuleA, d.events, at(MON, 9));
  assert.equal(sup.lastDay, '2027-01-04');
  assert.equal(sup.daysLeft, 0);
  assert.equal(sup.low, true);
});

test('a very large supply is reported as lasting beyond two years', () => {
  const d = withStock(1000);
  assert.equal(supplyLastsUntil(weekendC, d.events, at(MON, 7)).beyondHorizon, true);
});

// ---------- "I took it earlier" (David's decision, 2026-12-24) ----------

test('a normal tap is taken "now"', () => {
  const d = withStock(10);
  const e = d.add(takeDose(nightlyB, d.events, at(MON, 21, 5), d.nextId()));
  assert.equal(e.takenAt, e.at);
});

test('took it earlier: counts for the dose time she took it, not when she tapped', () => {
  const d = withStock(10);
  // Took the morning dose at 8:05 but only remembered to tap at 15:00
  const e = d.add(takeDose(twiceD, d.events, at(MON, 15), d.nextId(), { takenAt: at(MON, 8, 5) }));
  assert.equal(e.slot, 0);
  assert.equal(e.extra, false);
  assert.equal(new Date(e.takenAt).getHours(), 8);
  // The evening dose then goes through without a question
  const ev = d.add(takeDose(twiceD, d.events, at(MON, 20), d.nextId()));
  assert.equal(ev.slot, 1);
  assert.equal(ev.extra, false);
});

test('took it earlier, for a dose time already recorded: asks first, showing it', () => {
  const d = withStock(10);
  d.add(takeDose(twiceD, d.events, at(MON, 8), d.nextId()));
  const r = takeDose(twiceD, d.events, at(MON, 15), d.nextId(), { takenAt: at(MON, 9) });
  assert.equal(!r.ok && r.reason, 'needsConfirm');
  assert.equal(!r.ok && 'takes' in r && r.takes.length, 1);
});

test('took it earlier, last night: goes to yesterday, so tonight is not blocked', () => {
  const d = withStock(10);
  // Took the nightly tablet at 23:30 Monday, tapped at 00:20 Tuesday
  const e = d.add(takeDose(nightlyB, d.events, at(TUE, 0, 20), d.nextId(), { takenAt: at(MON, 23, 30) }));
  assert.equal(e.localDate, '2027-01-04');
  assert.equal(todayStatus(nightlyB, d.events, at(TUE, 21)).takes.length, 0);
  assert.equal(takeDose(nightlyB, d.events, at(TUE, 21), d.nextId()).ok, true);
});

test('took it earlier uses that day\'s amount, and the pills come off the count', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  const e = d.add(takeDose(capsuleA, d.events, at(MON, 13), d.nextId(), { takenAt: at(MON, 8) }));
  assert.equal(e.halves, 3);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 });
});

test('a time in the future is a typing slip, not recorded', () => {
  const d = withStock(10);
  const r = takeDose(twiceD, d.events, at(MON, 8), d.nextId(), { takenAt: at(MON, 20) });
  assert.equal(!r.ok && r.reason, 'futureTime');
});

test('"lasts until" assumes her set cadence; changing one day changes only that day', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId())); // 1½ on Monday only
  const s = supplyLastsUntil(capsuleA, d.events, at(MON, 7));
  // Monday 1½ (8 + saved half), then 1 a weekday: Tue..Fri = 4, Mon..Thu next week = 4 → Thu 14
  assert.equal(s.lastDay, '2027-01-14');
  assert.equal(todayStatus(capsuleA, d.events, at(TUE, 7)).dayHalves, 2);
});
