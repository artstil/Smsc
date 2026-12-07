import type {
  CartItem,
  CashDenomination,
  CategorySalesSummary,
  CohortDebtEntry,
  CohortGroup,
  DailyLedgerDayGroup,
  DailyLedgerEntry,
  FundType,
  IceCreamBudgetRow,
  Member,
  OrderTransaction,
  PastPresentEverydayRow,
  PastPresentEverydayTrack,
  PastSemesterPaymentLog,
  SemesterCashFlowEntry,
  SemesterTransparencyState,
  SettlementRecord,
  StoreItem,
} from '../types/canteen';

/**
 * Format PHP currency (e.g. 85 -> "₱85.00", -47 -> "-₱47.00")
 */
export function formatPeso(amount: number, showDecimals: boolean = true): string {
  const isNeg = amount < 0;
  const absVal = Math.abs(amount);
  const formatted = showDecimals
    ? absVal.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : Math.round(absVal).toLocaleString('en-PH');
  return `${isNeg ? '-' : ''}₱${formatted}`;
}

/**
 * Calculate total charge for items in cart
 */
export function calculateCartTotal(cart: CartItem[]): number {
  return cart.reduce((sum, item) => sum + item.item.price * item.quantity, 0);
}

/**
 * Compute aggregate sales by category from completed orders
 */
export function calculateCategorySales(orders: OrderTransaction[]): CategorySalesSummary[] {
  const map = new Map<string, { revenue: number; itemCount: number }>();

  let totalSales = 0;

  for (const order of orders) {
    for (const item of order.items) {
      const cat = item.category || 'Other';
      const existing = map.get(cat) || { revenue: 0, itemCount: 0 };
      const itemRev = item.price * item.quantity;
      existing.revenue += itemRev;
      existing.itemCount += item.quantity;
      totalSales += itemRev;
      map.set(cat, existing);
    }
  }

  const results: CategorySalesSummary[] = [];
  for (const [category, data] of map.entries()) {
    results.push({
      category,
      revenue: data.revenue,
      itemCount: data.itemCount,
      percentage: totalSales > 0 ? (data.revenue / totalSales) * 100 : 0,
    });
  }

  results.sort((a, b) => b.revenue - a.revenue);
  return results;
}

/**
 * Generate CSV matching export format:
 * Seminarian Name,Weekly Total (PHP),Lifetime Balance (PHP)
 */
export function exportTransparencyCSV(members: Member[]): string {
  const header = 'Seminarian Name,Weekly Total (PHP)';
  const rows = members
    .filter((m) => m.weeklyTally !== 0 || m.lifetimeDebt > 0 || m.name.includes('Adolfo'))
    .map((m) => `"${m.name}",${m.weeklyTally}`);

  if (rows.length === 0) {
    return `${header}\n"Adolfo, Lennard Tura",0`;
  }

  return [header, ...rows].join('\n');
}

/**
 * Get account standing status based on credit ceiling (backward-compatible Admin check)
 */
export function getStandingStatus(
  debt: number,
  limit: number = 1000
): { label: string; color: string; badgeClass: string; isBlocked: boolean } {
  if (debt >= limit) {
    return {
      label: 'LIMIT BREACHED (BLOCKED)',
      color: 'red',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
      isBlocked: true,
    };
  }
  if (debt >= 800) {
    return {
      label: 'WARNING (>=₱800)',
      color: 'amber',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
      isBlocked: false,
    };
  }
  return {
    label: 'GOOD STANDING',
    color: 'emerald',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    isBlocked: false,
  };
}

/**
 * Weekly Audit Sheet standing thresholds matching SMSC-Ledger-Report-2026-12-01.pdf
 * >= limit -> Limit Breached | >= 400 -> Warning Level | < 400 -> Active Standing
 */
export function getAuditStandingStatus(
  debt: number,
  limit: number = 1000,
  warningAt: number = 400
): { label: string; badgeClass: string; textClass: string; isBlocked: boolean; isWarning: boolean } {
  if (debt >= limit) {
    return {
      label: 'Limit Breached',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
      textClass: 'text-rose-700',
      isBlocked: true,
      isWarning: false,
    };
  }
  if (debt >= warningAt) {
    return {
      label: 'Warning Level',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
      textClass: 'text-[#B46924]',
      isBlocked: false,
      isWarning: true,
    };
  }
  return {
    label: 'Active Standing',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    textClass: 'text-emerald-700',
    isBlocked: false,
    isWarning: false,
  };
}

/**
 * Calculate total cash on hand from bill and coin denominations
 */
export function calculateDenominationTotal(denominations: CashDenomination[]): number {
  return denominations.reduce((sum, d) => sum + d.value * Math.max(0, d.count), 0);
}

/**
 * Compute Ministry on Finance liquidation and net profit/loss
 */
export function calculateLiquidationSummary(
  beginningCapital: number,
  endingInventory: number,
  totalDebts: number,
  cashOnHand: number
): { totalLiquidation: number; netProfit: number } {
  const totalLiquidation = endingInventory + totalDebts + cashOnHand;
  const netProfit = totalLiquidation - beginningCapital;
  return { totalLiquidation, netProfit };
}

/**
 * Compute totals across the Ice Cream Finance Budgeting rows
 */
export function calculateIceCreamBudgetTotals(rows: IceCreamBudgetRow[]): {
  totalCost: number;
  totalStocks: number;
  totalSales: number;
  totalNetProfit: number;
  marginPercent: number;
} {
  const totalCost = rows.reduce((s, r) => s + r.unitCost, 0);
  const totalStocks = rows.reduce((s, r) => s + r.pieces, 0);
  const totalSales = rows.reduce((s, r) => s + r.totalSales, 0);
  const totalNetProfit = rows.reduce((s, r) => s + r.netProfit, 0);
  const marginPercent = totalSales > 0 ? (totalNetProfit / totalSales) * 100 : 0;
  return { totalCost, totalStocks, totalSales, totalNetProfit, marginPercent };
}

