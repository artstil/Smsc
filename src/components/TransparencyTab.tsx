import React, { useState, useMemo } from 'react';
import {
  BarChart2,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  PieChart,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AppUserProfile,
  CohortDebtEntry,
  FundType,
  Member,
  OrderTransaction,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  SheetsSyncConfig,
  StoreItem,
} from '../types/canteen';
import {
  buildPastPresentEverydayTrack,
  calculateCategorySales,
  calculateEndToEndReconciliation,
  formatPeso,
  getAuditStandingStatus,
} from '../utils/canteenUtils';
import {
  computeEverydayReport,
  getAvailableReportDates,
  getLocalIsoDate,
  isValidSheetsUrl,
} from '../utils/googleSheetsSync';
import { SemesterCashFlowCard } from './SemesterCashFlowCard';

interface TransparencyTabProps {
  members: Member[];
  storeItems: StoreItem[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs?: PastSemesterPaymentLog[];
  semesterTransparency: SemesterTransparencyState;
  onUpdateSemesterTransparency: (nextState: SemesterTransparencyState, summaryMsg: string) => void;
  onOpenSettleModal: (member: Member) => void;
  onOpenMemberStatement?: (member: Member) => void;
  onQuickSettle: (memberId: string, amount: number, method: string, fund: FundType) => void;
  onExportCSV: () => void;
  onOpenTransparencyPDF: () => void;
  user: AppUserProfile | null;
  isAdmin: boolean;
  isPrimaryAdmin?: boolean;
  sheetsSyncConfig?: SheetsSyncConfig | null;
  isSheetsBusy?: boolean;
  lastLiveSyncAt?: string | null;
  onRefreshLive?: () => Promise<void> | void;
  onSyncToMasterSheet?: () => Promise<void> | void;
  onOpenAdminSheets?: () => void;
}

const SEGMENT_COLORS = [
  '#173D2F',
  '#B46924',
  '#0284c7',
  '#059669',
  '#7c3aed',
  '#d97706',
  '#db2777',
];

export const TransparencyTab: React.FC<TransparencyTabProps> = ({
  members,
  storeItems,
  orders,
  settlements,
  pastSemesterLedger,
  pastSemesterLogs = [],
  semesterTransparency,
  onUpdateSemesterTransparency,
  onOpenSettleModal,
  onOpenMemberStatement,
  onQuickSettle,
  onExportCSV,
  onOpenTransparencyPDF,
  user,
  isAdmin,
  isPrimaryAdmin = false,
  sheetsSyncConfig = null,
  isSheetsBusy = false,
  lastLiveSyncAt = null,
  onRefreshLive,
  onSyncToMasterSheet,
  onOpenAdminSheets,
}) => {
  const [period, setPeriod] = useState<'week' | 'all'>('all');
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [balanceSearch, setBalanceSearch] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [showCategoryChart, setShowCategoryChart] = useState(false);
  const [showDebtChart, setShowDebtChart] = useState(false);
  const [showAllEverydayDays, setShowAllEverydayDays] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [showSyncConfirm, setShowSyncConfirm] = useState(false);
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const availableReportDates = useMemo(
    () => getAvailableReportDates(orders, settlements, todayIso),
    [orders, settlements, todayIso]
  );
  const [selectedReportDate, setSelectedReportDate] = useState<string>(todayIso);

  const reconciliation = useMemo(
    () => calculateEndToEndReconciliation(members, settlements, pastSemesterLedger),
    [members, settlements, pastSemesterLedger]
  );

  const everydayTrack = useMemo(
    () =>
      buildPastPresentEverydayTrack(
        orders,
        settlements,
        pastSemesterLedger,
        pastSemesterLogs
      ),
    [orders, settlements, pastSemesterLedger, pastSemesterLogs]
  );

  const everydayReport = useMemo(
    () =>
      computeEverydayReport({
        orders,
        settlements,
        members,
        storeItems,
        referenceDate: selectedReportDate,
      }),
    [orders, settlements, members, storeItems, selectedReportDate]
  );

  const validSheetUrl =
    sheetsSyncConfig && isValidSheetsUrl(sheetsSyncConfig.spreadsheetUrl)
      ? sheetsSyncConfig.spreadsheetUrl
      : null;

  const handleCopyLiveLink = async () => {
    try {
      const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
      if (shareUrl && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2200);
      }
    } catch {
      // Ignore clipboard permission errors silently
    }
  };

