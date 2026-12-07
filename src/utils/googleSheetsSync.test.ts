import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMasterSpreadsheetValues,
  computeEverydayReport,
  extractSpreadsheetIdFromInput,
  getAvailableReportDates,
  isValidSheetsUrl,
  isValidSpreadsheetId,
  parseSpreadsheetMetadata,
  sanitizeSheetsSyncConfig,
  SHEET_TABS,
} from './googleSheetsSync.ts';
import {
  DEBT_COLLECTION_NOV11,
  INITIAL_MEMBERS,
  INITIAL_ORDERS,
  INITIAL_PAST_SEMESTER_LOGS,
  INITIAL_SETTLEMENTS,
  INITIAL_STORE_ITEMS,
} from '../data/smscData.ts';

test('spreadsheet ID and Google Sheets URL validation blocks unsafe values', () => {
  const sampleId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  assert.equal(isValidSpreadsheetId(sampleId), true);
  assert.equal(isValidSpreadsheetId('../etc/passwd'), false);
  assert.equal(isValidSpreadsheetId('too-short'), false);

  assert.equal(
    isValidSheetsUrl(`https://docs.google.com/spreadsheets/d/${sampleId}/edit`),
    true
  );
  assert.equal(isValidSheetsUrl('javascript:alert(1)'), false);
  assert.equal(isValidSheetsUrl('http://docs.google.com/spreadsheets/d/123'), false);
  assert.equal(isValidSheetsUrl('https://evil.example.com/spreadsheets/d/123'), false);

  assert.equal(
    extractSpreadsheetIdFromInput(`https://docs.google.com/spreadsheets/d/${sampleId}/edit#gid=0`),
    sampleId
  );
  assert.equal(extractSpreadsheetIdFromInput(sampleId), sampleId);
  assert.equal(extractSpreadsheetIdFromInput('https://evil.com/spreadsheets/d/' + sampleId), null);
});

test('sanitizeSheetsSyncConfig normalizes URL, owner email, and sheet names', () => {
  const id = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  const clean = sanitizeSheetsSyncConfig({
    spreadsheetId: id,
    spreadsheetUrl: 'https://malicious.example.com/phish',
    title: '  SMSC Canteen Sheet  ',
    ownerEmail: 'AJOHNARTSTIL@GMAIL.COM',
    autoSync: true,
    sheetNames: ['Daily Summary & Report', 'All Transactions'],
  });

  assert.ok(clean);
  assert.equal(clean.spreadsheetId, id);
  assert.equal(clean.spreadsheetUrl, `https://docs.google.com/spreadsheets/d/${id}/edit`);
  assert.equal(clean.title, 'SMSC Canteen Sheet');
  assert.equal(clean.ownerEmail, 'ajohnartstil@gmail.com');
  assert.deepEqual(clean.sheetNames, ['Daily Summary & Report', 'All Transactions']);
  assert.equal(sanitizeSheetsSyncConfig({ spreadsheetId: 'bad' }), null);
});

test('computeEverydayReport computes today metrics and community collectibles accurately', () => {
  const report = computeEverydayReport({
    orders: INITIAL_ORDERS,
    settlements: INITIAL_SETTLEMENTS,
    members: INITIAL_MEMBERS,
    storeItems: INITIAL_STORE_ITEMS,
    referenceDate: '2026-12-06',
  });

  assert.equal(report.reportDate, '2026-12-06');
  assert.equal(report.allTimeOrdersCount, INITIAL_ORDERS.length);
  assert.equal(report.todaySalesTotal, 1741);
  assert.equal(report.todaySettlementsTotal, 2305);
  assert.equal(report.totalCollectibleDebt, 11056);
  assert.ok(report.inventoryRetailValue > 0);
  assert.ok(report.topMoversToday.length > 0);
});

