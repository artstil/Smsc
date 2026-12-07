import type {
  AppActionLog,
  CohortDebtEntry,
  EverydayReportSummary,
  EverydayTopMover,
  Member,
  OrderTransaction,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  SheetsSyncConfig,
  StoreItem,
} from '../types/canteen.ts';
import {
  buildPastPresentEverydayTrack,
  calculateEndToEndReconciliation,
  calculateTotalWeekDebt,
} from './canteenUtils.ts';

export const DEFAULT_MASTER_SHEET_TITLE = 'SMSC Canteen Live Ledger & Transparency';

export const SHEET_TABS = {
  SUMMARY: 'Daily Summary & Report',
  TRANSACTIONS: 'All Transactions',
  SETTLEMENTS: 'Settlements',
  MEMBERS: 'Member Balances',
  INVENTORY: 'Store Inventory',
  AUDIT: 'Audit Trail',
} as const;

export const ORDERED_SHEET_TITLES: string[] = [
  SHEET_TABS.SUMMARY,
  SHEET_TABS.TRANSACTIONS,
  SHEET_TABS.SETTLEMENTS,
  SHEET_TABS.MEMBERS,
  SHEET_TABS.INVENTORY,
  SHEET_TABS.AUDIT,
];

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{15,120}$/;

export interface SpreadsheetSyncPayload {
  ownerEmail: string;
  members: Member[];
  storeItems: StoreItem[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs?: PastSemesterPaymentLog[];
  semesterTransparency?: SemesterTransparencyState;
  actionLogs?: AppActionLog[];
  referenceDate?: string;
}

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidSpreadsheetId(id: unknown): id is string {
  return typeof id === 'string' && SPREADSHEET_ID_REGEX.test(id.trim());
}

export function isValidSheetsUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'docs.google.com' &&
      parsed.pathname.startsWith('/spreadsheets/')
    );
  } catch {
    return false;
  }
}

export function extractSpreadsheetIdFromInput(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  if (isValidSpreadsheetId(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') {
      return null;
    }
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,120})/);
    if (match && isValidSpreadsheetId(match[1])) {
      return match[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeSheetsSyncConfig(raw: unknown): SheetsSyncConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const spreadsheetId = typeof obj.spreadsheetId === 'string' ? obj.spreadsheetId.trim() : '';
  if (!isValidSpreadsheetId(spreadsheetId)) return null;

  const fallbackUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const spreadsheetUrl = isValidSheetsUrl(obj.spreadsheetUrl)
    ? obj.spreadsheetUrl.trim()
    : fallbackUrl;

  const sheetNames = Array.isArray(obj.sheetNames)
    ? obj.sheetNames
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 20)
        .map((s) => s.trim().slice(0, 80))
    : undefined;

  return {
    spreadsheetId,
    spreadsheetUrl,
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 140)
        : DEFAULT_MASTER_SHEET_TITLE,
    ownerEmail:
      typeof obj.ownerEmail === 'string' && obj.ownerEmail.trim()
        ? obj.ownerEmail.trim().toLowerCase().slice(0, 120)
        : 'ajohnartstil@gmail.com',
    lastSyncedAt:
      typeof obj.lastSyncedAt === 'string' && obj.lastSyncedAt.trim()
        ? obj.lastSyncedAt.trim().slice(0, 60)
        : new Date().toISOString(),
    autoSync: obj.autoSync !== false,
    sheetNames,
    lastSyncSummary:
      typeof obj.lastSyncSummary === 'string' && obj.lastSyncSummary.trim()
        ? obj.lastSyncSummary.trim().slice(0, 180)
        : undefined,
  };
}

/**
 * Return sorted descending unique YYYY-MM-DD dates from ledger activity,
 * always including todayIso so everyday counter clerks can inspect today or any prior active day.
 */
export function getAvailableReportDates(
  orders: OrderTransaction[],
  settlements: SettlementRecord[],
  todayIso: string = getLocalIsoDate()
): string[] {
  const dates = new Set<string>([todayIso]);
  for (const o of orders) {
    if (o.date) dates.add(o.date);
  }
  for (const s of settlements) {
    if (s.date) dates.add(s.date);
  }
  return Array.from(dates).sort((a, b) => b.localeCompare(a));
}

