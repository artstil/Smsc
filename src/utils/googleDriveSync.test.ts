import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveLedgerSnapshot,
  isValidDriveFileId,
  isValidDriveWebLink,
  parseDriveLedgerSnapshot,
  sanitizeDriveSyncConfig,
  SHARED_DRIVE_FILENAME,
} from './googleDriveSync.ts';
import {
  DEBT_COLLECTION_NOV11,
  INITIAL_LOGS,
  INITIAL_MEMBERS,
  INITIAL_ORDERS,
  INITIAL_PAST_SEMESTER_LOGS,
  INITIAL_SEMESTER_TRANSPARENCY,
  INITIAL_SETTLEMENTS,
  INITIAL_STORE_ITEMS,
} from '../data/smscData.ts';

test('isValidDriveFileId validates canonical Drive IDs and rejects traversal or URLs', () => {
  assert.equal(isValidDriveFileId('1AbCdEfGhIjKlMnOpQrStUvWxYz_09-12'), true);
  assert.equal(isValidDriveFileId('../etc/passwd'), false);
  assert.equal(isValidDriveFileId('https://evil.com/file'), false);
  assert.equal(isValidDriveFileId('short'), false);
  assert.equal(isValidDriveFileId(null), false);
});

test('isValidDriveWebLink restricts URLs to https drive.google.com or docs.google.com', () => {
  assert.equal(
    isValidDriveWebLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view'),
    true
  );
  assert.equal(isValidDriveWebLink('javascript:alert(1)'), false);
  assert.equal(isValidDriveWebLink('http://drive.google.com/file/d/123'), false);
  assert.equal(isValidDriveWebLink('https://attacker.example.com/file'), false);
});

test('sanitizeDriveSyncConfig normalizes valid configs and drops invalid inputs', () => {
  const sanitized = sanitizeDriveSyncConfig({
    fileId: '1AbCdEfGhIjKlMnOpQrStUvWxYz_1234',
    webViewLink: 'https://evil.example.com/phish',
    ownerEmail: 'AJOHNARTSTIL@GMAIL.COM',
    autoSync: true,
  });

  assert.ok(sanitized);
  assert.equal(sanitized.fileName, SHARED_DRIVE_FILENAME);
  assert.equal(sanitized.ownerEmail, 'ajohnartstil@gmail.com');
  assert.equal(
    sanitized.webViewLink,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_1234/view'
  );
  assert.equal(sanitizeDriveSyncConfig({ fileId: 'bad' }), null);
});

test('buildDriveLedgerSnapshot and parseDriveLedgerSnapshot round-trip full community ledger', () => {
  const snap = buildDriveLedgerSnapshot({
    ownerEmail: 'ajohnartstil@gmail.com',
    communityNotice: 'Test Drive Notice',
    members: INITIAL_MEMBERS,
    storeItems: INITIAL_STORE_ITEMS,
    orders: INITIAL_ORDERS,
    settlements: INITIAL_SETTLEMENTS,
    pastSemesterLedger: DEBT_COLLECTION_NOV11,
    pastSemesterLogs: INITIAL_PAST_SEMESTER_LOGS,
    inventoryLogs: INITIAL_LOGS,
    semesterTransparency: INITIAL_SEMESTER_TRANSPARENCY,
  });

  const parsed = parseDriveLedgerSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.equal(parsed.members.length, INITIAL_MEMBERS.length);
  assert.equal(parsed.storeItems.length, INITIAL_STORE_ITEMS.length);
  assert.equal(parsed.orders.length, INITIAL_ORDERS.length);
  assert.equal(parsed.communityNotice, 'Test Drive Notice');
});

test('parseDriveLedgerSnapshot rejects malformed or empty snapshots', () => {
  assert.throws(() => parseDriveLedgerSnapshot(null), /Invalid Google Drive ledger/);
  assert.throws(
    () => parseDriveLedgerSnapshot({ members: [], storeItems: INITIAL_STORE_ITEMS, orders: [] }),
    /missing seminarian roster/
  );
});
