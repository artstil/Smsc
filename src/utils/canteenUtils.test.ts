import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyLedger,
  calculateCartTotal,
  calculateCategorySales,
  calculateCohortDebtTotals,
  calculateDenominationTotal,
  calculateEndToEndReconciliation,
  calculateIceCreamBudgetTotals,
  calculateLiquidationSummary,
  calculatePastSemesterTotals,
  calculateSoldPiecesSummary,
  calculateTotalWeekDebt,
  exportTransparencyCSV,
  formatPeso,
  getAuditStandingStatus,
  getStandingStatus,
} from './canteenUtils';
import { CartItem, Member, OrderTransaction } from '../types/canteen';
import {
  DEBT_COLLECTION_NOV11,
  ICE_CREAM_BUDGET_ITEMS,
  INITIAL_MEMBERS,
  INITIAL_ORDERS,
  INITIAL_PAST_SEMESTER_LOGS,
  INITIAL_SETTLEMENTS,
  INITIAL_STORE_ITEMS,
  LIQUIDATION_SNAPSHOT,
} from '../data/smscData';

test('formatPeso formats positive, zero, and negative amounts accurately', () => {
  assert.equal(formatPeso(85), '₱85.00');
  assert.equal(formatPeso(85, false), '₱85');
  assert.equal(formatPeso(1000), '₱1,000.00');
  assert.equal(formatPeso(0), '₱0.00');
  assert.equal(formatPeso(-47), '-₱47.00');
  assert.equal(formatPeso(-174, false), '-₱174');
});

test('calculateCartTotal matches cart sum for Royal Tru-Orange and San Miguel Apple', () => {
  const cart: CartItem[] = [
    {
      item: {
        id: 'item-1',
        name: 'Royal Tru-Orange',
        category: 'Soft Drinks',
        description: 'Glass Bottle Soda',
        price: 20,
        stock: 48,
        icon: '🍊',
      },
      quantity: 1,
    },
    {
      item: {
        id: 'item-2',
        name: 'San Miguel Apple',
        category: 'Soft Drinks',
        description: 'Crisp Flavored Beer',
        price: 65,
        stock: 10,
        icon: '🍎',
      },
      quantity: 1,
    },
  ];

  assert.equal(calculateCartTotal(cart), 85);
});

test('calculateCategorySales calculates category percentages correctly', () => {
  const orders: OrderTransaction[] = [
    {
      id: 'ord-1',
      memberId: 'mem-1',
      memberName: 'Adolfo, Lennard Tura',
      items: [
        { name: 'Royal Tru-Orange', quantity: 1, price: 20, icon: '🍊', category: 'Soft Drinks' },
        { name: 'San Miguel Apple', quantity: 1, price: 65, icon: '🍎', category: 'Soft Drinks' },
      ],
      totalAmount: 85,
      timestamp: '2026-11-11 17:41:57',
      date: '2026-11-11',
    },
  ];

  const summary = calculateCategorySales(orders);
  assert.equal(summary.length, 1);
  assert.equal(summary[0].category, 'Soft Drinks');
  assert.equal(summary[0].revenue, 85);
  assert.equal(summary[0].itemCount, 2);
  assert.equal(summary[0].percentage, 100);
});

test('exportTransparencyCSV outputs exact CSV structure expected by user', () => {
  const members: Member[] = [
    {
      id: 'mem-1',
      name: 'Adolfo, Lennard Tura',
      weeklyTally: 85,
      lifetimeDebt: 85,
      creditLimit: 1000,
    },
  ];

  const csv = exportTransparencyCSV(members);
  assert.equal(csv, 'Seminarian Name,Weekly Total (PHP)\n"Adolfo, Lennard Tura",85');
});

