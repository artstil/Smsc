import fs from 'node:fs';
import path from 'node:path';
import {
  DEBT_COLLECTION_NOV11,
  ICE_CREAM_BUDGET_ITEMS,
  INITIAL_LOGS,
  INITIAL_MEMBERS,
  INITIAL_ORDERS,
  INITIAL_PAST_SEMESTER_LOGS,
  INITIAL_SEMESTER_TRANSPARENCY,
  INITIAL_SETTLEMENTS,
  INITIAL_STORE_ITEMS,
  PHOTO_AUDITED_CATALOG,
  SUPPLIER_INVOICE_1112,
} from '../data/smscData.ts';
import type {
  AppActionCategory,
  AppActionLog,
  CohortDebtEntry,
  DriveSyncConfig,
  FundType,
  InventoryLog,
  ItemRequest,
  Member,
  OrderTransaction,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  SheetsSyncConfig,
  StoreItem,
} from '../types/canteen.ts';
import {
  calculateSemesterTransparencySummary,
  sanitizeSemesterTransparencyState,
} from '../utils/canteenUtils.ts';
import { parseDriveLedgerSnapshot, sanitizeDriveSyncConfig } from '../utils/googleDriveSync.ts';
import { sanitizeSheetsSyncConfig } from '../utils/googleSheetsSync.ts';

export interface FallbackUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: 'admin' | 'member';
  linkedMemberId: string | null;
  lastLoginAt: Date;
  createdAt: Date;
}

interface PersistedFallbackState {
  version: number;
  nextUserId: number;
  users: Array<{
    id: number;
    uid: string;
    email: string;
    displayName: string;
    photoUrl: string;
    role: 'admin' | 'member';
    linkedMemberId: string | null;
    lastLoginAt: string;
    createdAt: string;
  }>;
  members: Member[];
  storeItems: StoreItem[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs: PastSemesterPaymentLog[];
  inventoryLogs: InventoryLog[];
  actionLogs: AppActionLog[];
  itemRequests: ItemRequest[];
  communityNotice: string;
  semesterTransparency: SemesterTransparencyState;
  driveSyncConfig: DriveSyncConfig | null;
  sheetsSyncConfig: SheetsSyncConfig | null;
}

export interface FallbackActorMeta {
  uid: string;
  email: string;
  name: string;
}

const DEFAULT_NOTICE =
  'Good Day everyone please be reminded of your past debt & weekly chits';

const DATA_DIR = path.resolve(process.cwd(), 'workspace');
const DATA_FILE = path.join(DATA_DIR, '.smsc_live_ledger.json');
const CURRENT_BASELINE_VERSION = 2;
const BASELINE_CUTOFF_DATE = '2026-12-06';

let pgRuntimeDisabled = false;

export function isSqlSocketAvailable(): boolean {
  if (pgRuntimeDisabled) return false;
  const host = process.env.SQL_HOST?.trim();
  if (!host) return false;
  if (host.startsWith('/')) {
    return fs.existsSync(path.join(host, '.s.PGSQL.5432'));
  }
  return Boolean(process.env.SQL_USER && process.env.SQL_DB_NAME);
}

export function isPostgresConnectionError(err: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  while (cur && typeof cur === 'object' && !seen.has(cur)) {
    seen.add(cur);
    const anyErr = cur as { code?: string; message?: string; cause?: unknown };
    const code = String(anyErr.code || '');
    const msg = String(anyErr.message || '');
    if (
      code === 'ENOENT' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNRESET' ||
      msg.includes('Connection terminated unexpectedly') ||
      msg.includes('connect ENOENT') ||
      msg.includes('ECONNREFUSED')
    ) {
      return true;
    }
    cur = anyErr.cause;
  }
  return false;
}

export function markPostgresUnavailable(): void {
  pgRuntimeDisabled = true;
}

function nowParts() {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = now.toTimeString().split(' ')[0];
  return { dateStr, timestamp: `${dateStr} ${timeStr}` };
}

function uidSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function createInitialState(): PersistedFallbackState {
  const { timestamp } = nowParts();
  return {
    version: CURRENT_BASELINE_VERSION,
    nextUserId: 1,
    users: [],
    members: cloneJson(INITIAL_MEMBERS).map((m) => ({
      ...m,
      storeDebt: m.storeDebt ?? m.lifetimeDebt,
      iceCreamDebt: m.iceCreamDebt ?? 0,
    })),
    storeItems: cloneJson(INITIAL_STORE_ITEMS).map((item) => ({
      ...item,
      fund: item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
      soldCount: item.soldCount ?? 0,
      restockCount: item.restockCount ?? 0,
      salesValue: item.salesValue ?? 0,
    })),
    orders: cloneJson(INITIAL_ORDERS).map((o) => ({
      ...o,
      fund: o.fund || 'Store',
    })),
    settlements: cloneJson(INITIAL_SETTLEMENTS),
    pastSemesterLedger: cloneJson(DEBT_COLLECTION_NOV11).map((e) => ({
      ...e,
      settled: e.settled ?? 0,
    })),
    pastSemesterLogs: cloneJson(INITIAL_PAST_SEMESTER_LOGS),
    inventoryLogs: cloneJson(INITIAL_LOGS),
    actionLogs: [
      {
        id: `act-init-${Date.now()}`,
        timestamp,
        category: 'system',
        action: 'Live Canteen Store Ready',
        summary:
          'Initialized live SMSC Ledger with Dec 6, 2026 baseline (83 members, 93 SKUs, 617 orders)',
        targetName: 'SMSC Ledger',
        amount: null,
        actorUid: 'system',
        actorEmail: 'system@smsc.ledger',
        actorName: 'SMSC Live Engine',
      },
    ],
    communityNotice: DEFAULT_NOTICE,
    itemRequests: [],
    semesterTransparency: cloneJson(INITIAL_SEMESTER_TRANSPARENCY),
    driveSyncConfig: null,
    sheetsSyncConfig: null,
  };
}

let cachedState: PersistedFallbackState | null = null;

function loadState(): PersistedFallbackState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedFallbackState>;
      if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.storeItems)) {
        const baseline = createInitialState();
        const storedVersion = Number(parsed.version || 1);

        if (storedVersion < CURRENT_BASELINE_VERSION) {
          const { timestamp } = nowParts();
          const postCutoffOrders = Array.isArray(parsed.orders)
            ? parsed.orders.filter((o) => String(o.date || '') > BASELINE_CUTOFF_DATE)
            : [];
          const postCutoffSettlements = Array.isArray(parsed.settlements)
            ? parsed.settlements.filter((s) => String(s.date || '') > BASELINE_CUTOFF_DATE)
            : [];
          const postCutoffPastLogs = Array.isArray(parsed.pastSemesterLogs)
            ? parsed.pastSemesterLogs.filter(
                (l) => String(l.timestamp || '') > `${BASELINE_CUTOFF_DATE} 23:59:59`
              )
            : [];
          const postCutoffInvLogs = Array.isArray(parsed.inventoryLogs)
            ? parsed.inventoryLogs.filter(
                (l) => String(l.date || '') > `${BASELINE_CUTOFF_DATE} 23:59:59`
              )
            : [];

          const prevLogs = Array.isArray(parsed.actionLogs) ? parsed.actionLogs : [];
          const upgradeLog: AppActionLog = {
            id: `act-upgrade-v2-${Date.now()}`,
            timestamp,
            category: 'system',
            action: 'Baseline Upgraded to Dec 6, 2026',
            summary:
              'Migrated unified database to Dec 6, 2026 baseline (83 members, 93 SKUs, 617 orders, 49 settlements, 14 past logs) while preserving users and sync settings',
            targetName: 'SMSC Ledger',
            amount: null,
            actorUid: 'system',
            actorEmail: 'system@smsc.ledger',
            actorName: 'SMSC Migration Engine',
          };

          const upgraded: PersistedFallbackState = {
            ...baseline,
            version: CURRENT_BASELINE_VERSION,
            nextUserId:
              typeof parsed.nextUserId === 'number' && parsed.nextUserId > 0
                ? parsed.nextUserId
                : baseline.nextUserId,
            users: Array.isArray(parsed.users) ? parsed.users : [],
            orders: [...postCutoffOrders, ...baseline.orders],
            settlements: [...postCutoffSettlements, ...baseline.settlements],
            pastSemesterLogs: [...postCutoffPastLogs, ...baseline.pastSemesterLogs],
            inventoryLogs: [...postCutoffInvLogs, ...baseline.inventoryLogs],
            communityNotice:
              typeof parsed.communityNotice === 'string' && parsed.communityNotice.trim()
                ? parsed.communityNotice
                : baseline.communityNotice,
            itemRequests: Array.isArray(parsed.itemRequests) ? parsed.itemRequests : [],
            semesterTransparency: parsed.semesterTransparency
              ? sanitizeSemesterTransparencyState(
                  parsed.semesterTransparency,
                  INITIAL_SEMESTER_TRANSPARENCY
                )
              : baseline.semesterTransparency,
            driveSyncConfig: sanitizeDriveSyncConfig(parsed.driveSyncConfig),
            sheetsSyncConfig: sanitizeSheetsSyncConfig(parsed.sheetsSyncConfig),
            actionLogs: [upgradeLog, ...prevLogs].slice(0, 500),
          };
          persistState(upgraded);
          return upgraded;
        }

        cachedState = {
          ...baseline,
          ...parsed,
          version: storedVersion,
          users: Array.isArray(parsed.users) ? parsed.users : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : baseline.orders,
          settlements: Array.isArray(parsed.settlements)
            ? parsed.settlements
            : baseline.settlements,
          pastSemesterLedger: Array.isArray(parsed.pastSemesterLedger)
            ? parsed.pastSemesterLedger
            : baseline.pastSemesterLedger,
          pastSemesterLogs: Array.isArray(parsed.pastSemesterLogs)
            ? parsed.pastSemesterLogs
            : baseline.pastSemesterLogs,
          inventoryLogs: Array.isArray(parsed.inventoryLogs)
            ? parsed.inventoryLogs
            : baseline.inventoryLogs,
          actionLogs: Array.isArray(parsed.actionLogs) ? parsed.actionLogs : baseline.actionLogs,
          itemRequests: Array.isArray(parsed.itemRequests) ? parsed.itemRequests : [],
          semesterTransparency: parsed.semesterTransparency
            ? sanitizeSemesterTransparencyState(
                parsed.semesterTransparency,
                INITIAL_SEMESTER_TRANSPARENCY
              )
            : baseline.semesterTransparency,
          driveSyncConfig: sanitizeDriveSyncConfig(parsed.driveSyncConfig),
          sheetsSyncConfig: sanitizeSheetsSyncConfig(parsed.sheetsSyncConfig),
        };
        return cachedState;
      }
    }
  } catch (err) {
    console.warn('Could not read fallback store file, creating fresh baseline:', err);
  }
  cachedState = createInitialState();
  persistState(cachedState);
  return cachedState;
}

