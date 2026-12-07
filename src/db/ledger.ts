import { asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  actionLogs,
  canteenSettings,
  inventoryLogs,
  members,
  orders,
  pastSemesterLedger,
  pastSemesterLogs,
  settlements,
  storeItems,
} from './schema.ts';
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
  CategoryType,
  CohortDebtEntry,
  CohortGroup,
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
import {
  parseDriveLedgerSnapshot,
  sanitizeDriveSyncConfig,
} from '../utils/googleDriveSync.ts';
import { sanitizeSheetsSyncConfig } from '../utils/googleSheetsSync.ts';
import {
  fallbackAddMember,
  fallbackAppendActionLog,
  fallbackApplyBulkPaste,
  fallbackApplyCohortDebtsToRoster,
  fallbackClearInventoryLogs,
  fallbackDeleteItemRequest,
  fallbackDeleteOrder,
  fallbackDeleteSettlement,
  fallbackDeleteStoreItem,
  fallbackGetDriveSyncConfig,
  fallbackGetLedgerSnapshot,
  fallbackGetSheetsSyncConfig,
  fallbackRecordCheckout,
  fallbackRecordPastSemesterPayment,
  fallbackRecordSettlement,
  fallbackResetBaseline,
  fallbackRestockInvoice,
  fallbackRestoreLedgerFromDrive,
  fallbackSaveDriveSyncConfig,
  fallbackSaveSheetsSyncConfig,
  fallbackSaveStoreItem,
  fallbackSubmitItemRequest,
  fallbackSwapOrderItem,
  fallbackSyncIceCream,
  fallbackSyncPhotoAudit,
  fallbackUpdateItemRequestStatus,
  fallbackUpdateNotice,
  fallbackUpdateSemesterTransparency,
  fallbackUpdateStock,
  isPostgresConnectionError,
  isSqlSocketAvailable,
  markPostgresUnavailable,
} from './localFallbackStore.ts';

export const DEFAULT_NOTICE =
  'Good Day everyone please be reminded of your past debt & weekly chits';

async function runLedgerOp<T>(pgFn: () => Promise<T>, fallbackFn: () => T): Promise<T> {
  if (!isSqlSocketAvailable()) {
    return fallbackFn();
  }
  try {
    return await pgFn();
  } catch (error) {
    if (isPostgresConnectionError(error)) {
      markPostgresUnavailable();
      return fallbackFn();
    }
    throw error;
  }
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

export interface ActorMeta {
  uid: string;
  email: string;
  name: string;
}

export async function appendActionLog(
  txOrDb: Pick<typeof db, 'insert'>,
  params: {
    category: AppActionCategory;
    action: string;
    summary: string;
    targetName?: string;
    amount?: number | null;
    actor: ActorMeta;
    timestamp?: string;
  }
): Promise<AppActionLog> {
  if (txOrDb === db && !isSqlSocketAvailable()) {
    return fallbackAppendActionLog(params);
  }
  const ts = params.timestamp || nowParts().timestamp;
  const entry: AppActionLog = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: ts,
    category: params.category,
    action: params.action,
    summary: params.summary,
    targetName: params.targetName || '',
    amount: params.amount ?? null,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorName: params.actor.name,
  };
  try {
    await txOrDb.insert(actionLogs).values({
      id: entry.id,
      timestamp: entry.timestamp,
      category: entry.category,
      action: entry.action,
      summary: entry.summary,
      targetName: entry.targetName,
      amount: entry.amount,
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail,
      actorName: entry.actorName,
    });
    return entry;
  } catch (error) {
    if (txOrDb === db && isPostgresConnectionError(error)) {
      markPostgresUnavailable();
      return fallbackAppendActionLog(params);
    }
    throw error;
  }
}

let seedPromise: Promise<void> | null = null;

const CURRENT_BASELINE_VERSION = '2';

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const seederActor: ActorMeta = {
        uid: 'system',
        email: 'system@smsc.ledger',
        name: 'SMSC Baseline Seeder',
      };
      const existing = await db.select({ id: members.id }).from(members).limit(1);
      if (existing.length === 0) {
        await seedAllBaselineTables(seederActor, false, false);
        return;
      }

      const verRows = await db
        .select({ value: canteenSettings.value })
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'baseline_version'))
        .limit(1);
      if (verRows[0]?.value !== CURRENT_BASELINE_VERSION) {
        await seedAllBaselineTables(seederActor, true, true);
      }
    } catch (err) {
      seedPromise = null;
      throw err;
    }
  })();
  return seedPromise;
}

async function seedAllBaselineTables(
  actor: ActorMeta,
  clearExisting: boolean,
  isUpgrade: boolean = false
) {
  await db.transaction(async (tx) => {
    if (clearExisting) {
      await tx.delete(members);
      await tx.delete(storeItems);
      await tx.delete(orders);
      await tx.delete(settlements);
      await tx.delete(pastSemesterLedger);
      await tx.delete(pastSemesterLogs);
      await tx.delete(inventoryLogs);
    }

    if (INITIAL_MEMBERS.length > 0) {
      await tx
        .insert(members)
        .values(
          INITIAL_MEMBERS.map((m, idx) => ({
            id: m.id,
            name: m.name,
            cohort: m.cohort || null,
            weeklyTally: m.weeklyTally,
            lifetimeDebt: m.lifetimeDebt,
            storeDebt: m.storeDebt ?? m.lifetimeDebt,
            iceCreamDebt: m.iceCreamDebt ?? 0,
            creditLimit: m.creditLimit,
            isCustom: Boolean(m.isCustom),
            sortOrder: idx,
          }))
        )
        .onConflictDoNothing();
    }

    if (INITIAL_STORE_ITEMS.length > 0) {
      await tx
        .insert(storeItems)
        .values(
          INITIAL_STORE_ITEMS.map((item, idx) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            subCategory: item.subCategory || null,
            description: item.description,
            price: item.price,
            stock: item.stock,
            icon: item.icon,
            fund: item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
            soldCount: item.soldCount ?? 0,
            restockCount: item.restockCount ?? 0,
            salesValue: item.salesValue ?? 0,
            sortOrder: idx,
          }))
        )
        .onConflictDoNothing();
    }

    if (INITIAL_ORDERS.length > 0) {
      for (let i = 0; i < INITIAL_ORDERS.length; i += 100) {
        const chunk = INITIAL_ORDERS.slice(i, i + 100);
        await tx
          .insert(orders)
          .values(
            chunk.map((o) => ({
              id: o.id,
              memberId: o.memberId,
              memberName: o.memberName,
              items: o.items,
              totalAmount: o.totalAmount,
              timestamp: o.timestamp,
              date: o.date,
              fund: o.fund || 'Store',
              actorUid: 'baseline',
              actorEmail: 'baseline@smsc.ledger',
            }))
          )
          .onConflictDoNothing();
      }
    }

    if (INITIAL_SETTLEMENTS.length > 0) {
      await tx
        .insert(settlements)
        .values(
          INITIAL_SETTLEMENTS.map((s) => ({
            id: s.id,
            memberId: s.memberId || null,
            memberName: s.memberName,
            fund: s.fund,
            details: s.details,
            amount: s.amount,
            timestamp: s.timestamp,
            date: s.date,
            method: s.method || 'Cash Payment',
            actorUid: 'baseline',
            actorEmail: 'baseline@smsc.ledger',
          }))
        )
        .onConflictDoNothing();
    }

    if (DEBT_COLLECTION_NOV11.length > 0) {
      await tx
        .insert(pastSemesterLedger)
        .values(
          DEBT_COLLECTION_NOV11.map((entry, idx) => ({
            id: entry.id,
            name: entry.name,
            cohort: entry.cohort,
            amount: entry.amount,
            settled: entry.settled ?? 0,
            noteDate: entry.noteDate || null,
            sortOrder: idx,
          }))
        )
        .onConflictDoNothing();
    }

    if (INITIAL_PAST_SEMESTER_LOGS.length > 0) {
      await tx
        .insert(pastSemesterLogs)
        .values(
          INITIAL_PAST_SEMESTER_LOGS.map((l) => ({
            id: l.id,
            timestamp: l.timestamp,
            memberName: l.memberName,
            cohort: l.cohort,
            amountPaid: l.amountPaid,
            remainingAfter: l.remainingAfter,
            note: l.note,
            actorUid: 'baseline',
            actorEmail: 'baseline@smsc.ledger',
          }))
        )
        .onConflictDoNothing();
    }

    if (INITIAL_LOGS.length > 0) {
      await tx
        .insert(inventoryLogs)
        .values(
          INITIAL_LOGS.map((l) => ({
            id: l.id,
            date: l.date,
            itemName: l.itemName,
            change: l.change,
            reason: l.reason,
            actorEmail: 'baseline@smsc.ledger',
          }))
        )
        .onConflictDoNothing();
    }

    await tx
      .insert(canteenSettings)
      .values({
        key: 'community_notice',
        value: DEFAULT_NOTICE,
        updatedBy: actor.email,
      })
      .onConflictDoNothing();

    if (clearExisting && !isUpgrade) {
      await tx
        .insert(canteenSettings)
        .values({
          key: 'semester_transparency_v1',
          value: JSON.stringify(INITIAL_SEMESTER_TRANSPARENCY),
          updatedBy: actor.email,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: canteenSettings.key,
          set: {
            value: JSON.stringify(INITIAL_SEMESTER_TRANSPARENCY),
            updatedBy: actor.email,
            updatedAt: new Date(),
          },
        });
    } else {
      await tx
        .insert(canteenSettings)
        .values({
          key: 'semester_transparency_v1',
          value: JSON.stringify(INITIAL_SEMESTER_TRANSPARENCY),
          updatedBy: actor.email,
        })
        .onConflictDoNothing();
    }

    await tx
      .insert(canteenSettings)
      .values({
        key: 'baseline_version',
        value: CURRENT_BASELINE_VERSION,
        updatedBy: actor.email,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: canteenSettings.key,
        set: {
          value: CURRENT_BASELINE_VERSION,
          updatedBy: actor.email,
          updatedAt: new Date(),
        },
      });

    await appendActionLog(tx, {
      category: 'system',
      action: isUpgrade
        ? 'Baseline Upgraded to Dec 6, 2026'
        : clearExisting
        ? 'Baseline Restored'
        : 'Database Initialized',
      summary: isUpgrade
        ? 'Upgraded unified Cloud SQL ledger to Dec 6, 2026 baseline (83 members, 93 SKUs, 617 orders)'
        : clearExisting
        ? 'Restored official Dec 6, 2026 SMSC Ledger baseline (83 members, 93 SKUs, 617 orders)'
        : 'Initialized Cloud SQL PostgreSQL with Dec 6, 2026 SMSC Ledger baseline',
      targetName: 'SMSC Ledger',
      actor,
    });
  });
}