test('getStandingStatus and getAuditStandingStatus accurately classify credit tiers', () => {
  assert.equal(getStandingStatus(0).label, 'GOOD STANDING');
  assert.equal(getStandingStatus(85).isBlocked, false);
  assert.equal(getStandingStatus(850).label, 'WARNING (>=₱800)');
  assert.equal(getStandingStatus(1000).isBlocked, true);
  assert.equal(getStandingStatus(1200).isBlocked, true);

  assert.equal(getAuditStandingStatus(396).label, 'Active Standing');
  assert.equal(getAuditStandingStatus(434).label, 'Warning Level');
  assert.equal(getAuditStandingStatus(466).isWarning, true);
  assert.equal(getAuditStandingStatus(1000).isBlocked, true);
});

test('calculateDenominationTotal and calculateLiquidationSummary match Ministry on Finance report', () => {
  const cashOnHand = calculateDenominationTotal(LIQUIDATION_SNAPSHOT.denominations);
  assert.equal(cashOnHand, 19163);

  const summary = calculateLiquidationSummary(
    LIQUIDATION_SNAPSHOT.beginningCapital,
    LIQUIDATION_SNAPSHOT.endingInventoryTotal,
    LIQUIDATION_SNAPSHOT.totalDebtsToCollect,
    cashOnHand
  );
  assert.equal(summary.totalLiquidation, 33854);
  assert.equal(summary.netProfit, 4854);
});

test('calculateIceCreamBudgetTotals matches Finance Budgeting Ice-Cream sheet', () => {
  const totals = calculateIceCreamBudgetTotals(ICE_CREAM_BUDGET_ITEMS);
  assert.equal(totals.totalCost, 5961);
  assert.equal(totals.totalStocks, 372);
  assert.equal(totals.totalSales, 7480);
  assert.equal(totals.totalNetProfit, 1519);
});

test('calculateCohortDebtTotals & calculatePastSemesterTotals match Dec 6 Debt Settlements PDF', () => {
  const totals = calculateCohortDebtTotals(DEBT_COLLECTION_NOV11);
  assert.equal(totals.byCohort['Pre-Theo'], 118);
  assert.equal(totals.byCohort['CS 1'], 7753);
  assert.equal(totals.byCohort['CS 2'], 1751);
  assert.equal(totals.byCohort['CS 3'], 1838);
  assert.equal(totals.byCohort['CS 4'], 1566);
  assert.equal(totals.byCohort['Formators'], 1369);
  assert.equal(totals.itemizedTotal, 14395);

  const past = calculatePastSemesterTotals(DEBT_COLLECTION_NOV11);
  assert.equal(past.originalTotal, 14395);
  assert.equal(past.settledTotal, 6371);
  assert.equal(past.remainingTotal, 8024);
  assert.equal(
    INITIAL_PAST_SEMESTER_LOGS.reduce((s, l) => s + l.amountPaid, 0),
    6371
  );
});

test('INITIAL_MEMBERS matches Dec 6, 2026 SMSC Ledger Report (83 members, 63 active, ₱11,056 balance)', () => {
  assert.equal(INITIAL_MEMBERS.length, 83);
  const totalWeekDebt = calculateTotalWeekDebt(INITIAL_MEMBERS);
  const totalLifetime = INITIAL_MEMBERS.reduce((s, m) => s + m.lifetimeDebt, 0);
  const activeBalances = INITIAL_MEMBERS.filter((m) => m.lifetimeDebt > 0).length;
  const warningAccounts = INITIAL_MEMBERS.filter((m) => m.lifetimeDebt >= 400).length;

  assert.equal(totalWeekDebt, 3856);
  assert.equal(totalLifetime, 11056);
  assert.equal(activeBalances, 63);
  assert.equal(warningAccounts, 5);
});

