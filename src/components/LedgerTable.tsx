import React from 'react';
import {
  FileText,
  Plus,
  Printer,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Sparkles,
  School,
  Building,
} from 'lucide-react';
import { Seminarian, WeeklySummaryItem } from '../types/ledger';
import { formatPHP } from '../utils/ledgerUtils';

interface LedgerTableProps {
  seminarians: Seminarian[];
  weeklySummaries: WeeklySummaryItem[];
  onSelectSeminarian: (id: string) => void;
  onAddTransactionForSeminarian: (id: string) => void;
  onPrintVoucherForSeminarian: (id: string) => void;
  searchHighlight?: string;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  seminarians,
  weeklySummaries,
  onSelectSeminarian,
  onAddTransactionForSeminarian,
  onPrintVoucherForSeminarian,
  searchHighlight = '',
}) => {
  const summaryMap = new Map<string, WeeklySummaryItem>();
  weeklySummaries.forEach((s) => summaryMap.set(s.seminarianId, s));

  if (seminarians.length === 0) {
    return (
      <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
          <School className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-800">No seminarians found</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          No records match your active search or filter criteria. Try clearing filters or search terms.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden mb-6">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <span>Seminarian Weekly Ledger</span>
            <span className="text-[11px] font-normal normal-case text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-full">
              {seminarians.length} entries
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any row to open the complete individual running ledger card and disbursement vouchers.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <th scope="col" className="py-3 px-4 sm:px-6">Seminarian Name</th>
              <th scope="col" className="py-3 px-4">Formation &amp; Diocese</th>
              <th scope="col" className="py-3 px-4 text-right">Stipend Credited</th>
              <th scope="col" className="py-3 px-4 text-right">Deductions</th>
              <th scope="col" className="py-3 px-4 sm:px-6 text-right">Weekly Total (PHP)</th>
              <th scope="col" className="py-3 px-4 text-center">Ledger Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {seminarians.map((sem) => {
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

              const isAdolfo = sem.name.toLowerCase().includes('adolfo');

              // Initials
              const names = sem.name.split(',');
              const lastName = names[0]?.trim() || '';
              const firstNames = names[1]?.trim() || '';
              const initials = `${firstNames[0] || ''}${lastName[0] || ''}`.toUpperCase();

              return (
                <tr
                  key={sem.id}
                  className={`hover:bg-amber-50/40 transition group cursor-pointer ${
                    isAdolfo ? 'bg-amber-50/20' : ''
                  }`}
                  onClick={() => onSelectSeminarian(sem.id)}
                >
                  {/* Seminarian Name & Details */}
                  <td className="py-3.5 px-4 sm:px-6">
                    <div className="flex items-center space-x-3">
                      <div
                        className={`w-9 h-9 rounded-full bg-gradient-to-tr ${
                          sem.avatarColor || 'from-amber-600 to-amber-800'
                        } text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0`}
                      >
                        {initials}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 group-hover:text-amber-800 transition">
                            {sem.name}
                          </span>
                          {isAdolfo && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                              Prompt Record
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2 text-xs text-slate-500 mt-0.5">
                          <span className="font-mono-numbers text-[11px] text-slate-500">{sem.studentId}</span>
                          <span>•</span>
                          <span>{sem.roomNumber}</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Formation & Diocese */}
                  <td className="py-3.5 px-4">
                    <div className="text-xs font-medium text-slate-800">
                      {sem.yearLevel}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                      <Building className="w-3 h-3 text-slate-400" />
                      <span>{sem.diocese}</span>
                    </div>
                  </td>

                  {/* Stipend Credited */}
                  <td className="py-3.5 px-4 text-right">
                    <span className="font-mono-numbers text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                      +{formatPHP(summary.totalCredits)}
                    </span>
                  </td>

                  {/* Deductions */}
                  <td className="py-3.5 px-4 text-right">
                    <span className="font-mono-numbers text-xs text-rose-700 bg-rose-50 px-2 py-1 rounded">
                      -{formatPHP(summary.totalDebits)}
                    </span>
                  </td>

                  {/* Weekly Total (PHP) */}
                  <td className="py-3.5 px-4 sm:px-6 text-right">
                    <div className="inline-flex flex-col items-end">
                      <span
                        className={`font-mono-numbers text-base font-extrabold px-2.5 py-1 rounded-lg border ${
                          summary.weeklyTotal >= 0
                            ? 'text-slate-900 bg-slate-100/80 border-slate-200'
                            : 'text-rose-700 bg-rose-50 border-rose-200'
                        } ${isAdolfo ? 'ring-2 ring-amber-400/60 bg-amber-100/60 font-black' : ''}`}
                      >
                        {formatPHP(summary.weeklyTotal)}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        {summary.transactionCount} transactions
                      </span>
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectSeminarian(sem.id)}
                        title="View Seminarian Ledger Card"
                        className="p-1.5 text-slate-600 hover:text-amber-800 hover:bg-amber-100/70 rounded-md transition"
                      >
                        <FileText className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddTransactionForSeminarian(sem.id)}
                        title="Add expense or credit"
                        className="p-1.5 text-slate-600 hover:text-emerald-800 hover:bg-emerald-100/70 rounded-md transition"
                      >
                        <Plus className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onPrintVoucherForSeminarian(sem.id)}
                        title="Print Weekly Allowance Voucher"
                        className="p-1.5 text-slate-600 hover:text-blue-800 hover:bg-blue-100/70 rounded-md transition"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