/**
 * Pure computation for the Everyday Canteen Live Transparency Report.
 */
export function computeEverydayReport(params: {
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  members: Member[];
  storeItems: StoreItem[];
  referenceDate?: string;
}): EverydayReportSummary {
  const reportDate = params.referenceDate || getLocalIsoDate();

  let latestActivityDate = reportDate;
  for (const o of params.orders) {
    if (o.date && o.date > latestActivityDate && o.date <= reportDate) {
      latestActivityDate = o.date;
    }
  }
  if (params.orders.length > 0) {
    const maxOrderDate = params.orders.reduce(
      (max, o) => (o.date > max ? o.date : max),
      params.orders[0].date
    );
    if (latestActivityDate === reportDate && !params.orders.some((o) => o.date === reportDate)) {
      latestActivityDate = maxOrderDate;
    }
  }
  if (params.settlements.length > 0) {
    const maxStlDate = params.settlements.reduce(
      (max, s) => (s.date > max ? s.date : max),
      params.settlements[0].date
    );
    if (maxStlDate > latestActivityDate && maxStlDate <= reportDate) {
      latestActivityDate = maxStlDate;
    }
  }

  let todayOrdersCount = 0;
  let todaySalesTotal = 0;
  let todayItemsSold = 0;
  let latestDayOrdersCount = 0;
  let latestDaySalesTotal = 0;
  let allTimeSalesTotal = 0;

  const todayMoversMap = new Map<string, EverydayTopMover>();
  const latestMoversMap = new Map<string, EverydayTopMover>();

  for (const o of params.orders) {
    const amt = Number(o.totalAmount) || 0;
    allTimeSalesTotal += amt;

    if (o.date === reportDate) {
      todayOrdersCount += 1;
      todaySalesTotal += amt;
      for (const line of o.items) {
        todayItemsSold += line.quantity;
        const prev = todayMoversMap.get(line.name) || {
          name: line.name,
          icon: line.icon || '🛒',
          quantity: 0,
          revenue: 0,
        };
        prev.quantity += line.quantity;
        prev.revenue += line.price * line.quantity;
        todayMoversMap.set(line.name, prev);
      }
    }

    if (o.date === latestActivityDate) {
      latestDayOrdersCount += 1;
      latestDaySalesTotal += amt;
      for (const line of o.items) {
        const prev = latestMoversMap.get(line.name) || {
          name: line.name,
          icon: line.icon || '🛒',
          quantity: 0,
          revenue: 0,
        };
        prev.quantity += line.quantity;
        prev.revenue += line.price * line.quantity;
        latestMoversMap.set(line.name, prev);
      }
    }
  }

  let todaySettlementsCount = 0;
  let todaySettlementsTotal = 0;
  let latestDaySettlementsTotal = 0;
  let allTimeSettlementsTotal = 0;

  for (const s of params.settlements) {
    const amt = Number(s.amount) || 0;
    allTimeSettlementsTotal += amt;
    if (s.date === reportDate) {
      todaySettlementsCount += 1;
      todaySettlementsTotal += amt;
    }
    if (s.date === latestActivityDate) {
      latestDaySettlementsTotal += amt;
    }
  }

  let storeUnpaid = 0;
  let iceCreamUnpaid = 0;
  let activeDebtorsCount = 0;
  for (const m of params.members) {
    const store = Number(m.storeDebt ?? m.lifetimeDebt) || 0;
    const ic = Number(m.iceCreamDebt ?? 0) || 0;
    storeUnpaid += store;
    iceCreamUnpaid += ic;
    if (m.lifetimeDebt > 0) activeDebtorsCount += 1;
  }

  let lowStockCount = 0;
  let outOfStockCount = 0;
  let inventoryRetailValue = 0;
  for (const item of params.storeItems) {
    if (item.stock <= 0) outOfStockCount += 1;
    else if (item.stock <= 4) lowStockCount += 1;
    inventoryRetailValue += Math.max(0, item.stock) * Math.max(0, item.price);
  }

  const moverSource = todayMoversMap.size > 0 ? todayMoversMap : latestMoversMap;
  const topMoversToday = Array.from(moverSource.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    reportDate,
    latestActivityDate,
    todayOrdersCount,
    todaySalesTotal,
    todaySettlementsCount,
    todaySettlementsTotal,
    todayNetChange: todaySalesTotal - todaySettlementsTotal,
    todayItemsSold,
    topMoversToday,
    latestDayOrdersCount,
    latestDaySalesTotal,
    latestDaySettlementsTotal,
    totalCollectibleDebt: storeUnpaid + iceCreamUnpaid,
    storeUnpaid,
    iceCreamUnpaid,
    activeDebtorsCount,
    lowStockCount,
    outOfStockCount,
    inventoryRetailValue,
    allTimeOrdersCount: params.orders.length,
    allTimeSalesTotal,
    allTimeSettlementsTotal,
  };
}