test('calculateSoldPiecesSummary matches Dec 6, 2026 catalog totals (93 items, 865 sold, 1325 live)', () => {
  const summary = calculateSoldPiecesSummary(INITIAL_STORE_ITEMS);
  assert.equal(summary.totalSkuCount, 93);
  assert.equal(summary.totalSold, 865);
  assert.equal(summary.storeSold, 865);
  assert.equal(summary.iceCreamSold, 0);
  assert.equal(summary.totalLiveStock, 1325);
  assert.equal(summary.lowOutCount, 10);
  assert.equal(summary.accountedTotal, 2190);
  assert.equal(summary.totalRestocked, 510);
  assert.equal(summary.totalSalesValue, 19732);
  assert.equal(summary.activeSkuCount, 55);
});

test('buildDailyLedger reconciles all 666 records across 24 days matching Dec 6 Daily Transactions PDF', () => {
  const ledger = buildDailyLedger(INITIAL_ORDERS, INITIAL_SETTLEMENTS);
  assert.equal(ledger.days.length, 24);
  assert.equal(ledger.totalRecords, 666);
  assert.equal(ledger.totalPurchases, 19979);
  assert.equal(ledger.totalSettlements, 8923);
  assert.equal(ledger.netBalance, 11056);

  const byDate = new Map(ledger.days.map((d) => [d.date, d]));
  assert.equal(byDate.get('2026-12-06')?.entries.length, 23);
  assert.equal(byDate.get('2026-12-06')?.salesTotal, 1741);
  assert.equal(byDate.get('2026-12-06')?.paidTotal, 2305);
  assert.equal(byDate.get('2026-12-06')?.netTotal, -564);
  assert.equal(byDate.get('2026-12-05')?.entries.length, 27);
  assert.equal(byDate.get('2026-12-05')?.salesTotal, 626);
  assert.equal(byDate.get('2026-12-04')?.entries.length, 43);
  assert.equal(byDate.get('2026-12-04')?.netTotal, 416);
  assert.equal(byDate.get('2026-12-03')?.entries.length, 35);
  assert.equal(byDate.get('2026-12-03')?.netTotal, -179);
  assert.equal(byDate.get('2026-12-02')?.entries.length, 19);
  assert.equal(byDate.get('2026-12-02')?.netTotal, 432);
  assert.equal(byDate.get('2026-12-01')?.entries.length, 42);
  assert.equal(byDate.get('2026-12-01')?.salesTotal, 1165);
  assert.equal(byDate.get('2026-12-01')?.paidTotal, 226);
  assert.equal(byDate.get('2026-12-01')?.netTotal, 939);
  assert.equal(byDate.get('2026-11-30')?.entries.length, 46);
  assert.equal(byDate.get('2026-11-30')?.salesTotal, 1899);
  assert.equal(byDate.get('2026-11-30')?.paidTotal, 1212);
  assert.equal(byDate.get('2026-11-13')?.salesTotal, 547);
});

test('calculateEndToEndReconciliation matches Dec 6 Debt Settlement PDF (₱15,294 settled / ₱19,080 remaining)', () => {
  const rec = calculateEndToEndReconciliation(
    INITIAL_MEMBERS,
    INITIAL_SETTLEMENTS,
    DEBT_COLLECTION_NOV11
  );
  assert.equal(rec.currentStoreSettled, 8923);
  assert.equal(rec.currentStoreSettledCount, 49);
  assert.equal(rec.currentIceCreamSettled, 0);
  assert.equal(rec.currentStoreUnpaid, 11056);
  assert.equal(rec.pastSemSettled, 6371);
  assert.equal(rec.pastSemRemaining, 8024);
  assert.equal(rec.totalCashSettled, 15294);
  assert.equal(rec.totalCommunityDebtRemaining, 19080);
  assert.equal(rec.activeCurrentBalanceCount, 63);
});

import {
  buildPastPresentEverydayTrack,
  buildTransparencyReportSummary,
  exportActionLogsCSV,
  filterActionLogs,
  getUserRoleFromEmail,
} from './canteenUtils';
import type { AppActionLog } from '../types/canteen';

