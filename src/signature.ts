import { File, Paths } from 'expo-file-system';
import { bytesToLatin1, parseExpirationDate } from './provision';

// Returns the date the free signature runs out (the app then stops opening until it
// is refreshed), or null when the app is not signed (for example in the simulator).
export async function signatureExpiry(): Promise<Date | null> {
  try {
    const profile = new File(Paths.bundle, 'embedded.mobileprovision');
    if (!profile.exists) return null;
    return parseExpirationDate(bytesToLatin1(await profile.bytes()));
  } catch {
    return null;
  }
}