function persistState(state: PersistedFallbackState): void {
  cachedState = state;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state), 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.warn('Failed to flush fallback store to disk:', err);
  }
}

function pushFallbackActionLog(
  state: PersistedFallbackState,
  params: {
    category: AppActionCategory;
    action: string;
    summary: string;
    targetName?: string;
    amount?: number | null;
    actor: FallbackActorMeta;
    timestamp?: string;
  }
): AppActionLog {
  const entry: AppActionLog = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp || nowParts().timestamp,
    category: params.category,
    action: params.action,
    summary: params.summary,
    targetName: params.targetName || '',
    amount: params.amount ?? null,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorName: params.actor.name,
  };
  state.actionLogs.unshift(entry);
  if (state.actionLogs.length > 500) {
    state.actionLogs = state.actionLogs.slice(0, 500);
  }
  return entry;
}

// ---------- USERS REPOSITORY FALLBACK ----------

function toUserRecord(
  u: PersistedFallbackState['users'][number]
): FallbackUserRecord {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoUrl: u.photoUrl,
    role: u.role,
    linkedMemberId: u.linkedMemberId,
    lastLoginAt: new Date(u.lastLoginAt),
    createdAt: new Date(u.createdAt),
  };
}

export function fallbackGetUserByUid(uid: string): FallbackUserRecord | null {
  const state = loadState();
  const found = state.users.find((u) => u.uid === uid);
  return found ? toUserRecord(found) : null;
}

export function fallbackGetOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
  isBootstrapAdmin: boolean;
}): FallbackUserRecord {
  const state = loadState();
  const normalizedEmail = params.email.trim();
  const nowIso = new Date().toISOString();
  const idx = state.users.findIndex((u) => u.uid === params.uid);

  if (idx >= 0) {
    const existing = state.users[idx];
    const nextRole: 'admin' | 'member' = params.isBootstrapAdmin
      ? 'admin'
      : existing.role === 'admin'
      ? 'admin'
      : 'member';
    state.users[idx] = {
      ...existing,
      email: normalizedEmail,
      displayName:
        params.displayName || existing.displayName || normalizedEmail.split('@')[0] || 'User',
      photoUrl: params.photoUrl || existing.photoUrl || '',
      role: nextRole,
      lastLoginAt: nowIso,
    };
    persistState(state);
    return toUserRecord(state.users[idx]);
  }

  const created = {
    id: state.nextUserId++,
    uid: params.uid,
    email: normalizedEmail,
    displayName: params.displayName || normalizedEmail.split('@')[0] || 'User',
    photoUrl: params.photoUrl || '',
    role: params.isBootstrapAdmin ? ('admin' as const) : ('member' as const),
    linkedMemberId: null,
    lastLoginAt: nowIso,
    createdAt: nowIso,
  };
  state.users.push(created);
  persistState(state);
  return toUserRecord(created);
}