test('getUserRoleFromEmail designates primary admin and standard members accurately', () => {
  assert.equal(getUserRoleFromEmail('ajohnartstil@gmail.com'), 'admin');
  assert.equal(getUserRoleFromEmail('AJOHNARTSTIL@GMAIL.COM'), 'admin');
  assert.equal(getUserRoleFromEmail('seminarian@smsc.edu.ph'), 'member');
  assert.equal(getUserRoleFromEmail(null), 'member');
});

test('buildTransparencyReportSummary reconciles revenue, collection rate, and ranked debtors', () => {
  const report = buildTransparencyReportSummary(
    INITIAL_MEMBERS,
    INITIAL_ORDERS,
    INITIAL_SETTLEMENTS,
    DEBT_COLLECTION_NOV11
  );
  assert.equal(report.reconciliation.totalCashSettled, 15294);
  assert.equal(report.reconciliation.totalCommunityDebtRemaining, 19080);
  assert.equal(report.debtors.length, 63);
  assert.ok(report.debtors[0].lifetimeDebt >= report.debtors[1].lifetimeDebt);
  assert.equal(report.totalSalesRevenue, 19979);
  assert.ok(report.collectionRatePercent > 44 && report.collectionRatePercent < 45);
});

test('buildPastPresentEverydayTrack reconciles Present chits and Past Semester running balances across 24 days', () => {
  const track = buildPastPresentEverydayTrack(
    INITIAL_ORDERS,
    INITIAL_SETTLEMENTS,
    DEBT_COLLECTION_NOV11,
    INITIAL_PAST_SEMESTER_LOGS
  );
  assert.equal(track.trackedDays, 24);
  assert.equal(track.currentStoreDebt, 11056);
  assert.equal(track.pastSemOrig, 14395);
  assert.equal(track.pastSemSettled, 6371);
  assert.equal(track.pastSemRemaining, 8024);
  assert.equal(track.combinedOutstanding, 19080);
  assert.equal(track.totalCashSettled, 15294);

  const byDate = new Map(track.rows.map((r) => [r.date, r]));
  const dec6 = byDate.get('2026-12-06');
  assert.ok(dec6);
  assert.equal(dec6.storeBuys, 1741);
  assert.equal(dec6.storePaid, 2305);
  assert.equal(dec6.pastSemPaid, 497);
  assert.equal(dec6.runningPresentDebt, 11056);
  assert.equal(dec6.runningPastSemRemaining, 8024);
  assert.equal(dec6.combinedOutstandingAfterDay, 19080);

  const dec2 = byDate.get('2026-12-02');
  assert.ok(dec2);
  assert.equal(dec2.storeBuys, 606);
  assert.equal(dec2.storePaid, 174);
  assert.equal(dec2.pastSemPaid, 671);
});

test('filterActionLogs and exportActionLogsCSV support searching, category filter, and CSV quoting', () => {
  const sampleLogs: AppActionLog[] = [
    {
      id: 'a1',
      timestamp: '2026-12-01 09:10:00',
      category: 'checkout',
      action: 'Chit Checkout',
      summary: 'Charged ₱35.00 ("Royal 8oz")',
      targetName: 'Adolfo, Lennard Tura',
      amount: 35,
      actorUid: 'u1',
      actorEmail: 'ajohnartstil@gmail.com',
      actorName: 'Fr. John',
    },
    {
      id: 'a2',
      timestamp: '2026-12-01 09:15:00',
      category: 'settlement',
      action: 'Debt Settled',
      summary: 'Settled ₱100.00',
      targetName: 'Camilo, Mark',
      amount: 100,
      actorUid: 'u1',
      actorEmail: 'ajohnartstil@gmail.com',
      actorName: 'Fr. John',
    },
  ];

  assert.equal(filterActionLogs(sampleLogs, { category: 'checkout' }).length, 1);
  assert.equal(filterActionLogs(sampleLogs, { query: 'camilo' }).length, 1);
  const csv = exportActionLogsCSV(sampleLogs);
  assert.ok(csv.startsWith('Timestamp,Category,Action,Actor Name,Actor Email,Target,Amount,Summary\n'));
  assert.ok(csv.includes('""Royal 8oz""'));
});