function mapMember(row: typeof members.$inferSelect): Member {
  return {
    id: row.id,
    name: row.name,
    cohort: (row.cohort as CohortGroup) || undefined,
    weeklyTally: Number(row.weeklyTally),
    lifetimeDebt: Number(row.lifetimeDebt),
    storeDebt: Number(row.storeDebt),
    iceCreamDebt: Number(row.iceCreamDebt),
    creditLimit: Number(row.creditLimit),
    isCustom: row.isCustom,
  };
}

function mapStoreItem(row: typeof storeItems.$inferSelect): StoreItem {
  return {
    id: row.id,
    name: row.name,
    category: row.category as Exclude<CategoryType, 'All'>,
    subCategory: row.subCategory || undefined,
    description: row.description,
    price: Number(row.price),
    stock: row.stock,
    icon: row.icon,
    fund: (row.fund as FundType) || 'Store',
    soldCount: row.soldCount,
    restockCount: row.restockCount,
    salesValue: Number(row.salesValue),
  };
}

function mapOrder(row: typeof orders.$inferSelect): OrderTransaction {
  return {
    id: row.id,
    memberId: row.memberId,
    memberName: row.memberName,
    items: row.items,
    totalAmount: Number(row.totalAmount),
    timestamp: row.timestamp,
    date: row.date,
    fund: (row.fund as FundType) || 'Store',
  };
}

function mapSettlement(row: typeof settlements.$inferSelect): SettlementRecord {
  return {
    id: row.id,
    memberId: row.memberId || undefined,
    memberName: row.memberName,
    fund: (row.fund as FundType) || 'Store',
    details: row.details,
    amount: Number(row.amount),
    timestamp: row.timestamp,
    date: row.date,
    method: row.method || undefined,
  };
}

function mapPastLedger(row: typeof pastSemesterLedger.$inferSelect): CohortDebtEntry {
  return {
    id: row.id,
    name: row.name,
    cohort: row.cohort as CohortGroup,
    amount: Number(row.amount),
    settled: Number(row.settled),
    noteDate: row.noteDate || undefined,
  };
}

function mapPastLog(row: typeof pastSemesterLogs.$inferSelect): PastSemesterPaymentLog {
  return {
    id: row.id,
    timestamp: row.timestamp,
    memberName: row.memberName,
    cohort: row.cohort as CohortGroup,
    amountPaid: Number(row.amountPaid),
    remainingAfter: Number(row.remainingAfter),
    note: row.note,
  };
}

function mapInventoryLog(row: typeof inventoryLogs.$inferSelect): InventoryLog {
  return {
    id: row.id,
    date: row.date,
    itemName: row.itemName,
    change: row.change,
    reason: row.reason as InventoryLog['reason'],
  };
}

function mapActionLog(row: typeof actionLogs.$inferSelect): AppActionLog {
  return {
    id: row.id,
    timestamp: row.timestamp,
    category: row.category as AppActionCategory,
    action: row.action,
    summary: row.summary,
    targetName: row.targetName,
    amount: row.amount !== null ? Number(row.amount) : null,
    actorUid: row.actorUid,
    actorEmail: row.actorEmail,
    actorName: row.actorName,
  };
}

