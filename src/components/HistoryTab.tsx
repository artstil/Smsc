import React, { useState, useMemo } from 'react';
import {
  Search,
  Receipt,
  Trash2,
  Calendar,
  Printer,
  ChevronDown,
  ChevronRight,
  UserCheck,
  ArrowLeftRight,
  FileDown,
} from 'lucide-react';
import type { FundType, OrderTransaction, SettlementRecord } from '../types/canteen';
import { buildDailyLedger, formatPeso } from '../utils/canteenUtils';
import { downloadDailyTransactionsPDF } from '../utils/pdfGenerator';

interface HistoryTabProps {
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  onOpenReceipt: (order: OrderTransaction) => void;
  onSwapOrder: (order: OrderTransaction) => void;
  onDeleteOrder: (orderId: string) => void;
  onDeleteSettlement: (settlementId: string) => void;
  onRecordPdfDownload?: () => void;
  linkedMemberName?: string | null;
  isAdmin?: boolean;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  orders,
  settlements,
  onOpenReceipt,
  onSwapOrder,
  onDeleteOrder,
  onDeleteSettlement,
  onRecordPdfDownload,
  linkedMemberName,
  isAdmin = true,
}) => {
  const [viewMode, setViewMode] = useState<'daily' | 'recent'>('daily');
  const [filterQuery, setFilterQuery] = useState('');
  const [fundFilter, setFundFilter] = useState<'All' | FundType>('All');
  const [typeFilter, setTypeFilter] = useState<'all' | 'buy' | 'settlement'>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [dayCollapseOverrides, setDayCollapseOverrides] = useState<Record<string, boolean>>({});
  const [bulkCollapseMode, setBulkCollapseMode] = useState<'default' | 'expanded' | 'collapsed'>('default');

  const effectiveQuery =
    onlyMine && linkedMemberName
      ? linkedMemberName.split(',')[0].trim()
      : filterQuery;

  const isFiltered =
    Boolean(effectiveQuery.trim()) || fundFilter !== 'All' || typeFilter !== 'all';

  const dailyLedger = useMemo(
    () =>
      buildDailyLedger(orders, settlements, {
        fundFilter,
        typeFilter,
        query: effectiveQuery,
      }),
    [orders, settlements, fundFilter, typeFilter, effectiveQuery]
  );

  const filteredRecentOrders = useMemo(() => {
    const q = effectiveQuery.trim().toLowerCase();
    return orders
      .filter((order) => {
        if (fundFilter !== 'All') {
          const orderFund: FundType =
            order.fund ||
            (order.items.every((i) => i.category === 'Ice Cream Products') ? 'Ice Cream' : 'Store');
          if (orderFund !== fundFilter) return false;
        }
        if (!q) return true;
        return (
          order.timestamp.toLowerCase().includes(q) ||
          order.memberName.toLowerCase().includes(q) ||
          order.items.some((i) => i.name.toLowerCase().includes(q))
        );
      })
      .slice(0, 40);
  }, [orders, fundFilter, effectiveQuery]);

  const isDayCollapsed = (date: string, index: number): boolean => {
    if (Object.prototype.hasOwnProperty.call(dayCollapseOverrides, date)) {
      return Boolean(dayCollapseOverrides[date]);
    }
    if (bulkCollapseMode === 'expanded') return false;
    if (bulkCollapseMode === 'collapsed') return true;
    if (isFiltered) return false;
    return index >= 3;
  };

  const toggleDay = (date: string, currentlyCollapsed: boolean) => {
    setDayCollapseOverrides((prev) => ({ ...prev, [date]: !currentlyCollapsed }));
  };

  const hasAnyCollapsedDay = dailyLedger.days.some((d, idx) => isDayCollapsed(d.date, idx));

  const expandOrCollapseAll = () => {
    setDayCollapseOverrides({});
    setBulkCollapseMode(hasAnyCollapsedDay ? 'expanded' : 'collapsed');
  };

  return (
    <div className="space-y-3.5 sm:space-y-4 pb-24 md:pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#0E251C] font-display tracking-tight">
            History &amp; Daily Ledger
          </h1>
          <p className="hidden sm:block text-xs text-[#173D2F]/70 mt-0.5">
            Complete day-by-day record of canteen purchases and debt settlements ({dailyLedger.totalRecords} matching entries).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
          <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1 rounded-lg whitespace-nowrap transition ${
                viewMode === 'daily'
                  ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                  : 'text-[#173D2F]/70 hover:text-[#0E251C]'
              }`}
            >
              Daily Ledger ({dailyLedger.days.length}d)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('recent')}
              className={`px-3 py-1 rounded-lg whitespace-nowrap transition ${
                viewMode === 'recent'
                  ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                  : 'text-[#173D2F]/70 hover:text-[#0E251C]'
              }`}
            >
              Recent Feed
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              downloadDailyTransactionsPDF({ orders, settlements });
              onRecordPdfDownload?.();
            }}
            className="flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-white bg-[#173D2F] hover:bg-[#2B664F] rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-300" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center space-x-1.5 px-3 py-2 text-xs font-bold text-[#173D2F] bg-white hover:bg-[#EFECE3]/60 border border-[#173D2F]/15 rounded-xl shadow-xs transition whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#B46924]" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip matching Dec 6, 2026 Daily Transactions PDF */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-3.5">
          <span className="text-[11px] font-semibold text-[#173D2F]/65">Total Records</span>
          <div className="text-lg font-black font-mono text-[#0E251C] mt-0.5">
            {dailyLedger.totalRecords}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-3.5">
          <span className="text-[11px] font-semibold text-[#173D2F]/65">Purchases (Buys)</span>
          <div className="text-lg font-black font-mono text-[#0E251C] mt-0.5">
            {formatPeso(dailyLedger.totalPurchases)}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-3.5">
          <span className="text-[11px] font-semibold text-[#173D2F]/65">Settlements (Paid)</span>
          <div className="text-lg font-black font-mono text-emerald-700 mt-0.5">
            {formatPeso(dailyLedger.totalSettlements)}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-3.5">
          <span className="text-[11px] font-semibold text-[#173D2F]/65">Net Unpaid Change</span>
          <div
            className={`text-lg font-black font-mono mt-0.5 ${
              dailyLedger.netBalance >= 0 ? 'text-[#B46924]' : 'text-emerald-700'
            }`}
          >
            {dailyLedger.netBalance > 0 ? '+' : ''}
            {formatPeso(dailyLedger.netBalance)}
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter by seminarian, item, or date (YYYY-MM-DD)..."
            aria-label="Filter transaction history"
            className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-xl focus:outline-none text-[#0E251C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {linkedMemberName && (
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
              <span>My History</span>
            </button>
          )}
          <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
            {(['All', 'Store', 'Ice Cream'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFundFilter(f)}
                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                  fundFilter === f
                    ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                    : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {viewMode === 'daily' && (
            <>
              <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'buy', label: 'Buys' },
                    { id: 'settlement', label: 'Paid' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTypeFilter(t.id)}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition ${
                      typeFilter === t.id
                        ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                        : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={expandOrCollapseAll}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#173D2F] bg-white border border-[#173D2F]/15 rounded-xl hover:bg-[#EFECE3]/60 whitespace-nowrap"
              >
                {hasAnyCollapsedDay ? 'Expand All' : 'Collapse Days'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* VIEW 1: DAILY LEDGER (ALL DAYS) */}
      {viewMode === 'daily' && (
        <div className="space-y-4">
          {dailyLedger.days.length === 0 ? (
            <div className="glass-card rounded-3xl p-10 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-[#0E251C]">No ledger entries match filters</p>
              <p className="text-xs text-[#173D2F]/65 mt-1">
                Try clearing the search query or switching back to All Funds / All Types.
              </p>
            </div>
          ) : (
            dailyLedger.days.map((day, dayIdx) => {
              const isCollapsed = isDayCollapsed(day.date, dayIdx);
              return (
                <div
                  key={day.date}
                  className="glass-card rounded-2xl overflow-hidden print-card"
                >
                  {/* Day Header Bar */}
                  <button
                    type="button"
                    onClick={() => toggleDay(day.date, isCollapsed)}
                    aria-expanded={!isCollapsed}
                    className="w-full px-4 py-3 bg-[#EFECE3]/80 border-b border-[#173D2F]/10 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#EFECE3] transition"
                  >
                    <div className="flex items-center space-x-2">
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-[#173D2F]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#173D2F]" />
                      )}
                      <span className="text-xs sm:text-sm font-extrabold text-[#0E251C]">
                        {day.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#173D2F]/65">
                        ({day.entries.length} entries)
                      </span>
                    </div>

                    <div className="flex items-center space-x-3 text-xs font-mono">
                      <span className="text-[#0E251C]">
                        Sales {formatPeso(day.salesTotal)}
                      </span>
                      <span className="text-emerald-700 font-semibold">
                        Paid {formatPeso(day.paidTotal)}
                      </span>
                      <span
                        className={`font-bold ${
                          day.netTotal >= 0 ? 'text-[#B46924]' : 'text-emerald-700'
                        }`}
                      >
                        Net {day.netTotal > 0 ? '+' : ''}
                        {formatPeso(day.netTotal)}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <>
                      {/* Mobile Card View (< sm) */}
                      <div className="sm:hidden divide-y divide-slate-100 bg-white print:hidden">
                        {day.entries.map((entry) => {
                          const isPaid = entry.entryType === 'settlement';
                          return (
                            <div
                              key={entry.id}
                              className={`p-3 space-y-1.5 ${
                                isPaid ? 'bg-emerald-50/40' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#0E251C] truncate">
                                    {entry.memberName}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {entry.time} · {isPaid ? `${entry.fund} Paid` : entry.fund}
                                  </div>
                                </div>
                                <span
                                  className={`text-xs font-mono font-black shrink-0 ${
                                    isPaid ? 'text-emerald-700' : 'text-[#0E251C]'
                                  }`}
                                >
                                  {isPaid ? `-${formatPeso(entry.amount)}` : formatPeso(entry.amount)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs text-slate-700 truncate min-w-0">
                                  {entry.particulars.join(', ')}
                                </p>
                                <div className="inline-flex items-center space-x-1 shrink-0">
                                  {entry.orderRef && isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => onSwapOrder(entry.orderRef!)}
                                      aria-label={`Swap wrong item for ${entry.memberName}`}
                                      className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-[#EFECE3] text-[#173D2F] text-[11px] font-bold"
                                    >
                                      <ArrowLeftRight className="w-3 h-3" />
                                      <span>Swap</span>
                                    </button>
                                  )}
                                  {entry.orderRef && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenReceipt(entry.orderRef!)}
                                      aria-label={`View receipt for ${entry.memberName}`}
                                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                                    >
                                      <Receipt className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        entry.orderRef
                                          ? onDeleteOrder(entry.orderRef.id)
                                          : onDeleteSettlement(entry.settlementRef!.id)
                                      }
                                      aria-label={`Remove entry for ${entry.memberName}`}
                                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop & Print Table */}
                      <div className="hidden sm:block print:block overflow-x-auto bg-white">
                        <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                          <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200 text-[#173D2F]/70 font-bold uppercase tracking-wider text-[10px]">
                              <th scope="col" className="py-2 px-3 w-10">#</th>
                              <th scope="col" className="py-2 px-3 w-20">Time</th>
                              <th scope="col" className="py-2 px-3">Seminarian</th>
                              <th scope="col" className="py-2 px-3 w-24">Fund</th>
                              <th scope="col" className="py-2 px-3">Particulars / Items</th>
                              <th scope="col" className="py-2 px-3 text-right w-28">Amount</th>
                              <th scope="col" className="py-2 px-3 text-right w-32 no-print">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {day.entries.map((entry, idx) => {
                              const isPaid = entry.entryType === 'settlement';
                              return (
                                <tr
                                  key={entry.id}
                                  className={
                                    isPaid
                                      ? 'bg-emerald-50/45 hover:bg-emerald-50/75 transition'
                                      : 'hover:bg-[#F6F3EC]/50 transition'
                                  }
                                >
                                  <td className="py-2 px-3 font-mono text-slate-400">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                                    {entry.time}
                                  </td>
                                  <td className="py-2 px-3 font-bold text-[#0E251C]">
                                    {entry.memberName}
                                  </td>
                                  <td className="py-2 px-3 text-[11px] font-semibold text-[#173D2F]">
                                    {isPaid ? `${entry.fund} Paid` : entry.fund}
                                  </td>
                                  <td className="py-2 px-3 text-slate-700">
                                    {entry.particulars.join(', ')}
                                  </td>
                                  <td
                                    className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${
                                      isPaid ? 'text-emerald-700' : 'text-[#0E251C]'
                                    }`}
                                  >
                                    {isPaid ? `-${formatPeso(entry.amount)}` : formatPeso(entry.amount)}
                                  </td>
                                  <td className="py-2 px-3 text-right no-print">
                                    <div className="inline-flex items-center space-x-1">
                                      {entry.orderRef && isAdmin && (
                                        <button
                                          type="button"
                                          onClick={() => onSwapOrder(entry.orderRef!)}
                                          title="Fix or swap wrong item"
                                          aria-label={`Swap wrong item for ${entry.memberName}`}
                                          className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-[11px] font-bold transition whitespace-nowrap"
                                        >
                                          <ArrowLeftRight className="w-3 h-3" />
                                          <span>Swap</span>
                                        </button>
                                      )}
                                      {entry.orderRef && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenReceipt(entry.orderRef!)}
                                          title="View receipt"
                                          aria-label={`View receipt for ${entry.memberName}`}
                                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                                        >
                                          <Receipt className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {isAdmin && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            entry.orderRef
                                              ? onDeleteOrder(entry.orderRef.id)
                                              : onDeleteSettlement(entry.settlementRef!.id)
                                          }
                                          title="Void entry"
                                          aria-label={`Remove entry for ${entry.memberName}`}
                                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 2: RECENT FEED (FLAT LIST) */}
      {viewMode === 'recent' && (
        <div className="space-y-3">
          {filteredRecentOrders.length === 0 ? (
            <div className="glass-card rounded-3xl p-10 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-[#0E251C]">No purchases found</p>
            </div>
          ) : (
            filteredRecentOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-2xl p-4 border border-[#173D2F]/10 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#0E251C] truncate">
                    {order.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                  </div>
                  <div className="text-xs text-[#173D2F]/65 font-mono truncate">
                    {order.timestamp} · {order.memberName}
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <span className="text-base font-black text-[#0E251C] font-mono mr-1">
                    {formatPeso(order.totalAmount)}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onSwapOrder(order)}
                      aria-label={`Swap item for ${order.memberName}`}
                      className="inline-flex items-center space-x-1 px-2.5 py-2 rounded-xl bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-xs font-bold transition whitespace-nowrap"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>Swap</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(order)}
                    aria-label={`View receipt for ${order.memberName}`}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                  >
                    <Receipt className="w-4 h-4" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteOrder(order.id)}
                      aria-label={`Delete purchase by ${order.memberName}`}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