/**
 * Pure builder producing 2D cell grids for all 6 Google Sheets tabs.
 */
export function buildMasterSpreadsheetValues(
  payload: SpreadsheetSyncPayload
): Record<string, Array<Array<string | number>>> {
  const daily = computeEverydayReport({
    orders: payload.orders,
    settlements: payload.settlements,
    members: payload.members,
    storeItems: payload.storeItems,
    referenceDate: payload.referenceDate,
  });

  const reconciliation = calculateEndToEndReconciliation(
    payload.members,
    payload.settlements,
    payload.pastSemesterLedger
  );

  const weeklyDebtTotal = calculateTotalWeekDebt(payload.members);
  const syncedIso = new Date().toISOString();

  const everydayTrack = buildPastPresentEverydayTrack(
    payload.orders,
    payload.settlements,
    payload.pastSemesterLedger,
    payload.pastSemesterLogs || []
  );

  // 1. Daily Summary & Report
  const summaryRows: Array<Array<string | number>> = [
    ['SMSC Community Canteen — Everyday Live Transparency Report', '', '', ''],
    ['Report Generated (ISO)', syncedIso, 'Primary Owner', payload.ownerEmail],
    ['Today Date', daily.reportDate, 'Latest Active Day', daily.latestActivityDate],
    ['', '', '', ''],
    ['EVERYDAY LIVE METRIC', 'VALUE (PHP / COUNT)', 'DETAILS / BREAKDOWN', 'FORMULA / SOURCE'],
    ['Today Purchases / Sales', daily.todaySalesTotal, `${daily.todayOrdersCount} orders · ${daily.todayItemsSold} pcs`, "=SUMIF('All Transactions'!B:B, B3, 'All Transactions'!G:G)"],
    ['Today Cash Collections', daily.todaySettlementsTotal, `${daily.todaySettlementsCount} settlements`, "=SUMIF('Settlements'!B:B, B3, 'Settlements'!F:F)"],
    ['Today Net Balance Movement', daily.todayNetChange, 'Today Sales minus Today Collections', '=B6-B7'],
    ['Active Collectible Chits (Current)', daily.totalCollectibleDebt, `${daily.activeDebtorsCount} / ${payload.members.length} seminarians`, "=SUM('Member Balances'!F2:F200)"],
    ['Current Store Fund Unpaid', daily.storeUnpaid, 'Store chits remaining', "=SUM('Member Balances'!D2:D200)"],
    ['Current Ice Cream Fund Unpaid', daily.iceCreamUnpaid, 'Aice freezer chits remaining', "=SUM('Member Balances'!E2:E200)"],
    ['Past Semester Remaining (Nov 11)', reconciliation.pastSemRemaining, `Settled ₱${reconciliation.pastSemSettled.toFixed(2)} of ₱${reconciliation.pastSemOrig.toFixed(2)}`, 'Past Sem Ledger'],
    ['Total Community Debt Remaining', reconciliation.totalCommunityDebtRemaining, 'Current + Past Semester Combined', '=B9+B12'],
    ['7-Day Positive Weekly Tally', weeklyDebtTotal, 'Positive weekly balance sum', "=SUMIF('Member Balances'!G2:G200, \">0\")"],
    ['All-Time Recorded Sales', daily.allTimeSalesTotal, `${daily.allTimeOrdersCount} total transactions`, "=SUM('All Transactions'!G2:G5000)"],
    ['All-Time Settlements Collected', reconciliation.totalCashSettled, 'Current + Past Sem collections', "=SUM('Settlements'!F2:F2000)"],
    ['Store Shelf Retail Valuation', daily.inventoryRetailValue, `${payload.storeItems.length} SKUs (${daily.lowStockCount} low, ${daily.outOfStockCount} out)`, "=SUM('Store Inventory'!H2:H500)"],
    ['', '', '', ''],
    ['TOP MOVING ITEMS', 'PIECES SOLD', 'REVENUE (PHP)', 'DAY SCOPE'],
    ...daily.topMoversToday.map((m) => [
      m.name,
      m.quantity,
      Number(m.revenue.toFixed(2)),
      daily.todayOrdersCount > 0 ? daily.reportDate : daily.latestActivityDate,
    ]),
    ['', '', '', ''],
    ['PAST & PRESENT EVERYDAY TRACKING RECORD', 'STORE BUYS (PHP)', 'STORE PAID (PHP)', 'PAST SEM PAID (PHP)', 'PRESENT BAL (PHP)', 'PAST REM (PHP)', 'COMBINED BAL (PHP)', 'ENTRIES'],
    ...everydayTrack.rows.map((row) => [
      row.date,
      Number(row.storeBuys.toFixed(2)),
      Number(row.storePaid.toFixed(2)),
      Number(row.pastSemPaid.toFixed(2)),
      Number(row.runningPresentDebt.toFixed(2)),
      Number(row.runningPastSemRemaining.toFixed(2)),
      Number(row.combinedOutstandingAfterDay.toFixed(2)),
      row.entriesCount,
    ]),
  ];

  // 2. All Transactions (sorted newest first)
  const transactionHeader: Array<string | number> = [
    'Timestamp',
    'Date',
    'Order ID',
    'Seminarian Name',
    'Items Purchased',
    'Fund',
    'Amount (PHP)',
    'Total Qty',
  ];
  const transactionRows = [...payload.orders]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((o) => {
      const itemsText = o.items.map((it) => `${it.quantity}x ${it.name}`).join(', ');
      const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);
      return [
        o.timestamp,
        o.date,
        o.id,
        o.memberName,
        itemsText,
        o.fund || 'Store',
        Number(o.totalAmount.toFixed(2)),
        totalQty,
      ];
    });

  // 3. Settlements (sorted newest first)
  const settlementHeader: Array<string | number> = [
    'Timestamp',
    'Date',
    'Settlement ID',
    'Seminarian Name',
    'Fund',
    'Amount (PHP)',
    'Method / Details',
  ];
  const settlementRows = [...payload.settlements]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((s) => [
      s.timestamp,
      s.date,
      s.id,
      s.memberName,
      s.fund,
      Number(s.amount.toFixed(2)),
      s.method ? `${s.method} — ${s.details}` : s.details,
    ]);

  // 4. Member Balances
  const memberHeader: Array<string | number> = [
    'Member ID',
    'Seminarian Name',
    'Cohort',
    'Store Debt (PHP)',
    'Ice Cream Debt (PHP)',
    'Total Balance (PHP)',
    'Weekly Tally 7D (PHP)',
    'Credit Limit (PHP)',
    'Standing',
  ];
  const memberRows = [...payload.members]
    .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt || a.name.localeCompare(b.name))
    .map((m) => {
      const store = Number((m.storeDebt ?? m.lifetimeDebt).toFixed(2));
      const ic = Number((m.iceCreamDebt ?? 0).toFixed(2));
      const standing =
        m.lifetimeDebt >= m.creditLimit
          ? 'Limit Breached'
          : m.lifetimeDebt >= 400
          ? 'Warning Level'
          : 'Active Standing';
      return [
        m.id,
        m.name,
        m.cohort || '',
        store,
        ic,
        Number(m.lifetimeDebt.toFixed(2)),
        Number(m.weeklyTally.toFixed(2)),
        Number(m.creditLimit.toFixed(2)),
        standing,
      ];
    });

  // 5. Store Inventory
  const inventoryHeader: Array<string | number> = [
    'Item ID',
    'Item Name',
    'Category',
    'Fund',
    'Price (PHP)',
    'Live Stock',
    'Sold Count',
    'Stock Valuation (PHP)',
    'Cumulative Sales (PHP)',
  ];
  const inventoryRows = payload.storeItems.map((item) => [
    item.id,
    item.name,
    item.category,
    item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
    Number(item.price.toFixed(2)),
    item.stock,
    item.soldCount ?? 0,
    Number((Math.max(0, item.stock) * Math.max(0, item.price)).toFixed(2)),
    Number((item.salesValue ?? (item.soldCount ?? 0) * item.price).toFixed(2)),
  ]);

  // 6. Audit Trail
  const auditHeader: Array<string | number> = [
    'Timestamp',
    'Category',
    'Action',
    'Actor Name',
    'Actor Email',
    'Target',
    'Amount / Qty',
    'Summary',
  ];
  const auditRows = (payload.actionLogs || []).slice(0, 300).map((log) => [
    log.timestamp,
    log.category,
    log.action,
    log.actorName,
    log.actorEmail,
    log.targetName || '',
    log.amount !== null && log.amount !== undefined ? log.amount : '',
    log.summary,
  ]);

  return {
    [SHEET_TABS.SUMMARY]: summaryRows,
    [SHEET_TABS.TRANSACTIONS]: [transactionHeader, ...transactionRows],
    [SHEET_TABS.SETTLEMENTS]: [settlementHeader, ...settlementRows],
    [SHEET_TABS.MEMBERS]: [memberHeader, ...memberRows],
    [SHEET_TABS.INVENTORY]: [inventoryHeader, ...inventoryRows],
    [SHEET_TABS.AUDIT]: [auditHeader, ...auditRows],
  };
}