export async function getLedgerSnapshot(includeActionMemory: boolean) {
  return runLedgerOp(
    async () => {
      try {
        await ensureSeeded();

    const [
      memberRows,
      itemRows,
      orderRows,
      settlementRows,
      pastRows,
      pastLogRows,
      invLogRows,
      noticeRows,
      transparencyRows,
      driveConfigRows,
      sheetsConfigRows,
      itemRequestRows,
      actLogRows,
    ] = await Promise.all([
      db.select().from(members).orderBy(asc(members.sortOrder), asc(members.name)),
      db.select().from(storeItems).orderBy(asc(storeItems.sortOrder), asc(storeItems.name)),
      db.select().from(orders).orderBy(desc(orders.timestamp)),
      db.select().from(settlements).orderBy(desc(settlements.timestamp)),
      db
        .select()
        .from(pastSemesterLedger)
        .orderBy(asc(pastSemesterLedger.sortOrder), asc(pastSemesterLedger.name)),
      db.select().from(pastSemesterLogs).orderBy(desc(pastSemesterLogs.timestamp)),
      db.select().from(inventoryLogs).orderBy(desc(inventoryLogs.date)),
      db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'community_notice'))
        .limit(1),
      db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'semester_transparency_v1'))
        .limit(1),
      db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'drive_sync_config'))
        .limit(1),
      db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'sheets_sync_config'))
        .limit(1),
      db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'canteen_item_requests_v1'))
        .limit(1),
      db.select().from(actionLogs).orderBy(desc(actionLogs.createdAt)).limit(500),
    ]);

    let semesterTransparency: SemesterTransparencyState = INITIAL_SEMESTER_TRANSPARENCY;
    if (transparencyRows[0]?.value) {
      try {
        semesterTransparency = sanitizeSemesterTransparencyState(
          JSON.parse(transparencyRows[0].value),
          INITIAL_SEMESTER_TRANSPARENCY
        );
      } catch {
        semesterTransparency = INITIAL_SEMESTER_TRANSPARENCY;
      }
    }

    let driveSyncConfig: DriveSyncConfig | null = null;
    if (driveConfigRows[0]?.value) {
      try {
        driveSyncConfig = sanitizeDriveSyncConfig(JSON.parse(driveConfigRows[0].value));
      } catch {
        driveSyncConfig = null;
      }
    }

    let sheetsSyncConfig: SheetsSyncConfig | null = null;
    if (sheetsConfigRows[0]?.value) {
      try {
        sheetsSyncConfig = sanitizeSheetsSyncConfig(JSON.parse(sheetsConfigRows[0].value));
      } catch {
        sheetsSyncConfig = null;
      }
    }

    let itemRequests: ItemRequest[] = [];
    if (itemRequestRows[0]?.value) {
      try {
        const parsed = JSON.parse(itemRequestRows[0].value);
        if (Array.isArray(parsed)) itemRequests = parsed;
      } catch {
        itemRequests = [];
      }
    }

    const mappedActionLogs = actLogRows.map((row) => {
      const mapped = mapActionLog(row);
      if (!includeActionMemory) {
        return {
          ...mapped,
          actorUid: '',
          actorEmail: '',
        };
      }
      return mapped;
    });

      return {
        members: memberRows.map(mapMember),
        storeItems: itemRows.map(mapStoreItem),
        orders: orderRows.map(mapOrder),
        settlements: settlementRows.map(mapSettlement),
        pastSemesterLedger: pastRows.map(mapPastLedger),
        pastSemesterLogs: pastLogRows.map(mapPastLog),
        inventoryLogs: invLogRows.map(mapInventoryLog),
        communityNotice: noticeRows[0]?.value || DEFAULT_NOTICE,
        semesterTransparency,
        driveSyncConfig,
        sheetsSyncConfig,
        itemRequests,
        actionLogs: mappedActionLogs,
      };
      } catch (error) {
        if (isPostgresConnectionError(error)) {
          throw error;
        }
        console.error('Database query failed in getLedgerSnapshot:', error);
        throw new Error('Failed to load canteen ledger data.', { cause: error });
      }
    },
    () => fallbackGetLedgerSnapshot(includeActionMemory)
  );
}

export async function recordCheckoutDb(params: {
  memberId: string;
  cartLines: Array<{ itemId: string; quantity: number }>;
  actor: ActorMeta;
}) {
  const { dateStr, timestamp } = nowParts();

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const memberRows = await tx
      .select()
      .from(members)
      .where(eq(members.id, params.memberId))
      .limit(1);
    const targetMember = memberRows[0];
    if (!targetMember) {
      throw new Error('Member account not found.');
    }

    const allItems = await tx.select().from(storeItems);
    const itemMap = new Map(allItems.map((i) => [i.id, i]));

    let totalCharge = 0;
    let storeCharge = 0;
    let iceCreamCharge = 0;
    const orderItems: OrderTransaction['items'] = [];

    for (const line of params.cartLines) {
      const qty = Math.floor(line.quantity);
      if (qty <= 0) continue;
      const storeItem = itemMap.get(line.itemId);
      if (!storeItem) {
        throw new Error(`Item ${line.itemId} not found.`);
      }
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

      await tx
        .update(storeItems)
        .set({
          stock: storeItem.stock - qty,
          soldCount: storeItem.soldCount + qty,
          salesValue: Number(storeItem.salesValue) + lineTotal,
          updatedAt: new Date(),
        })
        .where(eq(storeItems.id, storeItem.id));

      await tx.insert(inventoryLogs).values({
        id: `log-${Date.now()}-${storeItem.id}-${uidSuffix()}`,
        date: timestamp,
        itemName: storeItem.name,
        change: -qty,
        reason: 'Sale',
        actorEmail: params.actor.email,
      });
    }

    if (orderItems.length === 0) {
      throw new Error('Cart has no valid items.');
    }

    const orderFund: FundType =
      iceCreamCharge > 0 && storeCharge === 0 ? 'Ice Cream' : 'Store';
    const orderId = `order-${Date.now()}-${uidSuffix()}`;

    await tx.insert(orders).values({
      id: orderId,
      memberId: targetMember.id,
      memberName: targetMember.name,
      items: orderItems,
      totalAmount: totalCharge,
      timestamp,
      date: dateStr,
      fund: orderFund,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
    });

    const nextStoreDebt = Number(targetMember.storeDebt) + storeCharge;
    const nextIcDebt = Number(targetMember.iceCreamDebt) + iceCreamCharge;
    await tx
      .update(members)
      .set({
        storeDebt: nextStoreDebt,
        iceCreamDebt: nextIcDebt,
        lifetimeDebt: nextStoreDebt + nextIcDebt,
        weeklyTally: Number(targetMember.weeklyTally) + totalCharge,
        updatedAt: new Date(),
      })
      .where(eq(members.id, targetMember.id));

    const itemSummary = orderItems.map((i) => `${i.quantity}x ${i.name}`).join(', ');
    await appendActionLog(tx, {
      category: 'checkout',
      action: 'Chit Checkout',
      summary: `${targetMember.name} charged ₱${totalCharge.toFixed(2)} (${itemSummary})`,
      targetName: targetMember.name,
      amount: totalCharge,
      actor: params.actor,
      timestamp,
    });

      return { orderId, totalCharge };
    }),
    () => fallbackRecordCheckout(params)
  );
}

export async function recordSettlementDb(params: {
  memberId: string;
  amount: number;
  method: string;
  fund: FundType;
  actor: ActorMeta;
}) {
  const { dateStr, timestamp } = nowParts();

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const memberRows = await tx
      .select()
      .from(members)
      .where(eq(members.id, params.memberId))
      .limit(1);
    const target = memberRows[0];
    if (!target) throw new Error('Member not found.');

    const amount = Number(params.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Settlement amount must be positive.');
    }

    const curStore = Number(target.storeDebt);
    const curIc = Number(target.iceCreamDebt);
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
    await tx.insert(settlements).values({
      id: stlId,
      memberId: target.id,
      memberName: target.name,
      fund: params.fund,
      details: `${params.fund} Settlement (${params.method})`,
      amount,
      timestamp,
      date: dateStr,
      method: params.method,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
    });

    await tx
      .update(members)
      .set({
        storeDebt: nextStore,
        iceCreamDebt: nextIc,
        lifetimeDebt: Math.max(0, nextStore + nextIc),
        weeklyTally: Number(target.weeklyTally) - amount,
        updatedAt: new Date(),
      })
      .where(eq(members.id, target.id));

    await appendActionLog(tx, {
      category: 'settlement',
      action: 'Debt Settled',
      summary: `Settled ₱${amount.toFixed(2)} (${params.fund} · ${params.method}) for ${target.name}`,
      targetName: target.name,
      amount,
      actor: params.actor,
      timestamp,
    });

      return { stlId };
    }),
    () => fallbackRecordSettlement(params)
  );
}

export async function recordPastSemesterPaymentDb(params: {
  entryId: string;
  amount: number;
  note: string;
  actor: ActorMeta;
}) {
  const { timestamp } = nowParts();

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(pastSemesterLedger)
      .where(eq(pastSemesterLedger.id, params.entryId))
      .limit(1);
    const target = rows[0];
    if (!target) throw new Error('Past semester entry not found.');

    const alreadyPaid = Number(target.settled || 0);
    const remBefore = Math.max(0, Number(target.amount) - alreadyPaid);
    const applied = Math.min(remBefore, Number(params.amount));
    if (!Number.isFinite(applied) || applied <= 0) {
      throw new Error('Payment amount must be positive.');
    }

    const newSettled = alreadyPaid + applied;
    const remAfter = Math.max(0, Number(target.amount) - newSettled);

    await tx
      .update(pastSemesterLedger)
      .set({ settled: newSettled, updatedAt: new Date() })
      .where(eq(pastSemesterLedger.id, target.id));

    await tx.insert(pastSemesterLogs).values({
      id: `psl-${Date.now()}-${uidSuffix()}`,
      timestamp,
      memberName: target.name,
      cohort: target.cohort,
      amountPaid: applied,
      remainingAfter: remAfter,
      note: params.note.trim() || 'Counter payment',
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
    });

    await appendActionLog(tx, {
      category: 'past_sem',
      action: 'Past Sem Payment',
      summary: `Recorded ₱${applied.toFixed(2)} Past Sem payment for ${target.name} (${target.cohort}) · Rem ₱${remAfter.toFixed(2)}`,
      targetName: target.name,
      amount: applied,
      actor: params.actor,
      timestamp,
    });
    }),
    () => fallbackRecordPastSemesterPayment(params)
  );
}

