import React from 'react';
import { X, Printer } from 'lucide-react';
import { Seminarian, WeeklySummaryItem } from '../types/ledger';
import { formatPHP } from '../utils/ledgerUtils';

interface PrintBatchSummaryProps {
  seminarians: Seminarian[];
  weeklySummaries: WeeklySummaryItem[];
  weekLabel: string;
  dateRange: string;
  onClose: () => void;
}

export const PrintBatchSummary: React.FC<PrintBatchSummaryProps> = ({
  seminarians,
  weeklySummaries,
  weekLabel,
  dateRange,
  onClose,
}) => {
  const summaryMap = new Map<string, WeeklySummaryItem>();
  weeklySummaries.forEach((s) => summaryMap.set(s.seminarianId, s));

  let totalGrandCredits = 0;
  let totalGrandDebits = 0;
  let totalGrandNet = 0;

  weeklySummaries.forEach((s) => {
    totalGrandCredits += s.totalCredits;
    totalGrandDebits += s.totalDebits;
    totalGrandNet += s.weeklyTotal;
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-4xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Toolbar */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between no-print">
          <div className="flex items-center space-x-2">
            <Printer className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Official Seminary Weekly Master Payroll &amp; Allowance Sheet
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Master Sheet</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Master Sheet */}
        <div className="p-8 overflow-y-auto flex-1 bg-white text-slate-900 print-card" id="printable-master-sheet">
          <div className="text-center pb-5 border-b-2 border-slate-900">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">
              Archdiocese of Cebu • Catholic Seminary Procuracy
            </div>
            <h1 className="text-2xl font-serif-header font-bold text-slate-950 tracking-wide mt-1">
              SEMINARIO MAYOR DE SAN CARLOS
            </h1>
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-widest mt-0.5">
              Weekly Allowance &amp; Financial Ledger Master Sheet
            </div>
            <div className="mt-2 inline-flex items-center space-x-2 text-xs font-mono-numbers bg-slate-100 px-3 py-1 rounded border border-slate-300">
              <span>{weekLabel}</span>
              <span>•</span>
              <span>Period: {dateRange}</span>
            </div>
          </div>

          <div className="py-5">
            <table className="w-full text-left text-xs border border-slate-300 border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 font-bold text-slate-700">
                  <th scope="col" className="py-2.5 px-3">#</th>
                  <th scope="col" className="py-2.5 px-3">Seminarian Name</th>
                  <th scope="col" className="py-2.5 px-3">Stage &amp; Year</th>
                  <th scope="col" className="py-2.5 px-3">Diocese</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Stipend (+)</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Deductions (-)</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Weekly Total (PHP)</th>
                  <th scope="col" className="py-2.5 px-3 text-center">Signature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {seminarians.map((sem, index) => {
                  const summary = summaryMap.get(sem.id) || {
                    seminarianId: sem.id,
                    seminarianName: sem.name,
                    stage: sem.stage,
                    diocese: sem.diocese,
                    weeklyTotal: 0,
                    totalCredits: 0,
                    totalDebits: 0,
                    transactionCount: 0,
                  };

                  return (
                    <tr key={sem.id}>
                      <td className="py-2 px-3 font-mono-numbers text-slate-500">{index + 1}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{sem.name}</td>
                      <td className="py-2 px-3 text-slate-700">{sem.yearLevel}</td>
                      <td className="py-2 px-3 text-slate-600">{sem.diocese}</td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-emerald-800">
                        {formatPHP(summary.totalCredits)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-rose-800">
                        {formatPHP(summary.totalDebits)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers font-bold text-slate-950">
                        {formatPHP(summary.weeklyTotal)}
                      </td>
                      <td className="py-2 px-3 border-l border-slate-200 text-center text-[10px] text-slate-400">
                        _________________
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-950">
                  <td colSpan={4} className="py-2.5 px-3 text-right uppercase">Grand Totals:</td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers text-emerald-800">
                    +{formatPHP(totalGrandCredits)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers text-rose-800">
                    -{formatPHP(totalGrandDebits)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-numbers font-black text-slate-950 text-sm">
                    {formatPHP(totalGrandNet)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Audit Certification Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-10 mt-6 border-t border-slate-300 text-xs text-center">
            <div>
              <div className="border-b border-slate-900 pb-1 mb-1 font-semibold text-slate-950">
                Rev. Fr. Procurator / Seminary Treasurer
              </div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                Audited &amp; Prepared By
              </div>
            </div>
            <div>
              <div className="border-b border-slate-900 pb-1 mb-1 font-semibold text-slate-950">
                Very Rev. Fr. Rector
              </div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                Noted &amp; Approved by Rectorate
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
