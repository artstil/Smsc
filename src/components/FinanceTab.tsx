import React, { useState, useMemo } from 'react';
import {
  FileText,
  Snowflake,
  Receipt,
  Printer,
  CheckCircle2,
  Search,
  RefreshCw,
  ArrowUpRight,
  PackagePlus,
  Handshake,
  BarChart2,
  FileDown,
  ChevronDown,
  Copy,
  Check,
} from 'lucide-react';
import { downloadFinanceReportPDF } from '../utils/pdfGenerator';
import {
  CashDenomination,
  CohortDebtEntry,
  CohortGroup,
  FundType,
  Member,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  StoreItem,
} from '../types/canteen';
import {
  ICE_CREAM_BUDGET_ITEMS,
  INITIAL_SEMESTER_TRANSPARENCY,
  LIQUIDATION_SNAPSHOT,
  SUPPLIER_INVOICE_1112,
} from '../data/smscData';
import {
  calculateDenominationTotal,
  calculateEndToEndReconciliation,
  calculateIceCreamBudgetTotals,
  calculateLiquidationSummary,
  calculatePastSemesterTotals,
  calculateSoldPiecesSummary,
  buildRestockShoppingList,
  formatPeso,
  getAuditStandingStatus,
} from '../utils/canteenUtils';
import { SemesterCashFlowCard } from './SemesterCashFlowCard';

interface FinanceTabProps {
  members: Member[];
  storeItems: StoreItem[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs: PastSemesterPaymentLog[];
  semesterTransparency?: SemesterTransparencyState;
  isAdmin?: boolean;
  onOpenSettleModal: (member: Member) => void;
  onOpenMemberStatement?: (member: Member) => void;
  onSettlePastSemester: (entryId: string, amount: number, note: string) => void;
  onUpdateStock: (itemId: string, newStock: number) => void;
  onApplyCohortDebtsToRoster: (entries: CohortDebtEntry[]) => void;
  onSyncIceCreamToStore: () => void;
  onRestockFromInvoice: () => void;
  onRecordPdfDownload?: (label: string) => void;
}

type FinanceSubTab = 'settlements' | 'tally' | 'liquidation' | 'icecream' | 'invoice';
type PastStatusFilter = 'All' | 'UNPAID' | 'PARTIAL' | 'SETTLED' | 'ZERO';

export const FinanceTab: React.FC<FinanceTabProps> = ({
  members,
  storeItems,
  settlements,
  pastSemesterLedger,
  pastSemesterLogs,
  semesterTransparency = INITIAL_SEMESTER_TRANSPARENCY,
  isAdmin = false,
  onOpenSettleModal,
  onOpenMemberStatement,
  onSettlePastSemester,
  onUpdateStock,
  onApplyCohortDebtsToRoster,
  onSyncIceCreamToStore,
  onRestockFromInvoice,
  onRecordPdfDownload,
}) => {
  const [subTab, setSubTab] = useState<FinanceSubTab>('settlements');
  const [copiedRestockList, setCopiedRestockList] = useState(false);

  // Interactive Cash Denominations state
  const [denominations, setDenominations] = useState<CashDenomination[]>(
    LIQUIDATION_SNAPSHOT.denominations
  );
  const [useLiveRosterDebts, setUseLiveRosterDebts] = useState(true);

  // Debt Settlements filters + inline past payment state
  const [settlementSearch, setSettlementSearch] = useState('');
  const [settlementFundFilter, setSettlementFundFilter] = useState<'All' | FundType>('All');
  const [cohortFilter, setCohortFilter] = useState<'All' | CohortGroup>('All');
  const [pastStatusFilter, setPastStatusFilter] = useState<PastStatusFilter>('All');
  const [payingEntryId, setPayingEntryId] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payNoteInput, setPayNoteInput] = useState('Cash payment at counter');

  // Sold Pieces Tally filters
  const [tallySearch, setTallySearch] = useState('');
  const [tallyFundFilter, setTallyFundFilter] = useState<'All' | FundType>('All');
  const [tallyLowOnly, setTallyLowOnly] = useState(false);

  // Invoice search state
  const [invoiceSearch, setInvoiceSearch] = useState('');