export async function deleteOrderDb(orderId: string, actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const orderRows = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    const orderToDelete = orderRows[0];
    if (!orderToDelete) throw new Error('Transaction not found.');

    const storeRestore = orderToDelete.items
      .filter((i) => i.fund !== 'Ice Cream' && i.category !== 'Ice Cream Products')
      .reduce((s, i) => s + i.price * i.quantity, 0);
    const icRestore = Number(orderToDelete.totalAmount) - storeRestore;

    const memberRows = await tx
      .select()
      .from(members)
      .where(eq(members.id, orderToDelete.memberId))
      .limit(1);
    if (memberRows[0]) {
      const m = memberRows[0];
      const nextStore = Math.max(0, Number(m.storeDebt) - storeRestore);
      const nextIc = Math.max(0, Number(m.iceCreamDebt) - icRestore);
      await tx
        .update(members)
        .set({
          storeDebt: nextStore,
          iceCreamDebt: nextIc,
          lifetimeDebt: nextStore + nextIc,
          weeklyTally: Number(m.weeklyTally) - Number(orderToDelete.totalAmount),
          updatedAt: new Date(),
        })
        .where(eq(members.id, m.id));
    }

    const allItems = await tx.select().from(storeItems);
    for (const itemInOrder of orderToDelete.items) {
      const match = allItems.find((s) => s.name === itemInOrder.name);
      if (match) {
        await tx
          .update(storeItems)
          .set({
            stock: match.stock + itemInOrder.quantity,
            soldCount: Math.max(0, match.soldCount - itemInOrder.quantity),
            salesValue: Math.max(
              0,
              Number(match.salesValue) - itemInOrder.price * itemInOrder.quantity
            ),
            updatedAt: new Date(),
          })
          .where(eq(storeItems.id, match.id));

        await tx.insert(inventoryLogs).values({
          id: `log-void-${Date.now()}-${match.id}-${uidSuffix()}`,
          date: timestamp,
          itemName: match.name,
          change: itemInOrder.quantity,
          reason: 'Adjustment',
          actorEmail: actor.email,
        });
      }
    }

    await tx.delete(orders).where(eq(orders.id, orderId));

    await appendActionLog(tx, {
      category: 'checkout',
      action: 'Transaction Voided',
      summary: `Removed ₱${Number(orderToDelete.totalAmount).toFixed(2)} transaction for ${orderToDelete.memberName} & restored inventory`,
      targetName: orderToDelete.memberName,
      amount: -Number(orderToDelete.totalAmount),
      actor,
      timestamp,
    });
    }),
    () => fallbackDeleteOrder(orderId, actor)
  );
}

export async function deleteSettlementDb(settlementId: string, actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const stlRows = await tx
      .select()
      .from(settlements)
      .where(eq(settlements.id, settlementId))
      .limit(1);
    const stl = stlRows[0];
    if (!stl) throw new Error('Settlement not found.');

    const allMembers = await tx.select().from(members);
    const m = allMembers.find(
      (mem) => mem.id === stl.memberId || mem.name === stl.memberName
    );
    if (m) {
      const nextStore =
        stl.fund === 'Ice Cream'
          ? Number(m.storeDebt)
          : Number(m.storeDebt) + Number(stl.amount);
      const nextIc =
        stl.fund === 'Ice Cream'
          ? Number(m.iceCreamDebt) + Number(stl.amount)
          : Number(m.iceCreamDebt);
      await tx
        .update(members)
        .set({
          storeDebt: nextStore,
          iceCreamDebt: nextIc,
          lifetimeDebt: nextStore + nextIc,
          weeklyTally: Number(m.weeklyTally) + Number(stl.amount),
          updatedAt: new Date(),
        })
        .where(eq(members.id, m.id));
    }

    await tx.delete(settlements).where(eq(settlements.id, settlementId));

    await appendActionLog(tx, {
      category: 'settlement',
      action: 'Settlement Reversed',
      summary: `Reversed ₱${Number(stl.amount).toFixed(2)} settlement for ${stl.memberName}`,
      targetName: stl.memberName,
      amount: -Number(stl.amount),
      actor,
      timestamp,
    });
    }),
    () => fallbackDeleteSettlement(settlementId, actor)
  );
}

export async function addMemberDb(params: {
  name: string;
  creditLimit: number;
  actor: ActorMeta;
}) {
  const { timestamp } = nowParts();
  const id = `mem-${Date.now()}`;
  const cleanName = params.name.trim();
  const limit = Math.max(100, Number(params.creditLimit) || 1000);

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    await tx.insert(members).values({
      id,
      name: cleanName,
      weeklyTally: 0,
      lifetimeDebt: 0,
      storeDebt: 0,
      iceCreamDebt: 0,
      creditLimit: limit,
      isCustom: true,
      sortOrder: -1,
    });

    await appendActionLog(tx, {
      category: 'member',
      action: 'Member Enrolled',
      summary: `Enrolled ${cleanName} (Credit limit ₱${limit.toFixed(2)})`,
      targetName: cleanName,
      amount: limit,
      actor: params.actor,
      timestamp,
    });

    return { id };
    }),
    () => fallbackAddMember(params)
  );
}

export async function saveStoreItemDb(params: {
  existingId?: string;
  itemData: Omit<StoreItem, 'id'>;
  actor: ActorMeta;
}) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const fund =
      params.itemData.fund ||
      (params.itemData.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store');

    if (params.existingId) {
      await tx
        .update(storeItems)
        .set({
          name: params.itemData.name,
          category: params.itemData.category,
          subCategory: params.itemData.subCategory || null,
          description: params.itemData.description,
          price: Number(params.itemData.price),
          stock: Math.max(0, Math.floor(params.itemData.stock)),
          icon: params.itemData.icon,
          fund,
          updatedAt: new Date(),
        })
        .where(eq(storeItems.id, params.existingId));

      await appendActionLog(tx, {
        category: 'catalog',
        action: 'Item Updated',
        summary: `Updated ${params.itemData.name} (₱${Number(params.itemData.price).toFixed(2)}, Stock ${params.itemData.stock})`,
        targetName: params.itemData.name,
        amount: Number(params.itemData.price),
        actor: params.actor,
        timestamp,
      });
      return { id: params.existingId };
    } else {
      const id = `prod-${Date.now()}`;
      await tx.insert(storeItems).values({
        id,
        name: params.itemData.name,
        category: params.itemData.category,
        subCategory: params.itemData.subCategory || null,
        description: params.itemData.description,
        price: Number(params.itemData.price),
        stock: Math.max(0, Math.floor(params.itemData.stock)),
        icon: params.itemData.icon,
        fund,
        soldCount: 0,
        restockCount: Math.max(0, Math.floor(params.itemData.stock)),
        salesValue: 0,
        sortOrder: -1,
      });

      await appendActionLog(tx, {
        category: 'catalog',
        action: 'Item Added',
        summary: `Added ${params.itemData.name} (${params.itemData.category}) at ₱${Number(params.itemData.price).toFixed(2)} with ${params.itemData.stock} stock`,
        targetName: params.itemData.name,
        amount: Number(params.itemData.price),
        actor: params.actor,
        timestamp,
      });
      return { id };
    }
    }),
    () => fallbackSaveStoreItem(params)
  );
}