/**
 * Compute Total Week Debt (positive 7-day net debt across members) matching Weekly Report PDF
 */
export function calculateTotalWeekDebt(members: Member[]): number {
  return members.reduce((sum, m) => sum + Math.max(0, m.weeklyTally), 0);
}

/**
 * Summarize Debt Collections by seminary cohort (original debt)
 */
export function calculateCohortDebtTotals(entries: CohortDebtEntry[]): {
  byCohort: Record<CohortGroup, number>;
  itemizedTotal: number;
} {
  const byCohort: Record<CohortGroup, number> = {
    'Pre-Theo': 0,
    'CS 1': 0,
    'CS 2': 0,
    'CS 3': 0,
    'CS 4': 0,
    Formators: 0,
  };
  let itemizedTotal = 0;
  for (const entry of entries) {
    byCohort[entry.cohort] = (byCohort[entry.cohort] || 0) + entry.amount;
    itemizedTotal += entry.amount;
  }
  return { byCohort, itemizedTotal };
}

/**
 * Compute detailed Past Semester Debt & Settlement Standing by Group
 */
export function calculatePastSemesterTotals(entries: CohortDebtEntry[]): {
  originalTotal: number;
  settledTotal: number;
  remainingTotal: number;
  paidPercent: number;
  byCohort: Record<CohortGroup, { count: number; original: number; settled: number; remaining: number }>;
} {
  const byCohort: Record<CohortGroup, { count: number; original: number; settled: number; remaining: number }> = {
    'Pre-Theo': { count: 0, original: 0, settled: 0, remaining: 0 },
    'CS 1': { count: 0, original: 0, settled: 0, remaining: 0 },
    'CS 2': { count: 0, original: 0, settled: 0, remaining: 0 },
    'CS 3': { count: 0, original: 0, settled: 0, remaining: 0 },
    'CS 4': { count: 0, original: 0, settled: 0, remaining: 0 },
    Formators: { count: 0, original: 0, settled: 0, remaining: 0 },
  };

  let originalTotal = 0;
  let settledTotal = 0;

  for (const e of entries) {
    const orig = e.amount;
    const paid = Math.min(orig, e.settled || 0);
    const rem = Math.max(0, orig - paid);
    originalTotal += orig;
    settledTotal += paid;
    const grp = byCohort[e.cohort];
    grp.count += 1;
    grp.original += orig;
    grp.settled += paid;
    grp.remaining += rem;
  }

  const remainingTotal = Math.max(0, originalTotal - settledTotal);
  const paidPercent = originalTotal > 0 ? (settledTotal / originalTotal) * 100 : 0;

  return { originalTotal, settledTotal, remainingTotal, paidPercent, byCohort };
}

/**
 * Compute Sold Pieces Tally & Stock Control KPIs
 */
export function calculateSoldPiecesSummary(items: StoreItem[]): {
  totalSold: number;
  storeSold: number;
  iceCreamSold: number;
  totalLiveStock: number;
  lowOutCount: number;
  accountedTotal: number;
  totalRestocked: number;
  totalSalesValue: number;
  activeSkuCount: number;
  totalSkuCount: number;
} {
  let totalSold = 0;
  let storeSold = 0;
  let iceCreamSold = 0;
  let totalLiveStock = 0;
  let lowOutCount = 0;
  let totalRestocked = 0;
  let totalSalesValue = 0;
  let activeSkuCount = 0;

  for (const item of items) {
    const sold = item.soldCount ?? 0;
    const restock = item.restockCount ?? 0;
    const salesVal = item.salesValue ?? sold * item.price;
    const isIceCream = item.fund === 'Ice Cream' || item.category === 'Ice Cream Products';

    totalSold += sold;
    if (isIceCream) {
      iceCreamSold += sold;
    } else {
      storeSold += sold;
    }
    totalLiveStock += item.stock;
    if (item.stock <= 4) {
      lowOutCount += 1;
    }
    totalRestocked += restock;
    totalSalesValue += salesVal;
    if (sold > 0) {
      activeSkuCount += 1;
    }
  }

  return {
    totalSold,
    storeSold,
    iceCreamSold,
    totalLiveStock,
    lowOutCount,
    accountedTotal: totalSold + totalLiveStock,
    totalRestocked,
    totalSalesValue,
    activeSkuCount,
    totalSkuCount: items.length,
  };
}

/**
 * Format YYYY-MM-DD into readable heading (e.g. "Tuesday, December 1, 2026")
 */
