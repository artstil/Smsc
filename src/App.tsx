/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import type {
  ActiveTab,
  AppActionCategory,
  AppActionLog,
  AppUserProfile,
  CartItem,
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
} from './types/canteen';
import {
  INITIAL_MEMBERS,
  INITIAL_STORE_ITEMS,
  INITIAL_ORDERS,
  INITIAL_SETTLEMENTS,
  INITIAL_LOGS,
  DEBT_COLLECTION_NOV11,
  INITIAL_PAST_SEMESTER_LOGS,
  INITIAL_SEMESTER_TRANSPARENCY,
} from './data/smscData';
import { exportTransparencyCSV, formatPeso } from './utils/canteenUtils';
import { soundManager } from './utils/soundUtils';
import { useAuth } from './context/AuthContext';
import { CanteenHeader } from './components/CanteenHeader';
import { StoreTab } from './components/StoreTab';
import { TransparencyTab } from './components/TransparencyTab';
import { HistoryTab } from './components/HistoryTab';
import { FinanceTab } from './components/FinanceTab';
import { AdminTab } from './components/AdminTab';
import { CartModal } from './components/CartModal';
import { SettleModal } from './components/SettleModal';
import { ItemReceiptModal } from './components/ItemReceiptModal';
import { AddMemberModal } from './components/AddMemberModal';
import { EditItemModal } from './components/EditItemModal';
import { ExecutiveReportModal } from './components/ExecutiveReportModal';
import { TransparencyReportModal } from './components/TransparencyReportModal';
import { SyncPhotoAuditModal } from './components/SyncPhotoAuditModal';
import { SwapOrderItemModal } from './components/SwapOrderItemModal';
import { MemberStatementModal } from './components/MemberStatementModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  buildDriveLedgerSnapshot,
  findOrCreateSharedDriveLedger,
  pullLedgerFromDrive,
  pushLedgerToDrive,
  sanitizeDriveSyncConfig,
} from './utils/googleDriveSync';
import {
  createMasterSpreadsheet,
  listUserSpreadsheets,
  sanitizeSheetsSyncConfig,
  syncAllToMasterSpreadsheet,
} from './utils/googleSheetsSync';
import { CheckCircle2, ArrowLeftRight } from 'lucide-react';

const LOCAL_PREVIEW_STORAGE_KEY = 'smsc_local_preview_v1';

const DEFAULT_NOTICE = 'Good Day everyone please be reminded of your past debt & weekly chits';