import { computeOrderSwap } from './canteenUtils';
import type { StoreItem } from '../types/canteen';

test('computeOrderSwap swaps wrong item to cheaper item and reconciles stock + debt', () => {
  const storeItems: StoreItem[] = [
    {
      id: 'item-a',
      name: 'Mountain Dew',
      category: 'Soft Drinks',
      description: 'Soda',
      price: 18,
      stock: 10,
      icon: '🥤',
      fund: 'Store',
      soldCount: 5,
      salesValue: 90,
    },
    {
      id: 'item-b',
      name: 'Royal 8oz',
      category: 'Soft Drinks',
      description: 'Orange soda',
      price: 15,
      stock: 12,
      icon: '🍊',
      fund: 'Store',
      soldCount: 2,
      salesValue: 30,
    },
  ];
  const members: Member[] = [
    {
      id: 'mem-1',
      name: 'Adolfo, Lennard Tura',
      weeklyTally: 100,
      lifetimeDebt: 100,
      storeDebt: 100,
      iceCreamDebt: 0,
      creditLimit: 1000,
    },
  ];
  const order: OrderTransaction = {
    id: 'ord-1',
    memberId: 'mem-1',
    memberName: 'Adolfo, Lennard Tura',
    items: [
      {
        name: 'Mountain Dew',
        quantity: 2,
        price: 18,
        icon: '🥤',
        category: 'Soft Drinks',
        fund: 'Store',
      },
    ],
    totalAmount: 36,
    timestamp: '2026-12-01 10:00:00',
    date: '2026-12-01',
    fund: 'Store',
  };

  const res = computeOrderSwap({
    order,
    itemIndex: 0,
    newStoreItem: storeItems[1],
    newQuantity: 2,
    storeItems,
    members,
  });

  assert.equal(res.priceDelta, -6);
  assert.equal(res.updatedOrder.totalAmount, 30);
  assert.equal(res.updatedOrder.items[0].name, 'Royal 8oz');
  assert.equal(res.updatedStoreItems[0].stock, 12); // returned +2
  assert.equal(res.updatedStoreItems[0].soldCount, 3);
  assert.equal(res.updatedStoreItems[1].stock, 10); // deducted -2
  assert.equal(res.updatedStoreItems[1].soldCount, 4);
  assert.equal(res.updatedMembers[0].lifetimeDebt, 94);
  assert.equal(res.updatedMembers[0].weeklyTally, 94);
});