export function formatDateHeading(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Build Daily Transaction Ledger grouped by day matching SMSC-Daily-Transactions-All-Days-2026-12-01.pdf
 */
export function buildDailyLedger(
  orders: OrderTransaction[],
  settlements: SettlementRecord[],
  options?: {
    fundFilter?: 'All' | FundType;
    typeFilter?: 'all' | 'buy' | 'settlement';
    query?: string;
  }
): {
  days: DailyLedgerDayGroup[];
  totalRecords: number;
  totalPurchases: number;
  totalSettlements: number;
  netBalance: number;
} {
  const fundFilter = options?.fundFilter || 'All';
  const typeFilter = options?.typeFilter || 'all';
  const q = options?.query?.trim().toLowerCase() || '';

  const entries: DailyLedgerEntry[] = [];

  if (typeFilter !== 'settlement') {
    for (const o of orders) {
      const fund: FundType =
        o.fund ||
        (o.items.some((i) => i.category === 'Ice Cream Products') &&
        o.items.every((i) => i.category === 'Ice Cream Products')
          ? 'Ice Cream'
          : 'Store');
      if (fundFilter !== 'All' && fund !== fundFilter) continue;

      const particulars = o.items.map((it) => `${it.quantity}x ${it.name}`);
      if (q) {
        const hit =
          o.memberName.toLowerCase().includes(q) ||
          o.timestamp.toLowerCase().includes(q) ||
          particulars.some((p) => p.toLowerCase().includes(q));
        if (!hit) continue;
      }

      entries.push({
        id: o.id,
        date: o.date,
        time: o.timestamp.split(' ')[1] || '00:00:00',
        timestamp: o.timestamp,
        memberName: o.memberName,
        entryType: 'buy',
        fund,
        particulars,
        amount: o.totalAmount,
        orderRef: o,
      });
    }
  }

  if (typeFilter !== 'buy') {
    for (const s of settlements) {
      if (fundFilter !== 'All' && s.fund !== fundFilter) continue;
      if (q) {
        const hit =
          s.memberName.toLowerCase().includes(q) ||
          s.timestamp.toLowerCase().includes(q) ||
          s.details.toLowerCase().includes(q);
        if (!hit) continue;
      }

      entries.push({
        id: s.id,
        date: s.date,
        time: s.timestamp.split(' ')[1] || '00:00:00',
        timestamp: s.timestamp,
        memberName: s.memberName,
        entryType: 'settlement',
        fund: s.fund,
        particulars: [s.details],
        amount: s.amount,
        settlementRef: s,
      });
    }
  }

  // Group by date descending; inside each day sort chronologically ascending (#1, #2, ...) to match the printed PDF!
  const dayMap = new Map<string, DailyLedgerEntry[]>();
  for (const entry of entries) {
    const arr = dayMap.get(entry.date) || [];
    arr.push(entry);
    dayMap.set(entry.date, arr);
  }

  const sortedDates = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));

  let totalPurchases = 0;
  let totalSettlements = 0;

  const days: DailyLedgerDayGroup[] = sortedDates.map((date) => {
    const dayEntries = (dayMap.get(date) || []).sort((a, b) =>
      a.time.localeCompare(b.time)
    );
    let salesTotal = 0;
    let paidTotal = 0;
    for (const e of dayEntries) {
      if (e.entryType === 'buy') salesTotal += e.amount;
      else paidTotal += e.amount;
    }
    totalPurchases += salesTotal;
    totalSettlements += paidTotal;
    return {
      date,
      label: formatDateHeading(date),
      entries: dayEntries,
      salesTotal,
      paidTotal,
      netTotal: salesTotal - paidTotal,
    };
  });

  return {
    days,
    totalRecords: entries.length,
    totalPurchases,
    totalSettlements,
    netBalance: totalPurchases - totalSettlements,
  };
}

/**
 * Compute End-to-End Reconciliation across Current Store, Current Ice Cream, and Past Semester
 */
export function calculateEndToEndReconciliation(
  members: Member[],
  settlements: SettlementRecord[],
  pastLedger: CohortDebtEntry[]
): {
  currentStoreSettled: number;
  currentStoreSettledCount: number;
  currentIceCreamSettled: number;
  currentIceCreamSettledCount: number;
  currentStoreUnpaid: number;
  currentIceCreamUnpaid: number;
  pastSemSettled: number;
  pastSemOrig: number;
  pastSemRemaining: number;
  totalCashSettled: number;
  totalCommunityDebtRemaining: number;
  activeCurrentBalanceCount: number;
} {
  let currentStoreSettled = 0;
  let currentStoreSettledCount = 0;
  let currentIceCreamSettled = 0;
  let currentIceCreamSettledCount = 0;

  for (const s of settlements) {
    if (s.fund === 'Ice Cream') {
      currentIceCreamSettled += s.amount;
      currentIceCreamSettledCount += 1;
    } else {
      currentStoreSettled += s.amount;
      currentStoreSettledCount += 1;
    }
  }

  let currentStoreUnpaid = 0;
  let currentIceCreamUnpaid = 0;
  let activeCurrentBalanceCount = 0;

  for (const m of members) {
    const store = m.storeDebt ?? m.lifetimeDebt;
    const ic = m.iceCreamDebt ?? 0;
    currentStoreUnpaid += store;
    currentIceCreamUnpaid += ic;
    if (m.lifetimeDebt > 0) activeCurrentBalanceCount += 1;
  }

  const pastTotals = calculatePastSemesterTotals(pastLedger);

  const totalCashSettled =
    currentStoreSettled + currentIceCreamSettled + pastTotals.settledTotal;
  const totalCommunityDebtRemaining =
    currentStoreUnpaid + currentIceCreamUnpaid + pastTotals.remainingTotal;

  return {
    currentStoreSettled,
    currentStoreSettledCount,
    currentIceCreamSettled,
    currentIceCreamSettledCount,
    currentStoreUnpaid,
    currentIceCreamUnpaid,
    pastSemSettled: pastTotals.settledTotal,
    pastSemOrig: pastTotals.originalTotal,
    pastSemRemaining: pastTotals.remainingTotal,
    totalCashSettled,
    totalCommunityDebtRemaining,
    activeCurrentBalanceCount,
  };
}

export const PRIMARY_ADMIN_EMAIL = 'ajohnartstil@gmail.com';

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function getUserRoleFromEmail(email?: string | null): 'admin' | 'member' {
  return isPrimaryAdminEmail(email) ? 'admin' : 'member';
}

export function filterCommunityUsers(
  users: import('../types/canteen').AppUserProfile[],
  options?: {
    roleFilter?: 'all' | 'admin' | 'member';
    query?: string;
    memberNameById?: Map<string, string>;
  }
) {
  const roleFilter = options?.roleFilter || 'all';
  const q = (options?.query || '').trim().toLowerCase();
  const memberNameById = options?.memberNameById;

  return users.filter((u) => {
    if (roleFilter === 'admin' && u.role !== 'admin' && !isPrimaryAdminEmail(u.email)) {
      return false;
    }
    if (roleFilter === 'member' && (u.role === 'admin' || isPrimaryAdminEmail(u.email))) {
      return false;
    }
    if (!q) return true;
    const linkedName = u.linkedMemberId
      ? (memberNameById?.get(u.linkedMemberId) || u.linkedMemberId).toLowerCase()
      : '';
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      linkedName.includes(q)
    );
  });
}

