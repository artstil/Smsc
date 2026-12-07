import React, { useMemo, useState } from 'react';
import { Banknote, Check, Edit3, Plus, Trash2, TrendingUp, Wallet, X } from 'lucide-react';
import type { SemesterCashFlowEntry, SemesterTransparencyState } from '../types/canteen';
import { calculateSemesterTransparencySummary, formatPeso } from '../utils/canteenUtils';

interface SemesterCashFlowCardProps {
  semesterTransparency: SemesterTransparencyState;
  isAdmin: boolean;
  onUpdateSemesterTransparency?: (
    nextState: SemesterTransparencyState,
    summaryMessage: string
  ) => void;
  variant?: 'full' | 'compact';
}

export const SemesterCashFlowCard: React.FC<SemesterCashFlowCardProps> = ({
  semesterTransparency,
  isAdmin,
  onUpdateSemesterTransparency,
  variant = 'full',
}) => {
  const summary = useMemo(
    () => calculateSemesterTransparencySummary(semesterTransparency),
    [semesterTransparency]
  );

  const [isAddingEntry, setIsAddingEntry] = useState(false);
  const [entryDate, setEntryDate] = useState('12/01/26');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryCategory, setEntryCategory] =
    useState<SemesterCashFlowEntry['category']>('purchase');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryNote, setEntryNote] = useState('');

  const [isEditingCounts, setIsEditingCounts] = useState(false);
  const [bundleDrafts, setBundleDrafts] = useState(semesterTransparency.cashBundlesNov30);
  const [pastCoinsDraft, setPastCoinsDraft] = useState(
    String(semesterTransparency.pastCounterCoins)
  );
  const [currentSettledDraft, setCurrentSettledDraft] = useState(
    String(semesterTransparency.collectionsAsOfNov30.currentDebtSettled)
  );
  const [pastSettledDraft, setPastSettledDraft] = useState(
    String(semesterTransparency.collectionsAsOfNov30.pastDebtSettled)
  );
  const [pastRemDraft, setPastRemDraft] = useState(
    String(semesterTransparency.debtRemainingNov30.pastSemesterRemaining)
  );
  const [presentRemDraft, setPresentRemDraft] = useState(
    String(semesterTransparency.debtRemainingNov30.presentSemesterRemaining)
  );

  const openEditCounts = () => {
    setBundleDrafts(semesterTransparency.cashBundlesNov30);
    setPastCoinsDraft(String(semesterTransparency.pastCounterCoins));
    setCurrentSettledDraft(
      String(semesterTransparency.collectionsAsOfNov30.currentDebtSettled)
    );
    setPastSettledDraft(String(semesterTransparency.collectionsAsOfNov30.pastDebtSettled));
    setPastRemDraft(String(semesterTransparency.debtRemainingNov30.pastSemesterRemaining));
    setPresentRemDraft(String(semesterTransparency.debtRemainingNov30.presentSemesterRemaining));
    setIsEditingCounts(true);
  };

  const handleAddEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSemesterTransparency) return;
    const rawAmt = parseFloat(entryAmount);
    if (!entryTitle.trim() || !Number.isFinite(rawAmt) || rawAmt <= 0) return;

    const signedAmount =
      entryCategory === 'purchase' ? -Math.abs(rawAmt) : Math.abs(rawAmt);
    const newEntry: SemesterCashFlowEntry = {
      id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: entryDate.trim() || semesterTransparency.asOfClosingDate,
      title: entryTitle.trim(),
      category: entryCategory,
      amount: signedAmount,
      note: entryNote.trim() || undefined,
    };

    const nextState: SemesterTransparencyState = {
      ...semesterTransparency,
      cashFlowEntries: [...semesterTransparency.cashFlowEntries, newEntry],
    };

    onUpdateSemesterTransparency(
      nextState,
      `Added ${newEntry.title} (${formatPeso(signedAmount, false)})`
    );
    setEntryTitle('');
    setEntryAmount('');
    setEntryNote('');
    setIsAddingEntry(false);
  };

  const handleRemoveEntry = (id: string, title: string) => {
    if (!onUpdateSemesterTransparency) return;
    const nextState: SemesterTransparencyState = {
      ...semesterTransparency,
      cashFlowEntries: semesterTransparency.cashFlowEntries.filter((r) => r.id !== id),
    };
    onUpdateSemesterTransparency(nextState, `Removed cash flow entry: ${title}`);
  };

  const handleSaveCounts = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSemesterTransparency) return;
    const nextState: SemesterTransparencyState = {
      ...semesterTransparency,
      pastCounterCoins: Math.max(0, Number(pastCoinsDraft) || 0),
      cashBundlesNov30: bundleDrafts.map((b) => ({
        ...b,
        amount: Math.max(0, Number(b.amount) || 0),
      })),
      collectionsAsOfNov30: {
        currentDebtSettled: Math.max(0, Number(currentSettledDraft) || 0),
        pastDebtSettled: Math.max(0, Number(pastSettledDraft) || 0),
      },
      debtRemainingNov30: {
        pastSemesterRemaining: Math.max(0, Number(pastRemDraft) || 0),
        presentSemesterRemaining: Math.max(0, Number(presentRemDraft) || 0),
      },
    };
    onUpdateSemesterTransparency(nextState, 'Updated semester cash count & 11/30 balances');
    setIsEditingCounts(false);
  };

  const counterBundles = semesterTransparency.cashBundlesNov30.filter(
    (b) => b.group === 'counter'
  );
  const reserveBundles = semesterTransparency.cashBundlesNov30.filter(
    (b) => b.group === 'coins_reserve'
  );

  return (
    <section
      aria-label="Current Semester Transparency"
      className="glass-card rounded-3xl p-5 sm:p-6 space-y-5 print-card"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="w-9 h-9 rounded-xl bg-[#173D2F] text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 text-emerald-300" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0E251C] font-display">
              Current Semester Transparency ({semesterTransparency.asOfOpeningDate} –{' '}
              {semesterTransparency.asOfClosingDate})
            </h2>
            <p className="hidden sm:block text-xs text-[#173D2F]/70 mt-0.5">
              Opening cash, supplier purchases cascade, drinks income, debt collections, and
              physical cash on hand count.
            </p>
          </div>
        </div>

        {isAdmin && onUpdateSemesterTransparency && variant === 'full' && (
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsEditingCounts(false);
                setIsAddingEntry((v) => !v);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-300" />
              <span>Add Cash Flow</span>
            </button>
            <button
              type="button"
              onClick={() => (isEditingCounts ? setIsEditingCounts(false) : openEditCounts())}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-[#EFECE3]/60 text-[#173D2F] border border-[#173D2F]/15 text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#B46924]" />
              <span>{isEditingCounts ? 'Cancel Edit' : 'Update Cash Count'}</span>
            </button>
          </div>
        )}
      </div>

      {/* 4 Opening & Closing Position KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#EFECE3]/70 border border-[#173D2F]/10">
          <span className="text-[11px] font-semibold text-[#173D2F]/70">
            Cash on Hand ({semesterTransparency.asOfOpeningDate})
          </span>
          <div className="text-lg font-black font-mono text-[#0E251C] mt-0.5">
            {formatPeso(summary.openingCashOnHand, false)}
          </div>
          <div className="text-[11px] font-mono text-[#173D2F]/65 mt-0.5">
            + {formatPeso(semesterTransparency.pastCounterCoins, false)} past counter coins
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#EFECE3]/70 border border-[#173D2F]/10">
          <span className="text-[11px] font-semibold text-[#173D2F]/70">
            Last 1st Sem Debt Sheet
          </span>
          <div className="text-lg font-black font-mono text-[#B46924] mt-0.5">
            {formatPeso(semesterTransparency.lastSemesterTotalDebt, false)}
          </div>
          <div className="text-[11px] font-mono text-[#173D2F]/65 mt-0.5">
            11/30 Past Rem: {formatPeso(semesterTransparency.debtRemainingNov30.pastSemesterRemaining, false)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200/80">
          <span className="text-[11px] font-semibold text-emerald-800">
            11/30 Settlements Collected
          </span>
          <div className="text-lg font-black font-mono text-emerald-800 mt-0.5">
            {formatPeso(summary.collectionsCombined, false)}
          </div>
          <div className="text-[11px] font-mono text-emerald-700 mt-0.5">
            Curr {formatPeso(semesterTransparency.collectionsAsOfNov30.currentDebtSettled, false)} + Past{' '}
            {formatPeso(semesterTransparency.collectionsAsOfNov30.pastDebtSettled, false)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#173D2F] text-white shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-200/85">
            Current Cash on Hand ({semesterTransparency.asOfClosingDate})
          </span>
          <div className="text-lg font-black font-mono text-white mt-0.5">
            {formatPeso(summary.totalCashOnHandClosing, false)}
          </div>
          <div className="text-[11px] font-mono text-emerald-100/80 mt-0.5">
            {formatPeso(summary.cashBundlesCounterSubtotal, false)} +{' '}
            {formatPeso(summary.cashBundlesReserveSubtotal, false)}
          </div>
        </div>
      </div>

      {/* Admin Form: Add Cash Flow Entry */}
      {isAddingEntry && isAdmin && onUpdateSemesterTransparency && (
        <form
          onSubmit={handleAddEntrySubmit}
          className="no-print p-4 rounded-2xl bg-[#F6ECE0]/60 border border-[#B46924]/25 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#0E251C]">
              Record New Purchase or Cash Income Entry
            </span>
            <button
              type="button"
              onClick={() => setIsAddingEntry(false)}
              aria-label="Close add cash flow form"
              className="text-slate-500 hover:text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#173D2F]/75 mb-1">
                Date
              </label>
              <input
                type="text"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                placeholder="12/01/26"
                required
                aria-label="Entry date"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C] font-mono"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-[#173D2F]/75 mb-1">
                Particulars / Description
              </label>
              <input
                type="text"
                value={entryTitle}
                onChange={(e) => setEntryTitle(e.target.value)}
                placeholder="e.g. Ice Restock or Drinks Income"
                required
                aria-label="Entry title"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-[#173D2F]/75 mb-1">
                Type
              </label>
              <select
                value={entryCategory}
                onChange={(e) =>
                  setEntryCategory(e.target.value as SemesterCashFlowEntry['category'])
                }
                aria-label="Entry category"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C] font-semibold"
              >
                <option value="purchase">Purchase Outflow (-)</option>
                <option value="income">Sales / Drinks Income (+)</option>
                <option value="collection">Debt Collection (+)</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-[#173D2F]/75 mb-1">
                Amount (PHP)
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={entryAmount}
                onChange={(e) => setEntryAmount(e.target.value)}
                placeholder="500"
                required
                aria-label="Entry amount"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C] font-mono font-bold"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="text"
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder="Optional note (e.g. supplier receipt ref)"
              aria-label="Entry note"
              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C]"
            />
            <button
              type="submit"
              className="px-4 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              Save Cash Flow Entry
            </button>
          </div>
        </form>
      )}

      {/* Admin Form: Edit 11/30 Cash Envelopes & Remaining Debt */}
      {isEditingCounts && isAdmin && onUpdateSemesterTransparency && (
        <form
          onSubmit={handleSaveCounts}
          className="no-print p-4 rounded-2xl bg-[#EFECE3]/80 border border-[#173D2F]/15 space-y-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#0E251C]">
              Edit Physical Cash Bundles &amp; Closing Balances
            </span>
            <button
              type="button"
              onClick={() => setIsEditingCounts(false)}
              aria-label="Close cash count editor"
              className="text-slate-500 hover:text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {bundleDrafts.map((b, idx) => (
              <div key={b.id}>
                <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1 truncate">
                  {b.label}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={b.amount}
                  onChange={(e) => {
                    const nextVal = Math.max(0, Number(e.target.value) || 0);
                    setBundleDrafts((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, amount: nextVal } : row))
                    );
                  }}
                  aria-label={b.label}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl text-[#0E251C]"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1">
                Past Counter Coins
              </label>
              <input
                type="number"
                min={0}
                value={pastCoinsDraft}
                onChange={(e) => setPastCoinsDraft(e.target.value)}
                aria-label="Past Counter Coins"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1">
                Current Debt Settle
              </label>
              <input
                type="number"
                min={0}
                value={currentSettledDraft}
                onChange={(e) => setCurrentSettledDraft(e.target.value)}
                aria-label="Current Debt Settled"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1">
                Past Debt Settle
              </label>
              <input
                type="number"
                min={0}
                value={pastSettledDraft}
                onChange={(e) => setPastSettledDraft(e.target.value)}
                aria-label="Past Debt Settled"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1">
                Past Sem Remaining
              </label>
              <input
                type="number"
                min={0}
                value={pastRemDraft}
                onChange={(e) => setPastRemDraft(e.target.value)}
                aria-label="Past Semester Debt Remaining"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#173D2F]/75 mb-1">
                Present Sem Remaining
              </label>
              <input
                type="number"
                min={0}
                value={presentRemDraft}
                onChange={(e) => setPresentRemDraft(e.target.value)}
                aria-label="Present Semester Debt Remaining"
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#173D2F]/20 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition"
            >
              <Check className="w-3.5 h-3.5 text-emerald-300" />
              <span>Save Physical Cash Count</span>
            </button>
          </div>
        </form>
      )}

      {/* Cash Flow Cascade — Mobile Card View */}
      <div className="sm:hidden border border-[#173D2F]/15 rounded-2xl overflow-hidden bg-white divide-y divide-slate-100 print:hidden">
        <div className="p-3 bg-[#F6F3EC]/70 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-bold text-[#0E251C]">Opening Cash on Hand</div>
            <div className="text-[11px] font-mono text-[#173D2F]/65">
              {semesterTransparency.asOfOpeningDate} · +₱{semesterTransparency.pastCounterCoins.toLocaleString()} coins
            </div>
          </div>
          <div className="text-right font-mono font-extrabold text-[#0E251C] shrink-0">
            {formatPeso(summary.openingCashOnHand, false)}
          </div>
        </div>

        {summary.rows.map((row) => {
          const isOutflow = row.amount < 0;
          return (
            <div key={row.id} className="p-3 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-[#0E251C] truncate">{row.title}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {row.date} · Bal {formatPeso(row.runningBalance, false)}
                </div>
              </div>
              <div className="flex items-center space-x-1.5 shrink-0">
                <span
                  className={`font-mono font-bold ${
                    isOutflow ? 'text-[#B46924]' : 'text-emerald-700'
                  }`}
                >
                  {isOutflow
                    ? `-${formatPeso(Math.abs(row.amount), false)}`
                    : `+${formatPeso(row.amount, false)}`}
                </span>
                {isAdmin && onUpdateSemesterTransparency && variant === 'full' && (
                  <button
                    type="button"
                    onClick={() => handleRemoveEntry(row.id, row.title)}
                    aria-label={`Remove ${row.title}`}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cash Flow Cascade Table (Desktop & Print) */}
      <div className="hidden sm:block print:block border border-[#173D2F]/15 rounded-2xl overflow-x-auto bg-white">
        <table className="w-full text-left text-xs border-collapse min-w-[540px]">
          <thead>
            <tr className="bg-[#EFECE3] border-b border-[#173D2F]/10 text-[#173D2F] font-bold uppercase tracking-wider text-[10px]">
              <th scope="col" className="py-2.5 px-3.5">Date</th>
              <th scope="col" className="py-2.5 px-3.5">Particulars</th>
              <th scope="col" className="py-2.5 px-3.5 text-right">Cash Change</th>
              <th scope="col" className="py-2.5 px-3.5 text-right">Running Balance</th>
              {isAdmin && onUpdateSemesterTransparency && variant === 'full' && (
                <th scope="col" className="py-2.5 px-3 text-right no-print w-10">
                  <span className="sr-only">Remove</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-[#F6F3EC]/70">
              <td className="py-2.5 px-3.5 font-mono text-[#173D2F]/75 whitespace-nowrap">
                {semesterTransparency.asOfOpeningDate}
              </td>
              <td className="py-2.5 px-3.5">
                <div className="font-bold text-[#0E251C]">Opening Money Cash on Hand</div>
                <div className="text-[11px] text-[#173D2F]/65">
                  Starting store operating cash (+{' '}
                  {formatPeso(semesterTransparency.pastCounterCoins, false)} coins from past counter)
                </div>
              </td>
              <td className="py-2.5 px-3.5 text-right font-mono font-bold text-[#173D2F]">
                +{formatPeso(summary.openingCashOnHand, false)}
              </td>
              <td className="py-2.5 px-3.5 text-right font-mono font-extrabold text-[#0E251C]">
                {formatPeso(summary.openingCashOnHand, false)}
              </td>
              {isAdmin && onUpdateSemesterTransparency && variant === 'full' && (
                <td className="py-2.5 px-3 no-print" />
              )}
            </tr>

            {summary.rows.map((row) => {
              const isOutflow = row.amount < 0;
              return (
                <tr key={row.id} className="hover:bg-[#F6F3EC]/45 transition">
                  <td className="py-2.5 px-3.5 font-mono text-slate-600 whitespace-nowrap">
                    {row.date}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <div className="font-bold text-[#0E251C]">{row.title}</div>
                    {row.note && (
                      <div className="text-[11px] text-[#173D2F]/65">{row.note}</div>
                    )}
                  </td>
                  <td
                    className={`py-2.5 px-3.5 text-right font-mono font-bold whitespace-nowrap ${
                      isOutflow ? 'text-[#B46924]' : 'text-emerald-700'
                    }`}
                  >
                    {isOutflow
                      ? `-${formatPeso(Math.abs(row.amount), false)}`
                      : `+${formatPeso(row.amount, false)}`}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono font-extrabold text-[#0E251C] whitespace-nowrap">
                    {formatPeso(row.runningBalance, false)}
                  </td>
                  {isAdmin && onUpdateSemesterTransparency && variant === 'full' && (
                    <td className="py-2.5 px-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() => handleRemoveEntry(row.id, row.title)}
                        aria-label={`Remove ${row.title}`}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom 2-Column 11/30/26 Reconciliation & Cash Count Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: 11/30 Physical Cash on Hand */}
        <div className="p-4 rounded-2xl bg-[#EFECE3]/65 border border-[#173D2F]/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Banknote className="w-4 h-4 text-[#173D2F]" />
              <h3 className="font-extrabold text-[#0E251C]">
                Current Cash on Hand ({semesterTransparency.asOfClosingDate})
              </h3>
            </div>
            <span className="font-mono font-black text-[#173D2F] text-sm">
              {formatPeso(summary.totalCashOnHandClosing, false)}
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[#173D2F]/80">
              <span>Cash Envelopes ({counterBundles.map((b) => b.amount.toLocaleString()).join(' + ')})</span>
              <span className="font-mono font-bold text-[#0E251C]">
                {formatPeso(summary.cashBundlesCounterSubtotal, false)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#173D2F]/80">
              <span>
                Additional Packs / Coins ({reserveBundles.map((b) => b.amount.toLocaleString()).join(' + ')})
              </span>
              <span className="font-mono font-bold text-emerald-700">
                +{formatPeso(summary.cashBundlesReserveSubtotal, false)}
              </span>
            </div>
            <div className="border-t border-[#173D2F]/15 pt-1.5 flex items-center justify-between font-extrabold text-[#0E251C]">
              <span>Total Physical Cash on Hand</span>
              <span className="font-mono">{formatPeso(summary.totalCashOnHandClosing, false)}</span>
            </div>
          </div>
        </div>

        {/* Right: 11/30 Debt Settlements & Remaining Snapshot */}
        <div className="p-4 rounded-2xl bg-[#F6ECE0]/55 border border-[#B46924]/25 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-4 h-4 text-[#B46924]" />
              <h3 className="font-extrabold text-[#0E251C]">
                11/30/26 Collections &amp; Remaining Debt
              </h3>
            </div>
            {summary.drinksNetProfit !== 0 && (
              <span className="font-mono font-bold text-emerald-700">
                Drinks Net: +{formatPeso(summary.drinksNetProfit, false)}
              </span>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[#173D2F]/80">
              <span>
                11/30 Debt Settlements (Curr{' '}
                {formatPeso(semesterTransparency.collectionsAsOfNov30.currentDebtSettled, false)} + Past{' '}
                {formatPeso(semesterTransparency.collectionsAsOfNov30.pastDebtSettled, false)})
              </span>
              <span className="font-mono font-bold text-emerald-700">
                {formatPeso(summary.collectionsCombined, false)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#173D2F]/80">
              <span>Past Semester Debt Remaining (11/30/26)</span>
              <span className="font-mono font-bold text-[#B46924]">
                {formatPeso(semesterTransparency.debtRemainingNov30.pastSemesterRemaining, false)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#173D2F]/80">
              <span>Present Semester Debt Remaining (11/30/26)</span>
              <span className="font-mono font-bold text-[#0E251C]">
                {formatPeso(semesterTransparency.debtRemainingNov30.presentSemesterRemaining, false)}
              </span>
            </div>
            <div className="border-t border-[#B46924]/25 pt-1.5 flex items-center justify-between font-extrabold text-[#0E251C]">
              <span>Combined Remaining Receivables (11/30/26)</span>
              <span className="font-mono">
                {formatPeso(summary.totalDebtRemainingClosing, false)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