  const handleManualRefresh = async () => {
    if (!onRefreshLive) return;
    setIsRefreshingLive(true);
    try {
      await onRefreshLive();
    } finally {
      setIsRefreshingLive(false);
    }
  };

  const totalBilledPool =
    reconciliation.totalCashSettled + reconciliation.totalCommunityDebtRemaining;
  const collectionPercent =
    totalBilledPool > 0
      ? (reconciliation.totalCashSettled / totalBilledPool) * 100
      : 0;

  // Filter orders for category chart if 'week'
  const scopedOrders = useMemo(() => {
    if (period === 'all' || orders.length === 0) return orders;
    const latestDate = orders.reduce(
      (max, o) => (o.date > max ? o.date : max),
      orders[0].date
    );
    const dt = new Date(`${latestDate}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 6);
    const cutoff = dt.toISOString().split('T')[0];
    return orders.filter((o) => o.date >= cutoff);
  }, [orders, period]);

  const categorySales = useMemo(
    () => calculateCategorySales(scopedOrders),
    [scopedOrders]
  );

  const totalRevenue = categorySales.reduce((sum, c) => sum + c.revenue, 0);
  const totalItemsSold = categorySales.reduce((sum, c) => sum + c.itemCount, 0);
  const topCategory = categorySales[0]?.category || 'None';

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = useMemo(() => {
    let accumulatedPercent = 0;
    return categorySales.map((cat, idx) => {
      const length = (cat.percentage / 100) * circumference;
      const offset = -((accumulatedPercent / 100) * circumference);
      accumulatedPercent += cat.percentage;
      return {
        ...cat,
        color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
        length,
        offset,
      };
    });
  }, [categorySales, circumference]);

  const activeSegment = hoveredCat
    ? donutSegments.find((s) => s.category === hoveredCat)
    : null;

  const debtors = useMemo(() => {
    const q = balanceSearch.trim().toLowerCase();
    return members
      .filter((m) => (onlyMine && user?.linkedMemberId ? m.id === user.linkedMemberId : m.lifetimeDebt > 0))
      .filter((m) => (!q ? true : m.name.toLowerCase().includes(q)))
      .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt);
  }, [members, balanceSearch, onlyMine, user]);

  const topChartDebtors = useMemo(
    () =>
      members
        .filter((m) => m.lifetimeDebt > 0)
        .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt)
        .slice(0, 7),
    [members]
  );

  const maxDebt = Math.max(100, ...topChartDebtors.map((d) => d.lifetimeDebt));

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 md:pb-20">
      {/* Header + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#0E251C] font-display tracking-tight">
            Live Transparency
          </h1>
          <p className="hidden sm:block text-xs text-[#173D2F]/70 mt-0.5">
            Everyday online community canteen audit · {collectionPercent.toFixed(1)}% total collection progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {validSheetUrl && (
            <a
              href={validSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Open Google Sheet</span>
              <ExternalLink className="w-3 h-3 text-emerald-700" />
            </a>
          )}
          <button
            type="button"
            onClick={onExportCSV}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-[#173D2F] bg-white hover:bg-[#EFECE3]/60 border border-[#173D2F]/15 rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#173D2F]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenTransparencyPDF}
            className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-[#173D2F] hover:bg-[#2B664F] rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-300" />
            <span>Transparency PDF</span>
          </button>
        </div>
      </div>

      {/* Everyday Live Online Canteen Report & Google Sheets Card */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-[#173D2F]/15">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-[#0E251C] font-display">
                  Everyday Live Report
                </h2>
                <div className="inline-flex items-center space-x-1 bg-white border border-[#173D2F]/15 rounded-lg px-2 py-0.5 text-xs">
                  <Calendar className="w-3 h-3 text-[#173D2F]/70 shrink-0" />
                  <select
                    value={selectedReportDate}
                    onChange={(e) => setSelectedReportDate(e.target.value)}
                    aria-label="Select everyday report date"
                    className="bg-transparent font-mono font-bold text-[#0E251C] focus:outline-none text-[11px]"
                  >
                    {availableReportDates.map((d) => (
                      <option key={d} value={d}>
                        {d === todayIso ? `${d} (Today)` : d}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>
                    Live Online
                    {lastLiveSyncAt
                      ? ` · ${new Date(lastLiveSyncAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : ''}
                  </span>
                </span>
              </div>
              <p className="text-xs text-[#173D2F]/70 mt-0.5">
                {sheetsSyncConfig
                  ? `Connected to Google Sheet "${sheetsSyncConfig.title}" · Last synced ${new Date(
                      sheetsSyncConfig.lastSyncedAt
                    ).toLocaleString()}`
                  : 'All transactions record live online across devices. Connect a Google Sheet in Admin to mirror reports automatically.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onRefreshLive && (
              <button
                type="button"
                disabled={isRefreshingLive}
                onClick={handleManualRefresh}
                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap disabled:opacity-55"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingLive ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyLiveLink}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Share Live Link</span>
                </>
              )}
            </button>
            {isPrimaryAdmin &&
              (sheetsSyncConfig && onSyncToMasterSheet ? (
                <button
                  type="button"
                  disabled={isSheetsBusy}
                  onClick={() => setShowSyncConfirm(true)}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap disabled:opacity-55"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{isSheetsBusy ? 'Syncing...' : 'Sync Sheet Now'}</span>
                </button>
              ) : onOpenAdminSheets ? (
                <button
                  type="button"
                  onClick={onOpenAdminSheets}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Connect Google Sheet</span>
                </button>
              ) : null)}
          </div>
        </div>

        {/* 4 Everyday Computed KPI Boxes */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="p-3 bg-white/90 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Today&apos;s Purchases
            </span>
            <div className="text-base sm:text-lg font-black text-[#0E251C] font-mono mt-0.5">
              {formatPeso(everydayReport.todaySalesTotal)}
            </div>
            <div className="text-[11px] text-[#173D2F]/65 font-mono mt-0.5 truncate">
              {everydayReport.todayOrdersCount > 0
                ? `${everydayReport.todayOrdersCount} orders · ${everydayReport.todayItemsSold} pcs`
                : `Latest (${everydayReport.latestActivityDate}): ${formatPeso(
                    everydayReport.latestDaySalesTotal,
                    false
                  )}`}
            </div>
          </div>

          <div className="p-3 bg-white/90 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Today&apos;s Collections
            </span>
            <div className="text-base sm:text-lg font-black text-emerald-700 font-mono mt-0.5">
              {formatPeso(everydayReport.todaySettlementsTotal)}
            </div>
            <div className="text-[11px] text-[#173D2F]/65 font-mono mt-0.5 truncate">
              {everydayReport.todaySettlementsCount > 0
                ? `${everydayReport.todaySettlementsCount} cash settlements`
                : `All-time: ${formatPeso(reconciliation.totalCashSettled, false)}`}
            </div>
          </div>

          <div className="p-3 bg-white/90 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Fund Balance Split
            </span>
            <div className="text-base sm:text-lg font-black text-[#B46924] font-mono mt-0.5">
              {formatPeso(everydayReport.totalCollectibleDebt)}
            </div>
            <div className="text-[11px] text-[#173D2F]/65 font-mono mt-0.5 truncate">
              Store {formatPeso(everydayReport.storeUnpaid, false)} · IC{' '}
              {formatPeso(everydayReport.iceCreamUnpaid, false)}
            </div>
          </div>

          <div className="p-3 bg-white/90 border border-[#173D2F]/10 rounded-2xl">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Shelf Stock Value
            </span>
            <div className="text-base sm:text-lg font-black text-[#0E251C] font-mono mt-0.5">
              {formatPeso(everydayReport.inventoryRetailValue)}
            </div>
            <div className="text-[11px] text-[#173D2F]/65 font-mono mt-0.5 truncate">
              {everydayReport.lowStockCount} low · {everydayReport.outOfStockCount} out of stock
            </div>
          </div>
        </div>

        {/* Top Moving Items Today / Latest Active Day */}
        {everydayReport.topMoversToday.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#173D2F]/10">
            <span className="text-[11px] font-bold text-[#173D2F]/70 mr-1">
              {everydayReport.todayOrdersCount > 0
                ? 'Top Movers Today:'
                : `Top Movers (${everydayReport.latestActivityDate}):`}
            </span>
            {everydayReport.topMoversToday.map((item) => (
              <span
                key={item.name}
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#EFECE3]/80 text-[#0E251C] text-[11px] font-semibold"
              >
                <span>{item.icon}</span>
                <span>{item.name}</span>
                <span className="font-mono font-bold text-[#173D2F]">
                  {item.quantity}x ({formatPeso(item.revenue, false)})
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4 Community Ledger KPI Cards (End-to-End Reconciliation) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] font-semibold text-[#173D2F]/70">
            Current Unpaid Chits
          </span>
          <div className="text-lg sm:text-xl font-black text-[#0E251C] font-mono mt-1">
            {formatPeso(reconciliation.currentStoreUnpaid + reconciliation.currentIceCreamUnpaid)}
          </div>
          <div className="text-[11px] text-[#173D2F]/65 mt-0.5 font-mono">
            {reconciliation.activeCurrentBalanceCount} / {members.length} active accounts
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] font-semibold text-[#173D2F]/70">
            Past Sem Remaining
          </span>
          <div className="text-lg sm:text-xl font-black text-[#B46924] font-mono mt-1">
            {formatPeso(reconciliation.pastSemRemaining)}
          </div>
          <div className="text-[11px] text-[#173D2F]/65 mt-0.5 font-mono">
            Nov 11 Orig {formatPeso(reconciliation.pastSemOrig, false)}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] font-semibold text-[#173D2F]/70">
            Total Cash Settled
          </span>
          <div className="text-lg sm:text-xl font-black text-emerald-700 font-mono mt-1">
            {formatPeso(reconciliation.totalCashSettled)}
          </div>
          <div className="text-[11px] text-[#173D2F]/65 mt-0.5 font-mono">
            Current {formatPeso(reconciliation.currentStoreSettled, false)} · Past{' '}
            {formatPeso(reconciliation.pastSemSettled, false)}
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#173D2F] text-white shadow-sm">
          <span className="text-[11px] font-semibold text-emerald-200/85">
            Community Debt Remaining
          </span>
          <div className="text-lg sm:text-xl font-black text-white font-mono mt-1">
            {formatPeso(reconciliation.totalCommunityDebtRemaining)}
          </div>
          <div className="text-[11px] text-emerald-100/75 mt-0.5">
            Current Store + Past Semester
          </div>
        </div>
      </div>

      {/* Past & Present Everyday Tracking Record */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-[#173D2F]/12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-extrabold text-[#0E251C] font-display">
              Past &amp; Present Everyday Tracking Record ({everydayTrack.trackedDays} days)
            </h3>
            <p className="text-xs text-[#173D2F]/70 mt-0.5">
              Chronological daily audit combining Present Store chits &amp; Past Semester collections · Tap any day to focus its report above.
            </p>
          </div>
          {everydayTrack.rows.length > 7 && (
            <button
              type="button"
              onClick={() => setShowAllEverydayDays((v) => !v)}
              className="self-start sm:self-auto inline-flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              <span>
                {showAllEverydayDays
                  ? 'Show Latest 7 Days'
                  : `Show All ${everydayTrack.rows.length} Days`}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  showAllEverydayDays ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="sm:hidden divide-y divide-[#173D2F]/10 border border-[#173D2F]/10 rounded-2xl bg-white overflow-hidden">
          {(showAllEverydayDays ? everydayTrack.rows : everydayTrack.rows.slice(0, 7)).map(
            (row) => {
              const isSelected = selectedReportDate === row.date;
              return (
                <button
                  key={row.date}
                  type="button"
                  onClick={() => setSelectedReportDate(row.date)}
                  className={`w-full text-left p-3 space-y-1.5 transition ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-[#F6F3EC]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0E251C] font-mono">
                      {row.date}
                    </span>
                    <span className="text-xs font-black font-mono text-[#173D2F]">
                      Combined {formatPeso(row.combinedOutstandingAfterDay)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono text-[#173D2F]/75">
                    <span>Buys {formatPeso(row.storeBuys, false)}</span>
                    <span className="text-emerald-700">
                      Store -{formatPeso(row.storePaid, false)}
                    </span>
                    <span className="text-[#B46924] text-right">
                      Past -{formatPeso(row.pastSemPaid, false)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#173D2F]/65">
                    <span>Present Bal: {formatPeso(row.runningPresentDebt)}</span>
                    <span>Past Rem: {formatPeso(row.runningPastSemRemaining)}</span>
                  </div>
                </button>
              );
            }
          )}
        </div>

        {/* Desktop Table (>= sm) */}
        <div className="hidden sm:block overflow-x-auto border border-[#173D2F]/10 rounded-2xl bg-white">
          <table className="w-full text-left text-xs border-collapse min-w-[660px]">
            <thead>
              <tr className="bg-[#EFECE3]/80 border-b border-[#173D2F]/10 text-[#173D2F]/75 font-bold uppercase tracking-wider text-[10px]">
                <th scope="col" className="py-2.5 px-3">Date</th>
                <th scope="col" className="py-2.5 px-3 text-right">Store Buys</th>
                <th scope="col" className="py-2.5 px-3 text-right">Store Paid</th>
                <th scope="col" className="py-2.5 px-3 text-right">Past Sem Paid</th>
                <th scope="col" className="py-2.5 px-3 text-right">Present Bal.</th>
                <th scope="col" className="py-2.5 px-3 text-right">Past Rem.</th>
                <th scope="col" className="py-2.5 px-3 text-right">Combined Bal.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173D2F]/10">
              {(showAllEverydayDays ? everydayTrack.rows : everydayTrack.rows.slice(0, 7)).map(
                (row) => {
                  const isSelected = selectedReportDate === row.date;
                  return (
                    <tr
                      key={row.date}
                      onClick={() => setSelectedReportDate(row.date)}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-emerald-50/75' : 'hover:bg-[#F6F3EC]/65'
                      }`}
                    >
                      <td className="py-2 px-3 font-mono font-bold text-[#0E251C] whitespace-nowrap">
                        {row.date}
                        <span className="ml-1.5 text-[10px] font-normal text-[#173D2F]/55">
                          ({row.entriesCount})
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#0E251C] whitespace-nowrap">
                        {formatPeso(row.storeBuys)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                        {row.storePaid > 0 ? `-${formatPeso(row.storePaid)}` : '₱0.00'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-[#B46924] whitespace-nowrap">
                        {row.pastSemPaid > 0 ? `-${formatPeso(row.pastSemPaid)}` : '₱0.00'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C] whitespace-nowrap">
                        {formatPeso(row.runningPresentDebt)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#173D2F]/80 whitespace-nowrap">
                        {formatPeso(row.runningPastSemRemaining)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-black text-[#173D2F] whitespace-nowrap">
                        {formatPeso(row.combinedOutstandingAfterDay)}
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Current Semester Transparency (10/30 – 11/30/2026 Cash Flow & Cash Count) */}
      <SemesterCashFlowCard
        semesterTransparency={semesterTransparency}
        isAdmin={isAdmin}
        onUpdateSemesterTransparency={onUpdateSemesterTransparency}
      />

      {/* Sales by Category Card (collapsible chart to keep view clean) */}
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setShowCategoryChart((v) => !v)}
            aria-expanded={showCategoryChart}
            className="flex items-center space-x-2.5 text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-[#EFECE3] flex items-center justify-center text-[#173D2F] shrink-0">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0E251C] flex items-center space-x-1.5">
                <span>
                  Sales by Category ({categorySales.length})
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#173D2F]/60 transition-transform ${
                    showCategoryChart ? 'rotate-180' : ''
                  }`}
                />
              </h3>
              <p className="text-[11px] text-[#173D2F]/65 font-mono">
                {formatPeso(totalRevenue)} · {totalItemsSold} pcs · Top: {topCategory}
              </p>
            </div>
          </button>

          {showCategoryChart && (
            <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPeriod('week')}
                className={`px-3 py-1 rounded-lg whitespace-nowrap transition ${
                  period === 'week'
                    ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                    : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                }`}
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setPeriod('all')}
                className={`px-3 py-1 rounded-lg whitespace-nowrap transition ${
                  period === 'all'
                    ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                    : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                }`}
              >
                All Days
              </button>
            </div>
          )}
        </div>

        {showCategoryChart && (
          <>
            {/* Multi-segment Donut Chart + Summary */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pt-2 border-t border-[#173D2F]/10">
          <div className="md:col-span-5 flex flex-col items-center justify-center py-2 relative">
            <div className="w-48 h-48 relative flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  stroke="#EFECE3"
                  strokeWidth="12"
                  fill="transparent"
                />
                {donutSegments.map((seg) => {
                  const isActive = hoveredCat === seg.category;
                  return (
                    <circle
                      key={seg.category}
                      cx="50"
                      cy="50"
                      r={radius}
                      stroke={seg.color}
                      strokeWidth={isActive ? '14' : '12'}
                      strokeDasharray={`${seg.length} ${circumference}`}
                      strokeDashoffset={seg.offset}
                      fill="transparent"
                      className="cursor-pointer transition-all duration-150"
                      onMouseEnter={() => setHoveredCat(seg.category)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onClick={() =>
                        setHoveredCat(hoveredCat === seg.category ? null : seg.category)
                      }
                    />
                  );
                })}
              </svg>
              <div className="absolute flex flex-col items-center text-center px-4 pointer-events-none">
                <span className="text-[10px] font-bold tracking-wider uppercase text-[#173D2F]/60 truncate max-w-[110px]">
                  {activeSegment ? activeSegment.category : 'Total Sales'}
                </span>
                <span className="text-lg font-black text-[#0E251C] font-mono">
                  {formatPeso(activeSegment ? activeSegment.revenue : totalRevenue, false)}
                </span>
                <span className="text-[11px] text-[#173D2F]/70 font-mono">
                  {activeSegment
                    ? `${activeSegment.itemCount} pcs (${activeSegment.percentage.toFixed(1)}%)`
                    : `${totalItemsSold} items`}
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            {donutSegments.map((cat) => (
              <div
                key={cat.category}
                onMouseEnter={() => setHoveredCat(cat.category)}
                onMouseLeave={() => setHoveredCat(null)}
                className="space-y-1 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#0E251C]">
                  <div className="flex items-center space-x-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate">{cat.category}</span>
                    <span className="text-[#173D2F]/55 font-mono text-[11px] shrink-0">
                      ({cat.itemCount} pcs)
                    </span>
                  </div>
                  <div className="flex items-center space-x-2 font-mono shrink-0">
                    <span>{formatPeso(cat.revenue)}</span>
                    <span className="text-[#173D2F]/60 font-normal w-12 text-right">
                      {cat.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-1.5 bg-[#EFECE3] rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${cat.percentage}%` }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom 3-column summary */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#173D2F]/10 text-center">
          <div className="p-2">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Sales Revenue
            </span>
            <div className="text-sm sm:text-base font-bold text-[#0E251C] font-mono mt-0.5">
              {formatPeso(totalRevenue)}
            </div>
          </div>
          <div className="p-2 border-x border-[#173D2F]/10">
            <span className="text-[11px] font-semibold text-[#173D2F]/65">
              Pieces Sold
            </span>
            <div className="text-sm sm:text-base font-bold text-[#0E251C] font-mono mt-0.5">
              {totalItemsSold} pcs
            </div>
          </div>
              <div className="p-2">
                <span className="text-[11px] font-semibold text-[#173D2F]/65">
                  Top Category
                </span>
                <div className="text-xs sm:text-sm font-bold text-[#0E251C] mt-0.5 truncate">
                  {topCategory}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Balances Overview Card */}
      <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0E251C]">
              Active Member Balances ({debtors.length})
            </h3>
            <p className="hidden sm:block text-xs text-[#173D2F]/65">
              Ranked highest to lowest · Quick settle buttons available for cashiers
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowDebtChart((v) => !v)}
              aria-expanded={showDebtChart}
              className={`flex items-center space-x-1 px-2.5 py-1.5 text-xs font-bold rounded-xl border transition whitespace-nowrap ${
                showDebtChart
                  ? 'bg-[#173D2F] text-white border-[#173D2F]'
                  : 'bg-white text-[#173D2F] border-[#173D2F]/15 hover:bg-[#EFECE3]'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>{showDebtChart ? 'Hide Chart' : 'Chart'}</span>
            </button>
            {user?.linkedMemberId && (
              <button
                type="button"
                onClick={() => setOnlyMine((v) => !v)}
                className={`flex items-center space-x-1 px-3 py-1.5 text-xs font-bold rounded-xl border transition whitespace-nowrap ${
                  onlyMine
                    ? 'bg-[#173D2F] text-white border-[#173D2F]'
                    : 'bg-white text-[#173D2F] border-[#173D2F]/15 hover:bg-[#EFECE3]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>My Chit</span>
              </button>
            )}
            <div className="relative flex-1 min-w-[140px] sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={balanceSearch}
                onChange={(e) => setBalanceSearch(e.target.value)}
                placeholder="Filter member balance..."
                aria-label="Filter member balances"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
              />
            </div>
          </div>
        </div>

        {/* Visual Bar Chart for Top 7 Balances (collapsible) */}
        {showDebtChart && (
          <div className="h-52 bg-[#EFECE3]/60 rounded-2xl p-4 border border-[#173D2F]/10 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute inset-x-4 inset-y-4 flex flex-col justify-between pointer-events-none text-[10px] text-[#173D2F]/45 font-mono">
              <div className="border-b border-dashed border-[#173D2F]/15 pb-0.5">
                {formatPeso(maxDebt, false)}
              </div>
              <div className="border-b border-dashed border-[#173D2F]/15 pb-0.5">
                {formatPeso(Math.round(maxDebt * 0.5), false)}
              </div>
              <div className="border-b border-[#173D2F]/20 pb-0.5">₱0</div>
            </div>

            <div className="relative z-10 flex-1 flex items-end justify-around gap-2 sm:gap-4 pt-6 pb-1">
              {topChartDebtors.map((d) => {
                const heightPercent = Math.min(100, Math.max(12, (d.lifetimeDebt / maxDebt) * 100));
                const isWarn = d.lifetimeDebt >= 400;
                return (
                  <div key={d.id} className="flex flex-col items-center flex-1 h-full justify-end min-w-0">
                    <span className="text-[10px] font-mono font-bold text-[#0E251C] mb-1 truncate">
                      {formatPeso(d.lifetimeDebt, false)}
                    </span>
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${heightPercent}%` }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className={`w-full max-w-[44px] rounded-t-lg ${
                        isWarn ? 'bg-[#B46924]' : 'bg-[#173D2F]'
                      }`}
                    />
                    <span className="text-[10px] text-[#173D2F]/75 font-semibold mt-1.5 truncate w-full text-center">
                      {d.name.split(',')[0]}
                    </span>
                  </div>
                );
              })}
              {topChartDebtors.length === 0 && (
                <div className="flex items-center justify-center h-full text-xs text-slate-500">
                  All accounts cleared. Zero community debt.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Ranked List with Fast Settle Buttons */}
        <div className="divide-y divide-[#173D2F]/10 border border-[#173D2F]/10 rounded-2xl bg-white overflow-hidden">
          {debtors.map((d, index) => {
            const st = getAuditStandingStatus(d.lifetimeDebt, d.creditLimit, 400);
            const defaultFund: FundType =
              (d.iceCreamDebt ?? 0) > 0 && (d.storeDebt ?? d.lifetimeDebt) === 0
                ? 'Ice Cream'
                : 'Store';

            return (
              <div
                key={d.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-4 py-3 hover:bg-[#F6F3EC]/60 transition"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <span className="w-6 text-xs font-mono font-bold text-[#173D2F]/55 shrink-0">
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    {onOpenMemberStatement ? (
                      <button
                        type="button"
                        onClick={() => onOpenMemberStatement(d)}
                        className="text-left text-xs sm:text-sm font-bold text-[#0E251C] hover:text-[#173D2F] hover:underline truncate block max-w-full"
                      >
                        {d.name}
                      </button>
                    ) : (
                      <div className="text-xs sm:text-sm font-bold text-[#0E251C] truncate">
                        {d.name}
                      </div>
                    )}
                    <div className="text-[11px] text-[#173D2F]/65 font-mono">
                      7D Net: {formatPeso(d.weeklyTally)} ·{' '}
                      <span className={st.textClass}>{st.label}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <span className="font-mono text-sm sm:text-base font-bold text-[#0E251C] mr-1.5">
                    {formatPeso(d.lifetimeDebt)}
                  </span>
                  {onOpenMemberStatement && (
                    <button
                      type="button"
                      onClick={() => onOpenMemberStatement(d)}
                      aria-label={`View statement for ${d.name}`}
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-[11px] font-bold rounded-lg transition"
                    >
                      <FileText className="w-3 h-3" />
                      <span className="hidden sm:inline">Chit</span>
                    </button>
                  )}
                  {isAdmin && d.lifetimeDebt >= 50 && (
                    <button
                      type="button"
                      onClick={() => onQuickSettle(d.id, 50, 'Cash Payment', defaultFund)}
                      className="hidden sm:inline-flex px-2 py-1.5 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-[11px] font-mono font-bold rounded-lg transition"
                    >
                      ₱50
                    </button>
                  )}
                  {isAdmin && d.lifetimeDebt > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickSettle(d.id, d.lifetimeDebt, 'Cash Payment', defaultFund)
                      }
                      className="hidden sm:inline-flex px-2 py-1.5 bg-emerald-50 hover:bg-emerald-700 hover:text-white text-emerald-800 text-[11px] font-bold rounded-lg transition"
                    >
                      Full
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onOpenSettleModal(d)}
                      className="px-3 py-1.5 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-xs font-bold rounded-lg transition whitespace-nowrap"
                    >
                      Settle
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {debtors.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">
              No active balances match your filter.
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Dialog for Syncing Live Report to Google Sheets */}
      <AnimatePresence>
        {showSyncConfirm && sheetsSyncConfig && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="transparency-sheet-sync-title"
              className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden"
            >
              <div className="p-5 flex items-center justify-between border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <h2 id="transparency-sheet-sync-title" className="text-sm font-bold text-[#0E251C]">
                    Sync Live Report to Google Sheet
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSyncConfirm(false)}
                  aria-label="Close confirmation dialog"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-[#173D2F]/80 leading-relaxed">
                  This will update &quot;{sheetsSyncConfig.title}&quot; with all {orders.length} recorded transactions, settlements, member balances, inventory counts, and today&apos;s computed report.
                </p>
                <div className="flex items-center justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowSyncConfirm(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSheetsBusy}
                    onClick={async () => {
                      setShowSyncConfirm(false);
                      await onSyncToMasterSheet?.();
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-[#173D2F] hover:bg-[#2B664F] rounded-xl transition whitespace-nowrap"
                  >
                    Confirm &amp; Sync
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