function escapeSheetRangeName(title: string): string {
  return `'${title.replace(/'/g, "''")}'!A1`;
}

export function parseSpreadsheetMetadata(raw: unknown): SpreadsheetMetadata {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid spreadsheet metadata response.');
  }
  const obj = raw as Record<string, unknown>;
  const spreadsheetId = typeof obj.spreadsheetId === 'string' ? obj.spreadsheetId : '';
  if (!isValidSpreadsheetId(spreadsheetId)) {
    throw new Error('Google Sheets response is missing a valid spreadsheet ID.');
  }
  const props =
    obj.properties && typeof obj.properties === 'object'
      ? (obj.properties as Record<string, unknown>)
      : {};
  const title = typeof props.title === 'string' && props.title ? props.title : DEFAULT_MASTER_SHEET_TITLE;
  const spreadsheetUrl =
    typeof obj.spreadsheetUrl === 'string' && isValidSheetsUrl(obj.spreadsheetUrl)
      ? obj.spreadsheetUrl
      : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const rawSheets = Array.isArray(obj.sheets) ? obj.sheets : [];
  const sheets = rawSheets
    .map((s) => {
      if (!s || typeof s !== 'object') return null;
      const sp = (s as Record<string, unknown>).properties;
      if (!sp || typeof sp !== 'object') return null;
      const p = sp as Record<string, unknown>;
      if (typeof p.title !== 'string') return null;
      return {
        sheetId: typeof p.sheetId === 'number' ? p.sheetId : 0,
        title: p.title,
      };
    })
    .filter((x): x is { sheetId: number; title: string } => Boolean(x));

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
    sheets,
  };
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  if (!isValidSpreadsheetId(spreadsheetId)) {
    throw new Error('Invalid Google Spreadsheet ID.');
  }
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title))`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const msg = await res.text().catch(() => 'Sheets metadata lookup failed');
    throw new Error(`Google Sheets access error (${res.status}): ${msg}`);
  }
  const json = await res.json();
  return parseSpreadsheetMetadata(json);
}

export async function listUserSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetItem[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed = false"
  );
  const res = await fetch(
    `${DRIVE_FILES_API}?q=${q}&fields=files(id,name,webViewLink,modifiedTime)&orderBy=modifiedTime desc&pageSize=20`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => 'Drive spreadsheet listing failed');
    throw new Error(`Google Drive error (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string; modifiedTime?: string }>;
  };

  return (data.files || [])
    .filter((f) => isValidSpreadsheetId(f.id))
    .map((f) => ({
      id: f.id,
      name: f.name || 'Untitled Spreadsheet',
      webViewLink: isValidSheetsUrl(f.webViewLink)
        ? f.webViewLink
        : `https://docs.google.com/spreadsheets/d/${f.id}/edit`,
      modifiedTime: f.modifiedTime,
    }));
}

