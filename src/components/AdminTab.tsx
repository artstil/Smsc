import React, { useState, useMemo, useEffect } from 'react';
import {
  Shield,
  FileDown,
  RotateCcw,
  Search,
  Plus,
  Trash2,
  AlertTriangle,
  Minus,
  Activity,
  Download,
  Users,
  PackageCheck,
  ShieldCheck,
  LogIn,
  RefreshCw,
  UserPlus,
  UserMinus,
  Lock,
  HardDrive,
  CloudUpload,
  CloudDownload,
  ExternalLink,
  Unlink,
  CheckCircle2,
  X,
  FileSpreadsheet,
  FolderSearch,
  Copy,
  Check,
  MessageSquarePlus,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AppActionCategory,
  AppActionLog,
  AppUserProfile,
  DriveSyncConfig,
  InventoryLog,
  ItemRequest,
  Member,
  OrderTransaction,
  SheetsSyncConfig,
  StoreItem,
} from '../types/canteen';
import {
  calculateTotalWeekDebt,
  buildRestockShoppingList,
  exportActionLogsCSV,
  filterActionLogs,
  filterCommunityUsers,
  formatPeso,
  getAuditStandingStatus,
  isPrimaryAdminEmail,
  PRIMARY_ADMIN_EMAIL,
} from '../utils/canteenUtils';
import { SHARED_DRIVE_FILENAME } from '../utils/googleDriveSync';
import {
  DEFAULT_MASTER_SHEET_TITLE,
  extractSpreadsheetIdFromInput,
  isValidSheetsUrl,
  type DriveSpreadsheetItem,
} from '../utils/googleSheetsSync';

interface AdminTabProps {
  members: Member[];
  storeItems: StoreItem[];
  inventoryLogs: InventoryLog[];
  actionLogs: AppActionLog[];
  communityUsers: AppUserProfile[];
  itemRequests: ItemRequest[];
  orders: OrderTransaction[];
  currentUser: AppUserProfile | null;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  onSignInGoogle: () => void;
  onToggleUserRole: (uid: string, nextRole: 'admin' | 'member') => Promise<void> | void;
  onRefreshUsers: () => Promise<void>;
  onOpenAddMember: () => void;
  onOpenAddItem: () => void;
  onOpenSettleModal: (member: Member) => void;
  onUpdateStock: (itemId: string, newStock: number) => void;
  onDeleteItem: (itemId: string) => void;
  onEditItem: (item: StoreItem) => void;
  onClearLogs: () => void;
  onDownloadReport: () => void;
  onOpenTransparencyPDF: () => void;
  onBulkSyncStocks: () => void;
  onResetBaseline: () => void;
  communityNotice: string;
  onUpdateCommunityNotice: (notice: string) => void;
  onRecordAuditAction?: (action: string, summary: string, target?: string) => void;
  driveSyncConfig?: DriveSyncConfig | null;
  hasDriveToken?: boolean;
  isDriveBusy?: boolean;
  onConnectMasterDrive?: () => Promise<void> | void;
  onPushToMasterDrive?: () => Promise<void> | void;
  onPullFromMasterDrive?: () => Promise<void> | void;
  onUnlinkMasterDrive?: () => Promise<void> | void;
  onToggleDriveAutoSync?: (nextAutoSync: boolean) => Promise<void> | void;
  sheetsSyncConfig?: SheetsSyncConfig | null;
  isSheetsBusy?: boolean;
  onCreateMasterSheet?: (customTitle?: string) => Promise<void> | void;
  onSyncToMasterSheet?: () => Promise<void> | void;
  onBindExistingSheet?: (spreadsheetId: string) => Promise<void> | void;
  onUnlinkMasterSheet?: () => Promise<void> | void;
  onToggleSheetsAutoSync?: (nextAutoSync: boolean) => Promise<void> | void;
  onListDriveSheets?: () => Promise<DriveSpreadsheetItem[]>;
  onUpdateItemRequestStatus?: (id: string, status: ItemRequest['status']) => Promise<void> | void;
  onDeleteItemRequest?: (id: string) => Promise<void> | void;
}

type DriveConfirmAction = 'connect' | 'push' | 'pull' | 'unlink' | null;
type SheetsConfirmAction =
  | { type: 'create'; title: string }
  | { type: 'sync' }
  | { type: 'bind'; spreadsheetId: string; title: string }
  | { type: 'unlink' }
  | null;

const ACTION_CATEGORIES: { id: 'all' | AppActionCategory; label: string }[] = [
  { id: 'all', label: 'All Actions' },
  { id: 'checkout', label: 'Checkouts' },
  { id: 'settlement', label: 'Settlements' },
  { id: 'past_sem', label: 'Past Sem' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'member', label: 'Members' },
  { id: 'auth', label: 'Google Auth' },
  { id: 'report', label: 'Reports' },
];