test('computeOrderSwap supports same-item quantity edit, cross-member reassignment, and stock validation', () => {
  const storeItems: StoreItem[] = [
    {
      id: 'item-ic',
      name: 'Chocolate Crispy Stick',
      category: 'Ice Cream Products',
      description: 'Ice cream',
      price: 25,
      stock: 4,
      icon: '🍦',
      fund: 'Ice Cream',
      soldCount: 1,
      salesValue: 25,
    },
  ];
  const members: Member[] = [
    {
      id: 'mem-1',
      name: 'Adolfo, Lennard Tura',
      weeklyTally: 25,
      lifetimeDebt: 25,
      storeDebt: 0,
      iceCreamDebt: 25,
      creditLimit: 1000,
    },
    {
      id: 'mem-2',
      name: 'Camilo, Mark',
      weeklyTally: 40,
      lifetimeDebt: 40,
      storeDebt: 40,
      iceCreamDebt: 0,
      creditLimit: 1000,
    },
  ];
  const order: OrderTransaction = {
    id: 'ord-2',
    memberId: 'mem-1',
    memberName: 'Adolfo, Lennard Tura',
    items: [
      {
        name: 'Chocolate Crispy Stick',
        quantity: 1,
        price: 25,
        icon: '🍦',
        category: 'Ice Cream Products',
        fund: 'Ice Cream',
      },
    ],
    totalAmount: 25,
    timestamp: '2026-12-01 11:00:00',
    date: '2026-12-01',
    fund: 'Ice Cream',
  };

  // Update quantity from 1 -> 3 and reassign buyer to mem-2
  const res = computeOrderSwap({
    order,
    itemIndex: 0,
    newStoreItem: storeItems[0],
    newQuantity: 3,
    storeItems,
    members,
    newMemberId: 'mem-2',
  });

  assert.equal(res.updatedOrder.totalAmount, 75);
  assert.equal(res.updatedOrder.memberId, 'mem-2');
  assert.equal(res.updatedStoreItems[0].stock, 2); // 4 + 1 - 3 = 2
  assert.equal(res.updatedStoreItems[0].soldCount, 3);
  assert.equal(res.updatedMembers[0].lifetimeDebt, 0); // mem-1 cleared
  assert.equal(res.updatedMembers[1].storeDebt, 40);
  assert.equal(res.updatedMembers[1].iceCreamDebt, 75);
  assert.equal(res.updatedMembers[1].lifetimeDebt, 115);

  // Insufficient stock check (max available is 4 + 1 = 5)
  assert.throws(
    () =>
      computeOrderSwap({
        order,
        itemIndex: 0,
        newStoreItem: storeItems[0],
        newQuantity: 6,
        storeItems,
        members,
      }),
    /Insufficient stock/
  );
});

import {
  calculateSemesterTransparencySummary,
  sanitizeSemesterTransparencyState,
} from './canteenUtils';
import { INITIAL_SEMESTER_TRANSPARENCY } from '../data/smscData';

test('calculateSemesterTransparencySummary reproduces exact 10/30-11/30/2026 running balances and cash count', () => {
  const summary = calculateSemesterTransparencySummary(INITIAL_SEMESTER_TRANSPARENCY);

  // Opening balances
  assert.equal(INITIAL_SEMESTER_TRANSPARENCY.lastSemesterTotalDebt, 14396);
  assert.equal(INITIAL_SEMESTER_TRANSPARENCY.pastCounterCoins, 2000);
  assert.equal(summary.openingCashOnHand, 19163);

  // Step-by-step purchase cascade
  assert.equal(summary.rows.length, 5);
  assert.equal(summary.rows[0].title, 'First Purchase');
  assert.equal(summary.rows[0].runningBalance, 12437); // 19,163 - 6,726
  assert.equal(summary.rows[1].title, 'Softdrinks Purchase');
  assert.equal(summary.rows[1].runningBalance, 4627); // 12,437 - 7,810
  assert.equal(summary.rows[2].title, 'New Receipt Purchase');
  assert.equal(summary.rows[2].runningBalance, 2714); // 4,627 - 1,913
  assert.equal(summary.rows[3].title, 'Drinks Purchased');
  assert.equal(summary.rows[3].runningBalance, 770); // 2,714 - 1,944
  assert.equal(summary.purchaseRemainingBeforeDrinksIncome, 770);

  // Drinks Income (+2,304 from -1,944 batch = +360 net profit)
  assert.equal(summary.rows[4].title, 'Drinks Income');
  assert.equal(summary.rows[4].runningBalance, 3074); // 770 + 2,304
  assert.equal(summary.drinksPurchaseCost, 1944);
  assert.equal(summary.drinksIncomeAmount, 2304);
  assert.equal(summary.drinksNetProfit, 360);

  // 11/30/26 Collections: 4,616 + 5,203 = 9,819
  assert.equal(summary.collectionsCombined, 9819);

  // 11/30/26 Physical Cash Count: (3600+3500+3000+2500 = 12,600) + (1000+1000 = 2,000) = 14,600
  assert.equal(summary.cashBundlesCounterSubtotal, 12600);
  assert.equal(summary.cashBundlesReserveSubtotal, 2000);
  assert.equal(summary.totalCashOnHandClosing, 14600);

  // 11/30/26 Debt Remaining: 9,192 Past + 9,819 Present = 19,011
  assert.equal(summary.totalDebtRemainingClosing, 19011);
});

