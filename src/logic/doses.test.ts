// Run with: npm test   (made-up medicines only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, WEEKDAYS, WEEKENDS,
  addDays, cadenceDayHalves, chooseDayAmount, consume, daysBetween, fixCount, formatHalves, refill,
  normalizeDoses, stockFrom, supplyLastsUntil, takeDose, todayStatus, undo, validateMed, weekdayOf,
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
const twiceD: Med = {
  id: 'd', name: 'Tablet D', days: EVERY_DAY, halfStep: false, lowWarningDays: 7,
  doses: [{ time: '08:00', halves: 2 }, { time: '20:00', halves: 2 }],
};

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

const reason = (r: Result<unknown>) => (r.ok ? 'ok' : r.reason);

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

test('her daily amount adds up every dose time', () => {
  assert.equal(cadenceDayHalves(onceF), 3);
  assert.equal(cadenceDayHalves(splitE), 3);
  assert.equal(cadenceDayHalves(twiceD), 4);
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
  d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId()));
  const s = todayStatus(onceF, d.events, at(MON, 9));
  assert.equal(s.savedHalfWaiting, true);
  assert.deepEqual(s.stock, { wholes: 8, savedHalves: 1 });
});

// ---------- her set amount: a tap means it ----------

test('1½ at once: a tap records 1½, no question', () => {
  const d = withStock(10);
  const s = todayStatus(onceF, d.events, at(MON, 8));
  assert.equal(s.nextHalves, 3);
  assert.equal(s.caution, null);
  const take = d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId()));
  assert.equal(take.halves, 3);
  assert.equal(take.extra, false);
});

test('1 + ½ split: the morning tap records 1, the afternoon tap records ½, no questions', () => {
  const d = withStock(10);
  assert.equal(todayStatus(splitE, d.events, at(MON, 8)).nextHalves, 2);
  const m = d.add(takeDose(splitE, d.events, at(MON, 8), d.nextId()));
  assert.equal(m.halves, 2);
  assert.equal(m.slot, 0);
  const s = todayStatus(splitE, d.events, at(MON, 13));
  assert.equal(s.currentSlot, 1);
  assert.equal(s.nextHalves, 1);
  assert.equal(s.caution, null);
  const a = d.add(takeDose(splitE, d.events, at(MON, 13), d.nextId()));
  assert.equal(a.halves, 1);
  assert.equal(a.extra, false);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 });
  // each dose time shows what was taken
  const after = todayStatus(splitE, d.events, at(MON, 14));
  assert.equal(after.slots[0].takes.length, 1);
  assert.equal(after.slots[1].takes.length, 1);
  assert.equal(after.halvesTakenToday, 3);
});

test('split: a second afternoon ½ asks first, showing both earlier doses', () => {
  const d = withStock(10);
  d.add(takeDose(splitE, d.events, at(MON, 8), d.nextId()));
  d.add(takeDose(splitE, d.events, at(MON, 13), d.nextId()));
  const r = takeDose(splitE, d.events, at(MON, 15), d.nextId());
  assert.equal(reason(r), 'needsConfirm');
  assert.ok(!r.ok && 'caution' in r && r.caution === 'alreadyTaken' && r.takes.length === 2);
});

// ---------- − / + : changing today only ----------

test('1½ at once: one tap down to 1 for today; tomorrow is 1½ again', () => {
  const d = withStock(10);
  const c = d.add(chooseDayAmount(onceF, d.events, at(MON, 7), 0, 2, d.nextId()));
  assert.equal(c.aboveUsual, false);
  assert.equal(todayStatus(onceF, d.events, at(MON, 7)).nextHalves, 2);
  assert.equal(todayStatus(onceF, d.events, at(TUE, 7)).nextHalves, 3);
  const take = d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId()));
  assert.equal(take.halves, 2);
});

test('split: one tap takes the afternoon ½ off today ("none today")', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(splitE, d.events, at(MON, 7), 1, 0, d.nextId()));
  const s = todayStatus(splitE, d.events, at(MON, 13));
  assert.equal(s.nextHalves, 0);
  assert.equal(s.caution, null);
  assert.equal(s.planDayHalves, 2);
  assert.equal(reason(takeDose(splitE, d.events, at(MON, 13), d.nextId())), 'chooseAmount'); // nothing planned now
  assert.equal(todayStatus(splitE, d.events, at(TUE, 13)).nextHalves, 1); // back tomorrow
});