export const AdminTab: React.FC<AdminTabProps> = ({
  members,
  storeItems,
  inventoryLogs,
  actionLogs,
  communityUsers,
  itemRequests = [],
  orders,
  currentUser,
  isAdmin,
  isPrimaryAdmin,
  onSignInGoogle,
  onToggleUserRole,
  onRefreshUsers,
  onOpenAddMember,
  onOpenAddItem,
  onOpenSettleModal,
  onUpdateStock,
  onDeleteItem,
  onEditItem,
  onClearLogs,
  onDownloadReport,
  onOpenTransparencyPDF,
  onBulkSyncStocks,
  onResetBaseline,
  communityNotice,
  onUpdateCommunityNotice,
  onRecordAuditAction,
  driveSyncConfig = null,
  hasDriveToken = false,
  isDriveBusy = false,
  onConnectMasterDrive,
  onPushToMasterDrive,
  onPullFromMasterDrive,
  onUnlinkMasterDrive,
  onToggleDriveAutoSync,
  sheetsSyncConfig = null,
  isSheetsBusy = false,
  onCreateMasterSheet,
  onSyncToMasterSheet,
  onBindExistingSheet,
  onUnlinkMasterSheet,
  onToggleSheetsAutoSync,
  onListDriveSheets,
  onUpdateItemRequestStatus,
  onDeleteItemRequest,
}) => {
  const [rosterFilter, setRosterFilter] = useState<'all' | 'active' | 'warning' | 'blocked'>('all');
  const [rosterSearch, setRosterSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [actionSearch, setActionSearch] = useState('');
  const [actionCatFilter, setActionCatFilter] = useState<'all' | AppActionCategory>('all');
  const [noticeDraft, setNoticeDraft] = useState(communityNotice);
  const [adminView, setAdminView] = useState<
    'overview' | 'admins' | 'memory' | 'members' | 'catalog'
  >('overview');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'member'>('all');
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [busyUserUid, setBusyUserUid] = useState<string | null>(null);
  const [confirmDriveAction, setConfirmDriveAction] = useState<DriveConfirmAction>(null);
  const [confirmSheetsAction, setConfirmSheetsAction] = useState<SheetsConfirmAction>(null);
  const [isSheetPickerOpen, setIsSheetPickerOpen] = useState(false);
  const [driveSheetsList, setDriveSheetsList] = useState<DriveSpreadsheetItem[]>([]);
  const [isLoadingSheetsList, setIsLoadingSheetsList] = useState(false);
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [sheetPickerError, setSheetPickerError] = useState<string | null>(null);
  const [copiedRestockList, setCopiedRestockList] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  useEffect(() => {
    setNoticeDraft(communityNotice);
  }, [communityNotice]);

  // Executive Metrics reconciled with Dec 6, 2026 SMSC Ledger Report
  const totalWeekDebt = calculateTotalWeekDebt(members);
  const totalLifetimeBalance = members.reduce((sum, m) => sum + m.lifetimeDebt, 0);
  const activeBalancesCount = members.filter((m) => m.lifetimeDebt > 0).length;
  const warningAccounts = members.filter(
    (m) => m.lifetimeDebt >= 400 && m.lifetimeDebt < m.creditLimit
  );
  const limitBreachedAccounts = members.filter((m) => m.lifetimeDebt >= m.creditLimit);
  const highestTallyMember = [...members].sort((a, b) => b.weeklyTally - a.weeklyTally)[0];

  const lowStockItems = useMemo(
    () =>
      storeItems
        .filter((i) => i.stock <= 4)
        .sort((a, b) => a.stock - b.stock),
    [storeItems]
  );

  const restockSummary = useMemo(
    () => buildRestockShoppingList(storeItems),
    [storeItems]
  );

  const pendingRequestsCount = useMemo(
    () => itemRequests.filter((r) => r.status === 'pending').length,
    [itemRequests]
  );

  const handleCopyRestockList = async () => {
    if (restockSummary.items.length === 0) return;
    try {
      await navigator.clipboard.writeText(restockSummary.clipboardText);
      setCopiedRestockList(true);
      window.setTimeout(() => setCopiedRestockList(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRequestStatus = async (id: string, status: ItemRequest['status']) => {
    if (!onUpdateItemRequestStatus) return;
    setBusyRequestId(id);
    try {
      await onUpdateItemRequestStatus(id, status);
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleRequestDelete = async (id: string) => {
    if (!onDeleteItemRequest) return;
    setBusyRequestId(id);
    try {
      await onDeleteItemRequest(id);
    } finally {
      setBusyRequestId(null);
    }
  };

  // Filtered members for roster table
  const filteredRoster = useMemo(
    () =>
      members.filter((m) => {
        if (rosterSearch.trim()) {
          if (!m.name.toLowerCase().includes(rosterSearch.toLowerCase())) {
            return false;
          }
        }
        if (rosterFilter === 'active') return m.weeklyTally !== 0 || m.lifetimeDebt > 0;
        if (rosterFilter === 'warning')
          return m.lifetimeDebt >= 400 && m.lifetimeDebt < m.creditLimit;
        if (rosterFilter === 'blocked') return m.lifetimeDebt >= m.creditLimit;
        return true;
      }),
    [members, rosterSearch, rosterFilter]
  );

  // Filtered complete app action memory
  const filteredActionMemory = useMemo(
    () =>
      filterActionLogs(actionLogs, {
        category: actionCatFilter,
        query: actionSearch,
      }),
    [actionLogs, actionCatFilter, actionSearch]
  );

  // Filtered inventory logs
  const filteredLogs = useMemo(
    () =>
      inventoryLogs.filter((log) => {
        if (!logSearch.trim()) return true;
        const q = logSearch.toLowerCase();
        return log.itemName.toLowerCase().includes(q) || log.reason.toLowerCase().includes(q);
      }),
    [inventoryLogs, logSearch]
  );

  // Filtered store catalog
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return storeItems;
    return storeItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [storeItems, catalogSearch]);

  const handleExportActionLogsCSV = () => {
    const csv = exportActionLogsCSV(filteredActionMemory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smsc-action-memory-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onRecordAuditAction?.(
      'Action Memory Exported',
      `Downloaded ${filteredActionMemory.length} audit log records as CSV`,
      'Admin Action Memory'
    );
  };

  const memberNameById = useMemo(
    () => new Map(members.map((m) => [m.id, m.name])),
    [members]
  );

  const delegatedAdminsCount = useMemo(
    () =>
      communityUsers.filter(
        (u) => u.role === 'admin' && !isPrimaryAdminEmail(u.email)
      ).length,
    [communityUsers]
  );

  const filteredUsers = useMemo(
    () =>
      filterCommunityUsers(communityUsers, {
        roleFilter: userRoleFilter,
        query: userSearch,
        memberNameById,
      }),
    [communityUsers, userRoleFilter, userSearch, memberNameById]
  );

  const handleRefreshUserDirectory = async () => {
    setIsRefreshingUsers(true);
    try {
      await onRefreshUsers();
    } finally {
      setIsRefreshingUsers(false);
    }
  };

  const handleRoleToggle = async (uid: string, nextRole: 'admin' | 'member') => {
    setBusyUserUid(uid);
    try {
      await onToggleUserRole(uid, nextRole);
    } finally {
      setBusyUserUid(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="glass-card rounded-3xl p-6 sm:p-8 text-center max-w-lg mx-auto my-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#F6ECE0] border border-[#B46924]/30 text-[#B46924] flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-[#0E251C] font-display">
            Store Administration Restricted
          </h2>
          <p className="text-xs text-[#173D2F]/75 leading-relaxed">
            Customers can browse the Store, Transparency, History, and Finance views freely. Only the Primary Admin ({PRIMARY_ADMIN_EMAIL}) or appointed Store Admins can access management tools.
          </p>
        </div>
        {!currentUser ? (
          <button
            type="button"
            onClick={onSignInGoogle}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl shadow-xs transition"
          >
            <LogIn className="w-3.5 h-3.5 text-emerald-300" />
            <span>Sign in with Google</span>
          </button>
        ) : (
          <div className="text-xs text-[#173D2F]/70 bg-[#EFECE3]/70 rounded-xl px-3.5 py-2.5">
            Signed in as <strong>{currentUser.email}</strong> (Customer Account)
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 md:pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-lg sm:text-xl font-extrabold text-[#0E251C] font-display tracking-tight">
              Store &amp; Ledger Manager
            </h1>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                isPrimaryAdmin
                  ? 'bg-[#F6ECE0] text-[#B46924] border border-[#B46924]/25'
                  : 'bg-emerald-50 text-[#173D2F] border border-[#173D2F]/15'
              }`}
            >
              {isPrimaryAdmin ? 'Owner Admin' : 'Store Admin'}
            </span>
          </div>
          <p className="hidden sm:block text-xs text-[#173D2F]/70 mt-0.5">
            {isPrimaryAdmin
              ? 'Master owner controls, Store Admin delegation from logged-in Google users, action memory, and stock catalog.'
              : 'Delegated Store Admin access · Manage catalog, inventory, and member settlements.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPrimaryAdmin && (
            <button
              type="button"
              onClick={onResetBaseline}
              className="px-3 py-2 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              Restore Dec 6 Baseline
            </button>
          )}
          <button
            type="button"
            onClick={onBulkSyncStocks}
            className="px-3.5 py-2 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl shadow-xs flex items-center space-x-1.5 transition whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sync Stocks</span>
          </button>
        </div>
      </div>

      {/* Fast Admin Command Bar (One-Click Buttons for Every Function) */}
      <div className="glass-card rounded-2xl p-4 space-y-2.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#173D2F]/70 block">
          Quick Admin Command Bar
        </span>
        <div
          className={`grid grid-cols-2 sm:grid-cols-3 ${
            isPrimaryAdmin ? 'lg:grid-cols-7' : 'lg:grid-cols-6'
          } gap-2`}
        >
          <button
            type="button"
            onClick={onOpenAddItem}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Item</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddMember}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Member</span>
          </button>
          {isPrimaryAdmin && (
            <button
              type="button"
              onClick={() => {
                setAdminView('admins');
                handleRefreshUserDirectory();
              }}
              className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-[#F6ECE0] hover:bg-[#B46924] hover:text-white border border-[#B46924]/30 text-[#0E251C] text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Store Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTransparencyPDF}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Transparency PDF</span>
          </button>
          <button
            type="button"
            onClick={onDownloadReport}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#0E251C] text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-[#173D2F]" />
            <span>Executive PDF</span>
          </button>
          <button
            type="button"
            onClick={onBulkSyncStocks}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#0E251C] text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#B46924]" />
            <span>Sync Stocks</span>
          </button>
          <button
            type="button"
            onClick={handleExportActionLogsCSV}
            className="flex items-center justify-center space-x-1.5 px-3 py-2.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#0E251C] text-xs font-bold rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#173D2F]" />
            <span>Audit Log CSV</span>
          </button>
        </div>
      </div>

      {/* Focused Admin View Selector (Hides heavy tables until needed) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
        {[
          {
            id: 'overview' as const,
            label:
              pendingRequestsCount > 0
                ? `Overview & Alerts (${pendingRequestsCount})`
                : 'Overview & Alerts',
          },
          ...(isPrimaryAdmin
            ? [
                {
                  id: 'admins' as const,
                  label: `Store Admins (${delegatedAdminsCount})`,
                },
              ]
            : []),
          { id: 'catalog' as const, label: `Catalog & Logs (${storeItems.length})` },
          { id: 'members' as const, label: `Members & Debt (${members.length})` },
          { id: 'memory' as const, label: `Action Memory (${actionLogs.length})` },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setAdminView(v.id)}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition border ${
              adminView === v.id
                ? 'bg-[#173D2F] text-white border-[#173D2F] shadow-xs'
                : 'bg-white/85 text-[#173D2F]/80 border-[#173D2F]/10 hover:text-[#0E251C]'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Live Google Sheets Ledger & Everyday Report Hub */}
      {adminView === 'overview' && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 border border-emerald-700/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start space-x-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  sheetsSyncConfig
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-[#F6ECE0] text-[#B46924] border border-[#B46924]/25'
                }`}
              >
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[#0E251C]">
                    Live Google Sheets Transparency Workbook
                  </h3>
                  {sheetsSyncConfig ? (
                    <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Live Sync Active</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#B46924]">
                      Ready to connect
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#173D2F]/70 mt-0.5 leading-relaxed">
                  {sheetsSyncConfig
                    ? `${sheetsSyncConfig.title} · Last synced ${new Date(
                        sheetsSyncConfig.lastSyncedAt
                      ).toLocaleString()}${
                        sheetsSyncConfig.lastSyncSummary ? ` (${sheetsSyncConfig.lastSyncSummary})` : ''
                      }`
                    : `Automatically record every transaction, settlement, inventory count, member balance, and computed everyday canteen report in Google Sheets.`}
                </p>
              </div>
            </div>

            {sheetsSyncConfig && isValidSheetsUrl(sheetsSyncConfig.spreadsheetUrl) && (
              <a
                href={sheetsSyncConfig.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition whitespace-nowrap self-start sm:self-center shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Google Sheets</span>
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#173D2F]/10">
            <div className="flex flex-wrap items-center gap-2">
              {isPrimaryAdmin ? (
                <>
                  {!sheetsSyncConfig ? (
                    <button
                      type="button"
                      disabled={isSheetsBusy}
                      onClick={() =>
                        setConfirmSheetsAction({
                          type: 'create',
                          title: DEFAULT_MASTER_SHEET_TITLE,
                        })
                      }
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Create Live Google Sheet</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSheetsBusy}
                      onClick={() => setConfirmSheetsAction({ type: 'sync' })}
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-emerald-300 ${isSheetsBusy ? 'animate-spin' : ''}`} />
                      <span>{isSheetsBusy ? 'Syncing Sheet...' : 'Sync All to Google Sheets'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSheetsBusy}
                    onClick={async () => {
                      setIsSheetPickerOpen(true);
                      setSheetPickerError(null);
                      if (onListDriveSheets) {
                        setIsLoadingSheetsList(true);
                        try {
                          const list = await onListDriveSheets();
                          setDriveSheetsList(list);
                        } catch (err: unknown) {
                          setSheetPickerError(
                            err instanceof Error ? err.message : 'Unable to list spreadsheets from Google Drive.'
                          );
                        } finally {
                          setIsLoadingSheetsList(false);
                        }
                      }
                    }}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#0E251C] text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                  >
                    <FolderSearch className="w-3.5 h-3.5 text-[#173D2F]" />
                    <span>{sheetsSyncConfig ? 'Switch Sheet' : 'Connect Existing Sheet'}</span>
                  </button>

                  {sheetsSyncConfig && (
                    <button
                      type="button"
                      disabled={isSheetsBusy}
                      onClick={() => setConfirmSheetsAction({ type: 'unlink' })}
                      className="inline-flex items-center space-x-1 px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Unlink</span>
                    </button>
                  )}
                </>
              ) : (
                <span className="text-xs text-[#173D2F]/70">
                  {sheetsSyncConfig
                    ? 'Primary Owner manages the live Google Sheets connection.'
                    : `Only Primary Owner (${PRIMARY_ADMIN_EMAIL}) can link the master Google Sheet.`}
                </span>
              )}
            </div>

            {isPrimaryAdmin && sheetsSyncConfig && (
              <label className="inline-flex items-center space-x-2 text-xs font-semibold text-[#173D2F] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sheetsSyncConfig.autoSync}
                  onChange={(e) => onToggleSheetsAutoSync?.(e.target.checked)}
                  className="w-4 h-4 rounded border-[#173D2F]/30 accent-[#173D2F]"
                />
                <span>Auto-record transactions &amp; reports</span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Master Google Drive Sync Hub (Owner's Google Drive connects all users) */}
      {adminView === 'overview' && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 border border-[#173D2F]/15">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start space-x-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  driveSyncConfig
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-[#F6ECE0] text-[#B46924] border border-[#B46924]/25'
                }`}
              >
                <HardDrive className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[#0E251C]">
                    Master Google Drive Ledger
                  </h3>
                  {driveSyncConfig ? (
                    <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Connected to all users</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#B46924]">
                      Not linked yet
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#173D2F]/70 mt-0.5 leading-relaxed">
                  {driveSyncConfig
                    ? `Shared file: ${driveSyncConfig.fileName} (${driveSyncConfig.ownerEmail}) · Last synced ${new Date(
                        driveSyncConfig.lastSyncedAt
                      ).toLocaleString()}`
                    : `Store the single community ledger in ${PRIMARY_ADMIN_EMAIL}'s Google Drive so every customer & delegated admin stays connected to one shared source.`}
                </p>
              </div>
            </div>

            {driveSyncConfig?.webViewLink && (
              <a
                href={driveSyncConfig.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap self-start sm:self-center shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Drive</span>
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#173D2F]/10">
            <div className="flex flex-wrap items-center gap-2">
              {isPrimaryAdmin ? (
                <>
                  <button
                    type="button"
                    disabled={isDriveBusy}
                    onClick={() => setConfirmDriveAction('connect')}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>
                      {driveSyncConfig
                        ? hasDriveToken
                          ? 'Reconnect Drive'
                          : 'Authorize Drive Session'
                        : 'Connect My Google Drive'}
                    </span>
                  </button>

                  {driveSyncConfig && (
                    <>
                      <button
                        type="button"
                        disabled={isDriveBusy}
                        onClick={() => setConfirmDriveAction('push')}
                        className="inline-flex items-center space-x-1.5 px-3 py-2 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>Push to Drive</span>
                      </button>

                      <button
                        type="button"
                        disabled={isDriveBusy}
                        onClick={() => setConfirmDriveAction('pull')}
                        className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#0E251C] text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                      >
                        <CloudDownload className="w-3.5 h-3.5 text-[#173D2F]" />
                        <span>Restore from Drive</span>
                      </button>

                      <button
                        type="button"
                        disabled={isDriveBusy}
                        onClick={() => setConfirmDriveAction('unlink')}
                        className="inline-flex items-center space-x-1 px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        <span>Unlink</span>
                      </button>
                    </>
                  )}
                </>
              ) : (
                driveSyncConfig && (
                  <button
                    type="button"
                    disabled={isDriveBusy}
                    onClick={() => onPullFromMasterDrive?.()}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition disabled:opacity-55 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isDriveBusy ? 'animate-spin' : ''}`} />
                    <span>Refresh from Owner&apos;s Drive</span>
                  </button>
                )
              )}
            </div>

            {isPrimaryAdmin && driveSyncConfig && (
              <label className="inline-flex items-center space-x-2 text-xs font-semibold text-[#173D2F] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={driveSyncConfig.autoSync}
                  onChange={(e) => onToggleDriveAutoSync?.(e.target.checked)}
                  className="w-4 h-4 rounded border-[#173D2F]/30 accent-[#173D2F]"
                />
                <span>Auto-sync updates to Drive</span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Editable Community Notice with Instant Save Button */}
      {adminView === 'overview' && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUpdateCommunityNotice(noticeDraft);
        }}
        className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-2.5"
      >
        <label
          htmlFor="community-notice-input"
          className="text-xs font-bold text-[#173D2F] shrink-0"
        >
          Community Notice Banner:
        </label>
        <input
          id="community-notice-input"
          type="text"
          value={noticeDraft}
          onChange={(e) => setNoticeDraft(e.target.value)}
          className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
        />
        <button
          type="submit"
          className="px-3.5 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0"
        >
          Save Notice
        </button>
      </form>
      )}

      {/* Low-Stock Shelf Rescue Strip */}
      {adminView === 'overview' && lowStockItems.length > 0 && (
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#B46924]">
                <PackageCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0E251C]">
                  Low-Stock Quick Restock ({lowStockItems.length} SKUs ≤ 4 pcs)
                </h3>
                <p className="text-xs text-[#173D2F]/65">
                  1-tap restock +5 or +10 units right from the dashboard
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyRestockList}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              {copiedRestockList ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied Shopping List</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copy Restock List (+{restockSummary.totalSuggestedUnits} pcs)</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {lowStockItems.slice(0, 9).map((item) => (
              <div
                key={item.id}
                className="p-2.5 bg-white border border-[#173D2F]/10 rounded-xl flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0E251C] truncate">
                    {item.icon} {item.name}
                  </div>
                  <div
                    className={`text-[11px] font-mono font-semibold ${
                      item.stock === 0 ? 'text-rose-600' : 'text-[#B46924]'
                    }`}
                  >
                    {item.stock} left
                  </div>
                </div>
                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateStock(item.id, item.stock + 5)}
                    className="px-2 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-[11px] font-mono font-bold rounded-lg transition"
                  >
                    +5
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateStock(item.id, item.stock + 10)}
                    className="px-2 py-1 bg-[#173D2F] hover:bg-[#2B664F] text-white text-[11px] font-mono font-bold rounded-lg transition"
                  >
                    +10
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Community Snack & Restock Requests Queue */}
      {adminView === 'overview' && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#EFECE3] flex items-center justify-center text-[#173D2F]">
                <MessageSquarePlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0E251C]">
                  Community Snack &amp; Restock Requests ({itemRequests.length})
                </h3>
                <p className="text-xs text-[#173D2F]/65">
                  Requests submitted by seminarians from the Store view · Approve after stocking or dismiss.
                </p>
              </div>
            </div>
            {pendingRequestsCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-[#F6ECE0] text-[#B46924] text-xs font-bold shrink-0">
                {pendingRequestsCount} Pending
              </span>
            )}
          </div>

          {itemRequests.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#F6F3EC] text-center text-xs text-[#173D2F]/70">
              No snack or restock requests submitted yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {itemRequests.map((req) => {
                const isBusy = busyRequestId === req.id;
                return (
                  <div
                    key={req.id}
                    className="p-3 bg-white border border-[#173D2F]/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#0E251C]">
                          {req.itemName}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                            req.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : req.status === 'dismissed'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-[#B46924]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#173D2F]/70">
                        Requested by <strong className="text-[#0E251C]">{req.memberName}</strong> ·{' '}
                        <span className="font-mono">{req.date}</span>
                      </div>
                      {req.notes && (
                        <p className="text-xs text-slate-600 italic">&ldquo;{req.notes}&rdquo;</p>
                      )}
                    </div>

                    <div className="flex items-center space-x-1.5 shrink-0">
                      {req.status !== 'approved' && onUpdateItemRequestStatus && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRequestStatus(req.id, 'approved')}
                          className="px-2.5 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-[11px] font-bold rounded-lg transition disabled:opacity-50"
                        >
                          Approve
                        </button>
                      )}
                      {req.status !== 'dismissed' && onUpdateItemRequestStatus && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRequestStatus(req.id, 'dismissed')}
                          className="px-2.5 py-1.5 bg-[#EFECE3] hover:bg-slate-200 text-[#0E251C] text-[11px] font-bold rounded-lg transition disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                      )}
                      {onDeleteItemRequest && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRequestDelete(req.id)}
                          aria-label={`Delete request for ${req.itemName}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* COMPLETE APP ACTION MEMORY (Audit Trail) */}
      {adminView === 'memory' && (
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#EFECE3] flex items-center justify-center text-[#173D2F]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0E251C]">
                Complete App Action Memory ({actionLogs.length} recorded events)
              </h3>
              <p className="text-xs text-[#173D2F]/65">
                Permanent audit trail of checkouts, settlements, stock edits, sign-ins, and report exports.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportActionLogsCSV}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Memory CSV</span>
          </button>
        </div>

        {/* Category Filter Buttons + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {ACTION_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActionCatFilter(c.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition border ${
                  actionCatFilter === c.id
                    ? 'bg-[#173D2F] text-white border-[#173D2F]'
                    : 'bg-white text-[#173D2F]/80 border-[#173D2F]/10 hover:text-[#0E251C]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={actionSearch}
              onChange={(e) => setActionSearch(e.target.value)}
              placeholder="Search actor, action, target..."
              aria-label="Search app action memory"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
            />
          </div>
        </div>

        <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead className="sticky top-0 bg-[#EFECE3]">
              <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                <th scope="col" className="py-2 px-3">Timestamp</th>
                <th scope="col" className="py-2 px-3">Actor</th>
                <th scope="col" className="py-2 px-3">Category</th>
                <th scope="col" className="py-2 px-3">Action</th>
                <th scope="col" className="py-2 px-3">Details</th>
                <th scope="col" className="py-2 px-3 text-right">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredActionMemory.slice(0, 120).map((log) => (
                <tr key={log.id} className="hover:bg-[#F6F3EC]/50 transition">
                  <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="py-2 px-3">
                    <div className="font-bold text-[#0E251C] truncate max-w-[140px]">
                      {log.actorName}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                      {log.actorEmail}
                    </div>
                  </td>
                  <td className="py-2 px-3 font-semibold uppercase text-[10px] text-[#173D2F]">
                    {log.category}
                  </td>
                  <td className="py-2 px-3 font-bold text-[#0E251C] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2 px-3 text-slate-700">{log.summary}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C] whitespace-nowrap">
                    {log.amount !== null && log.amount !== undefined
                      ? log.category === 'inventory'
                        ? `${log.amount > 0 ? `+${log.amount}` : log.amount} pcs`
                        : formatPeso(log.amount)
                      : '—'}
                  </td>
                </tr>
              ))}
              {filteredActionMemory.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400 text-xs">
                    No matching app actions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* STORE ADMINS & LOGGED-IN GOOGLE USERS (Primary Admin Only) */}
      {isPrimaryAdmin && adminView === 'admins' && (
        <div className="space-y-4">
          {/* Master Owner Card */}
          <div className="rounded-3xl p-4 sm:p-5 bg-[#173D2F] text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-[#B46924] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    Sole Owner Admin
                  </span>
                </div>
                <div className="text-sm font-extrabold font-mono">{PRIMARY_ADMIN_EMAIL}</div>
                <p className="text-xs text-emerald-100/80">
                  Full system control · Only you can add or remove Store Admins from signed-in Google accounts.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefreshUserDirectory}
              disabled={isRefreshingUsers}
              className="flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshingUsers ? 'animate-spin' : ''}`}
              />
              <span>Refresh Logins</span>
            </button>
          </div>

          {/* Signed-In Users Directory */}
          <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#EFECE3] flex items-center justify-center text-[#173D2F]">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0E251C]">
                    Logged-In Google Accounts ({communityUsers.length})
                  </h3>
                  <p className="text-xs text-[#173D2F]/65">
                    Identify anyone who logged into the store and tap + Add Store Admin to let them manage inventory and settlements.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold self-start">
                {[
                  { id: 'all' as const, label: `All Logged-In (${communityUsers.length})` },
                  { id: 'admin' as const, label: 'Store Admins' },
                  { id: 'member' as const, label: 'Customers' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserRoleFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                      userRoleFilter === f.id
                        ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                        : 'text-[#173D2F]/70'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, Google email, seminarian..."
                  aria-label="Search logged-in Google users"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                />
              </div>
            </div>

            {communityUsers.length === 0 ? (
              <div className="p-6 bg-[#F6F3EC] rounded-2xl text-center space-y-1.5">
                <div className="text-xs font-bold text-[#0E251C]">
                  No community logins recorded yet
                </div>
                <p className="text-xs text-[#173D2F]/70 max-w-md mx-auto">
                  When seminarians or helpers sign in with Google on this app link, their name, email, and login time appear here so you can grant Store Admin access.
                </p>
              </div>
            ) : (
              <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
                <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                      <th scope="col" className="py-2.5 px-3">Account</th>
                      <th scope="col" className="py-2.5 px-3">Google Email</th>
                      <th scope="col" className="py-2.5 px-3">Linked Seminarian</th>
                      <th scope="col" className="py-2.5 px-3">Last Login</th>
                      <th scope="col" className="py-2.5 px-3 text-center">Access</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Manage Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((u) => {
                      const linked = u.linkedMemberId
                        ? memberNameById.get(u.linkedMemberId) || u.linkedMemberId
                        : 'Not linked yet';
                      const isPrimaryRow = isPrimaryAdminEmail(u.email);
                      const isDelegatedAdmin = !isPrimaryRow && u.role === 'admin';
                      const isBusy = busyUserUid === u.uid;

                      return (
                        <tr key={u.uid} className="hover:bg-[#F6F3EC]/50 transition">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center space-x-2.5">
                              {u.photoUrl ? (
                                <img
                                  src={u.photoUrl}
                                  alt={u.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-7 h-7 rounded-lg object-cover shrink-0 border border-[#173D2F]/15"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-lg bg-[#EFECE3] text-[#173D2F] text-[11px] font-bold flex items-center justify-center shrink-0">
                                  {(u.displayName || u.email || 'U')[0].toUpperCase()}
                                </div>
                              )}
                              <span className="font-bold text-[#0E251C] truncate max-w-[150px]">
                                {u.displayName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{u.email}</td>
                          <td className="py-2.5 px-3 text-slate-700">{linked}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {u.lastLoginAt
                              ? new Date(u.lastLoginAt).toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Recent'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {isPrimaryRow ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-[#F6ECE0] text-[#B46924] text-[10px] font-bold">
                                <ShieldCheck className="w-3 h-3" />
                                <span>OWNER</span>
                              </span>
                            ) : isDelegatedAdmin ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-[#173D2F] text-[10px] font-bold">
                                STORE ADMIN
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                CUSTOMER
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {isPrimaryRow ? (
                              <span className="text-[11px] font-semibold text-[#B46924]">
                                Primary Owner
                              </span>
                            ) : isDelegatedAdmin ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRoleToggle(u.uid, 'member')}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 text-[11px] font-bold rounded-lg transition disabled:opacity-50"
                              >
                                <UserMinus className="w-3 h-3" />
                                <span>{isBusy ? 'Saving...' : 'Remove Admin'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRoleToggle(u.uid, 'admin')}
                                className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-[11px] font-bold rounded-lg transition disabled:opacity-50"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>{isBusy ? 'Saving...' : '+ Add Store Admin'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400 text-xs">
                          No signed-in Google users match your filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Credit Control & Alarms Card */}
      {adminView === 'overview' && (
      <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#B46924]">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">Credit Control &amp; Alarms</h3>
            <p className="text-xs text-[#173D2F]/65">
              Warning level starts at ₱400.00; checkout ceiling blocked at ₱1,000.00.
            </p>
          </div>
        </div>

        {limitBreachedAccounts.length === 0 && warningAccounts.length === 0 ? (
          <div className="p-4 bg-emerald-50/60 border border-emerald-200/60 rounded-2xl text-center space-y-1">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-1">
              <Shield className="w-4 h-4" />
            </div>
            <h4 className="text-xs font-bold text-emerald-950">
              System Quiet &amp; Fully Compliant
            </h4>
            <p className="text-xs text-emerald-700">
              No active warning or blocked accounts right now.
            </p>
          </div>
        ) : (
          <div className="p-4 bg-[#F6ECE0]/80 border border-[#B46924]/30 rounded-2xl space-y-2.5">
            <div className="text-xs font-bold text-[#0E251C]">
              {limitBreachedAccounts.length} Blocked (≥₱1,000) · {warningAccounts.length} Warning Level (≥₱400)
            </div>
            <div className="flex flex-wrap gap-2">
              {[...limitBreachedAccounts, ...warningAccounts]
                .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenSettleModal(m)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#B46924]/30 text-xs font-bold text-[#0E251C] hover:bg-[#173D2F] hover:text-white transition"
                  >
                    {m.name}: <span className="font-mono">{formatPeso(m.lifetimeDebt)}</span> (Settle)
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Executive Weekly Tally & Standing Card */}
      {adminView === 'overview' && (
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">
              Executive Weekly Tally &amp; Standing
            </h3>
            <p className="text-xs text-[#173D2F]/65 mt-0.5">
              Official Dec 6 audit view · Tracks positive 7-day net debt, active balances, and printable PDF roster.
            </p>
          </div>

          <button
            type="button"
            onClick={onDownloadReport}
            className="flex items-center space-x-1.5 px-4 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Download PDF Report</span>
          </button>
        </div>

        {/* 4 Executive KPI Boxes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3.5 bg-white/80 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65 block">
              Total Week Debt (7D)
            </span>
            <div className="text-lg font-black text-[#0E251C] font-mono mt-0.5">
              {formatPeso(totalWeekDebt)}
            </div>
          </div>

          <div className="p-3.5 bg-white/80 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65 block">
              Active Balances
            </span>
            <div className="text-lg font-black text-[#0E251C] font-mono mt-0.5">
              {activeBalancesCount} / {members.length}
            </div>
          </div>

          <div className="p-3.5 bg-white/80 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65 block">
              Total Lifetime Balance
            </span>
            <div className="text-lg font-black font-mono text-[#B46924] mt-0.5">
              {formatPeso(totalLifetimeBalance)}
            </div>
          </div>

          <div className="p-3.5 bg-white/80 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65 block">
              Highest 7-Day Tally
            </span>
            <div className="text-xs font-bold text-[#0E251C] mt-1 truncate">
              {highestTallyMember && highestTallyMember.weeklyTally > 0
                ? `${highestTallyMember.name.split(',')[0]} (${formatPeso(
                    highestTallyMember.weeklyTally,
                    false
                  )})`
                : 'None'}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Full Roster & Standing Table */}
      {adminView === 'members' && (
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">
              Manage Member Accounts · {members.length} Seminarians
            </h3>
            <p className="text-xs text-[#173D2F]/65 mt-0.5">
              7-day net can be negative when settlements exceed weekly purchases.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAddMember}
            className="flex items-center space-x-1 px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Member</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#173D2F]/10">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="Search name in roster..."
              aria-label="Search roster"
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 text-xs">
            {[
              { id: 'all' as const, label: `All (${members.length})` },
              { id: 'active' as const, label: 'Active' },
              { id: 'warning' as const, label: `Warning (${warningAccounts.length})` },
              { id: 'blocked' as const, label: `Blocked (${limitBreachedAccounts.length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRosterFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition ${
                  rosterFilter === f.id
                    ? 'bg-[#173D2F] text-white font-bold'
                    : 'bg-[#EFECE3]/70 text-[#173D2F]/80 hover:text-[#0E251C]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-[28rem] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[600px]">
            <thead className="sticky top-0 bg-[#EFECE3]">
              <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                <th scope="col" className="py-2.5 px-3 w-10">#</th>
                <th scope="col" className="py-2.5 px-4">Seminarian Name</th>
                <th scope="col" className="py-2.5 px-4 text-right">Weekly Tally (7D)</th>
                <th scope="col" className="py-2.5 px-4 text-right">Lifetime Debt</th>
                <th scope="col" className="py-2.5 px-4 text-center">Standing</th>
                <th scope="col" className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRoster.map((m, index) => {
                const standing = getAuditStandingStatus(m.lifetimeDebt, m.creditLimit, 400);
                return (
                  <tr key={m.id} className="hover:bg-[#F6F3EC]/60 transition">
                    <td className="py-2.5 px-3 font-mono text-slate-400">{index + 1}</td>
                    <td className="py-2.5 px-4 font-bold text-[#0E251C]">{m.name}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-bold ${
                        m.weeklyTally < 0 ? 'text-emerald-700' : 'text-[#0E251C]'
                      }`}
                    >
                      {formatPeso(m.weeklyTally)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-[#0E251C]">
                      {formatPeso(m.lifetimeDebt)}
                    </td>
                    <td className="py-2.5 px-4 text-center text-[11px] font-semibold">
                      <span className={standing.textClass}>{standing.label}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenSettleModal(m)}
                        disabled={m.lifetimeDebt <= 0}
                        className="px-3 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] font-bold text-[11px] rounded-lg transition disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Settle
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Recent Inventory Changes */}
      {adminView === 'catalog' && (
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">Recent Inventory Changes</h3>
            <p className="text-xs text-[#173D2F]/65 mt-0.5">
              Tracks manual stock adjustments and counter checkout deductions.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search logs..."
                aria-label="Search inventory logs"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
              />
            </div>
            <button
              type="button"
              onClick={onClearLogs}
              className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[500px]">
            <thead className="sticky top-0 bg-[#EFECE3]">
              <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                <th scope="col" className="py-2.5 px-4">Date</th>
                <th scope="col" className="py-2.5 px-4">Item Name</th>
                <th scope="col" className="py-2.5 px-4 text-center">Change</th>
                <th scope="col" className="py-2.5 px-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.slice(0, 60).map((log) => (
                <tr key={log.id} className="hover:bg-[#F6F3EC]/50 transition">
                  <td className="py-2 px-4 font-mono text-slate-500 whitespace-nowrap">
                    {log.date}
                  </td>
                  <td className="py-2 px-4 font-bold text-[#0E251C]">{log.itemName}</td>
                  <td className="py-2 px-4 text-center">
                    <span
                      className={`font-mono font-bold ${
                        log.change < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {log.change > 0 ? `+${log.change}` : log.change}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-slate-600 font-medium">{log.reason}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400 text-xs">
                    No logs recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Manage Store Items */}
      {adminView === 'catalog' && (
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">
              Manage Store Items ({storeItems.length} SKUs)
            </h3>
            <p className="text-xs text-[#173D2F]/65 mt-0.5">
              Search, quick-adjust shelf stock (+1/+5/+10), edit prices, or add new store items.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Filter items..."
                aria-label="Filter store catalog items"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
              />
            </div>
            <button
              type="button"
              onClick={onOpenAddItem}
              className="flex items-center space-x-1 px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition shadow-xs whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
          {filteredCatalog.map((item) => (
            <div
              key={item.id}
              className="p-3 bg-white/90 border border-[#173D2F]/10 rounded-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EFECE3] flex items-center justify-center text-xl shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-[#0E251C] truncate">
                    {item.name}
                  </h4>
                  <div className="text-[11px] text-[#173D2F]/65 truncate">
                    {item.category} · Sold {item.soldCount ?? 0} pcs · Stock {item.stock}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-sm font-black text-[#0E251C] font-mono">
                  {formatPeso(item.price)}
                </span>

                <div className="flex items-center space-x-1 bg-[#EFECE3]/70 border border-[#173D2F]/10 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateStock(item.id, Math.max(0, item.stock - 1))}
                    aria-label={`Decrease stock for ${item.name}`}
                    className="w-6 h-6 rounded-md hover:bg-white text-[#173D2F] flex items-center justify-center transition"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold font-mono text-[#0E251C]">
                    {item.stock}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateStock(item.id, item.stock + 1)}
                    aria-label={`Increase stock for ${item.name}`}
                    className="w-6 h-6 rounded-md hover:bg-white text-[#173D2F] flex items-center justify-center transition"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onUpdateStock(item.id, item.stock + 5)}
                  className="px-2 py-1 text-[11px] font-mono font-bold text-[#173D2F] bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white rounded-lg transition"
                >
                  +5
                </button>

                <button
                  type="button"
                  onClick={() => onEditItem(item)}
                  className="px-2.5 py-1 text-xs font-bold text-[#173D2F] bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white rounded-lg transition"
                >
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Explicit Confirmation Modal for Mutating Google Drive Operations */}
      <AnimatePresence>
        {confirmDriveAction && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="drive-confirm-title"
              className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden"
            >
              <div className="p-5 flex items-center justify-between border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F6ECE0] text-[#B46924] flex items-center justify-center">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <h2 id="drive-confirm-title" className="text-sm font-bold text-[#0E251C]">
                    {confirmDriveAction === 'connect' && 'Connect Master Google Drive'}
                    {confirmDriveAction === 'push' && 'Update Google Drive File'}
                    {confirmDriveAction === 'pull' && 'Restore Ledger from Drive'}
                    {confirmDriveAction === 'unlink' && 'Unlink Google Drive File'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDriveAction(null)}
                  aria-label="Close confirmation dialog"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-[#173D2F]/80 leading-relaxed">
                  {confirmDriveAction === 'connect' &&
                    `This will create or update "${SHARED_DRIVE_FILENAME}" in your Google Drive (${PRIMARY_ADMIN_EMAIL}) with read-only link sharing so all customers and admins stay synced to one ledger.`}
                  {confirmDriveAction === 'push' &&
                    `This will overwrite "${driveSyncConfig?.fileName || SHARED_DRIVE_FILENAME}" in your Google Drive with the current live roster, catalog stocks, and orders (${members.length} members, ${orders.length} orders).`}
                  {confirmDriveAction === 'pull' &&
                    `This will pull "${driveSyncConfig?.fileName || SHARED_DRIVE_FILENAME}" from your Google Drive and replace the live community store state with its saved balances, stock, and orders.`}
                  {confirmDriveAction === 'unlink' &&
                    `This will disconnect the shared link to "${driveSyncConfig?.fileName || SHARED_DRIVE_FILENAME}" in the app. Your file inside Google Drive will remain intact.`}
                </p>

                <div className="flex items-center justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDriveAction(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDriveBusy}
                    onClick={async () => {
                      const action = confirmDriveAction;
                      setConfirmDriveAction(null);
                      if (action === 'connect') await onConnectMasterDrive?.();
                      if (action === 'push') await onPushToMasterDrive?.();
                      if (action === 'pull') await onPullFromMasterDrive?.();
                      if (action === 'unlink') await onUnlinkMasterDrive?.();
                    }}
                    className={`px-4 py-2 text-xs font-bold text-white rounded-xl transition whitespace-nowrap ${
                      confirmDriveAction === 'unlink'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#173D2F] hover:bg-[#2B664F]'
                    }`}
                  >
                    Confirm &amp; Proceed
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Pick Existing Google Sheet Modal */}
      <AnimatePresence>
        {isSheetPickerOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="sheet-picker-title"
              className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden"
            >
              <div className="p-5 flex items-center justify-between border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <h2 id="sheet-picker-title" className="text-sm font-bold text-[#0E251C]">
                    Connect Existing Google Sheet
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSheetPickerOpen(false)}
                  aria-label="Close spreadsheet picker"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsedId = extractSpreadsheetIdFromInput(sheetUrlInput);
                    if (!parsedId) {
                      setSheetPickerError(
                        'Enter a valid https://docs.google.com/spreadsheets/d/... URL or Spreadsheet ID.'
                      );
                      return;
                    }
                    setIsSheetPickerOpen(false);
                    setConfirmSheetsAction({
                      type: 'bind',
                      spreadsheetId: parsedId,
                      title: 'Selected Google Sheet',
                    });
                  }}
                  className="space-y-2"
                >
                  <label
                    htmlFor="sheet-url-input"
                    className="text-xs font-bold text-[#173D2F] block"
                  >
                    Paste Google Sheet URL or ID
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="sheet-url-input"
                      type="text"
                      value={sheetUrlInput}
                      onChange={(e) => {
                        setSheetUrlInput(e.target.value);
                        setSheetPickerError(null);
                      }}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="flex-1 px-3 py-2 text-xs bg-[#F6F3EC] border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
                    >
                      Use URL
                    </button>
                  </div>
                  {sheetPickerError && (
                    <p className="text-[11px] font-semibold text-rose-600">{sheetPickerError}</p>
                  )}
                </form>

                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <div className="text-xs font-bold text-[#173D2F]">
                    Or Pick from Your Google Drive
                  </div>
                  {isLoadingSheetsList ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Loading your Google Sheets...
                    </div>
                  ) : driveSheetsList.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500 bg-[#F6F3EC] rounded-xl px-3">
                      No Google Sheets listed yet, or sign in to Google Drive first.
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-[#173D2F]/10 rounded-xl">
                      {driveSheetsList.map((sheet) => (
                        <button
                          key={sheet.id}
                          type="button"
                          onClick={() => {
                            setIsSheetPickerOpen(false);
                            setConfirmSheetsAction({
                              type: 'bind',
                              spreadsheetId: sheet.id,
                              title: sheet.name,
                            });
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-[#F6F3EC] transition flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0E251C] truncate">
                              {sheet.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              {sheet.modifiedTime
                                ? `Modified ${new Date(sheet.modifiedTime).toLocaleDateString()}`
                                : sheet.id}
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-[#173D2F] shrink-0">
                            Select
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Explicit Confirmation Modal for Mutating Google Sheets Operations */}
      <AnimatePresence>
        {confirmSheetsAction && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="sheets-confirm-title"
              className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden"
            >
              <div className="p-5 flex items-center justify-between border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <h2 id="sheets-confirm-title" className="text-sm font-bold text-[#0E251C]">
                    {confirmSheetsAction.type === 'create' && 'Create Live Google Sheet'}
                    {confirmSheetsAction.type === 'sync' && 'Sync Live Ledger to Sheet'}
                    {confirmSheetsAction.type === 'bind' && 'Connect & Sync Existing Sheet'}
                    {confirmSheetsAction.type === 'unlink' && 'Unlink Google Sheet'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmSheetsAction(null)}
                  aria-label="Close confirmation dialog"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-[#173D2F]/80 leading-relaxed">
                  {confirmSheetsAction.type === 'create' &&
                    `This will create a new Google Spreadsheet "${confirmSheetsAction.title}" in your Google Drive (${PRIMARY_ADMIN_EMAIL}) with 6 structured transparency tabs and write all ${orders.length} transactions, balances, and daily reports.`}
                  {confirmSheetsAction.type === 'sync' &&
                    `This will overwrite the 6 canteen tabs in "${sheetsSyncConfig?.title || DEFAULT_MASTER_SHEET_TITLE}" with the latest live transactions (${orders.length}), settlements, member debts, and computed everyday report.`}
                  {confirmSheetsAction.type === 'bind' &&
                    `This will connect "${confirmSheetsAction.title}" and write the 6 canteen ledger tabs (Daily Summary & Report, All Transactions, Settlements, Member Balances, Store Inventory, Audit Trail).`}
                  {confirmSheetsAction.type === 'unlink' &&
                    `This will disconnect "${sheetsSyncConfig?.title || DEFAULT_MASTER_SHEET_TITLE}" from auto-syncing. Your spreadsheet file in Google Drive will not be deleted.`}
                </p>

                <div className="flex items-center justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmSheetsAction(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSheetsBusy}
                    onClick={async () => {
                      const act = confirmSheetsAction;
                      setConfirmSheetsAction(null);
                      if (act.type === 'create') await onCreateMasterSheet?.(act.title);
                      if (act.type === 'sync') await onSyncToMasterSheet?.();
                      if (act.type === 'bind') await onBindExistingSheet?.(act.spreadsheetId);
                      if (act.type === 'unlink') await onUnlinkMasterSheet?.();
                    }}
                    className={`px-4 py-2 text-xs font-bold text-white rounded-xl transition whitespace-nowrap ${
                      confirmSheetsAction.type === 'unlink'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#173D2F] hover:bg-[#2B664F]'
                    }`}
                  >
                    Confirm &amp; Proceed
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