export default function App() {
  const {
    firebaseUser,
    profile,
    driveAccessToken,
    hasDriveToken,
    isLoading: isAuthLoading,
    isAdmin,
    isPrimaryAdmin,
    authError,
    signInWithGoogle,
    connectGoogleDrive,
    signOutUser,
    linkMemberProfile,
    getFreshToken,
  } = useAuth();

  // 1. Navigation & Sound state
  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // 2. Shared Cloud SQL State (initialized from Dec 6 verified baseline for instant first paint)
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('mem-1');
  const [storeItems, setStoreItems] = useState<StoreItem[]>(INITIAL_STORE_ITEMS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderTransaction[]>(INITIAL_ORDERS);
  const [settlements, setSettlements] = useState<SettlementRecord[]>(INITIAL_SETTLEMENTS);
  const [pastSemesterLedger, setPastSemesterLedger] =
    useState<CohortDebtEntry[]>(DEBT_COLLECTION_NOV11);
  const [pastSemesterLogs, setPastSemesterLogs] =
    useState<PastSemesterPaymentLog[]>(INITIAL_PAST_SEMESTER_LOGS);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>(INITIAL_LOGS);
  const [actionLogs, setActionLogs] = useState<AppActionLog[]>([]);
  const [communityUsers, setCommunityUsers] = useState<AppUserProfile[]>([]);
  const [itemRequests, setItemRequests] = useState<ItemRequest[]>([]);
  const [communityNotice, setCommunityNotice] = useState<string>(DEFAULT_NOTICE);
  const [semesterTransparency, setSemesterTransparency] = useState<SemesterTransparencyState>(
    INITIAL_SEMESTER_TRANSPARENCY
  );
  const [driveSyncConfig, setDriveSyncConfig] = useState<DriveSyncConfig | null>(null);
  const [isDriveBusy, setIsDriveBusy] = useState(false);
  const [sheetsSyncConfig, setSheetsSyncConfig] = useState<SheetsSyncConfig | null>(null);
  const [isSheetsBusy, setIsSheetsBusy] = useState(false);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);

  // 3. Modals state
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [settleMember, setSettleMember] = useState<Member | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<OrderTransaction | null>(null);
  const [isEditItemOpen, setIsEditItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StoreItem | null>(null);
  const [isExecutiveReportOpen, setIsExecutiveReportOpen] = useState(false);
  const [isTransparencyReportOpen, setIsTransparencyReportOpen] = useState(false);
  const [isSyncPhotoModalOpen, setIsSyncPhotoModalOpen] = useState(false);
  const [statementMember, setStatementMember] = useState<Member | null>(null);
  const [swapTargetOrder, setSwapTargetOrder] = useState<{
    order: OrderTransaction;
    itemIndex?: number;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{
    label: string;
    onClick: () => void;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (msg: string, action?: { label: string; onClick: () => void }) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToastMessage(msg);
      setToastAction(action || null);
      toastTimerRef.current = window.setTimeout(() => {
        setToastMessage(null);
        setToastAction(null);
      }, action ? 5200 : 3400);
    },
    []
  );

  useEffect(() => {
    if (authError) {
      showToast(authError);
    }
  }, [authError, showToast]);

  // Redirect non-admin customers back to Store if admin tab was selected
  useEffect(() => {
    if (!isAdmin && activeTab === 'admin') {
      setActiveTab('store');
    }
  }, [isAdmin, activeTab]);

  const nowTimestamp = () => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().split(' ')[0];
    return { dateStr, timestamp: `${dateStr} ${timeStr}` };
  };

  // Append local action log immediately for instant UI responsiveness
  const recordLocalAction = useCallback(
    (
      category: AppActionCategory,
      action: string,
      summary: string,
      targetName = '',
      amount: number | null = null
    ) => {
      const { timestamp } = nowTimestamp();
      const entry: AppActionLog = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        category,
        action,
        summary,
        targetName,
        amount,
        actorUid: profile?.uid || 'guest',
        actorEmail: profile?.email || '',
        actorName: profile?.displayName || 'Customer Browser',
      };
      setActionLogs((prev) => [entry, ...prev]);
    },
    [profile]
  );

  const applyServerSnapshot = useCallback((data: Record<string, unknown>) => {
    if (Array.isArray(data.members) && data.members.length > 0) setMembers(data.members);
    if (Array.isArray(data.storeItems) && data.storeItems.length > 0)
      setStoreItems(data.storeItems);
    if (Array.isArray(data.orders)) setOrders(data.orders);
    if (Array.isArray(data.settlements)) setSettlements(data.settlements);
    if (Array.isArray(data.pastSemesterLedger) && data.pastSemesterLedger.length > 0)
      setPastSemesterLedger(data.pastSemesterLedger);
    if (Array.isArray(data.pastSemesterLogs)) setPastSemesterLogs(data.pastSemesterLogs);
    if (Array.isArray(data.inventoryLogs)) setInventoryLogs(data.inventoryLogs);
    if (typeof data.communityNotice === 'string') setCommunityNotice(data.communityNotice);
    if (data.semesterTransparency && typeof data.semesterTransparency === 'object') {
      setSemesterTransparency(data.semesterTransparency as SemesterTransparencyState);
    }
    if ('driveSyncConfig' in data) {
      setDriveSyncConfig(sanitizeDriveSyncConfig(data.driveSyncConfig));
    }
    if ('sheetsSyncConfig' in data) {
      setSheetsSyncConfig(sanitizeSheetsSyncConfig(data.sheetsSyncConfig));
    }
    if (Array.isArray(data.actionLogs)) setActionLogs(data.actionLogs);
    if (Array.isArray(data.users)) setCommunityUsers(data.users);
    if (Array.isArray(data.itemRequests)) setItemRequests(data.itemRequests as ItemRequest[]);
    setLastLiveSyncAt(new Date().toISOString());
  }, []);

  const refreshLedgerFromServer = useCallback(async (): Promise<Record<string, unknown> | null> => {
    const fetchWithRetry = async (url: string, options?: RequestInit): Promise<Response> => {
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await fetch(url, options);
        } catch (err) {
          lastError = err;
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            throw err;
          }
          if (attempt === 0) {
            await new Promise((resolve) => window.setTimeout(resolve, 700));
          }
        }
      }
      throw lastError;
    };

    try {
      localStorage.removeItem(LOCAL_PREVIEW_STORAGE_KEY);
      const token = await getFreshToken().catch(() => null);
      if (token) {
        try {
          const res = await fetchWithRetry('/api/ledger', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = (await res.json()) as Record<string, unknown>;
            applyServerSnapshot(data);
            return data;
          }
        } catch {
          // Fall through to public snapshot fallback
        }
      }
      const pubRes = await fetchWithRetry('/api/ledger/public');
      if (pubRes.ok) {
        const data = (await pubRes.json()) as Record<string, unknown>;
        applyServerSnapshot(data);
        return data;
      }
    } catch (err) {
      console.warn('Ledger sync skipped (offline fallback):', err);
    }
    return null;
  }, [getFreshToken, applyServerSnapshot]);

  // Initial load + live online multi-device auto-sync (visibilitychange + 15s background polling)
  useEffect(() => {
    refreshLedgerFromServer();
    const handleOnline = () => {
      refreshLedgerFromServer();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        refreshLedgerFromServer();
      }
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        refreshLedgerFromServer();
      }
    }, 15000);

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseUser, refreshLedgerFromServer]);

  // Auto-select linked seminarian profile once authenticated
  useEffect(() => {
    if (profile?.linkedMemberId) {
      setSelectedMemberId(profile.linkedMemberId);
    }
  }, [profile?.linkedMemberId]);

  const buildSnapshotFromData = useCallback(
    (fresh?: Record<string, unknown> | null) =>
      buildDriveLedgerSnapshot({
        ownerEmail: profile?.email || 'ajohnartstil@gmail.com',
        communityNotice:
          typeof fresh?.communityNotice === 'string' ? fresh.communityNotice : communityNotice,
        members: Array.isArray(fresh?.members) ? (fresh.members as Member[]) : members,
        storeItems: Array.isArray(fresh?.storeItems)
          ? (fresh.storeItems as StoreItem[])
          : storeItems,
        orders: Array.isArray(fresh?.orders) ? (fresh.orders as OrderTransaction[]) : orders,
        settlements: Array.isArray(fresh?.settlements)
          ? (fresh.settlements as SettlementRecord[])
          : settlements,
        pastSemesterLedger: Array.isArray(fresh?.pastSemesterLedger)
          ? (fresh.pastSemesterLedger as CohortDebtEntry[])
          : pastSemesterLedger,
        pastSemesterLogs: Array.isArray(fresh?.pastSemesterLogs)
          ? (fresh.pastSemesterLogs as PastSemesterPaymentLog[])
          : pastSemesterLogs,
        inventoryLogs: Array.isArray(fresh?.inventoryLogs)
          ? (fresh.inventoryLogs as InventoryLog[])
          : inventoryLogs,
        semesterTransparency:
          fresh?.semesterTransparency && typeof fresh.semesterTransparency === 'object'
            ? (fresh.semesterTransparency as SemesterTransparencyState)
            : semesterTransparency,
      }),
    [
      profile?.email,
      communityNotice,
      members,
      storeItems,
      orders,
      settlements,
      pastSemesterLedger,
      pastSemesterLogs,
      inventoryLogs,
      semesterTransparency,
    ]
  );

  const buildSheetsPayloadFromData = useCallback(
    (fresh?: Record<string, unknown> | null) => ({
      ownerEmail: profile?.email || 'ajohnartstil@gmail.com',
      members: Array.isArray(fresh?.members) ? (fresh.members as Member[]) : members,
      storeItems: Array.isArray(fresh?.storeItems)
        ? (fresh.storeItems as StoreItem[])
        : storeItems,
      orders: Array.isArray(fresh?.orders) ? (fresh.orders as OrderTransaction[]) : orders,
      settlements: Array.isArray(fresh?.settlements)
        ? (fresh.settlements as SettlementRecord[])
        : settlements,
      pastSemesterLedger: Array.isArray(fresh?.pastSemesterLedger)
        ? (fresh.pastSemesterLedger as CohortDebtEntry[])
        : pastSemesterLedger,
      pastSemesterLogs: Array.isArray(fresh?.pastSemesterLogs)
        ? (fresh.pastSemesterLogs as PastSemesterPaymentLog[])
        : pastSemesterLogs,
      semesterTransparency:
        fresh?.semesterTransparency && typeof fresh.semesterTransparency === 'object'
          ? (fresh.semesterTransparency as SemesterTransparencyState)
          : semesterTransparency,
      actionLogs: Array.isArray(fresh?.actionLogs)
        ? (fresh.actionLogs as AppActionLog[])
        : actionLogs,
    }),
    [
      profile?.email,
      members,
      storeItems,
      orders,
      settlements,
      pastSemesterLedger,
      pastSemesterLogs,
      semesterTransparency,
      actionLogs,
    ]
  );

  const callAuthenticatedApi = useCallback(
    async (
      url: string,
      method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
      body?: unknown
    ): Promise<boolean> => {
      const token = await getFreshToken();
      if (!token) return false;
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Action failed on server');
      }
      const fresh = await refreshLedgerFromServer();

      // Auto-sync live updates to Primary Admin's Google Drive when connected
      if (
        isPrimaryAdmin &&
        driveAccessToken &&
        driveSyncConfig?.fileId &&
        driveSyncConfig.autoSync &&
        !url.startsWith('/api/admin/drive-') &&
        !url.startsWith('/api/admin/sheets-')
      ) {
        try {
          const snap = buildSnapshotFromData(fresh);
          const updatedCfg = await pushLedgerToDrive(
            driveAccessToken,
            driveSyncConfig.fileId,
            snap
          );
          await fetch('/api/admin/drive-config', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              driveSyncConfig: { ...updatedCfg, autoSync: driveSyncConfig.autoSync },
            }),
          });
          setDriveSyncConfig({ ...updatedCfg, autoSync: driveSyncConfig.autoSync });
        } catch (driveErr) {
          console.warn('Background Drive auto-sync skipped:', driveErr);
        }
      }

      // Auto-sync live transactions & computed everyday report to Master Google Sheet
      if (
        isPrimaryAdmin &&
        driveAccessToken &&
        sheetsSyncConfig?.spreadsheetId &&
        sheetsSyncConfig.autoSync &&
        !url.startsWith('/api/admin/sheets-') &&
        !url.startsWith('/api/admin/drive-')
      ) {
        try {
          const payload = buildSheetsPayloadFromData(fresh);
          const updatedSheetCfg = await syncAllToMasterSpreadsheet(
            driveAccessToken,
            sheetsSyncConfig.spreadsheetId,
            payload
          );
          const nextCfg: SheetsSyncConfig = {
            ...updatedSheetCfg,
            autoSync: sheetsSyncConfig.autoSync,
          };
          await fetch('/api/admin/sheets-config', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sheetsSyncConfig: nextCfg }),
          });
          setSheetsSyncConfig(nextCfg);
        } catch (sheetsErr) {
          console.warn('Background Google Sheets auto-sync skipped:', sheetsErr);
        }
      }
      return true;
    },
    [
      getFreshToken,
      refreshLedgerFromServer,
      isPrimaryAdmin,
      driveAccessToken,
      driveSyncConfig,
      sheetsSyncConfig,
      buildSnapshotFromData,
      buildSheetsPayloadFromData,
    ]
  );

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.enabled = next;
    showToast(next ? 'Sound enabled' : 'Sound muted');
  };

  const handleSignInGoogle = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      await refreshLedgerFromServer();
      showToast('Signed in with Google · Cloud ledger synced');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setCommunityUsers([]);
    showToast('Signed out of Google account');
  };

  // Active selected member
  const activeMember = useMemo(() => {
    return members.find((m) => m.id === selectedMemberId) || members[0];
  }, [members, selectedMemberId]);

  const linkedMemberName = useMemo(() => {
    if (!profile?.linkedMemberId) return null;
    return members.find((m) => m.id === profile.linkedMemberId)?.name || null;
  }, [profile?.linkedMemberId, members]);

  // Cart operations
  const handleAddToCart = (item: StoreItem, qtyToAdd: number = 1) => {
    if (item.stock <= 0) {
      showToast('Item is out of stock');
      return;
    }

    soundManager.playAddToCart();
    setCart((prev) => {
      const existing = prev.find((i) => i.item.id === item.id);
      if (existing) {
        const nextQty = Math.min(item.stock, existing.quantity + qtyToAdd);
        if (existing.quantity >= item.stock) {
          showToast(`Cannot add more than stock (${item.stock})`);
          return prev;
        }
        return prev.map((i) => (i.item.id === item.id ? { ...i, quantity: nextQty } : i));
      }
      return [...prev, { item, quantity: Math.min(item.stock, qtyToAdd) }];
    });
    showToast(`Added ${qtyToAdd}x ${item.name} to cart`);
  };

  const handleUpdateCartQuantity = (itemId: string, newQty: number) => {
    if (newQty <= 0) {
      setCart((prev) => prev.filter((i) => i.item.id !== itemId));
    } else {
      setCart((prev) =>
        prev.map((i) => (i.item.id === itemId ? { ...i, quantity: newQty } : i))
      );
    }
  };

  // Checkout cart (shared Cloud SQL domain — requires Google Sign-In)
  const handleCheckout = async (): Promise<boolean> => {
    if (cart.length === 0) return false;
    if (!firebaseUser) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) {
        showToast('Sign in with Google to record items on the live store');
        return false;
      }
    }
    const totalCharge = cart.reduce((sum, i) => sum + i.item.price * i.quantity, 0);

    try {
      await callAuthenticatedApi('/api/actions/checkout', 'POST', {
        memberId: activeMember.id,
        cartLines: cart.map((c) => ({ itemId: c.item.id, quantity: c.quantity })),
      });
      setCart([]);
      soundManager.playCheckout();
      showToast(`Recorded ${formatPeso(totalCharge)} chit to Cloud SQL for ${activeMember.name}`);
      return true;
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Checkout failed');
      return false;
    }
  };

  // 1-Tap Quick Checkout for single item
  const handleQuickCheckoutItem = async (item: StoreItem) => {
    if (item.stock <= 0) {
      showToast('Item is out of stock');
      return;
    }
    if (!firebaseUser) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) {
        showToast('Sign in with Google to instant-buy items');
        return;
      }
    }
    try {
      await callAuthenticatedApi('/api/actions/checkout', 'POST', {
        memberId: activeMember.id,
        cartLines: [{ itemId: item.id, quantity: 1 }],
      });
      soundManager.playCheckout();
      showToast(`1-Tap Recorded ${formatPeso(item.price)} (${item.name}) to ${activeMember.name}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Quick charge failed');
    }
  };

  // Settle Current Debt action (Admin / Delegated Store Admin only)
  const handleConfirmSettle = async (
    memberId: string,
    amount: number,
    method: string,
    fund: FundType = 'Store'
  ) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to record settlements');
      return;
    }
    const settledTarget = members.find((m) => m.id === memberId);
    if (!settledTarget) return;

    try {
      await callAuthenticatedApi('/api/actions/settle', 'POST', {
        memberId,
        amount,
        method,
        fund,
      });
      soundManager.playSettle();
      showToast(`Settled ${formatPeso(amount)} (${fund}) for ${settledTarget.name}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Settlement failed');
    }
  };

  // Settle Past Semester action
  const handleSettlePastSemester = async (entryId: string, amount: number, note: string) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required for past semester settlements');
      return;
    }
    const target = pastSemesterLedger.find((e) => e.id === entryId);
    if (!target || amount <= 0) return;

    const alreadyPaid = target.settled || 0;
    const remBefore = Math.max(0, target.amount - alreadyPaid);
    const applied = Math.min(remBefore, amount);
    if (applied <= 0) return;

    try {
      await callAuthenticatedApi('/api/actions/past-sem', 'POST', {
        entryId,
        amount: applied,
        note,
      });
      soundManager.playSettle();
      showToast(`Recorded ${formatPeso(applied, false)} Past Sem payment for ${target.name}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Past sem payment failed');
    }
  };

  // Delete transaction
  const handleDeleteOrder = async (orderId: string) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to remove transactions');
      return;
    }
    try {
      await callAuthenticatedApi(`/api/actions/order/${orderId}`, 'DELETE');
      showToast('Transaction removed & inventory restored');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to void transaction');
    }
  };

  // Swap / Fix wrong item in an order
  const handleSwapOrderItem = async (params: {
    orderId: string;
    itemIndex: number;
    newItemId: string;
    newQuantity: number;
    newMemberId?: string;
    note?: string;
  }) => {
    if (!isAdmin) {
      throw new Error('Store Admin sign-in required to swap order items.');
    }
    const order = orders.find((o) => o.id === params.orderId);
    const replacement = storeItems.find((s) => s.id === params.newItemId);
    if (!order || !replacement) {
      throw new Error('Order or replacement item not found.');
    }
    await callAuthenticatedApi('/api/actions/swap-order-item', 'POST', params);
    soundManager.playSettle();
    showToast(`Swapped to ${params.newQuantity}x ${replacement.name} & updated Cloud SQL`);
  };

  // Reverse a settlement record
  const handleDeleteSettlement = async (settlementId: string) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to reverse settlements');
      return;
    }
    try {
      await callAuthenticatedApi(`/api/actions/settlement/${settlementId}`, 'DELETE');
      showToast('Settlement reversed & balance restored');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reverse settlement');
    }
  };

  // Add Member
  const handleAddMember = async (name: string, creditLimit: number) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to add members');
      return;
    }
    try {
      await callAuthenticatedApi('/api/actions/member', 'POST', { name, creditLimit });
      showToast(`Enrolled ${name} to SMSC Roster`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to enroll member');
    }
  };

  // Save / Edit Store Item
  const handleSaveStoreItem = async (itemData: Omit<StoreItem, 'id'>, existingId?: string) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to edit catalog items');
      return;
    }
    try {
      await callAuthenticatedApi('/api/actions/item', 'POST', { existingId, itemData });
      showToast(existingId ? `Updated ${itemData.name}` : `Added ${itemData.name} to store`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save item');
    }
  };

  const handleUpdateStock = async (itemId: string, newStock: number) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to update stock');
      return;
    }
    const targetItem = storeItems.find((i) => i.id === itemId);
    if (!targetItem) return;

    try {
      await callAuthenticatedApi('/api/actions/stock', 'POST', { itemId, newStock });
      showToast(`Updated ${targetItem.name} stock to ${newStock}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Stock update failed');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!isAdmin) {
      showToast('Store Admin sign-in required to delete catalog items');
      return;
    }
    try {
      await callAuthenticatedApi(`/api/actions/item/${itemId}`, 'DELETE');
      showToast('Item deleted from store catalog');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete item');
    }
  };

  const handleRecordClientAction = async (
    action: string,
    summary: string,
    targetName: string = 'SMSC Ledger'
  ) => {
    recordLocalAction('report', action, summary, targetName);
    if (firebaseUser) {
      try {
        await callAuthenticatedApi('/api/actions/log-client', 'POST', {
          action,
          summary,
          targetName,
        });
      } catch {
        // Non-blocking audit telemetry
      }
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const csvContent = exportTransparencyCSV(members);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `smsc-ledger-export-2026-12-06.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    handleRecordClientAction(
      'Transparency CSV Exported',
      `Exported weekly & balance CSV for ${members.length} members`,
      'Transparency CSV'
    );
    showToast('Exported CSV: Seminarian Name,Weekly Total (PHP)');
  };

  const handleResetBaseline = async () => {
    if (!isPrimaryAdmin) {
      showToast('Only the Primary Admin can restore the Dec 6 baseline');
      return;
    }
    try {
      await callAuthenticatedApi('/api/actions/reset-baseline', 'POST');
      setCart([]);
      soundManager.playSettle();
      showToast('Restored official Dec 6, 2026 SMSC Ledger baseline');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to restore baseline');
    }
  };

  const handleConfirmPhotoAuditSync = async () => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/photo-audit', 'POST');
      setCart([]);
      soundManager.playSettle();
      showToast('Synced Photo-Audited Stock catalog (34 SKUs)');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Photo audit sync failed');
    }
  };

  const handleApplyBulkPaste = async (bulkText: string) => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/bulk-paste', 'POST', { bulkText });
      showToast('Applied bulk stock update');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Bulk paste failed');
    }
  };

  const handleApplyCohortDebtsToRoster = async (_entries: CohortDebtEntry[]) => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/apply-cohort-debts', 'POST');
      soundManager.playSettle();
      showToast('Loaded Past Semester remaining balances into Live Roster');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Cohort sync failed');
    }
  };

  const handleSyncIceCreamToStore = async () => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/sync-ice-cream', 'POST');
      soundManager.playSettle();
      showToast('Synced 8 Ice Cream SKUs (372 stocks) to Store');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Ice cream sync failed');
    }
  };

  const handleRestockFromInvoice = async () => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/restock-invoice', 'POST');
      soundManager.playSettle();
      showToast('Restocked store inventory from Wholesale Invoice');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Invoice restock failed');
    }
  };

  const handleUpdateCommunityNotice = async (nextNotice: string) => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/notice', 'PUT', { notice: nextNotice });
      showToast('Community notice updated');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Notice update failed');
    }
  };

  const handleUpdateSemesterTransparency = async (
    nextState: SemesterTransparencyState,
    summaryMessage: string
  ) => {
    if (!isAdmin) return;
    try {
      setSemesterTransparency(nextState);
      await callAuthenticatedApi('/api/actions/semester-transparency', 'PUT', {
        semesterTransparency: nextState,
      });
      soundManager.playSettle();
      showToast(summaryMessage);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update semester transparency');
    }
  };

  const handleClearInventoryLogs = async () => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi('/api/actions/clear-inventory-logs', 'POST');
      showToast('Inventory logs cleared');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to clear logs');
    }
  };

  const handleSubmitItemRequest = async (params: {
    memberName: string;
    itemName: string;
    notes: string;
  }): Promise<boolean> => {
    if (!firebaseUser) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) {
        showToast('Sign in with Google to submit a snack or restock request');
        return false;
      }
    }
    try {
      await callAuthenticatedApi('/api/actions/item-request', 'POST', params);
      soundManager.playAddToCart();
      showToast(`Submitted request for "${params.itemName}"`);
      return true;
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to submit request');
      return false;
    }
  };

  const handleUpdateItemRequestStatus = async (
    id: string,
    status: ItemRequest['status']
  ) => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi(`/api/actions/item-request/${id}`, 'PATCH', { status });
      showToast(`Marked snack request as ${status}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update request');
    }
  };

  const handleDeleteItemRequest = async (id: string) => {
    if (!isAdmin) return;
    try {
      await callAuthenticatedApi(`/api/actions/item-request/${id}`, 'DELETE');
      showToast('Removed snack request');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to remove request');
    }
  };

  const handleRefreshUsers = useCallback(async () => {
    try {
      const token = await getFreshToken();
      if (!token) return;
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to load logged-in Google users');
      }
      const data = await res.json();
      if (Array.isArray(data.users)) {
        setCommunityUsers(data.users);
        showToast(`Synced ${data.users.length} logged-in Google accounts`);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to refresh logged-in users');
    }
  }, [getFreshToken, showToast]);

  const handleToggleUserRole = async (uid: string, nextRole: 'admin' | 'member') => {
    try {
      await callAuthenticatedApi(`/api/admin/users/${uid}/role`, 'PUT', { role: nextRole });
      showToast(
        nextRole === 'admin'
          ? 'Added as Store Admin · User can now manage the store'
          : 'Removed Store Admin access · Returned to Customer view'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  // Master Google Drive Handlers (confirmed by user in UI before executing)
  const handleConnectMasterDrive = async () => {
    if (!isPrimaryAdmin) {
      showToast('Only the Primary Owner can link Master Google Drive');
      return;
    }
    setIsDriveBusy(true);
    try {
      const oauthToken = driveAccessToken || (await connectGoogleDrive());
      if (!oauthToken) {
        showToast('Google Drive authorization is required to connect');
        return;
      }
      const idTok = await getFreshToken();
      if (!idTok) return;
      const snap = buildSnapshotFromData();
      const cfg = await findOrCreateSharedDriveLedger(
        oauthToken,
        snap,
        driveSyncConfig?.fileId
      );
      const res = await fetch('/api/admin/drive-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idTok}`,
        },
        body: JSON.stringify({ driveSyncConfig: cfg }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to save Drive connection');
      }
      setDriveSyncConfig(cfg);
      await refreshLedgerFromServer();
      soundManager.playSettle();
      showToast('Connected & synced Master Google Drive ledger');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to connect Google Drive');
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handlePushToMasterDrive = async () => {
    if (!isPrimaryAdmin || !driveSyncConfig?.fileId) return;
    setIsDriveBusy(true);
    try {
      const oauthToken = driveAccessToken || (await connectGoogleDrive());
      if (!oauthToken) {
        showToast('Google Drive sign-in needed to push updates');
        return;
      }
      const idTok = await getFreshToken();
      if (!idTok) return;
      const snap = buildSnapshotFromData();
      const updatedCfg = await pushLedgerToDrive(
        oauthToken,
        driveSyncConfig.fileId,
        snap
      );
      const nextCfg: DriveSyncConfig = {
        ...updatedCfg,
        autoSync: driveSyncConfig.autoSync,
      };
      await fetch('/api/admin/drive-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idTok}`,
        },
        body: JSON.stringify({ driveSyncConfig: nextCfg }),
      });
      setDriveSyncConfig(nextCfg);
      await refreshLedgerFromServer();
      soundManager.playSettle();
      showToast('Synced live ledger to Master Google Drive');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Drive push failed');
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handlePullFromMasterDrive = async () => {
    if (!driveSyncConfig?.fileId) return;
    setIsDriveBusy(true);
    try {
      const snap = await pullLedgerFromDrive(
        driveSyncConfig.fileId,
        isPrimaryAdmin ? driveAccessToken : null
      );
      if (isPrimaryAdmin) {
        const idTok = await getFreshToken();
        if (!idTok) return;
        const res = await fetch('/api/admin/drive-restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idTok}`,
          },
          body: JSON.stringify({ snapshot: snap }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to apply Drive snapshot');
        }
        await refreshLedgerFromServer();
        soundManager.playSettle();
        showToast('Applied latest ledger from Master Google Drive');
      } else {
        applyServerSnapshot(snap as unknown as Record<string, unknown>);
        soundManager.playSettle();
        showToast('Refreshed store view from Owner Google Drive');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to pull from Google Drive');
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleUnlinkMasterDrive = async () => {
    if (!isPrimaryAdmin) return;
    setIsDriveBusy(true);
    try {
      await callAuthenticatedApi('/api/admin/drive-config', 'PUT', {
        driveSyncConfig: null,
      });
      setDriveSyncConfig(null);
      showToast('Disconnected Master Google Drive link');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to unlink Google Drive');
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleToggleDriveAutoSync = async (nextAutoSync: boolean) => {
    if (!isPrimaryAdmin || !driveSyncConfig) return;
    try {
      const nextCfg: DriveSyncConfig = { ...driveSyncConfig, autoSync: nextAutoSync };
      await callAuthenticatedApi('/api/admin/drive-config', 'PUT', {
        driveSyncConfig: nextCfg,
      });
      setDriveSyncConfig(nextCfg);
      showToast(nextAutoSync ? 'Drive auto-sync enabled' : 'Drive auto-sync paused');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update auto-sync');
    }
  };

  // Master Google Sheets Handlers (confirmed by user in UI before executing)
  const saveSheetsConfigToServer = async (cfg: SheetsSyncConfig | null, idTok: string) => {
    const res = await fetch('/api/admin/sheets-config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idTok}`,
      },
      body: JSON.stringify({ sheetsSyncConfig: cfg }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to save Google Sheets connection');
    }
    setSheetsSyncConfig(cfg);
    await refreshLedgerFromServer();
  };

  const handleCreateMasterSheet = async (customTitle?: string) => {
    if (!isPrimaryAdmin) {
      showToast('Only the Primary Owner can create the live Google Sheet');
      return;
    }
    setIsSheetsBusy(true);
    try {
      const oauthToken = driveAccessToken || (await connectGoogleDrive());
      if (!oauthToken) {
        showToast('Google Sheets permission is required to create spreadsheet');
        return;
      }
      const idTok = await getFreshToken();
      if (!idTok) return;
      const cfg = await createMasterSpreadsheet(
        oauthToken,
        buildSheetsPayloadFromData(),
        customTitle
      );
      await saveSheetsConfigToServer(cfg, idTok);
      soundManager.playSettle();
      showToast(`Created & synced live Google Sheet "${cfg.title}"`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to create Google Sheet');
    } finally {
      setIsSheetsBusy(false);
    }
  };

  const handleBindExistingSheet = async (spreadsheetId: string) => {
    if (!isPrimaryAdmin) return;
    setIsSheetsBusy(true);
    try {
      const oauthToken = driveAccessToken || (await connectGoogleDrive());
      if (!oauthToken) {
        showToast('Google Sheets authorization is required to connect');
        return;
      }
      const idTok = await getFreshToken();
      if (!idTok) return;
      const cfg = await syncAllToMasterSpreadsheet(
        oauthToken,
        spreadsheetId,
        buildSheetsPayloadFromData()
      );
      await saveSheetsConfigToServer(cfg, idTok);
      soundManager.playSettle();
      showToast(`Connected & synced Google Sheet "${cfg.title}"`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to bind Google Sheet');
    } finally {
      setIsSheetsBusy(false);
    }
  };

  const handleSyncToMasterSheet = async () => {
    if (!isPrimaryAdmin || !sheetsSyncConfig?.spreadsheetId) return;
    setIsSheetsBusy(true);
    try {
      const oauthToken = driveAccessToken || (await connectGoogleDrive());
      if (!oauthToken) {
        showToast('Google sign-in needed to sync Google Sheet');
        return;
      }
      const idTok = await getFreshToken();
      if (!idTok) return;
      const updated = await syncAllToMasterSpreadsheet(
        oauthToken,
        sheetsSyncConfig.spreadsheetId,
        buildSheetsPayloadFromData()
      );
      const nextCfg: SheetsSyncConfig = {
        ...updated,
        autoSync: sheetsSyncConfig.autoSync,
      };
      await saveSheetsConfigToServer(nextCfg, idTok);
      soundManager.playSettle();
      showToast('Synced all transactions & daily report to Google Sheets');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Google Sheets sync failed');
    } finally {
      setIsSheetsBusy(false);
    }
  };

  const handleUnlinkMasterSheet = async () => {
    if (!isPrimaryAdmin) return;
    setIsSheetsBusy(true);
    try {
      const idTok = await getFreshToken();
      if (!idTok) return;
      await saveSheetsConfigToServer(null, idTok);
      showToast('Unlinked Google Sheet from canteen');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to unlink Google Sheet');
    } finally {
      setIsSheetsBusy(false);
    }
  };

  const handleToggleSheetsAutoSync = async (nextAutoSync: boolean) => {
    if (!isPrimaryAdmin || !sheetsSyncConfig) return;
    try {
      const idTok = await getFreshToken();
      if (!idTok) return;
      const nextCfg: SheetsSyncConfig = { ...sheetsSyncConfig, autoSync: nextAutoSync };
      await saveSheetsConfigToServer(nextCfg, idTok);
      showToast(
        nextAutoSync ? 'Google Sheets auto-sync enabled' : 'Google Sheets auto-sync paused'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update Sheets auto-sync');
    }
  };

  const handleListDriveSheets = async () => {
    const oauthToken = driveAccessToken || (await connectGoogleDrive());
    if (!oauthToken) {
      throw new Error('Sign in with Google Sheets access first to view your spreadsheets.');
    }
    return listUserSpreadsheets(oauthToken);
  };

  const isPrintModalOpen = isExecutiveReportOpen || isTransparencyReportOpen;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-screen text-[#0E251C] flex flex-col font-sans ${
          isPrintModalOpen ? 'print-modal-active' : ''
        }`}
      >
        {/* Animated Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              aria-live="polite"
              className="fixed top-16 right-3 md:top-auto md:bottom-16 md:right-4 z-50 bg-[#173D2F] text-white text-xs px-3.5 sm:px-4 py-2.5 rounded-xl shadow-xl flex items-center space-x-2.5 border border-emerald-800 no-print max-w-[calc(100vw-1.5rem)]"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="truncate">{toastMessage}</span>
              {toastAction && (
                <button
                  type="button"
                  onClick={() => {
                    toastAction.onClick();
                    setToastMessage(null);
                    setToastAction(null);
                  }}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 bg-[#B46924] hover:bg-[#99571B] text-white font-bold rounded-lg transition shrink-0 whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>{toastAction.label}</span>
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header */}
        <CanteenHeader
          activeTab={activeTab}
          onTabChange={setActiveTab}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          user={profile}
          isAuthLoading={isAuthLoading}
          isAdmin={isAdmin}
          isPrimaryAdmin={isPrimaryAdmin}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
        />

        {/* Main Tab Content */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8, scale: 0.996 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -5, scale: 0.996 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'store' && (
                <StoreTab
                  members={members}
                  selectedMember={activeMember}
                  onSelectMember={(m) => setSelectedMemberId(m.id)}
                  onOpenAddMember={() => setIsAddMemberOpen(true)}
                  storeItems={storeItems}
                  cart={cart}
                  onAddToCart={handleAddToCart}
                  onQuickCheckoutItem={handleQuickCheckoutItem}
                  onUpdateCartQuantity={handleUpdateCartQuantity}
                  onOpenCart={() => setIsCartOpen(true)}
                  onDirectCheckout={handleCheckout}
                  communityNotice={communityNotice}
                  user={profile}
                  isAdmin={isAdmin}
                  onSignInGoogle={handleSignInGoogle}
                  onLinkMyMember={async (id) => {
                    await linkMemberProfile(id);
                    showToast(id ? 'Linked your Google account to roster' : 'Unlinked roster account');
                  }}
                  onOpenSettleModal={(m) => setSettleMember(m)}
                  onOpenMemberStatement={(m) => setStatementMember(m)}
                  itemRequests={itemRequests}
                  onSubmitItemRequest={handleSubmitItemRequest}
                  latestOrder={orders[0] || null}
                  onSwapOrder={(o) => setSwapTargetOrder({ order: o })}
                  onOpenReceipt={(o) => setReceiptOrder(o)}
                  driveSyncConfig={driveSyncConfig}
                  sheetsSyncConfig={sheetsSyncConfig}
                  isDriveBusy={isDriveBusy}
                  onSyncFromMasterDrive={handlePullFromMasterDrive}
                />
              )}

              {activeTab === 'transparency' && (
                <TransparencyTab
                  members={members}
                  storeItems={storeItems}
                  orders={orders}
                  settlements={settlements}
                  pastSemesterLedger={pastSemesterLedger}
                  pastSemesterLogs={pastSemesterLogs}
                  semesterTransparency={semesterTransparency}
                  onUpdateSemesterTransparency={handleUpdateSemesterTransparency}
                  onOpenSettleModal={(m) => setSettleMember(m)}
                  onOpenMemberStatement={(m) => setStatementMember(m)}
                  onQuickSettle={handleConfirmSettle}
                  onExportCSV={handleExportCSV}
                  onOpenTransparencyPDF={() => setIsTransparencyReportOpen(true)}
                  user={profile}
                  isAdmin={isAdmin}
                  isPrimaryAdmin={isPrimaryAdmin}
                  sheetsSyncConfig={sheetsSyncConfig}
                  isSheetsBusy={isSheetsBusy}
                  lastLiveSyncAt={lastLiveSyncAt}
                  onRefreshLive={async () => {
                    await refreshLedgerFromServer();
                    showToast('Refreshed live canteen ledger');
                  }}
                  onSyncToMasterSheet={handleSyncToMasterSheet}
                  onOpenAdminSheets={() => setActiveTab('admin')}
                />
              )}

              {activeTab === 'history' && (
                <HistoryTab
                  orders={orders}
                  settlements={settlements}
                  onOpenReceipt={(o) => setReceiptOrder(o)}
                  onSwapOrder={(o) => setSwapTargetOrder({ order: o })}
                  onDeleteOrder={handleDeleteOrder}
                  onDeleteSettlement={handleDeleteSettlement}
                  onRecordPdfDownload={() =>
                    handleRecordClientAction(
                      'Daily Transactions PDF Downloaded',
                      `Downloaded Daily Transactions PDF (${orders.length} orders, ${settlements.length} settlements)`,
                      'Daily Transactions PDF'
                    )
                  }
                  linkedMemberName={linkedMemberName}
                  isAdmin={isAdmin}
                />
              )}

              {activeTab === 'finance' && (
                <FinanceTab
                  members={members}
                  storeItems={storeItems}
                  settlements={settlements}
                  pastSemesterLedger={pastSemesterLedger}
                  pastSemesterLogs={pastSemesterLogs}
                  semesterTransparency={semesterTransparency}
                  isAdmin={isAdmin}
                  onOpenSettleModal={(m) => setSettleMember(m)}
                  onOpenMemberStatement={(m) => setStatementMember(m)}
                  onSettlePastSemester={handleSettlePastSemester}
                  onUpdateStock={handleUpdateStock}
                  onApplyCohortDebtsToRoster={handleApplyCohortDebtsToRoster}
                  onSyncIceCreamToStore={handleSyncIceCreamToStore}
                  onRestockFromInvoice={handleRestockFromInvoice}
                  onRecordPdfDownload={(label) =>
                    handleRecordClientAction(
                      'Finance Report PDF Downloaded',
                      `Downloaded ${label}`,
                      label
                    )
                  }
                />
              )}

              {activeTab === 'admin' && (
                <AdminTab
                  members={members}
                  storeItems={storeItems}
                  inventoryLogs={inventoryLogs}
                  actionLogs={actionLogs}
                  communityUsers={communityUsers}
                  itemRequests={itemRequests}
                  orders={orders}
                  currentUser={profile}
                  isAdmin={isAdmin}
                  isPrimaryAdmin={isPrimaryAdmin}
                  onSignInGoogle={handleSignInGoogle}
                  onToggleUserRole={handleToggleUserRole}
                  onRefreshUsers={handleRefreshUsers}
                  onOpenAddMember={() => setIsAddMemberOpen(true)}
                  onOpenAddItem={() => {
                    setEditingItem(null);
                    setIsEditItemOpen(true);
                  }}
                  onOpenSettleModal={(m) => setSettleMember(m)}
                  onUpdateStock={handleUpdateStock}
                  onDeleteItem={handleDeleteItem}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setIsEditItemOpen(true);
                  }}
                  onClearLogs={handleClearInventoryLogs}
                  onDownloadReport={() => setIsExecutiveReportOpen(true)}
                  onOpenTransparencyPDF={() => setIsTransparencyReportOpen(true)}
                  onBulkSyncStocks={() => setIsSyncPhotoModalOpen(true)}
                  onResetBaseline={handleResetBaseline}
                  communityNotice={communityNotice}
                  onUpdateCommunityNotice={handleUpdateCommunityNotice}
                  onRecordAuditAction={(action, summary, target) =>
                    handleRecordClientAction(action, summary, target)
                  }
                  driveSyncConfig={driveSyncConfig}
                  hasDriveToken={hasDriveToken}
                  isDriveBusy={isDriveBusy}
                  onConnectMasterDrive={handleConnectMasterDrive}
                  onPushToMasterDrive={handlePushToMasterDrive}
                  onPullFromMasterDrive={handlePullFromMasterDrive}
                  onUnlinkMasterDrive={handleUnlinkMasterDrive}
                  onToggleDriveAutoSync={handleToggleDriveAutoSync}
                  sheetsSyncConfig={sheetsSyncConfig}
                  isSheetsBusy={isSheetsBusy}
                  onCreateMasterSheet={handleCreateMasterSheet}
                  onSyncToMasterSheet={handleSyncToMasterSheet}
                  onBindExistingSheet={handleBindExistingSheet}
                  onUnlinkMasterSheet={handleUnlinkMasterSheet}
                  onToggleSheetsAutoSync={handleToggleSheetsAutoSync}
                  onListDriveSheets={handleListDriveSheets}
                  onUpdateItemRequestStatus={handleUpdateItemRequestStatus}
                  onDeleteItemRequest={handleDeleteItemRequest}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Clean Desktop Footer (hidden on mobile where bottom tab bar anchors viewport) */}
        <footer className="hidden md:block border-t border-[#173D2F]/10 glass-card py-3.5 px-6 text-xs text-[#173D2F]/70 no-print">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <span className="font-medium whitespace-nowrap shrink-0">
              Seminario Mayor de San Carlos · Community Canteen
            </span>
            <button
              type="button"
              onClick={() => setIsTransparencyReportOpen(true)}
              className="text-xs font-semibold text-[#173D2F] hover:text-[#0E251C] transition whitespace-nowrap shrink-0"
            >
              Transparency PDF
            </button>
          </div>
        </footer>

        <OfflineIndicator />

        {/* Modals */}
        <CartModal
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          selectedMember={activeMember}
          isSignedIn={Boolean(firebaseUser)}
          onUpdateQuantity={handleUpdateCartQuantity}
          onCheckout={handleCheckout}
        />

        <SettleModal
          member={settleMember}
          onClose={() => setSettleMember(null)}
          onConfirmSettle={handleConfirmSettle}
        />

        <MemberStatementModal
          member={statementMember}
          orders={orders}
          settlements={settlements}
          pastLedger={pastSemesterLedger}
          isAdmin={isAdmin}
          onClose={() => setStatementMember(null)}
          onOpenSettle={(m) => setSettleMember(m)}
          onOpenReceipt={(o) => setReceiptOrder(o)}
        />

        <ItemReceiptModal
          order={receiptOrder}
          onClose={() => setReceiptOrder(null)}
          canSwap={isAdmin}
          onSwapOrder={(o) => setSwapTargetOrder({ order: o })}
          onRecordDownload={(o) =>
            handleRecordClientAction(
              'Receipt PDF Downloaded',
              `Downloaded receipt PDF #${o.id.slice(-6)} for ${o.memberName}`,
              o.memberName
            )
          }
        />

        <SwapOrderItemModal
          order={swapTargetOrder?.order || null}
          initialItemIndex={swapTargetOrder?.itemIndex ?? 0}
          storeItems={storeItems}
          members={members}
          onClose={() => setSwapTargetOrder(null)}
          onConfirmSwap={handleSwapOrderItem}
        />

        <AddMemberModal
          isOpen={isAddMemberOpen}
          onClose={() => setIsAddMemberOpen(false)}
          onAddMember={handleAddMember}
        />

        <EditItemModal
          isOpen={isEditItemOpen}
          onClose={() => {
            setIsEditItemOpen(false);
            setEditingItem(null);
          }}
          item={editingItem}
          onSaveItem={handleSaveStoreItem}
        />

        <ExecutiveReportModal
          isOpen={isExecutiveReportOpen}
          onClose={() => setIsExecutiveReportOpen(false)}
          members={members}
          orders={orders}
          onRecordDownload={() =>
            handleRecordClientAction(
              'Executive PDF Downloaded',
              `Downloaded Executive Standing Report PDF (${members.length} accounts)`,
              'Executive Ledger PDF'
            )
          }
        />

        <TransparencyReportModal
          isOpen={isTransparencyReportOpen}
          onClose={() => setIsTransparencyReportOpen(false)}
          members={members}
          orders={orders}
          settlements={settlements}
          pastSemesterLedger={pastSemesterLedger}
          semesterTransparency={semesterTransparency}
          onRecordDownload={() =>
            handleRecordClientAction(
              'Transparency PDF Downloaded',
              `Downloaded Community Transparency PDF (${members.length} accounts)`,
              'Transparency Report PDF'
            )
          }
        />

        <SyncPhotoAuditModal
          isOpen={isSyncPhotoModalOpen}
          onClose={() => setIsSyncPhotoModalOpen(false)}
          onConfirmPhotoAuditSync={handleConfirmPhotoAuditSync}
          onApplyBulkPaste={handleApplyBulkPaste}
        />
      </div>
    </MotionConfig>
  );
}