test('raising today above her set amount asks first; after yes, that amount is her day', () => {
  const d = withStock(10);
  const ask = chooseDayAmount(oneA, d.events, at(MON, 7), 0, 3, d.nextId());
  assert.equal(reason(ask), 'needsConfirm');
  assert.ok(!ask.ok && 'caution' in ask && ask.caution === 'aboveUsual');
  const c = d.add(chooseDayAmount(oneA, d.events, at(MON, 7), 0, 3, d.nextId(), { confirmed: true }));
  assert.equal(c.aboveUsual, true); // marked in the diary
  const take = d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  assert.equal(take.halves, 3);
  assert.equal(take.extra, false); // she already confirmed the day
});

test('lowering a raised day never asks', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(oneA, d.events, at(MON, 7), 0, 4, d.nextId(), { confirmed: true }));
  assert.equal(chooseDayAmount(oneA, d.events, at(MON, 7, 1), 0, 3, d.nextId()).ok, true);
});

test('undo a day change: back to her set amount', () => {
  const d = withStock(10);
  const c = d.add(chooseDayAmount(onceF, d.events, at(MON, 7), 0, 2, d.nextId()));
  d.add(undo(d.events, c.id, at(MON, 7, 1), d.nextId()));
  assert.equal(todayStatus(onceF, d.events, at(MON, 7, 2)).nextHalves, 3);
});

test('the day amount can be changed after a dose; earlier doses stay as recorded', () => {
  const d = withStock(10);
  const take = d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId()));
  d.add(chooseDayAmount(onceF, d.events, at(MON, 9), 0, 2, d.nextId()));
  assert.equal(todayStatus(onceF, d.events, at(MON, 9)).slots[0].halves, 2);
  assert.equal(take.halves, 3);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 });
});

// ---------- her choice: confirm, never refuse ----------

test('a second press for the same dose time asks to confirm, showing what was taken', () => {
  const d = withStock(10);
  const first = d.add(takeDose(oneA, d.events, at(MON, 8, 5), d.nextId()));
  assert.equal(first.extra, false);
  const again = takeDose(oneA, d.events, at(MON, 9), d.nextId());
  assert.ok(!again.ok && again.reason === 'needsConfirm' && 'caution' in again);
  assert.equal(again.caution, 'alreadyTaken');
  assert.equal(again.takes.length, 1);
  assert.equal(again.takes[0].takenAt, at(MON, 8, 5).toISOString()); // "already taken at 8:05"
});

test('after confirming, the second dose is recorded and marked extra', () => {
  const d = withStock(10);
  d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  const extra = d.add(takeDose(oneA, d.events, at(MON, 9), d.nextId(), { confirmed: true }));
  assert.equal(extra.extra, true);
  assert.equal(stockFrom(d.events).wholes, 8);
});

test('a physician-directed amount (2 capsules) is allowed after confirming', () => {
  const d = withStock(10);
  const ask = takeDose(onceF, d.events, at(MON, 8), d.nextId(), { halves: 4 });
  assert.ok(!ask.ok && ask.reason === 'needsConfirm' && 'caution' in ask && ask.caution === 'aboveUsual');
  const take = d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId(), { halves: 4, confirmed: true }));
  assert.equal(take.halves, 4);
  assert.equal(take.extra, true);
  assert.equal(stockFrom(d.events).wholes, 8);
});

test('any amount can be recorded directly, e.g. an extra half later in the day', () => {
  const d = withStock(10);
  d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId())); // 1
  const half = d.add(takeDose(oneA, d.events, at(MON, 13), d.nextId(), { halves: 1, confirmed: true }));
  assert.equal(half.halves, 1);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 }); // opened one, half saved
});

test('if she changes her set amount, it stops asking for confirmation', () => {
  const d = withStock(10);
  const newUsual: Med = { ...oneA, doses: [{ time: '08:00', halves: 4 }] };
  const s = todayStatus(newUsual, d.events, at(MON, 8));
  assert.equal(s.nextHalves, 4);
  assert.equal(s.caution, null);
});