  // Collapsible settlement sections to keep UI focused & uncluttered
  const [openSections, setOpenSections] = useState({
    currentSettlements: true,
    pastLogs: false,
    pastLedger: true,
    unpaidBalances: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Memoized Metrics
  const reconciliation = useMemo(
    () => calculateEndToEndReconciliation(members, settlements, pastSemesterLedger),
    [members, settlements, pastSemesterLedger]
  );

  const pastTotals = useMemo(
    () => calculatePastSemesterTotals(pastSemesterLedger),
    [pastSemesterLedger]
  );

  const soldSummary = useMemo(
    () => calculateSoldPiecesSummary(storeItems),
    [storeItems]
  );

  const restockSummary = useMemo(
    () => buildRestockShoppingList(storeItems),
    [storeItems]
  );

  const handleCopyRestockList = async () => {
    if (restockSummary.items.length === 0) return;
    try {
      await navigator.clipboard.writeText(restockSummary.clipboardText);
      setCopiedRestockList(true);
      window.setTimeout(() => setCopiedRestockList(false), 2000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const cashOnHand = useMemo(
    () => calculateDenominationTotal(denominations),
    [denominations]
  );

  const liveTotalDebt = useMemo(
    () => members.reduce((sum, m) => sum + m.lifetimeDebt, 0),
    [members]
  );

  const activeDebtForLiquidation = useLiveRosterDebts
    ? liveTotalDebt
    : LIQUIDATION_SNAPSHOT.totalDebtsToCollect;

  const liquidationSummary = useMemo(
    () =>
      calculateLiquidationSummary(
        LIQUIDATION_SNAPSHOT.beginningCapital,
        LIQUIDATION_SNAPSHOT.endingInventoryTotal,
        activeDebtForLiquidation,
        cashOnHand
      ),
    [activeDebtForLiquidation, cashOnHand]
  );

  const iceCreamTotals = useMemo(
    () => calculateIceCreamBudgetTotals(ICE_CREAM_BUDGET_ITEMS),
    []
  );

  const filteredSettlements = useMemo(() => {
    const q = settlementSearch.trim().toLowerCase();
    return settlements.filter((s) => {
      if (settlementFundFilter !== 'All' && s.fund !== settlementFundFilter) return false;
      if (q) {
        return (
          s.memberName.toLowerCase().includes(q) ||
          s.details.toLowerCase().includes(q) ||
          s.date.includes(q)
        );
      }
      return true;
    });
  }, [settlements, settlementFundFilter, settlementSearch]);

  const filteredPastLedger = useMemo(() => {
    const q = settlementSearch.trim().toLowerCase();
    return pastSemesterLedger.filter((entry) => {
      if (cohortFilter !== 'All' && entry.cohort !== cohortFilter) return false;
      const paid = Math.min(entry.amount, entry.settled || 0);
      const rem = Math.max(0, entry.amount - paid);
      const status: Exclude<PastStatusFilter, 'All'> =
        entry.amount === 0
          ? 'ZERO'
          : rem === 0
          ? 'SETTLED'
          : paid > 0
          ? 'PARTIAL'
          : 'UNPAID';
      if (pastStatusFilter !== 'All' && status !== pastStatusFilter) return false;
      if (q) return entry.name.toLowerCase().includes(q);
      return true;
    });
  }, [pastSemesterLedger, cohortFilter, pastStatusFilter, settlementSearch]);

  const unpaidCurrentMembers = useMemo(
    () =>
      members
        .filter((m) => m.lifetimeDebt > 0)
        .filter((m) =>
          settlementSearch.trim()
            ? m.name.toLowerCase().includes(settlementSearch.trim().toLowerCase())
            : true
        )
        .sort((a, b) => b.lifetimeDebt - a.lifetimeDebt),
    [members, settlementSearch]
  );

  const filteredTallyItems = useMemo(() => {
    const q = tallySearch.trim().toLowerCase();
    return storeItems
      .filter((item) => {
        const fund: FundType =
          item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store');
        if (tallyFundFilter !== 'All' && fund !== tallyFundFilter) return false;
        if (tallyLowOnly && item.stock > 4) return false;
        if (q) {
          return (
            item.name.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
  }, [storeItems, tallyFundFilter, tallyLowOnly, tallySearch]);

  const filteredInvoiceItems = useMemo(() => {
    if (!invoiceSearch.trim()) return SUPPLIER_INVOICE_1112.items;
    const q = invoiceSearch.toLowerCase();
    return SUPPLIER_INVOICE_1112.items.filter(
      (it) =>
        it.description.toLowerCase().includes(q) ||
        it.restockName.toLowerCase().includes(q) ||
        it.restockCategory.toLowerCase().includes(q)
    );
  }, [invoiceSearch]);

  const handleUpdateDenomCount = (value: number, countStr: string) => {
    const parsed = Math.max(0, parseInt(countStr || '0', 10) || 0);
    setDenominations((prev) =>
      prev.map((d) => (d.value === value ? { ...d, count: parsed } : d))
    );
  };

  const handleSubmitPastPay = (e: React.FormEvent, entryId: string) => {
    e.preventDefault();
    const amt = parseFloat(payAmountInput);
    if (Number.isNaN(amt) || amt <= 0) return;
    onSettlePastSemester(entryId, amt, payNoteInput);
    setPayingEntryId(null);
    setPayAmountInput('');
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 md:pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#0E251C] font-display tracking-tight">
            Ministry on Finance &amp; Audits
          </h1>
          <p className="hidden sm:block text-xs text-[#173D2F]/70 mt-0.5">
            Debt settlements, sold-pieces stock tally, official liquidation report, ice cream budget, and supplier invoices.
          </p>
        </div>

        <div className="no-print flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadFinanceReportPDF({
                subTab,
                members,
                storeItems,
                settlements,
                pastSemesterLedger,
                pastSemesterLogs,
                denominations,
                useLiveRosterDebts,
                semesterTransparency,
              });
              onRecordPdfDownload?.(`Finance ${subTab} PDF`);
            }}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#173D2F] hover:bg-[#2B664F] rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-300" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-[#173D2F] bg-white hover:bg-[#EFECE3]/60 border border-[#173D2F]/15 rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#B46924]" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="no-print flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
        {[
          { id: 'settlements' as const, label: 'Debt Settlements', icon: Handshake },
          { id: 'tally' as const, label: 'Sold Pieces Tally', icon: BarChart2 },
          { id: 'liquidation' as const, label: 'Liquidation Report', icon: FileText },
          { id: 'icecream' as const, label: 'Ice Cream Budget', icon: Snowflake },
          { id: 'invoice' as const, label: 'Supplier Invoice', icon: Receipt },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition border ${
                active
                  ? 'bg-[#173D2F] text-white border-[#173D2F] shadow-xs'
                  : 'bg-white/85 text-[#173D2F]/80 border-[#173D2F]/10 hover:text-[#0E251C]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: COMPLETE DEBT SETTLEMENTS (Dec 6 PDF) */}
      {subTab === 'settlements' && (
        <div className="space-y-5">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Current Store Settled
              </span>
              <div className="text-lg font-black font-mono text-emerald-700 mt-1">
                {formatPeso(reconciliation.currentStoreSettled)}
              </div>
              <div className="text-[11px] text-[#173D2F]/60 font-mono mt-0.5">
                {reconciliation.currentStoreSettledCount} payments · Rem{' '}
                {formatPeso(reconciliation.currentStoreUnpaid)}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Ice Cream Settled
              </span>
              <div className="text-lg font-black font-mono text-[#0E251C] mt-1">
                {formatPeso(reconciliation.currentIceCreamSettled)}
              </div>
              <div className="text-[11px] text-[#173D2F]/60 font-mono mt-0.5">
                {reconciliation.currentIceCreamSettledCount} payments · Rem{' '}
                {formatPeso(reconciliation.currentIceCreamUnpaid)}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Past Sem Settled (Nov 11)
              </span>
              <div className="text-lg font-black font-mono text-emerald-700 mt-1">
                {formatPeso(reconciliation.pastSemSettled)}
              </div>
              <div className="text-[11px] text-[#173D2F]/60 font-mono mt-0.5">
                {pastTotals.paidPercent.toFixed(1)}% of{' '}
                {formatPeso(reconciliation.pastSemOrig, false)}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-[#173D2F] text-white shadow-sm">
              <span className="text-[11px] font-semibold text-emerald-200/85">
                Total Community Remaining
              </span>
              <div className="text-lg font-black font-mono text-white mt-1">
                {formatPeso(reconciliation.totalCommunityDebtRemaining)}
              </div>
              <div className="text-[11px] text-emerald-100/75 font-mono mt-0.5">
                Total Cash Settled: {formatPeso(reconciliation.totalCashSettled)}
              </div>
            </div>
          </div>

          {/* Search across Settlements & Past Ledger */}
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={settlementSearch}
                onChange={(e) => setSettlementSearch(e.target.value)}
                placeholder="Search member across settlements & past ledger..."
                aria-label="Search settlements"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
              />
            </div>

            <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
              {(['All', 'Store', 'Ice Cream'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSettlementFundFilter(f)}
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                    settlementFundFilter === f
                      ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                      : 'text-[#173D2F]/70'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Current Store & Ice Cream Settlements */}
          <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 print-card">
            <button
              type="button"
              onClick={() => toggleSection('currentSettlements')}
              aria-expanded={openSections.currentSettlements}
              className="w-full flex items-center justify-between text-left gap-2"
            >
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#0E251C] flex items-center space-x-1.5">
                  <span className="truncate">
                    01. Current Settlements ({filteredSettlements.length})
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#173D2F]/60 shrink-0 transition-transform ${
                      openSections.currentSettlements ? 'rotate-180' : ''
                    }`}
                  />
                </h2>
                <p className="hidden sm:block text-xs text-[#173D2F]/65">
                  Verified counter &amp; allowance payments against current semester purchases.
                </p>
              </div>
              <span className="font-mono text-sm font-black text-emerald-700 shrink-0">
                {formatPeso(filteredSettlements.reduce((s, x) => s + x.amount, 0))}
              </span>
            </button>

            {openSections.currentSettlements && (
              <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                <thead className="sticky top-0 bg-[#EFECE3]">
                  <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2 px-3">Date &amp; Time</th>
                    <th scope="col" className="py-2 px-3">Member</th>
                    <th scope="col" className="py-2 px-3">Fund</th>
                    <th scope="col" className="py-2 px-3">Details</th>
                    <th scope="col" className="py-2 px-3 text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSettlements.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F6F3EC]/50 transition">
                      <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {s.timestamp}
                      </td>
                      <td className="py-2 px-3 font-bold text-[#0E251C]">{s.memberName}</td>
                      <td className="py-2 px-3 font-semibold text-[#173D2F]">{s.fund}</td>
                      <td className="py-2 px-3 text-slate-600">{s.details}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                        {formatPeso(s.amount)}
                      </td>
                    </tr>
                  ))}
                  {filteredSettlements.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No current settlements match filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            )}
          </div>

          {/* Section 2: Past Semester Settlement Audit Log */}
          <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 print-card">
            <button
              type="button"
              onClick={() => toggleSection('pastLogs')}
              aria-expanded={openSections.pastLogs}
              className="w-full flex items-center justify-between text-left gap-2"
            >
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#0E251C] flex items-center space-x-1.5">
                  <span className="truncate">
                    02. Past Sem Payment Log ({pastSemesterLogs.length})
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#173D2F]/60 shrink-0 transition-transform ${
                      openSections.pastLogs ? 'rotate-180' : ''
                    }`}
                  />
                </h2>
                <p className="hidden sm:block text-xs text-[#173D2F]/65">
                  Dated settlements logged against the November 11 Past Semester ledger.
                </p>
              </div>
              <span className="font-mono text-sm font-black text-emerald-700 shrink-0">
                {formatPeso(pastSemesterLogs.reduce((s, l) => s + l.amountPaid, 0))}
              </span>
            </button>

            {openSections.pastLogs && (
              <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                <thead>
                  <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2 px-3">Date &amp; Time</th>
                    <th scope="col" className="py-2 px-3">Member</th>
                    <th scope="col" className="py-2 px-3">Cohort</th>
                    <th scope="col" className="py-2 px-3 text-right">Amount Paid</th>
                    <th scope="col" className="py-2 px-3 text-right">Remaining After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pastSemesterLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#F6F3EC]/50 transition">
                      <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {l.timestamp}
                      </td>
                      <td className="py-2 px-3 font-bold text-[#0E251C]">{l.memberName}</td>
                      <td className="py-2 px-3 text-slate-600">{l.cohort}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                        {formatPeso(l.amountPaid)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-600">
                        {formatPeso(l.remainingAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>

          {/* Section 3: Past Semester Debt Ledger (77 Accounts by Cohort) */}
          <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-4 print-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0E251C]">
                  03. Past Semester Debt Ledger — Nov 11 ({pastSemesterLedger.length} accounts)
                </h2>
                <p className="text-xs text-[#173D2F]/65">
                  Orig {formatPeso(pastTotals.originalTotal, false)} · Settled{' '}
                  {formatPeso(pastTotals.settledTotal, false)} ({pastTotals.paidPercent.toFixed(1)}%) ·
                  Remaining {formatPeso(pastTotals.remainingTotal, false)}
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onApplyCohortDebtsToRoster(pastSemesterLedger)}
                  className="no-print px-3.5 py-2 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shrink-0 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Sync Past Rem to Roster</span>
                </button>
              )}
            </div>

            {/* Cohort Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {(['Pre-Theo', 'CS 1', 'CS 2', 'CS 3', 'CS 4', 'Formators'] as CohortGroup[]).map(
                (cohort) => {
                  const grp = pastTotals.byCohort[cohort];
                  const active = cohortFilter === cohort;
                  return (
                    <button
                      key={cohort}
                      type="button"
                      onClick={() => setCohortFilter(active ? 'All' : cohort)}
                      className={`p-3 rounded-xl border text-left transition ${
                        active
                          ? 'bg-[#173D2F] text-white border-[#173D2F]'
                          : 'bg-[#EFECE3]/70 border-[#173D2F]/10 hover:border-[#173D2F]/30'
                      }`}
                    >
                      <div
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          active ? 'text-emerald-200' : 'text-[#173D2F]/65'
                        }`}
                      >
                        {cohort} ({grp.count})
                      </div>
                      <div className="text-sm font-extrabold font-mono mt-0.5">
                        Rem {formatPeso(grp.remaining, false)}
                      </div>
                      <div
                        className={`text-[10px] font-mono ${
                          active ? 'text-emerald-100/80' : 'text-[#173D2F]/60'
                        }`}
                      >
                        Orig {formatPeso(grp.original, false)}
                      </div>
                    </button>
                  );
                }
              )}
            </div>

            {/* Status Filter Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex items-center gap-1 bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
                {(['All', 'UNPAID', 'PARTIAL', 'SETTLED', 'ZERO'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPastStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                      pastStatusFilter === st
                        ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                        : 'text-[#173D2F]/70'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono text-[#173D2F]/70">
                Showing {filteredPastLedger.length} accounts
              </span>
            </div>

            <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[#EFECE3]">
                  <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2 px-3">Cohort</th>
                    <th scope="col" className="py-2 px-3">Name</th>
                    <th scope="col" className="py-2 px-3 text-right">Orig Debt</th>
                    <th scope="col" className="py-2 px-3 text-right">Settled</th>
                    <th scope="col" className="py-2 px-3 text-right">Remaining</th>
                    <th scope="col" className="py-2 px-3 text-center">Status</th>
                    {isAdmin && (
                      <th scope="col" className="py-2 px-3 text-right no-print">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPastLedger.map((entry) => {
                    const paid = Math.min(entry.amount, entry.settled || 0);
                    const rem = Math.max(0, entry.amount - paid);
                    const status =
                      entry.amount === 0
                        ? 'ZERO'
                        : rem === 0
                        ? 'SETTLED'
                        : paid > 0
                        ? 'PARTIAL'
                        : 'UNPAID';
                    const isPaying = payingEntryId === entry.id;

                    return (
                      <React.Fragment key={entry.id}>
                        <tr className="hover:bg-[#F6F3EC]/50 transition">
                          <td className="py-2 px-3 font-semibold text-[#173D2F]">
                            {entry.cohort}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#0E251C]">
                            {entry.name}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-600">
                            {formatPeso(entry.amount)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-700 font-semibold">
                            {formatPeso(paid)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C]">
                            {formatPeso(rem)}
                          </td>
                          <td className="py-2 px-3 text-center font-semibold text-[11px]">
                            <span
                              className={
                                status === 'SETTLED'
                                  ? 'text-emerald-700'
                                  : status === 'PARTIAL'
                                  ? 'text-[#B46924]'
                                  : status === 'UNPAID'
                                  ? 'text-rose-700'
                                  : 'text-slate-400'
                              }
                            >
                              {status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td className="py-2 px-3 text-right no-print">
                              {rem > 0 ? (
                                <div className="inline-flex items-center space-x-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSettlePastSemester(
                                        entry.id,
                                        Math.ceil(rem / 2),
                                        'Quick half payment'
                                      )
                                    }
                                    className="hidden sm:inline-flex px-2 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-[11px] font-bold rounded-lg transition whitespace-nowrap"
                                  >
                                    Half
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSettlePastSemester(entry.id, rem, 'Quick full payment')
                                    }
                                    className="hidden sm:inline-flex px-2 py-1 bg-emerald-50 hover:bg-emerald-700 hover:text-white text-emerald-800 text-[11px] font-bold rounded-lg transition whitespace-nowrap"
                                  >
                                    Full
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayingEntryId(isPaying ? null : entry.id);
                                      setPayAmountInput(String(rem));
                                    }}
                                    className="px-2.5 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-[11px] font-bold rounded-lg transition whitespace-nowrap"
                                  >
                                    {isPaying ? 'Cancel' : 'Custom'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                        {isAdmin && isPaying && (
                          <tr className="bg-[#F6ECE0]/60 no-print">
                            <td colSpan={7} className="px-4 py-2.5">
                              <form
                                onSubmit={(e) => handleSubmitPastPay(e, entry.id)}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <span className="text-xs font-bold text-[#0E251C]">
                                  Record Past Sem Payment for {entry.name}:
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={rem}
                                  step="any"
                                  value={payAmountInput}
                                  onChange={(e) => setPayAmountInput(e.target.value)}
                                  aria-label="Past semester payment amount"
                                  className="w-24 px-2 py-1 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-lg"
                                />
                                <input
                                  type="text"
                                  value={payNoteInput}
                                  onChange={(e) => setPayNoteInput(e.target.value)}
                                  placeholder="Note"
                                  aria-label="Payment note"
                                  className="flex-1 min-w-[140px] px-2 py-1 text-xs bg-white border border-[#173D2F]/20 rounded-lg"
                                />
                                <button
                                  type="submit"
                                  className="px-3 py-1 bg-[#173D2F] text-white text-xs font-bold rounded-lg hover:bg-[#2B664F] whitespace-nowrap"
                                >
                                  Save Payment
                                </button>
                              </form>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4: Current Unpaid Member Balances */}
          <div className="glass-card rounded-3xl p-5 space-y-3 print-card">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[#0E251C]">
                  04. Current Unpaid Member Balances ({unpaidCurrentMembers.length} active)
                </h2>
                <p className="text-xs text-[#173D2F]/65">
                  Sorted highest to lowest · Tap Settle to record a counter or allowance payment.
                </p>
              </div>
              <span className="font-mono text-sm font-black text-[#B46924]">
                {formatPeso(unpaidCurrentMembers.reduce((s, m) => s + m.lifetimeDebt, 0))}
              </span>
            </div>

            <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                <thead className="sticky top-0 bg-[#EFECE3]">
                  <tr className="border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2 px-3 w-10">#</th>
                    <th scope="col" className="py-2 px-3">Seminarian</th>
                    <th scope="col" className="py-2 px-3 text-right">Store Bal</th>
                    <th scope="col" className="py-2 px-3 text-right">Total Bal</th>
                    <th scope="col" className="py-2 px-3 text-center">Standing</th>
                    {(isAdmin || onOpenMemberStatement) && (
                      <th scope="col" className="py-2 px-3 text-right no-print">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unpaidCurrentMembers.map((m, idx) => {
                    const st = getAuditStandingStatus(m.lifetimeDebt, m.creditLimit, 400);
                    return (
                      <tr key={m.id} className="hover:bg-[#F6F3EC]/50 transition">
                        <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-[#0E251C]">
                          {onOpenMemberStatement ? (
                            <button
                              type="button"
                              onClick={() => onOpenMemberStatement(m)}
                              className="text-left font-bold text-[#0E251C] hover:text-[#173D2F] hover:underline focus:outline-none"
                            >
                              {m.name}
                            </button>
                          ) : (
                            m.name
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-600">
                          {formatPeso(m.storeDebt ?? m.lifetimeDebt)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C]">
                          {formatPeso(m.lifetimeDebt)}
                        </td>
                        <td className="py-2 px-3 text-center text-[11px] font-semibold">
                          <span className={st.textClass}>{st.label}</span>
                        </td>
                        {(isAdmin || onOpenMemberStatement) && (
                          <td className="py-2 px-3 text-right no-print">
                            <div className="inline-flex items-center space-x-1.5">
                              {onOpenMemberStatement && (
                                <button
                                  type="button"
                                  onClick={() => onOpenMemberStatement(m)}
                                  className="px-2.5 py-1 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-[11px] font-bold rounded-lg transition"
                                >
                                  Chit
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => onOpenSettleModal(m)}
                                  className="px-2.5 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-[11px] font-bold rounded-lg transition"
                                >
                                  Settle
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: SOLD PIECES TALLY & STOCK CONTROL (Dec 6 PDF) */}
      {subTab === 'tally' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Total Sold Pieces
              </span>
              <div className="text-lg font-black font-mono text-[#0E251C] mt-1">
                {soldSummary.totalSold.toLocaleString()} pcs
              </div>
              <div className="text-[11px] text-[#173D2F]/60 font-mono mt-0.5">
                Store {soldSummary.storeSold} · IC {soldSummary.iceCreamSold}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Live Shelf Stock
              </span>
              <div className="text-lg font-black font-mono text-[#0E251C] mt-1">
                {soldSummary.totalLiveStock.toLocaleString()} pcs
              </div>
              <div className="text-[11px] text-[#B46924] font-semibold mt-0.5">
                Low/Out (≤4 pcs): {soldSummary.lowOutCount} items
              </div>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <span className="text-[11px] font-semibold text-[#173D2F]/65">
                Accounted (Sold + Live)
              </span>
              <div className="text-lg font-black font-mono text-[#0E251C] mt-1">
                {soldSummary.accountedTotal.toLocaleString()} pcs
              </div>
              <div className="text-[11px] text-emerald-700 font-mono mt-0.5">
                Restocked: +{soldSummary.totalRestocked} pcs
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-[#173D2F] text-white shadow-sm">
              <span className="text-[11px] font-semibold text-emerald-200/85">
                Recorded Sales Value
              </span>
              <div className="text-lg font-black font-mono text-white mt-1">
                {formatPeso(soldSummary.totalSalesValue)}
              </div>
              <div className="text-[11px] text-emerald-100/75 font-mono mt-0.5">
                {soldSummary.activeSkuCount} / {soldSummary.totalSkuCount} active items
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 space-y-4 print-card">
            <div className="flex flex-wrap items-center justify-between gap-2.5 no-print">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={tallySearch}
                  onChange={(e) => setTallySearch(e.target.value)}
                  placeholder="Search item or category..."
                  aria-label="Search sold pieces tally"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
                  {(['All', 'Store', 'Ice Cream'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTallyFundFilter(f)}
                      className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                        tallyFundFilter === f
                          ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                          : 'text-[#173D2F]/70'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setTallyLowOnly((v) => !v)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition whitespace-nowrap ${
                    tallyLowOnly
                      ? 'bg-[#B46924] text-white border-[#B46924]'
                      : 'bg-white text-[#173D2F] border-[#173D2F]/15'
                  }`}
                >
                  Low / Out Only ({soldSummary.lowOutCount})
                </button>

                {restockSummary.items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyRestockList}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-[#173D2F] hover:bg-[#2B664F] text-white transition whitespace-nowrap"
                  >
                    {copiedRestockList ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Copied Restock List</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Copy Restock List ({restockSummary.items.length})</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2.5 px-3 w-10">#</th>
                    <th scope="col" className="py-2.5 px-3">Item Name</th>
                    <th scope="col" className="py-2.5 px-3">Category</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Price</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Sold</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Restock</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Live Stock</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Sales Value</th>
                    {isAdmin && (
                      <th scope="col" className="py-2.5 px-3 text-right no-print">Restock</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTallyItems.map((item, idx) => {
                    const sold = item.soldCount ?? 0;
                    const restock = item.restockCount ?? 0;
                    const salesVal = item.salesValue ?? sold * item.price;
                    const isLow = item.stock <= 4;
                    return (
                      <tr key={item.id} className="hover:bg-[#F6F3EC]/50 transition">
                        <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-[#0E251C]">
                          {item.icon} {item.name}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{item.category}</td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700">
                          {formatPeso(item.price, false)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C]">
                          {sold}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700">
                          {restock > 0 ? `+${restock}` : '0'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold ${
                            item.stock === 0
                              ? 'text-rose-600'
                              : isLow
                              ? 'text-[#B46924]'
                              : 'text-[#0E251C]'
                          }`}
                        >
                          {item.stock}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#0E251C]">
                          {formatPeso(salesVal)}
                        </td>
                        {isAdmin && (
                          <td className="py-2 px-3 text-right no-print">
                            <div className="inline-flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => onUpdateStock(item.id, item.stock + 1)}
                                aria-label={`Add 1 stock to ${item.name}`}
                                className="px-2 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white rounded text-[11px] font-mono font-bold transition"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateStock(item.id, item.stock + 5)}
                                aria-label={`Add 5 stock to ${item.name}`}
                                className="px-2 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white rounded text-[11px] font-mono font-bold transition"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateStock(item.id, item.stock + 10)}
                                aria-label={`Add 10 stock to ${item.name}`}
                                className="px-2 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white rounded text-[11px] font-mono font-bold transition"
                              >
                                +10
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: MINISTRY ON FINANCE LIQUIDATION REPORT */}
      {subTab === 'liquidation' && (
        <div className="space-y-5">
          <div className="glass-card rounded-3xl p-6 print-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#173D2F]/10 pb-5">
              <div className="flex items-center space-x-4">
                <img
                  src="/assets/aistudio/ledger_seal_emblem_1795147179591_40681860.jpg"
                  alt="SMSC Ministry on Finance Seal"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-[#B46924]/30 shadow-xs shrink-0"
                />
                <div>
                  <span className="text-[11px] font-bold text-[#B46924]">
                    Seminario Mayor de San Carlos
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#0E251C] font-display">
                    {LIQUIDATION_SNAPSHOT.reportTitle}
                  </h2>
                  <p className="text-xs text-[#173D2F]/75">
                    {LIQUIDATION_SNAPSHOT.termEnded} · As of {LIQUIDATION_SNAPSHOT.asOfDate}
                  </p>
                </div>
              </div>

              <div className="no-print flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-[11px] font-bold self-start">
                <button
                  type="button"
                  onClick={() => setUseLiveRosterDebts(false)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition ${
                    !useLiveRosterDebts
                      ? 'bg-white text-[#0E251C] shadow-xs'
                      : 'text-[#173D2F]/70'
                  }`}
                >
                  Nov 11 Audit (₱14,396)
                </button>
                <button
                  type="button"
                  onClick={() => setUseLiveRosterDebts(true)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition ${
                    useLiveRosterDebts
                      ? 'bg-white text-[#0E251C] shadow-xs'
                      : 'text-[#173D2F]/70'
                  }`}
                >
                  Live Roster ({formatPeso(liveTotalDebt, false)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5">
              <div className="p-4 rounded-2xl bg-[#EFECE3]/70 border border-[#173D2F]/10">
                <span className="text-[11px] font-semibold text-[#173D2F]/65">
                  Beginning Capital
                </span>
                <div className="text-lg font-extrabold font-mono text-[#0E251C] mt-1">
                  {formatPeso(LIQUIDATION_SNAPSHOT.beginningCapital, false)}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#EFECE3]/70 border border-[#173D2F]/10">
                <span className="text-[11px] font-semibold text-[#173D2F]/65">
                  Total Debts Receivable
                </span>
                <div className="text-lg font-extrabold font-mono text-[#B46924] mt-1">
                  {formatPeso(activeDebtForLiquidation, false)}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#EFECE3]/70 border border-[#173D2F]/10">
                <span className="text-[11px] font-semibold text-[#173D2F]/65">
                  Total Liquidation
                </span>
                <div className="text-lg font-extrabold font-mono text-[#0E251C] mt-1">
                  {formatPeso(liquidationSummary.totalLiquidation, false)}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#173D2F] text-white shadow-sm">
                <span className="text-[11px] font-semibold text-emerald-200/85">
                  Total Profit / Loss
                </span>
                <div className="text-lg font-extrabold font-mono text-white mt-1 flex items-center space-x-1">
                  <span>{formatPeso(liquidationSummary.netProfit, false)}</span>
                  <ArrowUpRight className="w-4 h-4 text-emerald-300" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-6">
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white/80 border border-[#173D2F]/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0E251C]">
                      Ending Inventory (11/09/26)
                    </h3>
                    <span className="text-xs font-mono font-bold text-[#173D2F]">
                      {formatPeso(LIQUIDATION_SNAPSHOT.endingInventoryTotal, false)}
                    </span>
                  </div>
                  <div className="divide-y divide-[#173D2F]/10 text-xs">
                    {LIQUIDATION_SNAPSHOT.endingInventoryLines.map((line) => (
                      <div key={line.name} className="py-2 flex items-center justify-between">
                        <span className="font-semibold text-[#0E251C]">{line.name}</span>
                        <span className="font-mono text-[#173D2F]/80">
                          {line.pieces} pcs × ₱{line.unitPrice} ={' '}
                          <strong className="text-[#0E251C]">₱{line.subtotal}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F6ECE0]/60 border border-[#B46924]/25 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#173D2F]/80">Ending Inventory</span>
                    <span className="font-mono font-semibold">
                      {formatPeso(LIQUIDATION_SNAPSHOT.endingInventoryTotal, false)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#173D2F]/80">Debts Receivable</span>
                    <span className="font-mono font-semibold">
                      {formatPeso(activeDebtForLiquidation, false)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#173D2F]/80">Cash on Hand (10/30/2026)</span>
                    <span className="font-mono font-semibold">{formatPeso(cashOnHand, false)}</span>
                  </div>
                  <div className="border-t border-[#B46924]/30 pt-2 flex justify-between font-bold text-[#0E251C]">
                    <span>Total Liquidation</span>
                    <span className="font-mono">
                      {formatPeso(liquidationSummary.totalLiquidation, false)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#173D2F]/80">
                    <span>Less: Beginning Capital</span>
                    <span className="font-mono">
                      - {formatPeso(LIQUIDATION_SNAPSHOT.beginningCapital, false)}
                    </span>
                  </div>
                  <div className="border-t border-[#173D2F]/20 pt-2 flex justify-between text-sm font-extrabold text-[#173D2F]">
                    <span>Net Profit ({LIQUIDATION_SNAPSHOT.asOfDate})</span>
                    <span className="font-mono">
                      {formatPeso(liquidationSummary.netProfit, false)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/80 border border-[#173D2F]/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0E251C]">
                      Cash on Hand Breakdown (10/30/2026)
                    </h3>
                    <p className="text-[11px] text-[#173D2F]/60">
                      Adjust piece counts to verify physical vault cash
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDenominations(LIQUIDATION_SNAPSHOT.denominations)}
                    className="no-print text-[11px] font-bold text-[#B46924] hover:underline flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="divide-y divide-[#173D2F]/10 text-xs">
                  {denominations.map((d) => (
                    <div key={d.label} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0E251C] w-16">{d.label}</span>
                      <div className="flex items-center space-x-1.5">
                        <span className="text-slate-400">×</span>
                        <input
                          type="number"
                          min={0}
                          value={d.count}
                          onChange={(e) => handleUpdateDenomCount(d.value, e.target.value)}
                          aria-label={`${d.label} count`}
                          className="w-16 px-2 py-1 text-center font-mono font-bold bg-[#F6F3EC] border border-[#173D2F]/15 rounded-lg text-[#0E251C]"
                        />
                      </div>
                      <span className="font-mono font-bold text-[#173D2F] w-20 text-right">
                        {formatPeso(d.value * d.count, false)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#173D2F]/20 flex items-center justify-between text-sm font-extrabold text-[#0E251C]">
                  <span>TOTAL CASH ON HAND</span>
                  <span className="font-mono">{formatPeso(cashOnHand, false)}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-[#173D2F]/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {LIQUIDATION_SNAPSHOT.signatories.map((sig) => (
                <div key={sig.name} className="p-3 rounded-xl bg-[#EFECE3]/60 border border-[#173D2F]/10">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#173D2F]/60">
                    Prepared by
                  </span>
                  <div className="font-bold text-[#0E251C] mt-0.5">{sig.name}</div>
                  <div className="text-[11px] text-[#173D2F]/75">{sig.role}</div>
                </div>
              ))}
            </div>
          </div>

          <SemesterCashFlowCard
            semesterTransparency={semesterTransparency}
            isAdmin={false}
            variant="compact"
          />
        </div>
      )}

      {/* SUB-TAB 4: FINANCE BUDGETING | ICE-CREAM */}
      {subTab === 'icecream' && (
        <div className="space-y-4">
          <div className="hidden sm:block relative rounded-3xl overflow-hidden border border-[#173D2F]/15 shadow-sm h-40 sm:h-48">
            <img
              src="/assets/aistudio/ice_cream_banner_art_1795147180232_9cbdca4a.jpg"
              alt="SMSC Ice Cream Lineup"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0E251C]/90 via-[#0E251C]/65 to-transparent flex items-center p-6">
              <div className="max-w-md text-white space-y-2">
                <span className="text-[11px] font-bold text-[#F6ECE0]">
                  November 18, 2026
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold font-display">
                  Finance Budgeting · Ice Cream
                </h2>
                <p className="text-xs text-slate-200">
                  372 stocks · Capital ₱5,961 · Expected Sales ₱7,480 · Projected Net Profit ₱1,519 (
                  {iceCreamTotals.marginPercent.toFixed(1)}% margin)
                </p>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 space-y-4 print-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#0E251C]">
                  Ice Cream Stock &amp; Margin Breakdown
                </h3>
                <p className="text-xs text-[#173D2F]/70">
                  Exact unit cost, box|piece counts, retail selling prices, and net profit per SKU.
                </p>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onSyncIceCreamToStore}
                  className="no-print px-4 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center space-x-1.5 shrink-0 whitespace-nowrap"
                >
                  <PackagePlus className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Sync Ice Cream Lineup to Store</span>
                </button>
              )}
            </div>

            <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
              <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2.5 px-4">Product</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Unit Cost</th>
                    <th scope="col" className="py-2.5 px-4 text-center">Quantity (Box|Pcs)</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Selling Price</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Total Sales</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ICE_CREAM_BUDGET_ITEMS.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#F6F3EC]/60 transition">
                      <td className="py-2.5 px-4 font-bold text-[#0E251C]">
                        <span className="mr-1.5">{row.icon}</span>
                        {idx + 1}. {row.name}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                        {formatPeso(row.unitCost, false)}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono font-bold text-[#173D2F]">
                        {row.boxes}|{row.pieces}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                        {formatPeso(row.sellingPrice, false)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-[#0E251C]">
                        {formatPeso(row.totalSales, false)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                        +{formatPeso(row.netProfit, false)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#EFECE3]/80 font-extrabold text-[#0E251C] border-t-2 border-[#173D2F]/20">
                    <td className="py-3 px-4">Total</td>
                    <td className="py-3 px-4 text-right font-mono">
                      {formatPeso(iceCreamTotals.totalCost, false)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      {iceCreamTotals.totalStocks} (stocks)
                    </td>
                    <td className="py-3 px-4 text-right font-mono">—</td>
                    <td className="py-3 px-4 text-right font-mono">
                      {formatPeso(iceCreamTotals.totalSales, false)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-800">
                      {formatPeso(iceCreamTotals.totalNetProfit, false)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: SUPPLIER RESTOCK INVOICE (11/12/26) */}
      {subTab === 'invoice' && (
        <div className="space-y-4">
          <div className="glass-card rounded-3xl p-5 space-y-4 print-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#173D2F]/10 pb-4">
              <div>
                <span className="text-[11px] font-bold text-[#B46924]">
                  Sales Invoice #{SUPPLIER_INVOICE_1112.invoiceNumber} · Ref#{' '}
                  {SUPPLIER_INVOICE_1112.refNumber}
                </span>
                <h2 className="text-base font-extrabold text-[#0E251C] mt-0.5">
                  Wholesale Restock Delivery — {SUPPLIER_INVOICE_1112.date}
                </h2>
                <p className="text-xs text-[#173D2F]/70">
                  Staff: {SUPPLIER_INVOICE_1112.staff} · Subtotal {formatPeso(SUPPLIER_INVOICE_1112.subtotal)} · Disc{' '}
                  {formatPeso(SUPPLIER_INVOICE_1112.discount)} · Total{' '}
                  <strong className="text-[#0E251C]">{formatPeso(SUPPLIER_INVOICE_1112.totalPhp)}</strong>
                </p>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onRestockFromInvoice}
                  className="no-print px-4 py-2 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center space-x-1.5 shrink-0 whitespace-nowrap"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>Apply Restock to Store Inventory</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Search invoice line items..."
                  aria-label="Search invoice items"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                />
              </div>

              <div className="flex items-center space-x-3 text-xs font-mono text-[#173D2F]">
                <span>Cash: {formatPeso(SUPPLIER_INVOICE_1112.cashTendered)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-800 font-bold">
                  Change: {formatPeso(SUPPLIER_INVOICE_1112.change)}
                </span>
              </div>
            </div>

            <div className="border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
              <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
                    <th scope="col" className="py-2.5 px-4">Invoice Description</th>
                    <th scope="col" className="py-2.5 px-4">Store SKU &amp; Category</th>
                    <th scope="col" className="py-2.5 px-4">Wholesale Qty</th>
                    <th scope="col" className="py-2.5 px-4 text-center">Added Units</th>
                    <th scope="col" className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoiceItems.map((it) => (
                    <tr key={it.id} className="hover:bg-[#F6F3EC]/60 transition">
                      <td className="py-2 px-4 font-mono text-[11px] font-semibold text-[#0E251C]">
                        {it.description}
                      </td>
                      <td className="py-2 px-4">
                        <div className="font-bold text-[#0E251C]">
                          {it.icon} {it.restockName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {it.restockCategory} · Retail ₱{it.retailPrice}
                        </div>
                      </td>
                      <td className="py-2 px-4 text-slate-600">{it.qtyDetail}</td>
                      <td className="py-2 px-4 text-center font-mono font-bold text-emerald-700">
                        +{it.restockUnits}
                      </td>
                      <td className="py-2 px-4 text-right font-mono font-bold text-[#0E251C]">
                        {formatPeso(it.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