export function buildTransparencyReportSummary(
  members: Member[],
  orders: OrderTransaction[],
  settlements: SettlementRecord[],
  pastLedger: CohortDebtEntry[]
) {
  const reconciliation = calculateEndToEndReconciliation(members, settlements, pastLedger);
  const categorySales = calculateCategorySales(orders);
  const pastTotals = calculatePastSemesterTotals(pastLedger);
  const debtors = [...members]
    .filter((m) => m.lifetimeDebt > 0)
    .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt);
  const totalSalesRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalPiecesSold = categorySales.reduce((sum, c) => sum + c.itemCount, 0);
  const totalBilledAndPast =
    reconciliation.totalCashSettled + reconciliation.totalCommunityDebtRemaining;
  const collectionRatePercent =
    totalBilledAndPast > 0 ? (reconciliation.totalCashSettled / totalBilledAndPast) * 100 : 0;

  return {
    reconciliation,
    categorySales,
    pastTotals,
    debtors,
    totalSalesRevenue,
    totalPiecesSold,
    collectionRatePercent,
  };
}

export function filterActionLogs(
  logs: import('../types/canteen').AppActionLog[],
  options?: {
    category?: 'all' | import('../types/canteen').AppActionCategory;
    query?: string;
  }
) {
  const cat = options?.category || 'all';
  const q = (options?.query || '').trim().toLowerCase();
  return logs.filter((log) => {
    if (cat !== 'all' && log.category !== cat) return false;
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q) ||
      log.targetName.toLowerCase().includes(q) ||
      log.actorEmail.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.timestamp.toLowerCase().includes(q)
    );
  });
}