export async function updateStockDb(params: {
  itemId: string;
  newStock: number;
  actor: ActorMeta;
}) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(storeItems)
      .where(eq(storeItems.id, params.itemId))
      .limit(1);
    const item = rows[0];
    if (!item) throw new Error('Store item not found.');

    const targetStock = Math.max(0, Math.floor(params.newStock));
    const delta = targetStock - item.stock;
    if (delta === 0) return;

    await tx
      .update(storeItems)
      .set({
        stock: targetStock,
        restockCount: delta > 0 ? item.restockCount + delta : item.restockCount,
        updatedAt: new Date(),
      })
      .where(eq(storeItems.id, item.id));

    await tx.insert(inventoryLogs).values({
      id: `log-adj-${Date.now()}-${item.id}`,
      date: timestamp,
      itemName: item.name,
      change: delta,
      reason: delta > 0 ? 'Restock' : 'Adjustment',
      actorEmail: params.actor.email,
    });

    await appendActionLog(tx, {
      category: 'inventory',
      action: delta > 0 ? 'Stock Restocked' : 'Stock Adjusted',
      summary: `${item.name}: ${item.stock} -> ${targetStock} (${delta > 0 ? `+${delta}` : delta})`,
      targetName: item.name,
      amount: delta,
      actor: params.actor,
      timestamp,
    });
    }),
    () => fallbackUpdateStock(params)
  );
}

export async function deleteStoreItemDb(itemId: string, actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(storeItems)
      .where(eq(storeItems.id, itemId))
      .limit(1);
    const item = rows[0];
    if (!item) return;

    await tx.delete(storeItems).where(eq(storeItems.id, itemId));
    await appendActionLog(tx, {
      category: 'catalog',
      action: 'Item Deleted',
      summary: `Removed ${item.name} from store catalog`,
      targetName: item.name,
      actor,
      timestamp,
    });
    }),
    () => fallbackDeleteStoreItem(itemId, actor)
  );
}

export async function updateNoticeDb(notice: string, actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    await tx
      .insert(canteenSettings)
      .values({
        key: 'community_notice',
        value: notice,
        updatedBy: actor.email,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: canteenSettings.key,
        set: {
          value: notice,
          updatedBy: actor.email,
          updatedAt: new Date(),
        },
      });

    await appendActionLog(tx, {
      category: 'notice',
      action: 'Notice Updated',
      summary: `Updated community notice banner: "${notice.slice(0, 100)}"`,
      targetName: 'Community Banner',
      actor,
      timestamp,
    });
    }),
    () => fallbackUpdateNotice(notice, actor)
  );
}

export async function updateSemesterTransparencyDb(
  rawState: unknown,
  actor: ActorMeta
): Promise<SemesterTransparencyState> {
  const { timestamp } = nowParts();
  const sanitized = sanitizeSemesterTransparencyState(
    rawState,
    INITIAL_SEMESTER_TRANSPARENCY
  );
  const summary = calculateSemesterTransparencySummary(sanitized);

  return runLedgerOp(
    async () => {
      await db.transaction(async (tx) => {
        await tx
          .insert(canteenSettings)
          .values({
            key: 'semester_transparency_v1',
            value: JSON.stringify(sanitized),
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(sanitized),
              updatedBy: actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'report',
          action: 'Semester Transparency Updated',
          summary: `Updated semester cash flow (${sanitized.cashFlowEntries.length} entries · Operating Cash ₱${summary.closingOperatingCash.toLocaleString()} · Cash Count ₱${summary.totalCashOnHandClosing.toLocaleString()})`,
          targetName: 'Semester Transparency',
          amount: summary.totalCashOnHandClosing,
          actor,
          timestamp,
        });
      });

      return sanitized;
    },
    () => fallbackUpdateSemesterTransparency(rawState, actor)
  );
}

export async function getSheetsSyncConfigDb(): Promise<SheetsSyncConfig | null> {
  return runLedgerOp(
    async () => {
      const rows = await db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'sheets_sync_config'))
        .limit(1);
      if (!rows[0]?.value) return null;
      try {
        return sanitizeSheetsSyncConfig(JSON.parse(rows[0].value));
      } catch {
        return null;
      }
    },
    () => fallbackGetSheetsSyncConfig()
  );
}

export async function saveSheetsSyncConfigDb(
  rawConfig: unknown,
  actor: ActorMeta
): Promise<SheetsSyncConfig | null> {
  const { timestamp } = nowParts();

  return runLedgerOp(
    async () => {
      if (rawConfig === null) {
        await db.transaction(async (tx) => {
          await tx.delete(canteenSettings).where(eq(canteenSettings.key, 'sheets_sync_config'));
          await appendActionLog(tx, {
            category: 'system',
            action: 'Google Sheet Unlinked',
            summary: 'Disconnected live Google Sheets ledger link',
            targetName: 'Google Sheets',
            actor,
            timestamp,
          });
        });
        return null;
      }

      const sanitized = sanitizeSheetsSyncConfig(rawConfig);
      if (!sanitized) {
        throw new Error('Invalid Google Sheets configuration.');
      }

      await db.transaction(async (tx) => {
        await tx
          .insert(canteenSettings)
          .values({
            key: 'sheets_sync_config',
            value: JSON.stringify(sanitized),
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(sanitized),
              updatedBy: actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'system',
          action: 'Google Sheet Synced',
          summary: `Synced live Google Sheet "${sanitized.title}" (${sanitized.lastSyncSummary || sanitized.ownerEmail})`,
          targetName: sanitized.title,
          actor,
          timestamp,
        });
      });

      return sanitized;
    },
    () => fallbackSaveSheetsSyncConfig(rawConfig, actor)
  );
}

export async function syncPhotoAuditDb(actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () =>
      db.transaction(async (tx) => {
        await tx.delete(storeItems);
        await tx.insert(storeItems).values(
          PHOTO_AUDITED_CATALOG.map((item, idx) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            subCategory: item.subCategory || null,
            description: item.description,
            price: item.price,
            stock: item.stock,
            icon: item.icon,
            fund: item.fund || 'Store',
            soldCount: item.soldCount ?? 0,
            restockCount: item.restockCount ?? 0,
            salesValue: item.salesValue ?? 0,
            sortOrder: idx,
          }))
        );

        const totalUnits = PHOTO_AUDITED_CATALOG.reduce((s, i) => s + i.stock, 0);
        await tx.insert(inventoryLogs).values({
          id: `log-audit-${Date.now()}`,
          date: timestamp,
          itemName: 'Photo-Audited Catalog (34 SKUs)',
          change: totalUnits,
          reason: 'Adjustment',
          actorEmail: actor.email,
        });

        await appendActionLog(tx, {
          category: 'inventory',
          action: 'Photo Audit Synced',
          summary: `Synced Photo-Audited Stock catalog (34 SKUs, ${totalUnits} total units)`,
          targetName: 'Store Catalog',
          amount: totalUnits,
          actor,
          timestamp,
        });
      }),
    () => fallbackSyncPhotoAudit(actor)
  );
}

export async function applyBulkPasteDb(bulkText: string, actor: ActorMeta) {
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

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const allItems = await tx.select().from(storeItems);
    let updatedCount = 0;

    for (const item of allItems) {
      const target = updates.get(item.name.toLowerCase());
      if (target !== undefined) {
        const diff = target - item.stock;
        await tx
          .update(storeItems)
          .set({ stock: target, updatedAt: new Date() })
          .where(eq(storeItems.id, item.id));
        await tx.insert(inventoryLogs).values({
          id: `log-bulk-${Date.now()}-${item.id}`,
          date: timestamp,
          itemName: item.name,
          change: diff,
          reason: 'Adjustment',
          actorEmail: actor.email,
        });
        updatedCount += 1;
      }
    }

    await appendActionLog(tx, {
      category: 'inventory',
      action: 'Bulk Stock Paste',
      summary: `Applied bulk CSV stock update to ${updatedCount} item(s)`,
      targetName: 'Store Catalog',
      amount: updatedCount,
      actor,
      timestamp,
    });

    return { updatedCount };
    }),
    () => fallbackApplyBulkPaste(bulkText, actor)
  );
}