test('typing slips are caught as data errors, not medical limits', () => {
  const d = withStock(10);
  assert.equal(reason(chooseDayAmount(oneA, d.events, at(MON, 7), 0, 2.5, 'x')), 'badNumber');
  assert.equal(reason(chooseDayAmount(oneA, d.events, at(MON, 7), 0, 500, 'x')), 'badNumber');
  assert.equal(reason(chooseDayAmount(oneA, d.events, at(MON, 7), 0, -1, 'x')), 'badNumber');
  assert.equal(reason(chooseDayAmount(oneA, d.events, at(MON, 7), 3, 2, 'x')), 'badSlot');
  assert.equal(reason(takeDose(oneA, d.events, at(MON, 8), 'x', { halves: -1, confirmed: true })), 'badNumber');
  assert.equal(reason(takeDose(oneA, d.events, at(MON, 8), 'x', { halves: 0, confirmed: true })), 'badNumber');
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
  assert.equal(todayStatus(splitE, d.events, at(MON, 10, 29)).currentSlot, 0); // midpoint 10:30
  assert.equal(todayStatus(splitE, d.events, at(MON, 10, 31)).currentSlot, 1);
});

test("yesterday's missed dose is not carried over to today", () => {
  const d = withStock(10);
  const s = todayStatus(oneA, d.events, at(TUE, 8));
  assert.equal(s.halvesTakenToday, 0);
  assert.equal(s.nextHalves, 2); // the normal amount, not a doubled one
  d.add(takeDose(oneA, d.events, at(TUE, 8), d.nextId()));
  const again = takeDose(oneA, d.events, at(TUE, 12), d.nextId());
  assert.ok(!again.ok && again.reason === 'needsConfirm');
});

test('a dose on an unscheduled day is recorded without prompting; a second asks first', () => {
  const d = withStock(10);
  const s = todayStatus(oneA, d.events, at(SAT, 10));
  assert.equal(s.scheduled, false);
  assert.equal(s.caution, null);
  const take = d.add(takeDose(oneA, d.events, at(SAT, 10), d.nextId()));
  assert.equal(take.scheduled, false);
  const again = takeDose(oneA, d.events, at(SAT, 18), d.nextId());
  assert.ok(!again.ok && again.reason === 'needsConfirm');
});

test('"today" follows the date on the phone when the dose was recorded (travel)', () => {
  const d = withStock(10);
  d.add(takeDose(oneA, d.events, at(MON, 23, 30), d.nextId()));
  assert.equal(d.events.at(-1)!.localDate, '2027-01-04');
  assert.equal(todayStatus(oneA, d.events, at(TUE, 8)).halvesTakenToday, 0);
});

// ---------- her settings ----------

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

// ---------- undo, refill, fix my count ----------

test('undo puts the count back and allows the dose again', () => {
  const d = withStock(10);
  const take = d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 9);
  d.add(undo(d.events, take.id, at(MON, 8, 1), d.nextId()));
  assert.equal(stockFrom(d.events).wholes, 10);
  assert.equal(todayStatus(oneA, d.events, at(MON, 8, 2)).caution, null);
  assert.equal(undo(d.events, take.id, at(MON, 8, 3), d.nextId()).ok, false); // already undone
  assert.equal(undo(d.events, 'nope', at(MON, 8, 3), d.nextId()).ok, false);
});

test('undo a 1½ dose, choose 1, take again', () => {
  const d = withStock(10);
  const take = d.add(takeDose(onceF, d.events, at(MON, 8), d.nextId()));
  d.add(undo(d.events, take.id, at(MON, 8, 1), d.nextId()));
  d.add(chooseDayAmount(onceF, d.events, at(MON, 8, 2), 0, 2, d.nextId()));
  d.add(takeDose(onceF, d.events, at(MON, 8, 3), d.nextId()));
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
  d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  const fix = d.add(fixCount(at(MON, 12), 12, 1, d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 12, savedHalves: 1 });
  d.add(undo(d.events, fix.id, at(MON, 12, 1), d.nextId()));
  assert.deepEqual(stockFrom(d.events), { wholes: 9, savedHalves: 0 });
  assert.equal(fixCount(at(MON, 12), -1, 0, 'x').ok, false);
});

test('a count that goes below zero is flagged for fixing, not hidden', () => {
  const d = withStock(0);
  d.add(takeDose(nightlyB, d.events, at(MON, 21), d.nextId())); // she took one the app did not know about
  assert.equal(todayStatus(nightlyB, d.events, at(MON, 22)).needsCountFix, true);
});

// ---------- supply lasts until ----------

test('1 a weekday, 10 left on Monday morning: lasts until Friday next week', () => {
  const d = withStock(10);
  const sup = supplyLastsUntil(oneA, d.events, at(MON, 7));
  assert.equal(sup.lastDay, '2027-01-15');
  assert.equal(sup.daysLeft, 11);
  assert.equal(sup.low, false);
});