export function exportActionLogsCSV(logs: import('../types/canteen').AppActionLog[]): string {
  const header = 'Timestamp,Category,Action,Actor Name,Actor Email,Target,Amount,Summary';
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [
      escape(l.timestamp),
      escape(l.category),
      escape(l.action),
      escape(l.actorName),
      escape(l.actorEmail),
      escape(l.targetName || ''),
      l.amount !== null && l.amount !== undefined ? String(l.amount) : '',
      escape(l.summary),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export interface OrderSwapComputation {
  updatedOrder: import('../types/canteen').OrderTransaction;
  updatedStoreItems: import('../types/canteen').StoreItem[];
  updatedMembers: import('../types/canteen').Member[];
  oldItemName: string;
  oldQuantity: number;
  oldUnitPrice: number;
  newItemName: string;
  newQuantity: number;
  newUnitPrice: number;
  priceDelta: number;
  oldMemberName: string;
  newMemberName: string;
  summary: string;
}

/**
 * Pure calculation for swapping/fixing a wrong item (and optionally quantity or buyer) in an order.
 * Restores stock/soldCount/salesValue on the old item, deducts on the new item, and adjusts member debt(s).
 */
export function computeOrderSwap(params: {
  order: import('../types/canteen').OrderTransaction;
  itemIndex: number;
  newStoreItem: import('../types/canteen').StoreItem;
  newQuantity: number;
  storeItems: import('../types/canteen').StoreItem[];
  members: import('../types/canteen').Member[];
  newMemberId?: string;
}): OrderSwapComputation {
  const { order, itemIndex, newStoreItem, storeItems, members } = params;
  const qty = Math.floor(params.newQuantity);

  if (itemIndex < 0 || itemIndex >= order.items.length) {
    throw new Error('Selected order item line not found.');
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Replacement quantity must be at least 1.');
  }

  const oldLine = order.items[itemIndex];
  const oldNorm = oldLine.name.trim().toLowerCase();
  const oldStoreItem = storeItems.find((s) => s.name.trim().toLowerCase() === oldNorm);
  const isSameCatalogItem = oldStoreItem ? oldStoreItem.id === newStoreItem.id : false;

  const availableAfterReturn = isSameCatalogItem
    ? newStoreItem.stock + oldLine.quantity
    : newStoreItem.stock;

  if (availableAfterReturn < qty) {
    throw new Error(
      `Insufficient stock for ${newStoreItem.name} (${availableAfterReturn} available).`
    );
  }

  const newItemFund: import('../types/canteen').FundType =
    newStoreItem.fund === 'Ice Cream' || newStoreItem.category === 'Ice Cream Products'
      ? 'Ice Cream'
      : 'Store';

  const replacementLine: import('../types/canteen').OrderItem = {
    name: newStoreItem.name,
    quantity: qty,
    price: Number(newStoreItem.price),
    icon: newStoreItem.icon,
    category: newStoreItem.category,
    fund: newItemFund,
  };

  const updatedItems = order.items.map((line, idx) =>
    idx === itemIndex ? replacementLine : line
  );

  const splitFunds = (items: import('../types/canteen').OrderItem[]) => {
    let storeSum = 0;
    let icSum = 0;
    for (const it of items) {
      const lineTotal = it.price * it.quantity;
      if (it.fund === 'Ice Cream' || it.category === 'Ice Cream Products') {
        icSum += lineTotal;
      } else {
        storeSum += lineTotal;
      }
    }
    return { storeSum, icSum, total: storeSum + icSum };
  };

  const oldSplit = splitFunds(order.items);
  const newSplit = splitFunds(updatedItems);
  const priceDelta = newSplit.total - oldSplit.total;

  const targetMemberId = params.newMemberId || order.memberId;
  const targetMember = members.find((m) => m.id === targetMemberId);
  const oldMember = members.find((m) => m.id === order.memberId);
  const resolvedMemberName = targetMember?.name || order.memberName;
  const isMemberChanged = Boolean(targetMember && targetMember.id !== order.memberId);

  const updatedOrder: import('../types/canteen').OrderTransaction = {
    ...order,
    memberId: targetMember?.id || order.memberId,
    memberName: resolvedMemberName,
    items: updatedItems,
    totalAmount: newSplit.total,
    fund: newSplit.icSum > 0 && newSplit.storeSum === 0 ? 'Ice Cream' : 'Store',
  };

  // Update store items cleanly (handling both same-item and cross-item swaps)
  const updatedStoreItems = storeItems.map((s) => {
    let stock = s.stock;
    let soldCount = s.soldCount ?? 0;
    let salesValue = s.salesValue ?? soldCount * s.price;

    if (oldStoreItem && s.id === oldStoreItem.id) {
      stock += oldLine.quantity;
      soldCount = Math.max(0, soldCount - oldLine.quantity);
      salesValue = Math.max(0, salesValue - oldLine.price * oldLine.quantity);
    }

    if (s.id === newStoreItem.id) {
      stock = Math.max(0, stock - qty);
      soldCount += qty;
      salesValue += Number(newStoreItem.price) * qty;
    }

    if (
      stock === s.stock &&
      soldCount === (s.soldCount ?? 0) &&
      salesValue === (s.salesValue ?? soldCount * s.price)
    ) {
      return s;
    }

    return {
      ...s,
      stock,
      soldCount,
      salesValue,
    };
  });

  // Update member balances accurately
  const updatedMembers = members.map((m) => {
    const curStore = m.storeDebt ?? m.lifetimeDebt;
    const curIc = m.iceCreamDebt ?? 0;

    if (!isMemberChanged && m.id === order.memberId) {
      const nextStore = Math.max(0, curStore + (newSplit.storeSum - oldSplit.storeSum));
      const nextIc = Math.max(0, curIc + (newSplit.icSum - oldSplit.icSum));
      return {
        ...m,
        storeDebt: nextStore,
        iceCreamDebt: nextIc,
        lifetimeDebt: nextStore + nextIc,
        weeklyTally: m.weeklyTally + priceDelta,
      };
    }

    if (isMemberChanged && m.id === order.memberId) {
      const nextStore = Math.max(0, curStore - oldSplit.storeSum);
      const nextIc = Math.max(0, curIc - oldSplit.icSum);
      return {
        ...m,
        storeDebt: nextStore,
        iceCreamDebt: nextIc,
        lifetimeDebt: nextStore + nextIc,
        weeklyTally: m.weeklyTally - oldSplit.total,
      };
    }

    if (isMemberChanged && targetMember && m.id === targetMember.id) {
      const nextStore = Math.max(0, curStore + newSplit.storeSum);
      const nextIc = Math.max(0, curIc + newSplit.icSum);
      return {
        ...m,
        storeDebt: nextStore,
        iceCreamDebt: nextIc,
        lifetimeDebt: nextStore + nextIc,
        weeklyTally: m.weeklyTally + newSplit.total,
      };
    }

    return m;
  });

  const deltaLabel =
    priceDelta === 0
      ? 'even swap'
      : priceDelta > 0
      ? `+₱${priceDelta.toFixed(2)}`
      : `-₱${Math.abs(priceDelta).toFixed(2)}`;

  const buyerMove = isMemberChanged
    ? ` · Reassigned ${oldMember?.name || order.memberName} -> ${resolvedMemberName}`
    : '';

  const summary = `Swapped ${oldLine.quantity}x ${oldLine.name} -> ${qty}x ${newStoreItem.name} (${deltaLabel})${buyerMove} for ${resolvedMemberName}`;

  return {
    updatedOrder,
    updatedStoreItems,
    updatedMembers,
    oldItemName: oldLine.name,
    oldQuantity: oldLine.quantity,
    oldUnitPrice: oldLine.price,
    newItemName: newStoreItem.name,
    newQuantity: qty,
    newUnitPrice: Number(newStoreItem.price),
    priceDelta,
    oldMemberName: oldMember?.name || order.memberName,
    newMemberName: resolvedMemberName,
    summary,
  };
}

export interface ComputedCashFlowRow extends SemesterCashFlowEntry {
  runningBalance: number;
}

export interface SemesterTransparencySummary {
  rows: ComputedCashFlowRow[];
  openingCashOnHand: number;
  closingOperatingCash: number;
  totalPurchasesOutflow: number;
  totalIncomeInflow: number;
  purchaseRemainingBeforeDrinksIncome: number;
  drinksPurchaseCost: number;
  drinksIncomeAmount: number;
  drinksNetProfit: number;
  collectionsCombined: number;
  cashBundlesCounterSubtotal: number;
  cashBundlesReserveSubtotal: number;
  totalCashOnHandClosing: number;
  totalDebtRemainingClosing: number;
  expectedCashCombinedWithCollections: number;
}

/**
 * Pure step-by-step cash flow & reconciliation math for Current Semester Transparency.
 * Preserves exact cascade: 19,163 -> 12,437 -> 4,627 -> 2,714 -> 770 -> +2,304 (3,074)
 */
export function calculateSemesterTransparencySummary(
  state: SemesterTransparencyState
): SemesterTransparencySummary {
  let running = Number(state.openingCashOnHand) || 0;
  let totalPurchasesOutflow = 0;
  let totalIncomeInflow = 0;
  let drinksPurchaseCost = 0;
  let drinksIncomeAmount = 0;

  const rows: ComputedCashFlowRow[] = state.cashFlowEntries.map((entry) => {
    const amt = Number(entry.amount) || 0;
    running += amt;
    if (amt < 0) {
      totalPurchasesOutflow += Math.abs(amt);
    } else if (amt > 0) {
      totalIncomeInflow += amt;
    }

    const lowerTitle = entry.title.toLowerCase();
    if (lowerTitle.includes('drinks purchased') && amt < 0) {
      drinksPurchaseCost += Math.abs(amt);
    } else if (lowerTitle.includes('drinks income') && amt > 0) {
      drinksIncomeAmount += amt;
    }

    return {
      ...entry,
      runningBalance: running,
    };
  });

  const purchaseRemainingBeforeDrinksIncome =
    (Number(state.openingCashOnHand) || 0) - totalPurchasesOutflow;

  const drinksNetProfit = drinksIncomeAmount - drinksPurchaseCost;

  const collectionsCombined =
    (Number(state.collectionsAsOfNov30.currentDebtSettled) || 0) +
    (Number(state.collectionsAsOfNov30.pastDebtSettled) || 0);

  let cashBundlesCounterSubtotal = 0;
  let cashBundlesReserveSubtotal = 0;
  for (const b of state.cashBundlesNov30) {
    const val = Math.max(0, Number(b.amount) || 0);
    if (b.group === 'coins_reserve') {
      cashBundlesReserveSubtotal += val;
    } else {
      cashBundlesCounterSubtotal += val;
    }
  }
  const totalCashOnHandClosing = cashBundlesCounterSubtotal + cashBundlesReserveSubtotal;

  const totalDebtRemainingClosing =
    (Number(state.debtRemainingNov30.pastSemesterRemaining) || 0) +
    (Number(state.debtRemainingNov30.presentSemesterRemaining) || 0);

  const expectedCashCombinedWithCollections =
    running + collectionsCombined + (Number(state.pastCounterCoins) || 0);

  return {
    rows,
    openingCashOnHand: Number(state.openingCashOnHand) || 0,
    closingOperatingCash: running,
    totalPurchasesOutflow,
    totalIncomeInflow,
    purchaseRemainingBeforeDrinksIncome,
    drinksPurchaseCost,
    drinksIncomeAmount,
    drinksNetProfit,
    collectionsCombined,
    cashBundlesCounterSubtotal,
    cashBundlesReserveSubtotal,
    totalCashOnHandClosing,
    totalDebtRemainingClosing,
    expectedCashCombinedWithCollections,
  };
}

/**
 * Validate and sanitize incoming SemesterTransparencyState payloads before persisting
 */
export function sanitizeSemesterTransparencyState(
  raw: unknown,
  fallback: SemesterTransparencyState
): SemesterTransparencyState {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const str = (val: unknown, def: string, maxLen = 140) =>
    typeof val === 'string' && val.trim() ? val.trim().slice(0, maxLen) : def;
  const num = (val: unknown, def: number, min = -10_000_000, max = 10_000_000) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };

  const cashFlowEntries: SemesterCashFlowEntry[] = Array.isArray(obj.cashFlowEntries)
    ? obj.cashFlowEntries
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .slice(0, 100)
        .map((e, idx) => {
          const catRaw = e.category;
          const category: SemesterCashFlowEntry['category'] =
            catRaw === 'income' || catRaw === 'collection' ? catRaw : 'purchase';
          return {
            id: str(e.id, `cf-${Date.now()}-${idx}`, 60),
            date: str(e.date, fallback.asOfClosingDate, 30),
            title: str(e.title, 'Ledger Entry', 100),
            category,
            amount: num(e.amount, 0),
            note: typeof e.note === 'string' ? e.note.trim().slice(0, 200) : undefined,
          };
        })
    : fallback.cashFlowEntries;

  const cashBundlesNov30 = Array.isArray(obj.cashBundlesNov30)
    ? obj.cashBundlesNov30
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .slice(0, 40)
        .map((b, idx) => ({
          id: str(b.id, `cb-${Date.now()}-${idx}`, 60),
          label: str(b.label, `Bundle ${idx + 1}`, 80),
          group: (b.group === 'coins_reserve' ? 'coins_reserve' : 'counter') as
            | 'counter'
            | 'coins_reserve',
          amount: num(b.amount, 0, 0),
        }))
    : fallback.cashBundlesNov30;

  const colRaw =
    obj.collectionsAsOfNov30 && typeof obj.collectionsAsOfNov30 === 'object'
      ? (obj.collectionsAsOfNov30 as Record<string, unknown>)
      : {};
  const debtRaw =
    obj.debtRemainingNov30 && typeof obj.debtRemainingNov30 === 'object'
      ? (obj.debtRemainingNov30 as Record<string, unknown>)
      : {};

  return {
    semesterLabel: str(obj.semesterLabel, fallback.semesterLabel, 140),
    asOfOpeningDate: str(obj.asOfOpeningDate, fallback.asOfOpeningDate, 30),
    asOfClosingDate: str(obj.asOfClosingDate, fallback.asOfClosingDate, 30),
    lastSemesterTotalDebt: num(obj.lastSemesterTotalDebt, fallback.lastSemesterTotalDebt, 0),
    pastCounterCoins: num(obj.pastCounterCoins, fallback.pastCounterCoins, 0),
    openingCashOnHand: num(obj.openingCashOnHand, fallback.openingCashOnHand, 0),
    cashFlowEntries,
    collectionsAsOfNov30: {
      currentDebtSettled: num(
        colRaw.currentDebtSettled,
        fallback.collectionsAsOfNov30.currentDebtSettled,
        0
      ),
      pastDebtSettled: num(colRaw.pastDebtSettled, fallback.collectionsAsOfNov30.pastDebtSettled, 0),
    },
    cashBundlesNov30,
    debtRemainingNov30: {
      pastSemesterRemaining: num(
        debtRaw.pastSemesterRemaining,
        fallback.debtRemainingNov30.pastSemesterRemaining,
        0
      ),
      presentSemesterRemaining: num(
        debtRaw.presentSemesterRemaining,
        fallback.debtRemainingNov30.presentSemesterRemaining,
        0
      ),
    },
  };
}

export interface MemberStatementSummary {
  member: Member;
  storeDebt: number;
  iceCreamDebt: number;
  lifetimeDebt: number;
  creditLimit: number;
  headroom: number;
  utilizationPercent: number;
  isLimitBreached: boolean;
  isWarningLevel: boolean;
  totalPurchased: number;
  totalSettled: number;
  ordersCount: number;
  settlementsCount: number;
  recentOrders: OrderTransaction[];
  recentSettlements: SettlementRecord[];
  pastSemEntry: (CohortDebtEntry & { remaining: number }) | null;
  topItems: Array<{ name: string; icon: string; quantity: number; spend: number }>;
  statementText: string;
}

/**
 * Pure computation of an individual seminarian's itemized chit statement,
 * purchase/settlement history, credit headroom, and Past Semester linkage.
 */
export function computeMemberStatement(params: {
  member: Member;
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastLedger: CohortDebtEntry[];
}): MemberStatementSummary {
  const { member, orders, settlements, pastLedger } = params;
  const memberNameLower = member.name.trim().toLowerCase();
  const memberSurname = member.name.split(',')[0].trim().toLowerCase();

  const recentOrders = orders
    .filter(
      (o) =>
        o.memberId === member.id ||
        o.memberName.trim().toLowerCase() === memberNameLower
    )
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const recentSettlements = settlements
    .filter(
      (s) =>
        (s.memberId && s.memberId === member.id) ||
        s.memberName.trim().toLowerCase() === memberNameLower
    )
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  let totalPurchased = 0;
  const itemTally = new Map<
    string,
    { name: string; icon: string; quantity: number; spend: number }
  >();
  for (const o of recentOrders) {
    totalPurchased += Number(o.totalAmount) || 0;
    for (const line of o.items) {
      const prev = itemTally.get(line.name) || {
        name: line.name,
        icon: line.icon || '🛒',
        quantity: 0,
        spend: 0,
      };
      prev.quantity += line.quantity;
      prev.spend += line.price * line.quantity;
      itemTally.set(line.name, prev);
    }
  }

  const totalSettled = recentSettlements.reduce(
    (sum, s) => sum + (Number(s.amount) || 0),
    0
  );

  const matchedPast =
    pastLedger.find((e) => {
      const eLower = e.name.trim().toLowerCase();
      return eLower === memberSurname || memberNameLower.startsWith(eLower);
    }) || null;

  const pastSemEntry = matchedPast
    ? {
        ...matchedPast,
        remaining: Math.max(
          0,
          Number(matchedPast.amount) - Number(matchedPast.settled || 0)
        ),
      }
    : null;

  const storeDebt = Number(member.storeDebt ?? member.lifetimeDebt) || 0;
  const iceCreamDebt = Number(member.iceCreamDebt ?? 0) || 0;
  const lifetimeDebt = Number(member.lifetimeDebt) || 0;
  const creditLimit = Math.max(1, Number(member.creditLimit) || 1000);
  const headroom = Math.max(0, creditLimit - lifetimeDebt);
  const utilizationPercent = Math.min(100, Math.max(0, (lifetimeDebt / creditLimit) * 100));

  const topItems = Array.from(itemTally.values())
    .sort((a, b) => b.quantity - a.quantity || b.spend - a.spend)
    .slice(0, 5);

  const lines: string[] = [
    `SMSC COMMUNITY CANTEEN — CHIT STATEMENT`,
    `Account: ${member.name}`,
    `Current Balance: ${formatPeso(lifetimeDebt)} (Store ${formatPeso(storeDebt)} | Ice Cream ${formatPeso(iceCreamDebt)})`,
    `Credit Limit: ${formatPeso(creditLimit, false)} · Remaining Headroom: ${formatPeso(headroom)}`,
    `7-Day Weekly Tally: ${formatPeso(member.weeklyTally)}`,
    `Total Recorded Purchases (${recentOrders.length}): ${formatPeso(totalPurchased)}`,
    `Total Recorded Settlements (${recentSettlements.length}): ${formatPeso(totalSettled)}`,
  ];
  if (pastSemEntry && pastSemEntry.amount > 0) {
    lines.push(
      `Past Semester (${pastSemEntry.cohort}): Remaining ${formatPeso(pastSemEntry.remaining)} of ${formatPeso(pastSemEntry.amount)}`
    );
  }
  if (recentOrders.length > 0) {
    lines.push('', 'Recent Purchases:');
    for (const o of recentOrders.slice(0, 8)) {
      const desc = o.items.map((it) => `${it.quantity}x ${it.name}`).join(', ');
      lines.push(`- ${o.timestamp}: ${desc} (${formatPeso(o.totalAmount)})`);
    }
  }

  return {
    member,
    storeDebt,
    iceCreamDebt,
    lifetimeDebt,
    creditLimit,
    headroom,
    utilizationPercent,
    isLimitBreached: lifetimeDebt >= creditLimit,
    isWarningLevel: lifetimeDebt >= 400 && lifetimeDebt < creditLimit,
    totalPurchased,
    totalSettled,
    ordersCount: recentOrders.length,
    settlementsCount: recentSettlements.length,
    recentOrders,
    recentSettlements,
    pastSemEntry,
    topItems,
    statementText: lines.join('\n'),
  };
}

export interface RestockShoppingItem {
  id: string;
  name: string;
  category: string;
  fund: FundType;
  icon: string;
  currentStock: number;
  soldCount: number;
  suggestedBuyQty: number;
  unitRetailPrice: number;
}

export interface RestockShoppingListSummary {
  items: RestockShoppingItem[];
  outOfStockCount: number;
  lowStockCount: number;
  totalSuggestedUnits: number;
  clipboardText: string;
}

/**
 * Pure generator for a prioritized canteen grocery/supplier restock checklist
 * covering all SKUs at or below the low-stock threshold.
 */
export function buildRestockShoppingList(
  storeItems: StoreItem[],
  threshold: number = 4
): RestockShoppingListSummary {
  const safeThreshold = Math.max(0, Math.floor(threshold));
  const candidates = storeItems
    .filter((item) => item.stock <= safeThreshold)
    .sort(
      (a, b) =>
        a.stock - b.stock ||
        (b.soldCount ?? 0) - (a.soldCount ?? 0) ||
        a.name.localeCompare(b.name)
    );

  let outOfStockCount = 0;
  let lowStockCount = 0;
  let totalSuggestedUnits = 0;

  const items: RestockShoppingItem[] = candidates.map((item) => {
    if (item.stock <= 0) outOfStockCount += 1;
    else lowStockCount += 1;

    const sold = item.soldCount ?? 0;
    const targetLevel = sold >= 20 ? 24 : sold >= 10 ? 15 : 12;
    const suggestedBuyQty = Math.max(1, targetLevel - Math.max(0, item.stock));
    totalSuggestedUnits += suggestedBuyQty;

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      fund:
        item.fund ||
        (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
      icon: item.icon,
      currentStock: item.stock,
      soldCount: sold,
      suggestedBuyQty,
      unitRetailPrice: item.price,
    };
  });

  const textLines: string[] = [
    `SMSC CANTEEN RESTOCK LIST (${items.length} SKUs <= ${safeThreshold} pcs)`,
    `Out of Stock: ${outOfStockCount} · Low Stock: ${lowStockCount} · Suggested Buy: ${totalSuggestedUnits} pcs`,
    '',
    ...items.map(
      (it, idx) =>
        `${idx + 1}. [ ] ${it.name} (${it.category}) — Left: ${it.currentStock}, Buy +${it.suggestedBuyQty} pcs`
    ),
  ];

  return {
    items,
    outOfStockCount,
    lowStockCount,
    totalSuggestedUnits,
    clipboardText: textLines.join('\n'),
  };
}

function formatShortEverydayDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Pure chronological Past & Present Everyday Tracking Record builder.
 * Walks every active day from earliest to latest, tracking Present Store/Ice Cream chits
 * alongside Past Semester (Nov 11) collections and running outstanding balances.
 */
export function buildPastPresentEverydayTrack(
  orders: OrderTransaction[],
  settlements: SettlementRecord[],
  pastLedger: CohortDebtEntry[],
  pastLogs: PastSemesterPaymentLog[]
): PastPresentEverydayTrack {
  const pastTotals = calculatePastSemesterTotals(pastLedger);
  const pastSemOrig = pastTotals.originalTotal;

  interface DayAccumulator {
    storeBuys: number;
    storePaid: number;
    pastSemPaid: number;
    ordersCount: number;
    settlementsCount: number;
    pastSemCount: number;
  }

  const byDate = new Map<string, DayAccumulator>();
  const ensureDay = (date: string): DayAccumulator => {
    let bucket = byDate.get(date);
    if (!bucket) {
      bucket = {
        storeBuys: 0,
        storePaid: 0,
        pastSemPaid: 0,
        ordersCount: 0,
        settlementsCount: 0,
        pastSemCount: 0,
      };
      byDate.set(date, bucket);
    }
    return bucket;
  };

  for (const o of orders) {
    if (!o.date) continue;
    const d = ensureDay(o.date);
    d.storeBuys += Number(o.totalAmount) || 0;
    d.ordersCount += 1;
  }

  for (const s of settlements) {
    if (!s.date) continue;
    const d = ensureDay(s.date);
    d.storePaid += Number(s.amount) || 0;
    d.settlementsCount += 1;
  }

  for (const l of pastLogs) {
    const datePart = String(l.timestamp || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) continue;
    const d = ensureDay(datePart);
    d.pastSemPaid += Number(l.amountPaid) || 0;
    d.pastSemCount += 1;
  }

  const sortedAscDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));

  let runningPresentDebt = 0;
  let runningPastPaid = 0;
  let totalStorePaid = 0;

  const ascRows: PastPresentEverydayRow[] = sortedAscDates.map((date) => {
    const day = byDate.get(date)!;
    const storeNetChange = day.storeBuys - day.storePaid;
    runningPresentDebt = Math.max(0, runningPresentDebt + storeNetChange);
    runningPastPaid += day.pastSemPaid;
    totalStorePaid += day.storePaid;
    const runningPastSemRemaining = Math.max(0, pastSemOrig - runningPastPaid);
    const combinedOutstandingAfterDay = runningPresentDebt + runningPastSemRemaining;

    return {
      date,
      dateLabel: formatShortEverydayDate(date),
      storeBuys: day.storeBuys,
      storePaid: day.storePaid,
      storeNetChange,
      runningPresentDebt,
      pastSemPaid: day.pastSemPaid,
      runningPastSemRemaining,
      combinedOutstandingAfterDay,
      ordersCount: day.ordersCount,
      settlementsCount: day.settlementsCount,
      pastSemCount: day.pastSemCount,
      entriesCount: day.ordersCount + day.settlementsCount + day.pastSemCount,
    };
  });

  const latestRow = ascRows[ascRows.length - 1];
  const currentStoreDebt = latestRow ? latestRow.runningPresentDebt : 0;
  const pastSemSettled = latestRow ? runningPastPaid : pastTotals.settledTotal;
  const pastSemRemaining = Math.max(0, pastSemOrig - pastSemSettled);
  const combinedOutstanding = currentStoreDebt + pastSemRemaining;
  const totalCashSettled = totalStorePaid + pastSemSettled;

  return {
    rows: [...ascRows].reverse(),
    currentStoreDebt,
    pastSemOrig,
    pastSemSettled,
    pastSemRemaining,
    combinedOutstanding,
    totalCashSettled,
    trackedDays: ascRows.length,
  };
}




