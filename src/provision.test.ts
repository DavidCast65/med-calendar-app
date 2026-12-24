// Run with: node --test src/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesToLatin1, daysLeft, parseExpirationDate } from './provision.ts';

const sampleProfile =
  '\u0030\u0082binary-junk<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>' +
  '<key>AppIDName</key><string>Test</string>' +
  '<key>CreationDate</key><date>2026-12-23T10:00:00Z</date>' +
  '<key>ExpirationDate</key>\n\t<date>2026-12-30T10:00:00Z</date>' +
  '</dict></plist>more-binary';

test('finds the expiry date inside a profile', () => {
  const d = parseExpirationDate(sampleProfile);
  assert.ok(d);
  assert.equal(d.toISOString(), '2026-12-30T10:00:00.000Z');
});

test('ignores the creation date', () => {
  const d = parseExpirationDate(sampleProfile);
  assert.notEqual(d?.toISOString(), '2026-12-23T10:00:00.000Z');
});

test('returns null when there is no profile data', () => {
  assert.equal(parseExpirationDate(''), null);
  assert.equal(parseExpirationDate('<key>ExpirationDate</key><date>not a date</date>'), null);
});

test('decodes raw bytes, including bytes above 127', () => {
  const bytes = new Uint8Array([0x30, 0x82, 0x41, 0x42]);
  assert.equal(bytesToLatin1(bytes), '0\u0082AB');
  const big = new Uint8Array(100_000).fill(0x41);
  assert.equal(bytesToLatin1(big).length, 100_000);
});

test('counts whole days left', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  assert.equal(daysLeft(new Date('2026-12-30T10:00:00Z'), now), 6);
  assert.equal(daysLeft(new Date('2026-12-23T11:00:00Z'), now), -1);
});