test('1½ a weekday, 10 left: lasts until Monday next week (saved halves counted)', () => {
  const d = withStock(10);
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-11');
});

test('1 + ½ split lasts exactly as long as 1½ at once', () => {
  const d = withStock(10);
  assert.equal(supplyLastsUntil(splitE, d.events, at(MON, 7)).lastDay, '2027-01-11');
});

test('taking today does not change the date (it was already counted)', () => {
  const d = withStock(10);
  d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  assert.equal(supplyLastsUntil(oneA, d.events, at(MON, 9)).lastDay, '2027-01-15');
  const e = withStock(10);
  e.add(takeDose(splitE, e.events, at(MON, 8), e.nextId()));
  assert.equal(supplyLastsUntil(splitE, e.events, at(MON, 9)).lastDay, '2027-01-11');
});

test('one tap down to 1 today moves the date later, straight away', () => {
  const d = withStock(4);
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-05'); // Mon, Tue
  d.add(chooseDayAmount(onceF, d.events, at(MON, 7), 0, 2, d.nextId()));
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7, 1)).lastDay, '2027-01-06'); // Mon 1, Tue, Wed 1½
});

test('split: none this afternoon moves the date later', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(splitE, d.events, at(MON, 7), 1, 0, d.nextId()));
  assert.equal(supplyLastsUntil(splitE, d.events, at(MON, 7, 1)).lastDay, '2027-01-12');
});

test('raising today to 1½ moves the date sooner, straight away', () => {
  const d = withStock(3);
  assert.equal(supplyLastsUntil(oneA, d.events, at(MON, 7)).lastDay, '2027-01-06'); // Mon, Tue, Wed
  d.add(chooseDayAmount(oneA, d.events, at(MON, 7), 0, 3, d.nextId(), { confirmed: true }));
  assert.equal(supplyLastsUntil(oneA, d.events, at(MON, 7, 1)).lastDay, '2027-01-05');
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
  assert.equal(supplyLastsUntil(twiceD, d.events, at(MON, 20)).lastDay, '2027-01-04'); // only the evening dose left
});

test('nothing left: says empty and low', () => {
  const d = withStock(0);
  const sup = supplyLastsUntil(oneA, d.events, at(MON, 7));
  assert.equal(sup.empty, true);
  assert.equal(sup.low, true);
  assert.equal(sup.lastDay, null);
});

test('last one taken today: lasts until today, low', () => {
  const d = withStock(1);
  d.add(takeDose(oneA, d.events, at(MON, 8), d.nextId()));
  const sup = supplyLastsUntil(oneA, d.events, at(MON, 9));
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
  const ev = d.add(takeDose(twiceD, d.events, at(MON, 20), d.nextId()));
  assert.equal(ev.slot, 1);
  assert.equal(ev.extra, false);
});

test('took it earlier, for a dose time already recorded: asks first, showing it', () => {
  const d = withStock(10);
  d.add(takeDose(twiceD, d.events, at(MON, 8), d.nextId()));
  const r = takeDose(twiceD, d.events, at(MON, 15), d.nextId(), { takenAt: at(MON, 9) });
  assert.equal(reason(r), 'needsConfirm');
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

test("took it earlier uses that day's amount, and the pills come off the count", () => {
  const d = withStock(10);
  const e = d.add(takeDose(onceF, d.events, at(MON, 13), d.nextId(), { takenAt: at(MON, 8) }));
  assert.equal(e.halves, 3);
  assert.deepEqual(stockFrom(d.events), { wholes: 8, savedHalves: 1 });
});

test('a time in the future is a typing slip, not recorded', () => {
  const d = withStock(10);
  assert.equal(reason(takeDose(twiceD, d.events, at(MON, 8), d.nextId(), { takenAt: at(MON, 20) })), 'futureTime');
});

test('"lasts until" assumes her set cadence; changing one day changes only that day', () => {
  const d = withStock(10);
  d.add(chooseDayAmount(onceF, d.events, at(MON, 7), 0, 2, d.nextId())); // 1 on Monday only
  // Mon 1 (9 left), then 1½ each weekday: Tue, Wed, Thu, Fri, Mon 11, Tue 12 → Wed 13 can't be covered
  assert.equal(supplyLastsUntil(onceF, d.events, at(MON, 7)).lastDay, '2027-01-12');
  assert.equal(todayStatus(onceF, d.events, at(TUE, 7)).nextHalves, 3);
});