export async function syncIceCreamDb(actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const existing = await tx.select().from(storeItems);
    const byName = new Map(existing.map((i) => [i.name.toLowerCase(), i]));

    for (const ic of ICE_CREAM_BUDGET_ITEMS) {
      const match = byName.get(ic.name.toLowerCase());
      if (match) {
        await tx
          .update(storeItems)
          .set({
            stock: ic.pieces,
            price: ic.sellingPrice,
            fund: 'Ice Cream',
            updatedAt: new Date(),
          })
          .where(eq(storeItems.id, match.id));
      } else {
        await tx.insert(storeItems).values({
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
          sortOrder: 90,
        });
      }
    }

    await tx.insert(inventoryLogs).values({
      id: `log-ic-${Date.now()}`,
      date: timestamp,
      itemName: 'Ice Cream Lineup (372 stocks)',
      change: 372,
      reason: 'Restock',
      actorEmail: actor.email,
    });

    await appendActionLog(tx, {
      category: 'inventory',
      action: 'Ice Cream Synced',
      summary: 'Synced 8 Aice Ice Cream SKUs (372 stocks) to Store',
      targetName: 'Ice Cream Lineup',
      amount: 372,
      actor,
      timestamp,
    });
    }),
    () => fallbackSyncIceCream(actor)
  );
}

export async function restockInvoiceDb(actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const existing = await tx.select().from(storeItems);
    const byName = new Map(existing.map((i) => [i.name.toLowerCase(), i]));

    for (const line of SUPPLIER_INVOICE_1112.items) {
      const match = byName.get(line.restockName.toLowerCase());
      if (match) {
        await tx
          .update(storeItems)
          .set({
            stock: match.stock + line.restockUnits,
            restockCount: match.restockCount + line.restockUnits,
            updatedAt: new Date(),
          })
          .where(eq(storeItems.id, match.id));
      } else {
        await tx.insert(storeItems).values({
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
          sortOrder: 95,
        });
      }

      await tx.insert(inventoryLogs).values({
        id: `log-inv-${Date.now()}-${line.id}`,
        date: timestamp,
        itemName: line.restockName,
        change: line.restockUnits,
        reason: 'Restock',
        actorEmail: actor.email,
      });
    }

    await appendActionLog(tx, {
      category: 'inventory',
      action: 'Supplier Invoice Restocked',
      summary: `Restocked ${SUPPLIER_INVOICE_1112.items.length} SKUs from Inv# ${SUPPLIER_INVOICE_1112.invoiceNumber}`,
      targetName: `Inv# ${SUPPLIER_INVOICE_1112.invoiceNumber}`,
      amount: SUPPLIER_INVOICE_1112.totalPhp,
      actor,
      timestamp,
    });
    }),
    () => fallbackRestockInvoice(actor)
  );
}

export async function applyCohortDebtsToRosterDb(actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const entries = await tx.select().from(pastSemesterLedger);
    const allMembers = await tx.select().from(members);

    const existingSurnames = new Set<string>();
    for (const m of allMembers) {
      const surname = m.name.split(',')[0].trim().toLowerCase();
      existingSurnames.add(surname);
      const match = entries.find((e) => e.name.toLowerCase() === surname);
      if (match) {
        const rem = Math.max(0, Number(match.amount) - Number(match.settled || 0));
        await tx
          .update(members)
          .set({
            cohort: match.cohort,
            lifetimeDebt: rem,
            storeDebt: rem,
            weeklyTally: rem,
            updatedAt: new Date(),
          })
          .where(eq(members.id, m.id));
      }
    }

    for (const e of entries) {
      if (!existingSurnames.has(e.name.toLowerCase())) {
        const rem = Math.max(0, Number(e.amount) - Number(e.settled || 0));
        await tx
          .insert(members)
          .values({
            id: `mem-${e.id}`,
            name: e.cohort === 'Formators' ? e.name : `${e.name} (${e.cohort})`,
            cohort: e.cohort,
            weeklyTally: rem,
            lifetimeDebt: rem,
            storeDebt: rem,
            iceCreamDebt: 0,
            creditLimit: 1000,
            isCustom: true,
            sortOrder: 99,
          })
          .onConflictDoNothing();
      }
    }

    await appendActionLog(tx, {
      category: 'past_sem',
      action: 'Cohort Debts Synced',
      summary: 'Loaded Past Semester remaining balances into Live Roster',
      targetName: 'Live Roster',
      actor,
      timestamp,
    });
    }),
    () => fallbackApplyCohortDebtsToRoster(actor)
  );
}

export async function clearInventoryLogsDb(actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () => db.transaction(async (tx) => {
    await tx.delete(inventoryLogs);
    await appendActionLog(tx, {
      category: 'inventory',
      action: 'Inventory Logs Cleared',
      summary: 'Cleared inventory change history table',
      targetName: 'Inventory Logs',
      actor,
      timestamp,
    });
    }),
    () => fallbackClearInventoryLogs(actor)
  );
}

export async function resetBaselineDb(actor: ActorMeta) {
  return runLedgerOp(
    async () => {
      await seedAllBaselineTables(actor, true, false);
      await appendActionLog(db, {
        category: 'system',
        action: 'Baseline Restored',
        summary: 'Restored official Dec 6, 2026 SMSC Ledger baseline (83 members, 93 SKUs, 617 orders)',
        targetName: 'SMSC Ledger',
        actor,
      });
    },
    () => fallbackResetBaseline(actor)
  );
}

