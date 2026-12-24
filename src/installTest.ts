import { File, Paths } from 'expo-file-system';
import { bytesToLatin1, parseExpirationDate } from './provision';

export type OpenRecord = { firstOpened: string; opens: number };

// Saved in the app's Documents folder, which iOS keeps when the app is
// re-installed over itself. If this survives a refresh, real data will too.
const recordFile = () => new File(Paths.document, 'install-test.json');

export async function recordOpen(): Promise<OpenRecord> {
  const file = recordFile();
  let record: OpenRecord = { firstOpened: new Date().toISOString(), opens: 0 };
  if (file.exists) {
    try {
      const saved = JSON.parse(await file.text()) as OpenRecord;
      if (saved && typeof saved.opens === 'number' && saved.firstOpened) record = saved;
    } catch {
      // unreadable file: start again rather than crash
    }
  }
  record = { ...record, opens: record.opens + 1 };
  if (!file.exists) file.create();
  await file.write(JSON.stringify(record));
  return record;
}

// Returns the signature's expiry date, or null when the app is not signed
// (for example in the simulator).
export async function signatureExpiry(): Promise<Date | null> {
  try {
    const profile = new File(Paths.bundle, 'embedded.mobileprovision');
    if (!profile.exists) return null;
    return parseExpirationDate(bytesToLatin1(await profile.bytes()));
  } catch {
    return null;
  }
}