async function ensureSheetAnyoneReadable(accessToken: string, spreadsheetId: string): Promise<void> {
  const res = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(spreadsheetId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
  if (!res.ok && (res.status === 401 || res.status === 403)) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Could not enable read-only community sharing (${res.status}): ${txt}`);
  }
}

async function styleHeaderRows(
  accessToken: string,
  spreadsheetId: string,
  sheets: Array<{ sheetId: number; title: string }>
): Promise<void> {
  const targetTitles = new Set(ORDERED_SHEET_TITLES);
  const requests: unknown[] = [];

  for (const s of sheets) {
    if (!targetTitles.has(s.title)) continue;
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId: s.sheetId,
          gridProperties: { frozenRowCount: s.title === SHEET_TABS.SUMMARY ? 1 : 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    });
    requests.push({
      repeatCell: {
        range: {
          sheetId: s.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 9,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.09, green: 0.24, blue: 0.18 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    });
  }

  if (requests.length === 0) return;

  await fetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  }).catch(() => {
    // Non-critical styling; data sync already succeeded
  });
}

export async function createMasterSpreadsheet(
  accessToken: string,
  payload: SpreadsheetSyncPayload,
  title: string = DEFAULT_MASTER_SHEET_TITLE
): Promise<SheetsSyncConfig> {
  const createRes = await fetch(SHEETS_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title.trim() || DEFAULT_MASTER_SHEET_TITLE,
      },
      sheets: ORDERED_SHEET_TITLES.map((sheetTitle, index) => ({
        properties: {
          title: sheetTitle,
          index,
          gridProperties: {
            frozenRowCount: 1,
          },
        },
      })),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => 'Create spreadsheet failed');
    throw new Error(`Failed to create Google Sheet (${createRes.status}): ${errText}`);
  }

  const createdMeta = parseSpreadsheetMetadata(await createRes.json());
  await ensureSheetAnyoneReadable(accessToken, createdMeta.spreadsheetId);
  return syncAllToMasterSpreadsheet(accessToken, createdMeta.spreadsheetId, payload);
}

export async function syncAllToMasterSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  payload: SpreadsheetSyncPayload
): Promise<SheetsSyncConfig> {
  if (!isValidSpreadsheetId(spreadsheetId)) {
    throw new Error('Invalid Google Spreadsheet ID.');
  }

  // Always inspect actual sheets metadata first rather than assuming tab names exist
  let meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingTitles = new Set(meta.sheets.map((s) => s.title));
  const missingTitles = ORDERED_SHEET_TITLES.filter((t) => !existingTitles.has(t));

  if (missingTitles.length > 0) {
    const addRes = await fetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTitles.map((t) => ({
            addSheet: {
              properties: {
                title: t,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );
    if (!addRes.ok) {
      const errText = await addRes.text().catch(() => 'Failed adding tabs');
      throw new Error(`Failed to prepare spreadsheet tabs (${addRes.status}): ${errText}`);
    }
    meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  }

  const tabData = buildMasterSpreadsheetValues(payload);

  // Clear all 6 tabs before writing updated values cleanly
  const clearRes = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: ORDERED_SHEET_TITLES.map((t) => `'${t.replace(/'/g, "''")}'!A1:Z5000`),
      }),
    }
  );
  if (!clearRes.ok) {
    const errText = await clearRes.text().catch(() => 'Failed clearing sheet ranges');
    throw new Error(`Failed to refresh Google Sheet (${clearRes.status}): ${errText}`);
  }

  const updateRes = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: ORDERED_SHEET_TITLES.map((title) => ({
          range: escapeSheetRangeName(title),
          majorDimension: 'ROWS',
          values: tabData[title] || [],
        })),
      }),
    }
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text().catch(() => 'Failed writing sheet values');
    throw new Error(`Failed to write to Google Sheet (${updateRes.status}): ${errText}`);
  }

  await styleHeaderRows(accessToken, spreadsheetId, meta.sheets);
  await ensureSheetAnyoneReadable(accessToken, spreadsheetId).catch(() => {});

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl,
    title: meta.title,
    ownerEmail: payload.ownerEmail.toLowerCase(),
    lastSyncedAt: new Date().toISOString(),
    autoSync: true,
    sheetNames: meta.sheets.map((s) => s.title),
    lastSyncSummary: `${payload.orders.length} orders · ${payload.settlements.length} settlements · ${payload.members.length} members`,
  };
}