export async function swapOrderItemDb(params: {
  orderId: string;
  itemIndex: number;
  newItemId: string;
  newQuantity: number;
  newMemberId?: string;
  note?: string;
  actor: ActorMeta;
}) {
  const { timestamp } = nowParts();
  const qty = Math.floor(params.newQuantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Replacement quantity must be at least 1.');
  }

  return runLedgerOp(
    () => db.transaction(async (tx) => {
    const orderRows = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, params.orderId))
      .limit(1);
    const order = orderRows[0];
    if (!order) throw new Error('Order transaction not found.');

    if (params.itemIndex < 0 || params.itemIndex >= order.items.length) {
      throw new Error('Selected item line not found in order.');
    }

    const allItems = await tx.select().from(storeItems);
    const newStoreItem = allItems.find((s) => s.id === params.newItemId);
    if (!newStoreItem) throw new Error('Replacement catalog item not found.');

    const oldLine = order.items[params.itemIndex];
    const oldStoreItem = allItems.find(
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

    // 1. Restore old item stock + sold tally
    if (oldStoreItem) {
      await tx
        .update(storeItems)
        .set({
          stock: oldStoreItem.stock + oldLine.quantity,
          soldCount: Math.max(0, oldStoreItem.soldCount - oldLine.quantity),
          salesValue: Math.max(
            0,
            Number(oldStoreItem.salesValue) - oldLine.price * oldLine.quantity
          ),
          updatedAt: new Date(),
        })
        .where(eq(storeItems.id, oldStoreItem.id));

      await tx.insert(inventoryLogs).values({
        id: `log-swap-ret-${Date.now()}-${oldStoreItem.id}-${uidSuffix()}`,
        date: timestamp,
        itemName: oldStoreItem.name,
        change: oldLine.quantity,
        reason: 'Swap Return',
        actorEmail: params.actor.email,
      });
    }

    // 2. Deduct new item stock + add sold tally (use post-return values if same item)
    const baseStock = isSameCatalogItem
      ? newStoreItem.stock + oldLine.quantity
      : newStoreItem.stock;
    const baseSold = isSameCatalogItem
      ? Math.max(0, newStoreItem.soldCount - oldLine.quantity)
      : newStoreItem.soldCount;
    const baseSalesVal = isSameCatalogItem
      ? Math.max(0, Number(newStoreItem.salesValue) - oldLine.price * oldLine.quantity)
      : Number(newStoreItem.salesValue);

    await tx
      .update(storeItems)
      .set({
        stock: Math.max(0, baseStock - qty),
        soldCount: baseSold + qty,
        salesValue: baseSalesVal + Number(newStoreItem.price) * qty,
        updatedAt: new Date(),
      })
      .where(eq(storeItems.id, newStoreItem.id));

    await tx.insert(inventoryLogs).values({
      id: `log-swap-out-${Date.now()}-${newStoreItem.id}-${uidSuffix()}`,
      date: timestamp,
      itemName: newStoreItem.name,
      change: -qty,
      reason: 'Swap Out',
      actorEmail: params.actor.email,
    });

    // 3. Recompute order lines & fund totals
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
    const nextOrderFund: FundType =
      newSplit.icSum > 0 && newSplit.storeSum === 0 ? 'Ice Cream' : 'Store';

    const targetMemberId = params.newMemberId || order.memberId;
    const allMembers = await tx.select().from(members);
    const oldMember = allMembers.find((m) => m.id === order.memberId);
    const targetMember = allMembers.find((m) => m.id === targetMemberId) || oldMember;
    const isMemberChanged = Boolean(targetMember && targetMember.id !== order.memberId);
    const resolvedMemberId = targetMember?.id || order.memberId;
    const resolvedMemberName = targetMember?.name || order.memberName;

    await tx
      .update(orders)
      .set({
        memberId: resolvedMemberId,
        memberName: resolvedMemberName,
        items: updatedItems,
        totalAmount: newSplit.total,
        fund: nextOrderFund,
      })
      .where(eq(orders.id, order.id));

    // 4. Reconcile member debt balances
    if (!isMemberChanged && oldMember) {
      const nextStore = Math.max(
        0,
        Number(oldMember.storeDebt) + (newSplit.storeSum - oldSplit.storeSum)
      );
      const nextIc = Math.max(
        0,
        Number(oldMember.iceCreamDebt) + (newSplit.icSum - oldSplit.icSum)
      );
      await tx
        .update(members)
        .set({
          storeDebt: nextStore,
          iceCreamDebt: nextIc,
          lifetimeDebt: nextStore + nextIc,
          weeklyTally: Number(oldMember.weeklyTally) + priceDelta,
          updatedAt: new Date(),
        })
        .where(eq(members.id, oldMember.id));
    } else if (isMemberChanged) {
      if (oldMember) {
        const nextStore = Math.max(0, Number(oldMember.storeDebt) - oldSplit.storeSum);
        const nextIc = Math.max(0, Number(oldMember.iceCreamDebt) - oldSplit.icSum);
        await tx
          .update(members)
          .set({
            storeDebt: nextStore,
            iceCreamDebt: nextIc,
            lifetimeDebt: nextStore + nextIc,
            weeklyTally: Number(oldMember.weeklyTally) - oldSplit.total,
            updatedAt: new Date(),
          })
          .where(eq(members.id, oldMember.id));
      }
      if (targetMember) {
        const nextStore = Math.max(0, Number(targetMember.storeDebt) + newSplit.storeSum);
        const nextIc = Math.max(0, Number(targetMember.iceCreamDebt) + newSplit.icSum);
        await tx
          .update(members)
          .set({
            storeDebt: nextStore,
            iceCreamDebt: nextIc,
            lifetimeDebt: nextStore + nextIc,
            weeklyTally: Number(targetMember.weeklyTally) + newSplit.total,
            updatedAt: new Date(),
          })
          .where(eq(members.id, targetMember.id));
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

    await appendActionLog(tx, {
      category: 'checkout',
      action: 'Item Swapped / Fixed',
      summary: `Swapped ${oldLine.quantity}x ${oldLine.name} -> ${qty}x ${newStoreItem.name} (${deltaLabel})${buyerNote}${noteSuffix} for ${resolvedMemberName}`,
      targetName: resolvedMemberName,
      amount: priceDelta,
      actor: params.actor,
      timestamp,
    });

    return {
      orderId: order.id,
      priceDelta,
      newTotalAmount: newSplit.total,
    };
    }),
    () => fallbackSwapOrderItem(params)
  );
}

export async function getDriveSyncConfigDb(): Promise<DriveSyncConfig | null> {
  return runLedgerOp(
    async () => {
      const rows = await db
        .select()
        .from(canteenSettings)
        .where(eq(canteenSettings.key, 'drive_sync_config'))
        .limit(1);
      if (!rows[0]?.value) return null;
      try {
        return sanitizeDriveSyncConfig(JSON.parse(rows[0].value));
      } catch {
        return null;
      }
    },
    () => fallbackGetDriveSyncConfig()
  );
}

export async function saveDriveSyncConfigDb(
  rawConfig: unknown,
  actor: ActorMeta
): Promise<DriveSyncConfig | null> {
  const { timestamp } = nowParts();

  return runLedgerOp(
    async () => {
      if (rawConfig === null) {
        await db.transaction(async (tx) => {
          await tx.delete(canteenSettings).where(eq(canteenSettings.key, 'drive_sync_config'));
          await appendActionLog(tx, {
            category: 'system',
            action: 'Master Drive Unlinked',
            summary: 'Disconnected shared Google Drive ledger link',
            targetName: 'Google Drive',
            actor,
            timestamp,
          });
        });
        return null;
      }

      const sanitized = sanitizeDriveSyncConfig(rawConfig);
      if (!sanitized) {
        throw new Error('Invalid Google Drive configuration.');
      }

      await db.transaction(async (tx) => {
        await tx
          .insert(canteenSettings)
          .values({
            key: 'drive_sync_config',
            value: JSON.stringify(sanitized),
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(sanitized),
              updatedBy: actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'system',
          action: 'Master Drive Synced',
          summary: `Connected & synced shared Google Drive file ${sanitized.fileName} (${sanitized.ownerEmail})`,
          targetName: sanitized.fileName,
          actor,
          timestamp,
        });
      });

      return sanitized;
    },
    () => fallbackSaveDriveSyncConfig(rawConfig, actor)
  );
}

export async function restoreLedgerFromDriveDb(
  rawSnapshot: unknown,
  actor: ActorMeta
) {
  const { timestamp } = nowParts();
  const snap = parseDriveLedgerSnapshot(rawSnapshot);

  return runLedgerOp(
    () =>
      db.transaction(async (tx) => {
        await tx.delete(members);
        await tx.delete(storeItems);
        await tx.delete(orders);
        await tx.delete(settlements);
        await tx.delete(pastSemesterLedger);
        await tx.delete(pastSemesterLogs);
        await tx.delete(inventoryLogs);

        await tx.insert(members).values(
          snap.members.map((m, idx) => ({
            id: String(m.id),
            name: String(m.name),
            cohort: m.cohort || null,
            weeklyTally: Number(m.weeklyTally || 0),
            lifetimeDebt: Number(m.lifetimeDebt || 0),
            storeDebt: Number(m.storeDebt ?? m.lifetimeDebt ?? 0),
            iceCreamDebt: Number(m.iceCreamDebt ?? 0),
            creditLimit: Number(m.creditLimit || 1000),
            isCustom: Boolean(m.isCustom),
            sortOrder: idx,
          }))
        );

        await tx.insert(storeItems).values(
          snap.storeItems.map((item, idx) => ({
            id: String(item.id),
            name: String(item.name),
            category: String(item.category),
            subCategory: item.subCategory || null,
            description: String(item.description || ''),
            price: Number(item.price || 0),
            stock: Math.max(0, Math.floor(Number(item.stock || 0))),
            icon: String(item.icon || '🛒'),
            fund: item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store'),
            soldCount: Math.max(0, Math.floor(Number(item.soldCount || 0))),
            restockCount: Math.max(0, Math.floor(Number(item.restockCount || 0))),
            salesValue: Number(item.salesValue || 0),
            sortOrder: idx,
          }))
        );

        for (let i = 0; i < snap.orders.length; i += 100) {
          const chunk = snap.orders.slice(i, i + 100);
          await tx.insert(orders).values(
            chunk.map((o) => ({
              id: String(o.id),
              memberId: String(o.memberId),
              memberName: String(o.memberName),
              items: Array.isArray(o.items) ? o.items : [],
              totalAmount: Number(o.totalAmount || 0),
              timestamp: String(o.timestamp || timestamp),
              date: String(o.date || nowParts().dateStr),
              fund: o.fund || 'Store',
              actorUid: actor.uid,
              actorEmail: actor.email,
            }))
          );
        }

        if (snap.settlements.length > 0) {
          await tx.insert(settlements).values(
            snap.settlements.map((s) => ({
              id: String(s.id),
              memberId: s.memberId || null,
              memberName: String(s.memberName),
              fund: s.fund || 'Store',
              details: String(s.details || ''),
              amount: Number(s.amount || 0),
              timestamp: String(s.timestamp || timestamp),
              date: String(s.date || nowParts().dateStr),
              method: s.method || 'Cash Payment',
              actorUid: actor.uid,
              actorEmail: actor.email,
            }))
          );
        }

        if (snap.pastSemesterLedger.length > 0) {
          await tx.insert(pastSemesterLedger).values(
            snap.pastSemesterLedger.map((entry, idx) => ({
              id: String(entry.id),
              name: String(entry.name),
              cohort: String(entry.cohort),
              amount: Number(entry.amount || 0),
              settled: Number(entry.settled || 0),
              noteDate: entry.noteDate || null,
              sortOrder: idx,
            }))
          );
        }

        if (snap.pastSemesterLogs.length > 0) {
          await tx.insert(pastSemesterLogs).values(
            snap.pastSemesterLogs.map((l) => ({
              id: String(l.id),
              timestamp: String(l.timestamp || timestamp),
              memberName: String(l.memberName),
              cohort: String(l.cohort),
              amountPaid: Number(l.amountPaid || 0),
              remainingAfter: Number(l.remainingAfter || 0),
              note: String(l.note || ''),
              actorUid: actor.uid,
              actorEmail: actor.email,
            }))
          );
        }

        if (snap.inventoryLogs.length > 0) {
          await tx.insert(inventoryLogs).values(
            snap.inventoryLogs.map((l) => ({
              id: String(l.id),
              date: String(l.date || timestamp),
              itemName: String(l.itemName),
              change: Number(l.change || 0),
              reason: String(l.reason || 'Adjustment'),
              actorEmail: actor.email,
            }))
          );
        }

        if (snap.communityNotice) {
          await tx
            .insert(canteenSettings)
            .values({
              key: 'community_notice',
              value: snap.communityNotice,
              updatedBy: actor.email,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: canteenSettings.key,
              set: {
                value: snap.communityNotice,
                updatedBy: actor.email,
                updatedAt: new Date(),
              },
            });
        }

        if (snap.semesterTransparency) {
          const sanitized = sanitizeSemesterTransparencyState(
            snap.semesterTransparency,
            INITIAL_SEMESTER_TRANSPARENCY
          );
          await tx
            .insert(canteenSettings)
            .values({
              key: 'semester_transparency_v1',
              value: JSON.stringify(sanitized),
              updatedBy: actor.email,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: canteenSettings.key,
              set: {
                value: JSON.stringify(sanitized),
                updatedBy: actor.email,
                updatedAt: new Date(),
              },
            });
        }

        await appendActionLog(tx, {
          category: 'system',
          action: 'Restored from Master Drive',
          summary: `Pulled & applied Google Drive snapshot (${snap.members.length} members, ${snap.storeItems.length} SKUs, ${snap.orders.length} orders)`,
          targetName: 'Google Drive Sync',
          actor,
          timestamp,
        });
      }),
    () => fallbackRestoreLedgerFromDrive(rawSnapshot, actor)
  );
}

export async function submitItemRequestDb(params: {
  memberName: string;
  itemName: string;
  notes?: string;
  actor: ActorMeta;
}): Promise<ItemRequest> {
  const { dateStr, timestamp } = nowParts();
  const cleanItem = params.itemName.trim().slice(0, 80);
  if (!cleanItem) throw new Error('Requested item name is required.');
  const cleanMember = params.memberName.trim().slice(0, 80) || params.actor.name || 'Community Member';
  const cleanNotes = (params.notes || '').trim().slice(0, 200);

  return runLedgerOp(
    async () => {
      const reqEntry: ItemRequest = {
        id: `req-${Date.now()}-${uidSuffix()}`,
        memberName: cleanMember,
        itemName: cleanItem,
        notes: cleanNotes,
        status: 'pending',
        date: dateStr,
      };
      await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(canteenSettings)
          .where(eq(canteenSettings.key, 'canteen_item_requests_v1'))
          .limit(1);
        let list: ItemRequest[] = [];
        if (rows[0]?.value) {
          try {
            const parsed = JSON.parse(rows[0].value);
            if (Array.isArray(parsed)) list = parsed;
          } catch {
            list = [];
          }
        }
        list.unshift(reqEntry);
        const capped = list.slice(0, 200);
        await tx
          .insert(canteenSettings)
          .values({
            key: 'canteen_item_requests_v1',
            value: JSON.stringify(capped),
            updatedBy: params.actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(capped),
              updatedBy: params.actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'catalog',
          action: 'Snack Requested',
          summary: `${cleanMember} requested "${cleanItem}"${cleanNotes ? ` (${cleanNotes})` : ''}`,
          targetName: cleanItem,
          actor: params.actor,
          timestamp,
        });
      });
      return reqEntry;
    },
    () => fallbackSubmitItemRequest(params)
  );
}

