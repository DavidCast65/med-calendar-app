// Made-up example medicines, shown until her real ones are set up.
// Also "scenes": fixed moments used only to take screenshots in the simulator.
// Scenes live in memory and are never saved.
import { EVERY_DAY, WEEKDAYS, fixCount, setDayAmount, type Med, type MedEvent, type Result } from './logic/doses';
import type { AppData } from './store';
import type { Lang } from './i18n';

export function demoMeds(lang: Lang): Med[] {
  const cap = lang === 'es' ? 'Cápsula' : 'Capsule';
  const tab = lang === 'es' ? 'Tableta' : 'Tablet';
  return [
    { id: 'demo-a', name: `${cap} A`, days: WEEKDAYS, doses: [{ time: '08:00', halves: 3 }], halfStep: true, lowWarningDays: 7 },
    {
      id: 'demo-b', name: `${cap} B`, days: WEEKDAYS, halfStep: true, lowWarningDays: 7,
      doses: [{ time: '08:00', halves: 2 }, { time: '13:00', halves: 1 }],
    },
    { id: 'demo-c', name: `${tab} C`, days: EVERY_DAY, doses: [{ time: '21:00', halves: 2 }], halfStep: false, lowWarningDays: 7 },
  ];
}

const one = (r: Result<MedEvent>): MedEvent[] => (r.ok ? [r.event] : []);

// First open on a real phone: counting starts now.
export function demoData(lang: Lang, now: Date): AppData {
  return {
    version: 1,
    meds: demoMeds(lang),
    events: {
      'demo-a': one(fixCount(now, 30, 0, 'demo-a-start')),
      'demo-b': one(fixCount(now, 20, 1, 'demo-b-start')),
      'demo-c': one(fixCount(now, 7, 0, 'demo-c-start')),
    },
    lang,
    demo: true,
  };
}

export type SceneUi = { open: 'none' } | { open: 'day'; date: string } | { open: 'raise'; date: string; halves: number };
export type Scene = { data: AppData; now: Date; selected: string; ui: SceneUi };

// January 2027, local time.
const jan = (day: number, h: number, m = 0) => new Date(2027, 0, day, h, m);

function sceneData(lang: Lang): AppData {
  const meds = demoMeds(lang);
  const a = meds[0];
  const eventsA: MedEvent[] = one(fixCount(jan(4, 7), 30, 0, 'a-start'));
  // She took 1 instead of 1½ on Tuesday the 12th and fixed it on the calendar.
  eventsA.push(...one(setDayAmount(a, eventsA, jan(12, 20), '2027-01-12', 0, 2, 'a-fix12')));
  return {
    version: 1,
    meds,
    events: {
      'demo-a': eventsA,
      'demo-b': one(fixCount(jan(11, 7), 20, 1, 'b-start')),
      'demo-c': one(fixCount(jan(11, 7), 7, 0, 'c-start')),
    },
    lang,
    demo: true,
  };
}

export function scene(name: string, lang: Lang): Scene | null {
  const data = sceneData(lang);
  switch (name) {
    case 'calendar':
      return { data, now: jan(14, 9), selected: 'demo-a', ui: { open: 'none' } };
    case 'day': // a past day she changed
      return { data, now: jan(14, 9), selected: 'demo-a', ui: { open: 'day', date: '2027-01-12' } };
    case 'future': // planning a day ahead
      return { data, now: jan(14, 9), selected: 'demo-a', ui: { open: 'day', date: '2027-01-20' } };
    case 'raise': // raising today above her usual: asks first
      return { data, now: jan(14, 9), selected: 'demo-a', ui: { open: 'raise', date: '2027-01-14', halves: 4 } };
    case 'split': // 1 + ½: the morning has counted, the half is still to come
      return { data, now: jan(14, 10), selected: 'demo-b', ui: { open: 'none' } };
    case 'low':
      return { data, now: jan(14, 9), selected: 'demo-c', ui: { open: 'none' } };
    default:
      return null;
  }
}
