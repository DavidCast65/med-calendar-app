// Reads the expiry date from an app's signing profile ("embedded.mobileprovision").
// The profile is a signed binary file with a readable XML property list inside.
// Pure functions, no imports, so they can be tested on any computer.

export function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

export function parseExpirationDate(profileText: string): Date | null {
  const match = profileText.match(/<key>ExpirationDate<\/key>\s*<date>([^<]+)<\/date>/);
  if (!match) return null;
  const date = new Date(match[1].trim());
  return Number.isNaN(date.getTime()) ? null : date;
}

export function daysLeft(expires: Date, now: Date = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((expires.getTime() - now.getTime()) / msPerDay);
}
