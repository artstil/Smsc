import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPHP,
  parseLedgerSummaryCSV,
  exportLedgerSummaryCSV,
  calculateWeeklyTotals,
  getWeekIdentifier,
} from './ledgerUtils';
import { Seminarian, Transaction } from '../types/ledger';

test('formatPHP formats positive, negative and zero amounts correctly', () => {
  assert.equal(formatPHP(16), '₱16.00');
  assert.equal(formatPHP(0), '₱0.00');
  assert.equal(formatPHP(2500.5), '₱2,500.50');
  assert.equal(formatPHP(-24), '-₱24.00');
});

test('parseLedgerSummaryCSV correctly parses user CSV attachment', () => {
  const sampleCSV = `Seminarian Name,Weekly Total (PHP)
"Adolfo, Lennard Tura",16`;

  const parsed = parseLedgerSummaryCSV(sampleCSV);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Adolfo, Lennard Tura');
  assert.equal(parsed[0].weeklyTotal, 16);
});

test('parseLedgerSummaryCSV parses multi-line CSV with various amounts', () => {
  const sampleCSV = `Seminarian Name,Weekly Total (PHP)
"Adolfo, Lennard Tura",16
"Bagtas, Rafael Maria",145.50
"Cabrera, Miguel Angel",80`;

  const parsed = parseLedgerSummaryCSV(sampleCSV);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, 'Adolfo, Lennard Tura');
  assert.equal(parsed[0].weeklyTotal, 16);
  assert.equal(parsed[1].name, 'Bagtas, Rafael Maria');
  assert.equal(parsed[1].weeklyTotal, 145.5);
  assert.equal(parsed[2].name, 'Cabrera, Miguel Angel');
  assert.equal(parsed[2].weeklyTotal, 80);
});

test('exportLedgerSummaryCSV matches the exact schema expected by user', () => {
  const items = [
    { name: 'Adolfo, Lennard Tura', weeklyTotal: 16 },
    { name: 'Bagtas, Rafael Maria', weeklyTotal: 145 },
  ];

  const exported = exportLedgerSummaryCSV(items);
  const expected = `Seminarian Name,Weekly Total (PHP)\n"Adolfo, Lennard Tura",16\n"Bagtas, Rafael Maria",145`;
  assert.equal(exported, expected);
});

test('calculateWeeklyTotals accurately calculates net totals and credits/debits', () => {
  const mockSeminarians: Seminarian[] = [
    {
      id: 'sem-1',
      name: 'Adolfo, Lennard Tura',
      stage: 'Discipleship (Philosophy)',
      yearLevel: 'Philosophy II',
      diocese: 'Archdiocese of Cebu',
      roomNumber: 'Rm 204',
      studentId: 'SEM-2026-016',
      weeklyAllowanceQuota: 200,
      status: 'active',
    },
  ];

  // Adolfo receives 200 allowance, spends 120 on books, 40 on laundry, 24 on canteen -> net 16
  const mockTransactions: Transaction[] = [
    {
      id: 'tx-1',
      seminarianId: 'sem-1',
      date: '2026-11-09',
      type: 'credit',
      category: 'allowance',
      amount: 200,
      description: 'Weekly Formation Stipend',
      voucherRef: 'STP-2026-46',
      authorizedBy: 'Fr. Procurator',
      weekIdentifier: '2026-W46',
    },
    {
      id: 'tx-2',
      seminarianId: 'sem-1',
      date: '2026-11-10',
      type: 'debit',
      category: 'books',
      amount: 120,
      description: 'Metaphysics Modules',
      voucherRef: 'VCH-4601',
      authorizedBy: 'Prefect of Studies',
      weekIdentifier: '2026-W46',
    },
    {
      id: 'tx-3',
      seminarianId: 'sem-1',
      date: '2026-11-10',
      type: 'debit',
      category: 'laundry',
      amount: 40,
      description: 'Laundry Tokens',
      voucherRef: 'VCH-4602',
      authorizedBy: 'House Prefect',
      weekIdentifier: '2026-W46',
    },
    {
      id: 'tx-4',
      seminarianId: 'sem-1',
      date: '2026-11-11',
      type: 'debit',
      category: 'canteen',
      amount: 24,
      description: 'Merienda snacks',
      voucherRef: 'VCH-4603',
      authorizedBy: 'Canteen Staff',
      weekIdentifier: '2026-W46',
    },
  ];

  const results = calculateWeeklyTotals(mockSeminarians, mockTransactions, '2026-W46');
  assert.equal(results.length, 1);
  assert.equal(results[0].seminarianName, 'Adolfo, Lennard Tura');
  assert.equal(results[0].totalCredits, 200);
  assert.equal(results[0].totalDebits, 184);
  assert.equal(results[0].weeklyTotal, 16);
  assert.equal(results[0].transactionCount, 4);
});

test('getWeekIdentifier generates valid week key', () => {
  const weekId = getWeekIdentifier('2026-11-11');
  assert.equal(typeof weekId, 'string');
  assert.match(weekId, /^2026-W\d{2}$/);
});