test('calculateSemesterTransparencySummary & sanitizeSemesterTransparencyState handle dynamic updates safely', () => {
  const modified = sanitizeSemesterTransparencyState(
    {
      ...INITIAL_SEMESTER_TRANSPARENCY,
      cashFlowEntries: [
        ...INITIAL_SEMESTER_TRANSPARENCY.cashFlowEntries,
        {
          id: 'cf-new',
          date: '12/01/26',
          title: 'Ice Restock',
          category: 'purchase',
          amount: -500,
          note: 'Extra ice supply',
        },
      ],
      cashBundlesNov30: [
        ...INITIAL_SEMESTER_TRANSPARENCY.cashBundlesNov30,
        { id: 'cb-7', label: 'Extra Bundle', group: 'counter', amount: 400 },
      ],
    },
    INITIAL_SEMESTER_TRANSPARENCY
  );

  const summary = calculateSemesterTransparencySummary(modified);
  assert.equal(summary.rows[5].runningBalance, 2574); // 3,074 - 500
  assert.equal(summary.closingOperatingCash, 2574);
  assert.equal(summary.cashBundlesCounterSubtotal, 13000);
  assert.equal(summary.totalCashOnHandClosing, 15000);
});

import { filterCommunityUsers, isPrimaryAdminEmail } from './canteenUtils';
import type { AppUserProfile } from '../types/canteen';

test('isPrimaryAdminEmail strictly matches sole owner email case-insensitively', () => {
  assert.equal(isPrimaryAdminEmail('ajohnartstil@gmail.com'), true);
  assert.equal(isPrimaryAdminEmail('  AJOHNARTSTIL@GMAIL.COM  '), true);
  assert.equal(isPrimaryAdminEmail('co-admin@gmail.com'), false);
  assert.equal(isPrimaryAdminEmail(null), false);
  assert.equal(isPrimaryAdminEmail(undefined), false);
});

test('filterCommunityUsers filters logged-in Google users by role, name, email, and linked seminarian', () => {
  const users: AppUserProfile[] = [
    {
      id: 1,
      uid: 'uid-owner',
      email: 'ajohnartstil@gmail.com',
      displayName: 'Fr. John',
      photoUrl: '',
      role: 'admin',
      linkedMemberId: null,
    },
    {
      id: 2,
      uid: 'uid-helper',
      email: 'helper@gmail.com',
      displayName: 'Mark Helper',
      photoUrl: '',
      role: 'admin',
      linkedMemberId: 'mem-2',
    },
    {
      id: 3,
      uid: 'uid-customer',
      email: 'lennard@gmail.com',
      displayName: 'Lennard',
      photoUrl: '',
      role: 'member',
      linkedMemberId: 'mem-1',
    },
  ];
  const memberNameById = new Map([
    ['mem-1', 'Adolfo, Lennard Tura'],
    ['mem-2', 'Camilo, Mark'],
  ]);

  assert.equal(filterCommunityUsers(users, { roleFilter: 'all' }).length, 3);
  assert.equal(filterCommunityUsers(users, { roleFilter: 'admin' }).length, 2);
  assert.equal(filterCommunityUsers(users, { roleFilter: 'member' }).length, 1);
  assert.equal(
    filterCommunityUsers(users, { query: 'adolfo', memberNameById }).map((u) => u.uid)[0],
    'uid-customer'
  );
  assert.equal(
    filterCommunityUsers(users, { query: 'helper@gmail', memberNameById }).map((u) => u.uid)[0],
    'uid-helper'
  );
});

import { computeMemberStatement, buildRestockShoppingList } from './canteenUtils';
import type { SettlementRecord } from '../types/canteen';