export function fallbackLinkUserToMember(
  uid: string,
  memberId: string | null
): FallbackUserRecord | null {
  const state = loadState();
  const idx = state.users.findIndex((u) => u.uid === uid);
  if (idx < 0) return null;
  state.users[idx] = { ...state.users[idx], linkedMemberId: memberId };
  persistState(state);
  return toUserRecord(state.users[idx]);
}

export function fallbackUpdateUserRole(
  targetUid: string,
  role: 'admin' | 'member',
  isBootstrapEmailFn: (email?: string | null) => boolean
): FallbackUserRecord | null {
  const state = loadState();
  const idx = state.users.findIndex((u) => u.uid === targetUid);
  if (idx < 0) return null;
  if (isBootstrapEmailFn(state.users[idx].email) && role !== 'admin') {
    throw new Error('Primary community administrator cannot be demoted.');
  }
  state.users[idx] = { ...state.users[idx], role };
  persistState(state);
  return toUserRecord(state.users[idx]);
}

export function fallbackListUsers(): FallbackUserRecord[] {
  const state = loadState();
  return [...state.users]
    .sort((a, b) => b.lastLoginAt.localeCompare(a.lastLoginAt))
    .map(toUserRecord);
}

// ---------- LEDGER REPOSITORY FALLBACK ----------

export function fallbackAppendActionLog(params: {
  category: AppActionCategory;
  action: string;
  summary: string;
  targetName?: string;
  amount?: number | null;
  actor: FallbackActorMeta;
  timestamp?: string;
}): AppActionLog {
  const state = loadState();
  const entry = pushFallbackActionLog(state, params);
  persistState(state);
  return entry;
}

export function fallbackGetLedgerSnapshot(includeActionMemory: boolean) {
  const state = loadState();
  const mappedLogs = state.actionLogs.map((entry) =>
    includeActionMemory
      ? { ...entry }
      : {
          ...entry,
          actorUid: '',
          actorEmail: '',
        }
  );
  return {
    members: cloneJson(state.members),
    storeItems: cloneJson(state.storeItems),
    orders: cloneJson(state.orders),
    settlements: cloneJson(state.settlements),
    pastSemesterLedger: cloneJson(state.pastSemesterLedger),
    pastSemesterLogs: cloneJson(state.pastSemesterLogs),
    inventoryLogs: cloneJson(state.inventoryLogs),
    communityNotice: state.communityNotice || DEFAULT_NOTICE,
    semesterTransparency: sanitizeSemesterTransparencyState(
      state.semesterTransparency,
      INITIAL_SEMESTER_TRANSPARENCY
    ),
    driveSyncConfig: sanitizeDriveSyncConfig(state.driveSyncConfig),
    sheetsSyncConfig: sanitizeSheetsSyncConfig(state.sheetsSyncConfig),
    itemRequests: cloneJson(state.itemRequests || []),
    actionLogs: mappedLogs,
  };
}

