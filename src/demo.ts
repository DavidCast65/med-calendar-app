// Made-up example medicines, shown until her real ones are set up.
// Also "scenes": fixed moments used only to take screenshots in the simulator.
// Scenes live in memory and are never saved.
import {
  EVERY_DAY, WEEKDAYS,
  chooseDayAmount, fixCount, takeDose,
  type Med, type MedEvent, type Result,
} from './logic/doses';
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

function startEvents(now: Date): Record<string, MedEvent[]> {
  const set = (id: string, wholes: number, halves: number): MedEvent[] => {
    const r = fixCount(now, wholes, halves, `${id}-start`);
    return r.ok ? [r.event] : [];
  };
  return { 'demo-a': set('demo-a', 20, 0), 'demo-b': set('demo-b', 9, 1), 'demo-c': set('demo-c', 4, 0) };
}

export function demoData(lang: Lang, now: Date): AppData {
  return { version: 1, meds: demoMeds(lang), events: startEvents(now), lang, demo: true };
}

export type SceneUi =
  | { open: 'none' }
  | { open: 'confirmAgain'; medId: string }
  | { open: 'earlier'; medId: string }
  | { open: 'toast'; text: 'took' | 'day'; medId: string };

export type Scene = { data: AppData; now: Date; ui: SceneUi };

// A Monday in January 2027, local time.
const at = (h: number, m = 0) => new Date(2027, 0, 4, h, m);

export function scene(name: string, lang: Lang): Scene | null {
  const data = demoData(lang, at(0, 1));
  const ev = data.events;
  const med = (id: string) => data.meds.find((m) => m.id === id)!;
  const push = (id: string, r: Result<MedEvent>) => {
    if (r.ok) ev[id] = [...ev[id], r.event];
  };
  const first = (id: string) => {
    data.meds = [med(id), ...data.meds.filter((m) => m.id !== id)];
  };
  const take = (id: string, h: number, m: number) => push(id, takeDose(med(id), ev[id], at(h, m), `${id}-t${h}${m}`));

  switch (name) {
    case 'start':
      return { data, now: at(8, 10), ui: { open: 'none' } };
    case 'taken':
      take('demo-a', 8, 5);
      return { data, now: at(8, 6), ui: { open: 'toast', text: 'took', medId: 'demo-a' } };
    case 'again':
      take('demo-a', 8, 5);
      return { data, now: at(8, 40), ui: { open: 'confirmAgain', medId: 'demo-a' } };
    case 'lower':
      push('demo-a', chooseDayAmount(med('demo-a'), ev['demo-a'], at(7, 50), 0, 2, 'demo-a-c1'));
      return { data, now: at(7, 50), ui: { open: 'toast', text: 'day', medId: 'demo-a' } };
    case 'afternoon': // the 1 + ½ capsule first
      take('demo-a', 8, 5);
      take('demo-b', 8, 2);
      first('demo-b');
      return { data, now: at(13, 10), ui: { open: 'none' } };
    case 'earlier':
      take('demo-a', 8, 5);
      first('demo-b');
      return { data, now: at(15, 0), ui: { open: 'earlier', medId: 'demo-b' } };
    case 'low': // the nightly tablet, 4 left
      take('demo-a', 8, 5);
      first('demo-c');
      return { data, now: at(20, 50), ui: { open: 'none' } };
    default:
      return null;
  }
}
