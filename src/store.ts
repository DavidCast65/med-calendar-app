import { File, Paths } from 'expo-file-system';
import type { Med, MedEvent } from './logic/doses';
import type { Lang } from './i18n';

// Everything the app keeps, in one file in the app's Documents folder (kept by iOS
// when the app is re-installed over itself at each refresh).
export type AppData = {
  version: 1;
  meds: Med[];
  events: Record<string, MedEvent[]>; // per med id: its diary
  lang?: Lang;
  demo?: boolean; // true while the made-up example meds are shown
};

const dataFile = () => new File(Paths.document, 'med-data.json');
const previousFile = () => new File(Paths.document, 'med-data.previous.json');

function parse(text: string): AppData | null {
  try {
    const d = JSON.parse(text) as AppData;
    if (d && d.version === 1 && Array.isArray(d.meds) && d.events && typeof d.events === 'object') return d;
  } catch {
    // fall through
  }
  return null;
}

// Loads her data. If the main file is damaged, falls back to the copy saved just
// before the last change. Returns null only when there is no data at all yet.
export async function loadData(): Promise<AppData | null> {
  for (const file of [dataFile(), previousFile()]) {
    if (!file.exists) continue;
    const d = parse(await file.text());
    if (d) return d;
  }
  return null;
}

// Saves after every change. The copy before the change is kept as a fallback.
export async function saveData(data: AppData): Promise<void> {
  const main = dataFile();
  if (main.exists) {
    const before = await main.text();
    if (parse(before)) {
      const prev = previousFile();
      if (!prev.exists) prev.create();
      await prev.write(before);
    }
  } else {
    main.create();
  }
  await main.write(JSON.stringify(data));
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