test('computeMemberStatement calculates Store/IC split, headroom, top items, and Past Sem linkage', () => {
  const member = INITIAL_MEMBERS[0]; // Adolfo, Lennard Tura
  const sampleOrders: OrderTransaction[] = [
    {
      id: 'ord-st-1',
      memberId: member.id,
      memberName: member.name,
      items: [
        { name: 'Royal Tru-Orange', quantity: 2, price: 20, icon: '🍊', category: 'Soft Drinks' },
      ],
      totalAmount: 40,
      timestamp: '2026-12-01 12:00:00',
      date: '2026-12-01',
    },
    {
      id: 'ord-st-2',
      memberId: member.id,
      memberName: member.name,
      items: [
        { name: 'Royal Tru-Orange', quantity: 1, price: 20, icon: '🍊', category: 'Soft Drinks' },
        { name: 'Chuckie 110ml', quantity: 1, price: 15, icon: '🍫', category: 'Bottled Drinks' },
      ],
      totalAmount: 35,
      timestamp: '2026-12-02 09:00:00',
      date: '2026-12-02',
    },
  ];
  const sampleSettlements: SettlementRecord[] = [
    {
      id: 'stl-st-1',
      memberId: member.id,
      memberName: member.name,
      fund: 'Store',
      details: 'Counter cash',
      amount: 25,
      timestamp: '2026-12-02 10:00:00',
      date: '2026-12-02',
    },
  ];

  const statement = computeMemberStatement({
    member: { ...member, storeDebt: 50, iceCreamDebt: 15, lifetimeDebt: 65, creditLimit: 1000 },
    orders: sampleOrders,
    settlements: sampleSettlements,
    pastLedger: DEBT_COLLECTION_NOV11,
  });

  assert.equal(statement.storeDebt, 50);
  assert.equal(statement.iceCreamDebt, 15);
  assert.equal(statement.lifetimeDebt, 65);
  assert.equal(statement.headroom, 935);
  assert.equal(statement.totalPurchased, 75);
  assert.equal(statement.totalSettled, 25);
  assert.equal(statement.recentOrders[0].id, 'ord-st-2'); // descending
  assert.equal(statement.topItems[0].name, 'Royal Tru-Orange');
  assert.equal(statement.topItems[0].quantity, 3);
  assert.ok(statement.pastSemEntry);
  assert.ok(statement.statementText.includes('SMSC COMMUNITY CANTEEN — CHIT STATEMENT'));
});

test('buildRestockShoppingList prioritizes out-of-stock items and generates clipboard checklist', () => {
  const sampleCatalog: StoreItem[] = [
    {
      id: 's-1',
      name: 'C2 Apple 355ml',
      category: 'Bottled Drinks',
      description: 'Bottled tea',
      price: 25,
      stock: 3,
      soldCount: 15,
      icon: '🍏',
    },
    {
      id: 's-2',
      name: 'SkyFlakes Crackers',
      category: 'Chichirya',
      description: 'Crackers',
      price: 10,
      stock: 0,
      soldCount: 25,
      icon: '🍘',
    },
    {
      id: 's-3',
      name: 'Coca-Cola Mismo',
      category: 'Soft Drinks',
      description: 'Soda',
      price: 22,
      stock: 18,
      soldCount: 30,
      icon: '🥤',
    },
  ];

  const summary = buildRestockShoppingList(sampleCatalog, 4);
  assert.equal(summary.items.length, 2);
  assert.equal(summary.outOfStockCount, 1);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.items[0].name, 'SkyFlakes Crackers'); // out of stock first
  assert.equal(summary.items[0].suggestedBuyQty, 24); // sold >= 20 -> target 24
  assert.equal(summary.items[1].suggestedBuyQty, 12); // sold >= 10 -> target 15, stock 3 -> +12
  assert.equal(summary.totalSuggestedUnits, 36);
  assert.ok(summary.clipboardText.includes('SkyFlakes Crackers'));
  assert.ok(!summary.clipboardText.includes('Coca-Cola Mismo'));
});