test('buildMasterSpreadsheetValues builds all 6 structured tabs, formulas, and Past & Present Everyday rows', () => {
  const tabs = buildMasterSpreadsheetValues({
    ownerEmail: 'ajohnartstil@gmail.com',
    members: INITIAL_MEMBERS,
    storeItems: INITIAL_STORE_ITEMS,
    orders: INITIAL_ORDERS,
    settlements: INITIAL_SETTLEMENTS,
    pastSemesterLedger: DEBT_COLLECTION_NOV11,
    pastSemesterLogs: INITIAL_PAST_SEMESTER_LOGS,
    referenceDate: '2026-12-06',
  });

  assert.ok(Array.isArray(tabs[SHEET_TABS.SUMMARY]));
  assert.ok(Array.isArray(tabs[SHEET_TABS.TRANSACTIONS]));
  assert.ok(Array.isArray(tabs[SHEET_TABS.SETTLEMENTS]));
  assert.ok(Array.isArray(tabs[SHEET_TABS.MEMBERS]));
  assert.ok(Array.isArray(tabs[SHEET_TABS.INVENTORY]));
  assert.ok(Array.isArray(tabs[SHEET_TABS.AUDIT]));

  // Header + all orders
  assert.equal(tabs[SHEET_TABS.TRANSACTIONS].length, INITIAL_ORDERS.length + 1);
  // Header + all members
  assert.equal(tabs[SHEET_TABS.MEMBERS].length, INITIAL_MEMBERS.length + 1);
  // Header + all catalog items
  assert.equal(tabs[SHEET_TABS.INVENTORY].length, INITIAL_STORE_ITEMS.length + 1);
  // Summary includes live SUMIF formula referencing All Transactions
  const salesRow = tabs[SHEET_TABS.SUMMARY].find((r) => r[0] === 'Today Purchases / Sales');
  assert.ok(salesRow);
  assert.match(String(salesRow[3]), /All Transactions/);
  // Summary includes Past & Present Everyday Tracking Record header + Dec 6 row
  const ppHeaderIdx = tabs[SHEET_TABS.SUMMARY].findIndex(
    (r) => r[0] === 'PAST & PRESENT EVERYDAY TRACKING RECORD'
  );
  assert.ok(ppHeaderIdx > 10);
  assert.equal(tabs[SHEET_TABS.SUMMARY][ppHeaderIdx + 1]?.[0], '2026-12-06');
  assert.equal(tabs[SHEET_TABS.SUMMARY][ppHeaderIdx + 1]?.[6], 19080);
});

test('parseSpreadsheetMetadata reads actual sheet tab titles instead of assuming Sheet1', () => {
  const id = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
  const meta = parseSpreadsheetMetadata({
    spreadsheetId: id,
    properties: { title: 'Custom Canteen Workbook' },
    sheets: [
      { properties: { sheetId: 0, title: 'Canteen Tab A' } },
      { properties: { sheetId: 42, title: 'Daily Summary & Report' } },
    ],
  });

  assert.equal(meta.spreadsheetId, id);
  assert.equal(meta.title, 'Custom Canteen Workbook');
  assert.equal(meta.sheets.length, 2);
  assert.equal(meta.sheets[0].title, 'Canteen Tab A');
});

test('getAvailableReportDates returns descending unique activity dates including todayIso', () => {
  const dates = getAvailableReportDates(INITIAL_ORDERS, INITIAL_SETTLEMENTS, '2026-12-06');
  assert.equal(dates[0], '2026-12-06');
  assert.ok(dates.includes('2026-12-01'));
  assert.ok(dates.includes('2026-11-30'));
  for (let i = 1; i < dates.length; i += 1) {
    assert.ok(dates[i - 1] > dates[i], 'dates must be strictly descending and unique');
  }
});

test('computeEverydayReport isolates historical referenceDate purchases and collections accurately', () => {
  const nov30 = computeEverydayReport({
    orders: INITIAL_ORDERS,
    settlements: INITIAL_SETTLEMENTS,
    members: INITIAL_MEMBERS,
    storeItems: INITIAL_STORE_ITEMS,
    referenceDate: '2026-11-30',
  });

  assert.equal(nov30.reportDate, '2026-11-30');
  assert.equal(nov30.todaySalesTotal, 1899);
  assert.equal(nov30.todaySettlementsTotal, 1212);
  assert.ok(nov30.todayOrdersCount > 0);
  assert.ok(nov30.topMoversToday.length > 0);
});
