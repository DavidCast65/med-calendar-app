// Run with: npm test   (made-up medicines only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, WEEKDAYS, WEEKENDS,
  addDays, chooseDayAmount, consume, daysBetween, fixCount, formatHalves, refill,
  stockFrom, supplyLastsUntil, takeDose, todayStatus, undo, weekdayOf,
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

// ---------- never too much ----------

test('only one dose per dose time: a second press is refused', () => {
  const d = withStock(10);
  d.add(takeDose(capsuleA, d.events, at(MON, 8, 5), d.nextId()));
  const again = takeDose(capsuleA, d.events, at(MON, 9), d.nextId());
  assert.deepEqual(again, { ok: false, reason: 'alreadyTaken' });
  assert.equal(takeDose(capsuleA, d.events, at(MON, 23, 30), d.nextId()).ok, false);
});

test('never more than 1½ in a day for the half-capsule med', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  assert.equal(take.halves, 3);
  const s = todayStatus(capsuleA, d.events, at(MON, 10));
  assert.equal(s.maxHalvesToday, 3);
  assert.equal(s.halvesTakenToday, 3);
  assert.equal(s.canTake, false);
});

test('the day can only be 1 or 1½, and only before the dose is taken', () => {
  const d = withStock(10);
  assert.equal(chooseDayAmount(capsuleA, d.events, at(MON, 7), 4, d.nextId()).ok, false); // 2 capsules
  assert.equal(chooseDayAmount(capsuleA, d.events, at(MON, 7), 1, d.nextId()).ok, false); // ½ only
  assert.equal(chooseDayAmount(nightlyB, d.events, at(MON, 7), 3, d.nextId()).ok, false); // not a half-step med
  d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  const late = chooseDayAmount(capsuleA, d.events, at(MON, 9), 3, d.nextId());
  assert.deepEqual(late, { ok: false, reason: 'alreadyTaken' }); // can't top up with an extra half
});

test('switching to 1½ shows the new amount before taking', () => {
  const d = withStock(10);
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 7)).dayHalves, 2);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7), 3, d.nextId()));
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 7)).dayHalves, 3);
  d.add(chooseDayAmount(capsuleA, d.events, at(MON, 7, 1), 2, d.nextId()));
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 7, 2)).dayHalves, 2);
  // the choice is for that day only
  assert.equal(todayStatus(capsuleA, d.events, at(TUE, 7)).dayHalves, 2);
});

// ---------- no make-up doses ----------

test('a missed morning dose cannot be taken in the evening', () => {
  const d = withStock(20);
  const evening = d.add(takeDose(twiceD, d.events, at(MON, 20), d.nextId()));
  assert.equal(evening.slot, 1);
  assert.deepEqual(takeDose(twiceD, d.events, at(MON, 20, 30), d.nextId()), { ok: false, reason: 'alreadyTaken' });
});

test('a dose a little early or late counts for the nearest dose time', () => {
  const d = withStock(20);
  assert.equal(todayStatus(twiceD, d.events, at(MON, 13)).currentSlot, 0); // before 14:00 midpoint
  assert.equal(todayStatus(twiceD, d.events, at(MON, 15)).currentSlot, 1); // after it
  assert.equal(todayStatus(twiceD, d.events, at(MON, 6)).currentSlot, 0);
});

test("yesterday's missed dose is not carried over to today", () => {
  const d = withStock(10);
  // nothing taken Monday
  const s = todayStatus(capsuleA, d.events, at(TUE, 8));
  assert.equal(s.halvesTakenToday, 0);
  assert.equal(s.maxHalvesToday, 3);
  d.add(takeDose(capsuleA, d.events, at(TUE, 8), d.nextId()));
  assert.equal(takeDose(capsuleA, d.events, at(TUE, 12), d.nextId()).ok, false);
});

test('a dose on an unscheduled day can be recorded once, never twice', () => {
  const d = withStock(10);
  const s = todayStatus(capsuleA, d.events, at(SAT, 10));
  assert.equal(s.scheduled, false);
  assert.equal(s.canTake, true); // the app records what she did; it never prompts
  const take = d.add(takeDose(capsuleA, d.events, at(SAT, 10), d.nextId()));
  assert.equal(take.scheduled, false);
  assert.equal(takeDose(capsuleA, d.events, at(SAT, 18), d.nextId()).ok, false);
});

test('"today" follows the date on the phone when the dose was recorded (travel)', () => {
  const d = withStock(10);
  // recorded at 23:30 local on Monday, which may already be Tuesday in UTC
  d.add(takeDose(capsuleA, d.events, at(MON, 23, 30), d.nextId()));
  assert.equal(d.events.at(-1)!.localDate, '2027-01-04');
  assert.equal(todayStatus(capsuleA, d.events, at(TUE, 8)).halvesTakenToday, 0);
});

// ---------- undo, refill, fix my count ----------

test('undo puts the count back and allows the dose again', () => {
  const d = withStock(10);
  const take = d.add(takeDose(capsuleA, d.events, at(MON, 8), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 9);
  d.add(undo(d.events, take.id, at(MON, 8, 1), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 10);
  assert.equal(todayStatus(capsuleA, d.events, at(MON, 8, 2)).canTake, true);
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
