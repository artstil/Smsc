import React, { useMemo, useState } from 'react';
import { X, Printer, FileDown } from 'lucide-react';
import type {
  CohortDebtEntry,
  CohortGroup,
  Member,
  OrderTransaction,
  SemesterTransparencyState,
  SettlementRecord,
} from '../types/canteen';
import {
  buildTransparencyReportSummary,
  calculateSemesterTransparencySummary,
  formatPeso,
  getAuditStandingStatus,
} from '../utils/canteenUtils';
import { downloadTransparencyPDF } from '../utils/pdfGenerator';

interface TransparencyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  semesterTransparency: SemesterTransparencyState;
  onRecordDownload?: () => void;
}

export const TransparencyReportModal: React.FC<TransparencyReportModalProps> = ({
  isOpen,
  onClose,
  members,
  orders,
  settlements,
  pastSemesterLedger,
  semesterTransparency,
  onRecordDownload,
}) => {
  const [includeAllMembers, setIncludeAllMembers] = useState(false);

  const report = useMemo(
    () => buildTransparencyReportSummary(members, orders, settlements, pastSemesterLedger),
    [members, orders, settlements, pastSemesterLedger]
  );

  const semesterSummary = useMemo(
    () => calculateSemesterTransparencySummary(semesterTransparency),
    [semesterTransparency]
  );

  if (!isOpen) return null;

  const rosterRows = includeAllMembers
    ? [...members].sort((a, b) => b.lifetimeDebt - a.lifetimeDebt)
    : report.debtors;

  const handleDownloadPdf = () => {
    downloadTransparencyPDF({
      members,
      orders,
      settlements,
      pastSemesterLedger,
      semesterTransparency,
    });
    onRecordDownload?.();
  };

  const handlePrintPdf = () => {
    onRecordDownload?.();
    window.print();
  };

  const generatedStamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Modal Controls */}
        <div className="p-4 bg-[#173D2F] text-white flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center space-x-2">
            <FileDown className="w-4 h-4 text-emerald-300" />
            <span className="text-xs font-bold uppercase tracking-wider">
              SMSC Community Transparency Report (PDF)
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setIncludeAllMembers((v) => !v)}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-semibold transition whitespace-nowrap"
            >
              {includeAllMembers
                ? `Active Only (${report.debtors.length})`
                : `Include Cleared (${members.length})`}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 bg-[#B46924] hover:bg-[#99571B] text-white rounded-lg text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap shadow-xs"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-semibold transition flex items-center space-x-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transparency PDF report"
              className="p-1.5 text-emerald-100 hover:text-white rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-6 text-slate-900"
          id="transparency-pdf-body"
        >
          {/* Official Header */}
          <div className="text-center border-b border-slate-200 pb-4">
            <img
              src="/assets/aistudio/ledger_seal_emblem_1795147179591_40681860.jpg"
              alt="SMSC Seal"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover mx-auto mb-2 border border-[#B46924]/30"
            />
            <h2 className="text-xl font-bold font-serif-header tracking-wide">
              SEMINARIO MAYOR DE SAN CARLOS
            </h2>
            <p className="text-xs text-slate-600 uppercase tracking-widest mt-0.5">
              Community Canteen · Official Financial Transparency &amp; Reconciliation Report
            </p>
            <div className="text-xs text-slate-500 font-mono mt-1">
              Generated {generatedStamp} · {members.length} Registered Accounts ·{' '}
              {orders.length} Logged Chits · {settlements.length} Cash Settlements
            </div>
          </div>

          {/* 4 Reconciliation KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Current Unpaid Chits</span>
              <div className="text-base font-black font-mono text-slate-900 mt-0.5">
                {formatPeso(
                  report.reconciliation.currentStoreUnpaid +
                    report.reconciliation.currentIceCreamUnpaid
                )}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {report.reconciliation.activeCurrentBalanceCount} active accounts
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Past Sem Remaining</span>
              <div className="text-base font-black font-mono text-[#B46924] mt-0.5">
                {formatPeso(report.reconciliation.pastSemRemaining)}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {report.pastTotals.paidPercent.toFixed(1)}% of{' '}
                {formatPeso(report.reconciliation.pastSemOrig, false)}
              </div>
            </div>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
              <span className="text-[11px] font-bold text-emerald-800">Total Cash Settled</span>
              <div className="text-base font-black font-mono text-emerald-800 mt-0.5">
                {formatPeso(report.reconciliation.totalCashSettled)}
              </div>
              <div className="text-[10px] text-emerald-700 font-mono">
                {report.collectionRatePercent.toFixed(1)}% collection rate
              </div>
            </div>
            <div className="p-3 bg-[#173D2F] text-white rounded-xl">
              <span className="text-[11px] font-bold text-emerald-200">
                Community Debt Remaining
              </span>
              <div className="text-base font-black font-mono mt-0.5">
                {formatPeso(report.reconciliation.totalCommunityDebtRemaining)}
              </div>
              <div className="text-[10px] text-emerald-100/80 font-mono">
                Current + Past Semester
              </div>
            </div>
          </div>

          {/* Section 00: Current Semester Cash Flow & Nov 30 Cash Count */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                00. Current Semester Cash Flow ({semesterTransparency.asOfOpeningDate} –{' '}
                {semesterTransparency.asOfClosingDate})
              </h4>
              <span className="text-[11px] font-mono font-bold text-emerald-700">
                11/30 Cash on Hand: {formatPeso(semesterSummary.totalCashOnHandClosing, false)} ·
                Past Coins {formatPeso(semesterTransparency.pastCounterCoins, false)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[10px] uppercase">
                    <th className="py-1.5">Date</th>
                    <th className="py-1.5">Particulars</th>
                    <th className="py-1.5 text-right">Amount</th>
                    <th className="py-1.5 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-slate-50/70">
                    <td className="py-1.5 font-mono text-slate-500">
                      {semesterTransparency.asOfOpeningDate}
                    </td>
                    <td className="py-1.5 font-semibold text-slate-800">
                      Opening Money Cash on Hand (1st Sem Sheet:{' '}
                      {formatPeso(semesterTransparency.lastSemesterTotalDebt, false)})
                    </td>
                    <td className="py-1.5 text-right font-mono text-slate-700">
                      +{formatPeso(semesterSummary.openingCashOnHand, false)}
                    </td>
                    <td className="py-1.5 text-right font-mono font-bold">
                      {formatPeso(semesterSummary.openingCashOnHand, false)}
                    </td>
                  </tr>
                  {semesterSummary.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-1.5 font-mono text-slate-500">{row.date}</td>
                      <td className="py-1.5 font-semibold text-slate-800">
                        {row.title}
                        {row.note ? (
                          <span className="text-[10px] font-normal text-slate-500 ml-1.5">
                            ({row.note})
                          </span>
                        ) : null}
                      </td>
                      <td
                        className={`py-1.5 text-right font-mono font-semibold ${
                          row.amount < 0 ? 'text-[#B46924]' : 'text-emerald-700'
                        }`}
                      >
                        {row.amount < 0
                          ? `-${formatPeso(Math.abs(row.amount), false)}`
                          : `+${formatPeso(row.amount, false)}`}
                      </td>
                      <td className="py-1.5 text-right font-mono font-bold text-slate-900">
                        {formatPeso(row.runningBalance, false)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px] font-mono">
              <div className="p-2 rounded-lg bg-slate-50">
                <span className="text-slate-500 block">11/30 Debt Settled</span>
                <strong className="text-emerald-700">
                  {formatPeso(semesterTransparency.collectionsAsOfNov30.currentDebtSettled, false)} +{' '}
                  {formatPeso(semesterTransparency.collectionsAsOfNov30.pastDebtSettled, false)} ={' '}
                  {formatPeso(semesterSummary.collectionsCombined, false)}
                </strong>
              </div>
              <div className="p-2 rounded-lg bg-slate-50">
                <span className="text-slate-500 block">11/30 Cash Count</span>
                <strong className="text-slate-900">
                  {formatPeso(semesterSummary.cashBundlesCounterSubtotal, false)} +{' '}
                  {formatPeso(semesterSummary.cashBundlesReserveSubtotal, false)} ={' '}
                  {formatPeso(semesterSummary.totalCashOnHandClosing, false)}
                </strong>
              </div>
              <div className="p-2 rounded-lg bg-slate-50">
                <span className="text-slate-500 block">11/30 Debt Remaining</span>
                <strong className="text-[#B46924]">
                  Past {formatPeso(semesterTransparency.debtRemainingNov30.pastSemesterRemaining, false)} ·
                  Pres {formatPeso(semesterTransparency.debtRemainingNov30.presentSemesterRemaining, false)}
                </strong>
              </div>
            </div>
          </div>

          {/* Section 1: Category Sales Breakdown & Past Sem Cohorts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                01. Sales Revenue by Category ({formatPeso(report.totalSalesRevenue)})
              </h4>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[10px] uppercase">
                    <th className="py-1.5">Category</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Revenue</th>
                    <th className="py-1.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.categorySales.map((cat) => (
                    <tr key={cat.category}>
                      <td className="py-1.5 font-semibold text-slate-800">{cat.category}</td>
                      <td className="py-1.5 text-right font-mono text-slate-600">
                        {cat.itemCount}
                      </td>
                      <td className="py-1.5 text-right font-mono font-semibold">
                        {formatPeso(cat.revenue)}
                      </td>
                      <td className="py-1.5 text-right font-mono text-slate-500">
                        {cat.percentage.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                02. Past Semester Debt by Cohort (Nov 11 Ledger)
              </h4>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[10px] uppercase">
                    <th className="py-1.5">Cohort</th>
                    <th className="py-1.5 text-right">Orig</th>
                    <th className="py-1.5 text-right">Settled</th>
                    <th className="py-1.5 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(['Pre-Theo', 'CS 1', 'CS 2', 'CS 3', 'CS 4', 'Formators'] as CohortGroup[]).map(
                    (c) => {
                      const grp = report.pastTotals.byCohort[c];
                      return (
                        <tr key={c}>
                          <td className="py-1.5 font-semibold text-slate-800">
                            {c} ({grp.count})
                          </td>
                          <td className="py-1.5 text-right font-mono text-slate-600">
                            {formatPeso(grp.original, false)}
                          </td>
                          <td className="py-1.5 text-right font-mono text-emerald-700">
                            {formatPeso(grp.settled, false)}
                          </td>
                          <td className="py-1.5 text-right font-mono font-bold text-[#B46924]">
                            {formatPeso(grp.remaining, false)}
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Member Account Balances */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2 text-slate-700">
              03. Seminarian Balance Sheet ({rosterRows.length} accounts shown)
            </h4>
            <table className="w-full text-left text-xs border border-slate-200 border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-bold text-slate-600">
                  <th scope="col" className="py-2 px-3 w-8">#</th>
                  <th scope="col" className="py-2 px-3">Seminarian Name</th>
                  <th scope="col" className="py-2 px-3 text-right">7-Day Net</th>
                  <th scope="col" className="py-2 px-3 text-right">Store Bal</th>
                  <th scope="col" className="py-2 px-3 text-right">Total Balance</th>
                  <th scope="col" className="py-2 px-3 text-center">Standing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rosterRows.map((m, idx) => {
                  const st = getAuditStandingStatus(m.lifetimeDebt, m.creditLimit, 400);
                  return (
                    <tr key={m.id}>
                      <td className="py-1.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{m.name}</td>
                      <td
                        className={`py-1.5 px-3 text-right font-mono ${
                          m.weeklyTally < 0 ? 'text-emerald-700' : ''
                        }`}
                      >
                        {formatPeso(m.weeklyTally)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono text-slate-600">
                        {formatPeso(m.storeDebt ?? m.lifetimeDebt)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-bold">
                        {formatPeso(m.lifetimeDebt)}
                      </td>
                      <td className={`py-1.5 px-3 text-center font-semibold ${st.textClass}`}>
                        {st.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Signatories */}
          <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs">
            <div>
              <div className="border-b border-slate-300 pb-1 mb-1 font-semibold">
                Canteen Manager / In-Charge
              </div>
              <div className="text-[10px] text-slate-400 uppercase">Certified Correct</div>
            </div>
            <div>
              <div className="border-b border-slate-300 pb-1 mb-1 font-semibold">
                Rev. Fr. Procurator
              </div>
              <div className="text-[10px] text-slate-400 uppercase">Noted &amp; Approved</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