export function fallbackRecordCheckout(params: {
  memberId: string;
  cartLines: Array<{ itemId: string; quantity: number }>;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { dateStr, timestamp } = nowParts();

  const targetMember = state.members.find((m) => m.id === params.memberId);
  if (!targetMember) {
    throw new Error('Member account not found.');
  }

  let totalCharge = 0;
  let storeCharge = 0;
  let iceCreamCharge = 0;
  const orderItems: OrderTransaction['items'] = [];

  for (const line of params.cartLines) {
    const qty = Math.floor(line.quantity);
    if (qty <= 0) continue;
    const storeItem = state.storeItems.find((i) => i.id === line.itemId);
    if (!storeItem) throw new Error(`Item ${line.itemId} not found.`);
    if (storeItem.stock < qty) {
      throw new Error(`Insufficient stock for ${storeItem.name} (${storeItem.stock} left).`);
    }

    const lineTotal = Number(storeItem.price) * qty;
    const itemFund: FundType =
      storeItem.fund === 'Ice Cream' || storeItem.category === 'Ice Cream Products'
        ? 'Ice Cream'
        : 'Store';

    totalCharge += lineTotal;
    if (itemFund === 'Ice Cream') iceCreamCharge += lineTotal;
    else storeCharge += lineTotal;

    orderItems.push({
      name: storeItem.name,
      quantity: qty,
      price: Number(storeItem.price),
      icon: storeItem.icon,
      category: storeItem.category,
      fund: itemFund,
    });

    storeItem.stock -= qty;
    storeItem.soldCount = (storeItem.soldCount ?? 0) + qty;
    storeItem.salesValue = Number(storeItem.salesValue ?? 0) + lineTotal;

    state.inventoryLogs.unshift({
      id: `log-${Date.now()}-${storeItem.id}-${uidSuffix()}`,
      date: timestamp,
      itemName: storeItem.name,
      change: -qty,
      reason: 'Sale',
    });
  }

  if (orderItems.length === 0) {
    throw new Error('Cart has no valid items.');
  }

  const orderFund: FundType = iceCreamCharge > 0 && storeCharge === 0 ? 'Ice Cream' : 'Store';
  const orderId = `order-${Date.now()}-${uidSuffix()}`;
  state.orders.unshift({
    id: orderId,
    memberId: targetMember.id,
    memberName: targetMember.name,
    items: orderItems,
    totalAmount: totalCharge,
    timestamp,
    date: dateStr,
    fund: orderFund,
  });

  const nextStoreDebt = Number(targetMember.storeDebt ?? targetMember.lifetimeDebt) + storeCharge;
  const nextIcDebt = Number(targetMember.iceCreamDebt ?? 0) + iceCreamCharge;
  targetMember.storeDebt = nextStoreDebt;
  targetMember.iceCreamDebt = nextIcDebt;
  targetMember.lifetimeDebt = nextStoreDebt + nextIcDebt;
  targetMember.weeklyTally = Number(targetMember.weeklyTally) + totalCharge;

  const itemSummary = orderItems.map((i) => `${i.quantity}x ${i.name}`).join(', ');
  pushFallbackActionLog(state, {
    category: 'checkout',
    action: 'Chit Checkout',
    summary: `${targetMember.name} charged ₱${totalCharge.toFixed(2)} (${itemSummary})`,
    targetName: targetMember.name,
    amount: totalCharge,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
  return { orderId, totalCharge };
}

export function fallbackRecordSettlement(params: {
  memberId: string;
  amount: number;
  method: string;
  fund: FundType;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { dateStr, timestamp } = nowParts();

  const target = state.members.find((m) => m.id === params.memberId);
  if (!target) throw new Error('Member not found.');

  const amount = Number(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Settlement amount must be positive.');
  }

  const curStore = Number(target.storeDebt ?? target.lifetimeDebt);
  const curIc = Number(target.iceCreamDebt ?? 0);
  let nextStore = curStore;
  let nextIc = curIc;

  if (params.fund === 'Ice Cream') {
    const icPay = Math.min(curIc, amount);
    nextIc = Math.max(0, curIc - icPay);
    const leftover = amount - icPay;
    if (leftover > 0) nextStore = Math.max(0, curStore - leftover);
  } else {
    const storePay = Math.min(curStore, amount);
    nextStore = Math.max(0, curStore - storePay);
    const leftover = amount - storePay;
    if (leftover > 0) nextIc = Math.max(0, curIc - leftover);
  }

  const stlId = `stl-live-${Date.now()}-${uidSuffix()}`;
  state.settlements.unshift({
    id: stlId,
    memberId: target.id,
    memberName: target.name,
    fund: params.fund,
    details: `${params.fund} Settlement (${params.method})`,
    amount,
    timestamp,
    date: dateStr,
    method: params.method,
  });

  target.storeDebt = nextStore;
  target.iceCreamDebt = nextIc;
  target.lifetimeDebt = Math.max(0, nextStore + nextIc);
  target.weeklyTally = Number(target.weeklyTally) - amount;

  pushFallbackActionLog(state, {
    category: 'settlement',
    action: 'Debt Settled',
    summary: `Settled ₱${amount.toFixed(2)} (${params.fund} · ${params.method}) for ${target.name}`,
    targetName: target.name,
    amount,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
  return { stlId };
}

export function fallbackRecordPastSemesterPayment(params: {
  entryId: string;
  amount: number;
  note: string;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { timestamp } = nowParts();

  const target = state.pastSemesterLedger.find((e) => e.id === params.entryId);
  if (!target) throw new Error('Past semester entry not found.');

  const alreadyPaid = Number(target.settled || 0);
  const remBefore = Math.max(0, Number(target.amount) - alreadyPaid);
  const applied = Math.min(remBefore, Number(params.amount));
  if (!Number.isFinite(applied) || applied <= 0) {
    throw new Error('Payment amount must be positive.');
  }

  const newSettled = alreadyPaid + applied;
  const remAfter = Math.max(0, Number(target.amount) - newSettled);
  target.settled = newSettled;

  state.pastSemesterLogs.unshift({
    id: `psl-${Date.now()}-${uidSuffix()}`,
    timestamp,
    memberName: target.name,
    cohort: target.cohort,
    amountPaid: applied,
    remainingAfter: remAfter,
    note: params.note.trim() || 'Counter payment',
  });

  pushFallbackActionLog(state, {
    category: 'past_sem',
    action: 'Past Sem Payment',
    summary: `Recorded ₱${applied.toFixed(2)} Past Sem payment for ${target.name} (${target.cohort}) · Rem ₱${remAfter.toFixed(2)}`,
    targetName: target.name,
    amount: applied,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackDeleteOrder(orderId: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();

  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error('Transaction not found.');
  const orderToDelete = state.orders[idx];

  const storeRestore = orderToDelete.items
    .filter((i) => i.fund !== 'Ice Cream' && i.category !== 'Ice Cream Products')
    .reduce((s, i) => s + i.price * i.quantity, 0);
  const icRestore = Number(orderToDelete.totalAmount) - storeRestore;

  const member = state.members.find((m) => m.id === orderToDelete.memberId);
  if (member) {
    const nextStore = Math.max(0, Number(member.storeDebt ?? member.lifetimeDebt) - storeRestore);
    const nextIc = Math.max(0, Number(member.iceCreamDebt ?? 0) - icRestore);
    member.storeDebt = nextStore;
    member.iceCreamDebt = nextIc;
    member.lifetimeDebt = nextStore + nextIc;
    member.weeklyTally = Number(member.weeklyTally) - Number(orderToDelete.totalAmount);
  }

  for (const itemInOrder of orderToDelete.items) {
    const match = state.storeItems.find((s) => s.name === itemInOrder.name);
    if (match) {
      match.stock += itemInOrder.quantity;
      match.soldCount = Math.max(0, (match.soldCount ?? 0) - itemInOrder.quantity);
      match.salesValue = Math.max(
        0,
        Number(match.salesValue ?? 0) - itemInOrder.price * itemInOrder.quantity
      );
      state.inventoryLogs.unshift({
        id: `log-void-${Date.now()}-${match.id}-${uidSuffix()}`,
        date: timestamp,
        itemName: match.name,
        change: itemInOrder.quantity,
        reason: 'Adjustment',
      });
    }
  }

  state.orders.splice(idx, 1);

  pushFallbackActionLog(state, {
    category: 'checkout',
    action: 'Transaction Voided',
    summary: `Removed ₱${Number(orderToDelete.totalAmount).toFixed(2)} transaction for ${orderToDelete.memberName} & restored inventory`,
    targetName: orderToDelete.memberName,
    amount: -Number(orderToDelete.totalAmount),
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackDeleteSettlement(settlementId: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();

  const idx = state.settlements.findIndex((s) => s.id === settlementId);
  if (idx < 0) throw new Error('Settlement not found.');
  const stl = state.settlements[idx];

  const m = state.members.find(
    (mem) => mem.id === stl.memberId || mem.name === stl.memberName
  );
  if (m) {
    const curStore = Number(m.storeDebt ?? m.lifetimeDebt);
    const curIc = Number(m.iceCreamDebt ?? 0);
    const nextStore = stl.fund === 'Ice Cream' ? curStore : curStore + Number(stl.amount);
    const nextIc = stl.fund === 'Ice Cream' ? curIc + Number(stl.amount) : curIc;
    m.storeDebt = nextStore;
    m.iceCreamDebt = nextIc;
    m.lifetimeDebt = nextStore + nextIc;
    m.weeklyTally = Number(m.weeklyTally) + Number(stl.amount);
  }

  state.settlements.splice(idx, 1);

  pushFallbackActionLog(state, {
    category: 'settlement',
    action: 'Settlement Reversed',
    summary: `Reversed ₱${Number(stl.amount).toFixed(2)} settlement for ${stl.memberName}`,
    targetName: stl.memberName,
    amount: -Number(stl.amount),
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackAddMember(params: {
  name: string;
  creditLimit: number;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { timestamp } = nowParts();
  const id = `mem-${Date.now()}`;
  const cleanName = params.name.trim();
  const limit = Math.max(100, Number(params.creditLimit) || 1000);

  state.members.unshift({
    id,
    name: cleanName,
    weeklyTally: 0,
    lifetimeDebt: 0,
    storeDebt: 0,
    iceCreamDebt: 0,
    creditLimit: limit,
    isCustom: true,
  });

  pushFallbackActionLog(state, {
    category: 'member',
    action: 'Member Enrolled',
    summary: `Enrolled ${cleanName} (Credit limit ₱${limit.toFixed(2)})`,
    targetName: cleanName,
    amount: limit,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
  return { id };
}

export function fallbackSaveStoreItem(params: {
  existingId?: string;
  itemData: Omit<StoreItem, 'id'>;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { timestamp } = nowParts();
  const fund: FundType =
    params.itemData.fund ||
    (params.itemData.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store');

  if (params.existingId) {
    const idx = state.storeItems.findIndex((i) => i.id === params.existingId);
    if (idx >= 0) {
      state.storeItems[idx] = {
        ...state.storeItems[idx],
        name: params.itemData.name,
        category: params.itemData.category,
        subCategory: params.itemData.subCategory || undefined,
        description: params.itemData.description,
        price: Number(params.itemData.price),
        stock: Math.max(0, Math.floor(params.itemData.stock)),
        icon: params.itemData.icon,
        fund,
      };
    }

    pushFallbackActionLog(state, {
      category: 'catalog',
      action: 'Item Updated',
      summary: `Updated ${params.itemData.name} (₱${Number(params.itemData.price).toFixed(2)}, Stock ${params.itemData.stock})`,
      targetName: params.itemData.name,
      amount: Number(params.itemData.price),
      actor: params.actor,
      timestamp,
    });
    persistState(state);
    return { id: params.existingId };
  }

  const id = `prod-${Date.now()}`;
  state.storeItems.unshift({
    id,
    name: params.itemData.name,
    category: params.itemData.category,
    subCategory: params.itemData.subCategory || undefined,
    description: params.itemData.description,
    price: Number(params.itemData.price),
    stock: Math.max(0, Math.floor(params.itemData.stock)),
    icon: params.itemData.icon,
    fund,
    soldCount: 0,
    restockCount: Math.max(0, Math.floor(params.itemData.stock)),
    salesValue: 0,
  });

  pushFallbackActionLog(state, {
    category: 'catalog',
    action: 'Item Added',
    summary: `Added ${params.itemData.name} (${params.itemData.category}) at ₱${Number(params.itemData.price).toFixed(2)} with ${params.itemData.stock} stock`,
    targetName: params.itemData.name,
    amount: Number(params.itemData.price),
    actor: params.actor,
    timestamp,
  });
  persistState(state);
  return { id };
}

export function fallbackUpdateStock(params: {
  itemId: string;
  newStock: number;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { timestamp } = nowParts();

  const item = state.storeItems.find((i) => i.id === params.itemId);
  if (!item) throw new Error('Store item not found.');

  const targetStock = Math.max(0, Math.floor(params.newStock));
  const delta = targetStock - item.stock;
  if (delta === 0) return;

  item.stock = targetStock;
  if (delta > 0) item.restockCount = (item.restockCount ?? 0) + delta;

  state.inventoryLogs.unshift({
    id: `log-adj-${Date.now()}-${item.id}`,
    date: timestamp,
    itemName: item.name,
    change: delta,
    reason: delta > 0 ? 'Restock' : 'Adjustment',
  });

  pushFallbackActionLog(state, {
    category: 'inventory',
    action: delta > 0 ? 'Stock Restocked' : 'Stock Adjusted',
    summary: `${item.name}: ${item.stock - delta} -> ${targetStock} (${delta > 0 ? `+${delta}` : delta})`,
    targetName: item.name,
    amount: delta,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackDeleteStoreItem(itemId: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  const idx = state.storeItems.findIndex((i) => i.id === itemId);
  if (idx < 0) return;
  const item = state.storeItems[idx];
  state.storeItems.splice(idx, 1);

  pushFallbackActionLog(state, {
    category: 'catalog',
    action: 'Item Deleted',
    summary: `Removed ${item.name} from store catalog`,
    targetName: item.name,
    actor,
    timestamp,
  });
  persistState(state);
}

export function fallbackUpdateNotice(notice: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  state.communityNotice = notice;
  pushFallbackActionLog(state, {
    category: 'notice',
    action: 'Notice Updated',
    summary: `Updated community notice banner: "${notice.slice(0, 100)}"`,
    targetName: 'Community Banner',
    actor,
    timestamp,
  });
  persistState(state);
}

export function fallbackUpdateSemesterTransparency(
  rawState: unknown,
  actor: FallbackActorMeta
): SemesterTransparencyState {
  const state = loadState();
  const { timestamp } = nowParts();
  const sanitized = sanitizeSemesterTransparencyState(
    rawState,
    INITIAL_SEMESTER_TRANSPARENCY
  );
  const summary = calculateSemesterTransparencySummary(sanitized);
  state.semesterTransparency = sanitized;

  pushFallbackActionLog(state, {
    category: 'report',
    action: 'Semester Transparency Updated',
    summary: `Updated semester cash flow (${sanitized.cashFlowEntries.length} entries · Operating Cash ₱${summary.closingOperatingCash.toLocaleString()} · Cash Count ₱${summary.totalCashOnHandClosing.toLocaleString()})`,
    targetName: 'Semester Transparency',
    amount: summary.totalCashOnHandClosing,
    actor,
    timestamp,
  });

  persistState(state);
  return sanitized;
}

export function fallbackSyncPhotoAudit(actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  state.storeItems = cloneJson(PHOTO_AUDITED_CATALOG);
  const totalUnits = PHOTO_AUDITED_CATALOG.reduce((s, i) => s + i.stock, 0);

  state.inventoryLogs.unshift({
    id: `log-audit-${Date.now()}`,
    date: timestamp,
    itemName: 'Photo-Audited Catalog (34 SKUs)',
    change: totalUnits,
    reason: 'Adjustment',
  });

  pushFallbackActionLog(state, {
    category: 'inventory',
    action: 'Photo Audit Synced',
    summary: `Synced Photo-Audited Stock catalog (34 SKUs, ${totalUnits} total units)`,
    targetName: 'Store Catalog',
    amount: totalUnits,
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackApplyBulkPaste(bulkText: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  const lines = bulkText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const updates = new Map<string, number>();

  for (const line of lines) {
    const [rawName, rawCount] = line.split(',').map((s) => s.trim());
    if (rawName && rawCount !== undefined) {
      const count = parseInt(rawCount, 10);
      if (!Number.isNaN(count)) {
        updates.set(rawName.toLowerCase(), Math.max(0, count));
      }
    }
  }
  if (updates.size === 0) {
    throw new Error('No valid Item, Count rows detected.');
  }

  let updatedCount = 0;
  for (const item of state.storeItems) {
    const target = updates.get(item.name.toLowerCase());
    if (target !== undefined) {
      const diff = target - item.stock;
      item.stock = target;
      state.inventoryLogs.unshift({
        id: `log-bulk-${Date.now()}-${item.id}`,
        date: timestamp,
        itemName: item.name,
        change: diff,
        reason: 'Adjustment',
      });
      updatedCount += 1;
    }
  }

  pushFallbackActionLog(state, {
    category: 'inventory',
    action: 'Bulk Stock Paste',
    summary: `Applied bulk CSV stock update to ${updatedCount} item(s)`,
    targetName: 'Store Catalog',
    amount: updatedCount,
    actor,
    timestamp,
  });

  persistState(state);
  return { updatedCount };
}

export function fallbackSyncIceCream(actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  const byName = new Map(state.storeItems.map((i) => [i.name.toLowerCase(), i]));

  for (const ic of ICE_CREAM_BUDGET_ITEMS) {
    const match = byName.get(ic.name.toLowerCase());
    if (match) {
      match.stock = ic.pieces;
      match.price = ic.sellingPrice;
      match.fund = 'Ice Cream';
    } else {
      state.storeItems.push({
        id: `prod-${ic.id}`,
        name: ic.name,
        category: 'Ice Cream Products',
        fund: 'Ice Cream',
        description: `Aice Freezer Stock (${ic.boxes} box | ${ic.pieces} pcs)`,
        price: ic.sellingPrice,
        stock: ic.pieces,
        icon: ic.icon,
        soldCount: 0,
        restockCount: ic.pieces,
        salesValue: 0,
      });
    }
  }

  state.inventoryLogs.unshift({
    id: `log-ic-${Date.now()}`,
    date: timestamp,
    itemName: 'Ice Cream Lineup (372 stocks)',
    change: 372,
    reason: 'Restock',
  });

  pushFallbackActionLog(state, {
    category: 'inventory',
    action: 'Ice Cream Synced',
    summary: 'Synced 8 Aice Ice Cream SKUs (372 stocks) to Store',
    targetName: 'Ice Cream Lineup',
    amount: 372,
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackRestockInvoice(actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  const byName = new Map(state.storeItems.map((i) => [i.name.toLowerCase(), i]));

  for (const line of SUPPLIER_INVOICE_1112.items) {
    const match = byName.get(line.restockName.toLowerCase());
    if (match) {
      match.stock += line.restockUnits;
      match.restockCount = (match.restockCount ?? 0) + line.restockUnits;
    } else {
      state.storeItems.push({
        id: `prod-${line.id}`,
        name: line.restockName,
        category: line.restockCategory,
        fund: 'Store',
        description: line.description,
        price: line.retailPrice,
        stock: line.restockUnits,
        icon: line.icon,
        soldCount: 0,
        restockCount: line.restockUnits,
        salesValue: 0,
      });
    }

    state.inventoryLogs.unshift({
      id: `log-inv-${Date.now()}-${line.id}`,
      date: timestamp,
      itemName: line.restockName,
      change: line.restockUnits,
      reason: 'Restock',
    });
  }

  pushFallbackActionLog(state, {
    category: 'inventory',
    action: 'Supplier Invoice Restocked',
    summary: `Restocked ${SUPPLIER_INVOICE_1112.items.length} SKUs from Inv# ${SUPPLIER_INVOICE_1112.invoiceNumber}`,
    targetName: `Inv# ${SUPPLIER_INVOICE_1112.invoiceNumber}`,
    amount: SUPPLIER_INVOICE_1112.totalPhp,
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackApplyCohortDebtsToRoster(actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  const existingSurnames = new Set<string>();

  for (const m of state.members) {
    const surname = m.name.split(',')[0].trim().toLowerCase();
    existingSurnames.add(surname);
    const match = state.pastSemesterLedger.find((e) => e.name.toLowerCase() === surname);
    if (match) {
      const rem = Math.max(0, Number(match.amount) - Number(match.settled || 0));
      m.cohort = match.cohort;
      m.lifetimeDebt = rem;
      m.storeDebt = rem;
      m.weeklyTally = rem;
    }
  }

  for (const e of state.pastSemesterLedger) {
    if (!existingSurnames.has(e.name.toLowerCase())) {
      const rem = Math.max(0, Number(e.amount) - Number(e.settled || 0));
      state.members.push({
        id: `mem-${e.id}`,
        name: e.cohort === 'Formators' ? e.name : `${e.name} (${e.cohort})`,
        cohort: e.cohort,
        weeklyTally: rem,
        lifetimeDebt: rem,
        storeDebt: rem,
        iceCreamDebt: 0,
        creditLimit: 1000,
        isCustom: true,
      });
    }
  }

  pushFallbackActionLog(state, {
    category: 'past_sem',
    action: 'Cohort Debts Synced',
    summary: 'Loaded Past Semester remaining balances into Live Roster',
    targetName: 'Live Roster',
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackClearInventoryLogs(actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  state.inventoryLogs = [];
  pushFallbackActionLog(state, {
    category: 'inventory',
    action: 'Inventory Logs Cleared',
    summary: 'Cleared inventory change history table',
    targetName: 'Inventory Logs',
    actor,
    timestamp,
  });
  persistState(state);
}

export function fallbackResetBaseline(actor: FallbackActorMeta) {
  const prev = loadState();
  const fresh = createInitialState();
  fresh.users = prev.users;
  fresh.nextUserId = prev.nextUserId;
  fresh.driveSyncConfig = prev.driveSyncConfig;
  fresh.sheetsSyncConfig = prev.sheetsSyncConfig;
  fresh.actionLogs = prev.actionLogs;
  pushFallbackActionLog(fresh, {
    category: 'system',
    action: 'Baseline Restored',
    summary: 'Restored official Dec 6, 2026 SMSC Ledger baseline (83 members, 93 SKUs, 617 orders)',
    targetName: 'SMSC Ledger',
    actor,
  });
  persistState(fresh);
}

export function fallbackSwapOrderItem(params: {
  orderId: string;
  itemIndex: number;
  newItemId: string;
  newQuantity: number;
  newMemberId?: string;
  note?: string;
  actor: FallbackActorMeta;
}) {
  const state = loadState();
  const { timestamp } = nowParts();
  const qty = Math.floor(params.newQuantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Replacement quantity must be at least 1.');
  }

  const order = state.orders.find((o) => o.id === params.orderId);
  if (!order) throw new Error('Order transaction not found.');
  if (params.itemIndex < 0 || params.itemIndex >= order.items.length) {
    throw new Error('Selected item line not found in order.');
  }

  const newStoreItem = state.storeItems.find((s) => s.id === params.newItemId);
  if (!newStoreItem) throw new Error('Replacement catalog item not found.');

  const oldLine = order.items[params.itemIndex];
  const oldStoreItem = state.storeItems.find(
    (s) => s.name.trim().toLowerCase() === oldLine.name.trim().toLowerCase()
  );
  const isSameCatalogItem = oldStoreItem ? oldStoreItem.id === newStoreItem.id : false;

  const availableAfterReturn = isSameCatalogItem
    ? newStoreItem.stock + oldLine.quantity
    : newStoreItem.stock;
  if (availableAfterReturn < qty) {
    throw new Error(
      `Insufficient stock for ${newStoreItem.name} (${availableAfterReturn} available).`
    );
  }

  if (oldStoreItem) {
    oldStoreItem.stock += oldLine.quantity;
    oldStoreItem.soldCount = Math.max(0, (oldStoreItem.soldCount ?? 0) - oldLine.quantity);
    oldStoreItem.salesValue = Math.max(
      0,
      Number(oldStoreItem.salesValue ?? 0) - oldLine.price * oldLine.quantity
    );
    state.inventoryLogs.unshift({
      id: `log-swap-ret-${Date.now()}-${oldStoreItem.id}-${uidSuffix()}`,
      date: timestamp,
      itemName: oldStoreItem.name,
      change: oldLine.quantity,
      reason: 'Swap Return',
    });
  }

  newStoreItem.stock = Math.max(0, newStoreItem.stock - qty);
  newStoreItem.soldCount = (newStoreItem.soldCount ?? 0) + qty;
  newStoreItem.salesValue = Number(newStoreItem.salesValue ?? 0) + Number(newStoreItem.price) * qty;
  state.inventoryLogs.unshift({
    id: `log-swap-out-${Date.now()}-${newStoreItem.id}-${uidSuffix()}`,
    date: timestamp,
    itemName: newStoreItem.name,
    change: -qty,
    reason: 'Swap Out',
  });

  const newItemFund: FundType =
    newStoreItem.fund === 'Ice Cream' || newStoreItem.category === 'Ice Cream Products'
      ? 'Ice Cream'
      : 'Store';

  const updatedItems = order.items.map((line, idx) =>
    idx === params.itemIndex
      ? {
          name: newStoreItem.name,
          quantity: qty,
          price: Number(newStoreItem.price),
          icon: newStoreItem.icon,
          category: newStoreItem.category,
          fund: newItemFund,
        }
      : line
  );

  const splitFunds = (items: OrderTransaction['items']) => {
    let storeSum = 0;
    let icSum = 0;
    for (const it of items) {
      const lineTotal = it.price * it.quantity;
      if (it.fund === 'Ice Cream' || it.category === 'Ice Cream Products') icSum += lineTotal;
      else storeSum += lineTotal;
    }
    return { storeSum, icSum, total: storeSum + icSum };
  };

  const oldSplit = splitFunds(order.items);
  const newSplit = splitFunds(updatedItems);
  const priceDelta = newSplit.total - oldSplit.total;
  const nextOrderFund: FundType =
    newSplit.icSum > 0 && newSplit.storeSum === 0 ? 'Ice Cream' : 'Store';

  const targetMemberId = params.newMemberId || order.memberId;
  const oldMember = state.members.find((m) => m.id === order.memberId);
  const targetMember = state.members.find((m) => m.id === targetMemberId) || oldMember;
  const isMemberChanged = Boolean(targetMember && targetMember.id !== order.memberId);
  const resolvedMemberId = targetMember?.id || order.memberId;
  const resolvedMemberName = targetMember?.name || order.memberName;

  order.memberId = resolvedMemberId;
  order.memberName = resolvedMemberName;
  order.items = updatedItems;
  order.totalAmount = newSplit.total;
  order.fund = nextOrderFund;

  if (!isMemberChanged && oldMember) {
    const nextStore = Math.max(
      0,
      Number(oldMember.storeDebt ?? oldMember.lifetimeDebt) + (newSplit.storeSum - oldSplit.storeSum)
    );
    const nextIc = Math.max(
      0,
      Number(oldMember.iceCreamDebt ?? 0) + (newSplit.icSum - oldSplit.icSum)
    );
    oldMember.storeDebt = nextStore;
    oldMember.iceCreamDebt = nextIc;
    oldMember.lifetimeDebt = nextStore + nextIc;
    oldMember.weeklyTally = Number(oldMember.weeklyTally) + priceDelta;
  } else if (isMemberChanged) {
    if (oldMember) {
      const nextStore = Math.max(
        0,
        Number(oldMember.storeDebt ?? oldMember.lifetimeDebt) - oldSplit.storeSum
      );
      const nextIc = Math.max(0, Number(oldMember.iceCreamDebt ?? 0) - oldSplit.icSum);
      oldMember.storeDebt = nextStore;
      oldMember.iceCreamDebt = nextIc;
      oldMember.lifetimeDebt = nextStore + nextIc;
      oldMember.weeklyTally = Number(oldMember.weeklyTally) - oldSplit.total;
    }
    if (targetMember) {
      const nextStore = Math.max(
        0,
        Number(targetMember.storeDebt ?? targetMember.lifetimeDebt) + newSplit.storeSum
      );
      const nextIc = Math.max(0, Number(targetMember.iceCreamDebt ?? 0) + newSplit.icSum);
      targetMember.storeDebt = nextStore;
      targetMember.iceCreamDebt = nextIc;
      targetMember.lifetimeDebt = nextStore + nextIc;
      targetMember.weeklyTally = Number(targetMember.weeklyTally) + newSplit.total;
    }
  }

  const deltaLabel =
    priceDelta === 0
      ? 'even swap'
      : priceDelta > 0
      ? `+₱${priceDelta.toFixed(2)}`
      : `-₱${Math.abs(priceDelta).toFixed(2)}`;
  const noteSuffix = params.note?.trim() ? ` [${params.note.trim()}]` : '';
  const buyerNote = isMemberChanged
    ? ` · Buyer ${oldMember?.name || order.memberName} -> ${resolvedMemberName}`
    : '';

  pushFallbackActionLog(state, {
    category: 'checkout',
    action: 'Item Swapped / Fixed',
    summary: `Swapped ${oldLine.quantity}x ${oldLine.name} -> ${qty}x ${newStoreItem.name} (${deltaLabel})${buyerNote}${noteSuffix} for ${resolvedMemberName}`,
    targetName: resolvedMemberName,
    amount: priceDelta,
    actor: params.actor,
    timestamp,
  });

  persistState(state);
  return { orderId: order.id, priceDelta, newTotalAmount: newSplit.total };
}

export function fallbackGetDriveSyncConfig(): DriveSyncConfig | null {
  return sanitizeDriveSyncConfig(loadState().driveSyncConfig);
}

export function fallbackSaveDriveSyncConfig(
  rawConfig: unknown,
  actor: FallbackActorMeta
): DriveSyncConfig | null {
  const state = loadState();
  const { timestamp } = nowParts();

  if (rawConfig === null) {
    state.driveSyncConfig = null;
    pushFallbackActionLog(state, {
      category: 'system',
      action: 'Master Drive Unlinked',
      summary: 'Disconnected shared Google Drive ledger link',
      targetName: 'Google Drive',
      actor,
      timestamp,
    });
    persistState(state);
    return null;
  }

  const sanitized = sanitizeDriveSyncConfig(rawConfig);
  if (!sanitized) throw new Error('Invalid Google Drive configuration.');
  state.driveSyncConfig = sanitized;
  pushFallbackActionLog(state, {
    category: 'system',
    action: 'Master Drive Synced',
    summary: `Connected & synced shared Google Drive file ${sanitized.fileName} (${sanitized.ownerEmail})`,
    targetName: sanitized.fileName,
    actor,
    timestamp,
  });
  persistState(state);
  return sanitized;
}

export function fallbackGetSheetsSyncConfig(): SheetsSyncConfig | null {
  return sanitizeSheetsSyncConfig(loadState().sheetsSyncConfig);
}

export function fallbackSaveSheetsSyncConfig(
  rawConfig: unknown,
  actor: FallbackActorMeta
): SheetsSyncConfig | null {
  const state = loadState();
  const { timestamp } = nowParts();

  if (rawConfig === null) {
    state.sheetsSyncConfig = null;
    pushFallbackActionLog(state, {
      category: 'system',
      action: 'Google Sheet Unlinked',
      summary: 'Disconnected live Google Sheets ledger link',
      targetName: 'Google Sheets',
      actor,
      timestamp,
    });
    persistState(state);
    return null;
  }

  const sanitized = sanitizeSheetsSyncConfig(rawConfig);
  if (!sanitized) throw new Error('Invalid Google Sheets configuration.');
  state.sheetsSyncConfig = sanitized;
  pushFallbackActionLog(state, {
    category: 'system',
    action: 'Google Sheet Synced',
    summary: `Synced live Google Sheet "${sanitized.title}" (${sanitized.lastSyncSummary || sanitized.ownerEmail})`,
    targetName: sanitized.title,
    actor,
    timestamp,
  });
  persistState(state);
  return sanitized;
}

export function fallbackRestoreLedgerFromDrive(
  rawSnapshot: unknown,
  actor: FallbackActorMeta
) {
  const state = loadState();
  const { timestamp, dateStr } = nowParts();
  const snap = parseDriveLedgerSnapshot(rawSnapshot);

  state.members = snap.members.map((m) => ({
    ...m,
    storeDebt: Number(m.storeDebt ?? m.lifetimeDebt ?? 0),
    iceCreamDebt: Number(m.iceCreamDebt ?? 0),
  }));
  state.storeItems = snap.storeItems.map((item) => ({
    ...item,
    fund: item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
    soldCount: Math.max(0, Math.floor(Number(item.soldCount || 0))),
    restockCount: Math.max(0, Math.floor(Number(item.restockCount || 0))),
    salesValue: Number(item.salesValue || 0),
  }));
  state.orders = snap.orders.map((o) => ({
    ...o,
    timestamp: String(o.timestamp || timestamp),
    date: String(o.date || dateStr),
    fund: o.fund || 'Store',
  }));
  state.settlements = snap.settlements;
  state.pastSemesterLedger = snap.pastSemesterLedger;
  state.pastSemesterLogs = snap.pastSemesterLogs;
  state.inventoryLogs = snap.inventoryLogs;
  if (snap.communityNotice) state.communityNotice = snap.communityNotice;
  if (snap.semesterTransparency) {
    state.semesterTransparency = sanitizeSemesterTransparencyState(
      snap.semesterTransparency,
      INITIAL_SEMESTER_TRANSPARENCY
    );
  }

  pushFallbackActionLog(state, {
    category: 'system',
    action: 'Restored from Master Drive',
    summary: `Pulled & applied Google Drive snapshot (${snap.members.length} members, ${snap.storeItems.length} SKUs, ${snap.orders.length} orders)`,
    targetName: 'Google Drive Sync',
    actor,
    timestamp,
  });

  persistState(state);
}

export function fallbackSubmitItemRequest(params: {
  memberName: string;
  itemName: string;
  notes?: string;
  actor: FallbackActorMeta;
}): ItemRequest {
  const state = loadState();
  const { dateStr, timestamp } = nowParts();
  const cleanItem = params.itemName.trim().slice(0, 80);
  if (!cleanItem) {
    throw new Error('Requested item name is required.');
  }
  const cleanMember = params.memberName.trim().slice(0, 80) || params.actor.name || 'Community Member';
  const cleanNotes = (params.notes || '').trim().slice(0, 200);

  const reqEntry: ItemRequest = {
    id: `req-${Date.now()}-${uidSuffix()}`,
    memberName: cleanMember,
    itemName: cleanItem,
    notes: cleanNotes,
    status: 'pending',
    date: dateStr,
  };
  if (!Array.isArray(state.itemRequests)) state.itemRequests = [];
  state.itemRequests.unshift(reqEntry);
  if (state.itemRequests.length > 200) {
    state.itemRequests = state.itemRequests.slice(0, 200);
  }

  pushFallbackActionLog(state, {
    category: 'catalog',
    action: 'Snack Requested',
    summary: `${cleanMember} requested "${cleanItem}"${cleanNotes ? ` (${cleanNotes})` : ''}`,
    targetName: cleanItem,
    actor: params.actor,
    timestamp,
  });
  persistState(state);
  return reqEntry;
}

export function fallbackUpdateItemRequestStatus(params: {
  id: string;
  status: ItemRequest['status'];
  actor: FallbackActorMeta;
}): ItemRequest | null {
  const state = loadState();
  const { timestamp } = nowParts();
  if (!Array.isArray(state.itemRequests)) return null;
  const idx = state.itemRequests.findIndex((r) => r.id === params.id);
  if (idx < 0) return null;
  state.itemRequests[idx] = { ...state.itemRequests[idx], status: params.status };
  const updated = state.itemRequests[idx];
  pushFallbackActionLog(state, {
    category: 'catalog',
    action: `Request ${params.status === 'approved' ? 'Approved' : params.status === 'dismissed' ? 'Dismissed' : 'Reopened'}`,
    summary: `Marked request "${updated.itemName}" from ${updated.memberName} as ${params.status}`,
    targetName: updated.itemName,
    actor: params.actor,
    timestamp,
  });
  persistState(state);
  return updated;
}

export function fallbackDeleteItemRequest(id: string, actor: FallbackActorMeta) {
  const state = loadState();
  const { timestamp } = nowParts();
  if (!Array.isArray(state.itemRequests)) return;
  const target = state.itemRequests.find((r) => r.id === id);
  state.itemRequests = state.itemRequests.filter((r) => r.id !== id);
  if (target) {
    pushFallbackActionLog(state, {
      category: 'catalog',
      action: 'Request Removed',
      summary: `Removed snack request "${target.itemName}" (${target.memberName})`,
      targetName: target.itemName,
      actor,
      timestamp,
    });
  }
  persistState(state);
}