export async function updateItemRequestStatusDb(params: {
  id: string;
  status: ItemRequest['status'];
  actor: ActorMeta;
}): Promise<ItemRequest | null> {
  const { timestamp } = nowParts();
  return runLedgerOp(
    async () => {
      let updated: ItemRequest | null = null;
      await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(canteenSettings)
          .where(eq(canteenSettings.key, 'canteen_item_requests_v1'))
          .limit(1);
        let list: ItemRequest[] = [];
        if (rows[0]?.value) {
          try {
            const parsed = JSON.parse(rows[0].value);
            if (Array.isArray(parsed)) list = parsed;
          } catch {
            list = [];
          }
        }
        const idx = list.findIndex((r) => r.id === params.id);
        if (idx < 0) return;
        list[idx] = { ...list[idx], status: params.status };
        updated = list[idx];
        await tx
          .insert(canteenSettings)
          .values({
            key: 'canteen_item_requests_v1',
            value: JSON.stringify(list),
            updatedBy: params.actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(list),
              updatedBy: params.actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'catalog',
          action: `Request ${params.status === 'approved' ? 'Approved' : params.status === 'dismissed' ? 'Dismissed' : 'Reopened'}`,
          summary: `Marked request "${updated.itemName}" from ${updated.memberName} as ${params.status}`,
          targetName: updated.itemName,
          actor: params.actor,
          timestamp,
        });
      });
      return updated;
    },
    () => fallbackUpdateItemRequestStatus(params)
  );
}

export async function deleteItemRequestDb(id: string, actor: ActorMeta) {
  const { timestamp } = nowParts();
  return runLedgerOp(
    () =>
      db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(canteenSettings)
          .where(eq(canteenSettings.key, 'canteen_item_requests_v1'))
          .limit(1);
        let list: ItemRequest[] = [];
        if (rows[0]?.value) {
          try {
            const parsed = JSON.parse(rows[0].value);
            if (Array.isArray(parsed)) list = parsed;
          } catch {
            list = [];
          }
        }
        const target = list.find((r) => r.id === id);
        if (!target) return;
        const filtered = list.filter((r) => r.id !== id);
        await tx
          .insert(canteenSettings)
          .values({
            key: 'canteen_item_requests_v1',
            value: JSON.stringify(filtered),
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: canteenSettings.key,
            set: {
              value: JSON.stringify(filtered),
              updatedBy: actor.email,
              updatedAt: new Date(),
            },
          });

        await appendActionLog(tx, {
          category: 'catalog',
          action: 'Request Removed',
          summary: `Removed snack request "${target.itemName}" (${target.memberName})`,
          targetName: target.itemName,
          actor,
          timestamp,
        });
      }),
    () => fallbackDeleteItemRequest(id, actor)
  );
}


