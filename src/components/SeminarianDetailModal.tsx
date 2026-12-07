import React from 'react';
import {
  X,
  Plus,
  Printer,
  Calendar,
  Building,
  Coins,
  FileText,
  CreditCard,
  Trash2,
  Receipt,
  User,
} from 'lucide-react';
import { Seminarian, Transaction } from '../types/ledger';
import { formatPHP, CATEGORY_LABELS } from '../utils/ledgerUtils';

interface SeminarianDetailModalProps {
  seminarian: Seminarian | null;
  transactions: Transaction[];
  onClose: () => void;
  onAddTransaction: (seminarianId: string) => void;
  onDeleteTransaction: (transactionId: string) => void;
  onPrintVoucher: (seminarianId: string) => void;
}

export const SeminarianDetailModal: React.FC<SeminarianDetailModalProps> = ({
  seminarian,
  transactions,
  onClose,
  onAddTransaction,
  onDeleteTransaction,
  onPrintVoucher,
}) => {
  if (!seminarian) return null;

  // Sort transactions by date descending
  const semTransactions = transactions
    .filter((tx) => tx.seminarianId === seminarian.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Calculate totals
  let totalCredits = 0;
  let totalDebits = 0;
  semTransactions.forEach((tx) => {
    if (tx.type === 'credit') totalCredits += tx.amount;
    else totalDebits += tx.amount;
  });
  const netBalance = totalCredits - totalDebits;

  // Compute running balance chronologically (oldest first)
  const chronological = [...semTransactions].reverse();
  let currentRunning = 0;
  const runningBalanceMap = new Map<string, number>();
  chronological.forEach((tx) => {
    if (tx.type === 'credit') currentRunning += tx.amount;
    else currentRunning -= tx.amount;
    runningBalanceMap.set(tx.id, currentRunning);
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-6 bg-slate-900 text-white flex items-start justify-between border-b border-slate-800">
          <div className="flex items-center space-x-4">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-tr ${
                seminarian.avatarColor || 'from-amber-600 to-amber-800'
              } text-white flex items-center justify-center font-bold text-lg shadow-md border border-white/20`}
            >
              {seminarian.name.split(',')[1]?.trim()[0] || ''}
              {seminarian.name.split(',')[0]?.trim()[0] || ''}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest text-amber-400 font-semibold">
                  Seminarian Ledger Card
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono-numbers bg-slate-800 text-slate-300 border border-slate-700">
                  {seminarian.studentId}
                </span>
              </div>
              <h2 className="text-xl font-bold text-white mt-0.5">{seminarian.name}</h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                <span className="text-slate-300">{seminarian.yearLevel}</span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  {seminarian.diocese}
                </span>
                <span>•</span>
                <span>{seminarian.roomNumber}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => onPrintVoucher(seminarian.id)}
              className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Voucher</span>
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

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50 border-b border-slate-200 px-6 py-3.5">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Weekly Allowance Total
            </span>
            <div className="text-2xl font-extrabold text-slate-900 font-mono-numbers mt-0.5">
              {formatPHP(netBalance)}
            </div>
          </div>
          <div className="sm:pl-6">
            <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
              Total Stipends Credited
            </span>
            <div className="text-lg font-bold text-emerald-700 font-mono-numbers mt-0.5">
              +{formatPHP(totalCredits)}
            </div>
          </div>
          <div className="sm:pl-6">
            <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider">
              Total Deductions / Expenses
            </span>
            <div className="text-lg font-bold text-rose-700 font-mono-numbers mt-0.5">
              -{formatPHP(totalDebits)}
            </div>
          </div>
        </div>

        {/* Modal Body: Transaction Ledger Table */}
        <div className="p-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Transaction History &amp; Vouchers
              </h3>
              <p className="text-xs text-slate-500">
                Detailed record of stipends, canteen merienda, books, laundry tokens and disbursements.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onAddTransaction(seminarian.id)}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Entry</span>
            </button>
          </div>

          {semTransactions.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl">
              <Receipt className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No transactions recorded</p>
              <p className="text-xs text-slate-500 mt-1">
                Use the "Record Entry" button to credit allowance or record a canteen/book expense.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider">
                    <th scope="col" className="py-2.5 px-3">Date</th>
                    <th scope="col" className="py-2.5 px-3">Ref #</th>
                    <th scope="col" className="py-2.5 px-3">Category</th>
                    <th scope="col" className="py-2.5 px-3">Particulars</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Debit (-)</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Credit (+)</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Balance</th>
                    <th scope="col" className="py-2.5 px-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {semTransactions.map((tx) => {
                    const cat = CATEGORY_LABELS[tx.category] || CATEGORY_LABELS.other;
                    const runningBal = runningBalanceMap.get(tx.id) ?? 0;

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2.5 px-3 font-mono-numbers text-slate-600 whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-2.5 px-3 font-mono-numbers font-medium text-slate-700 whitespace-nowrap">
                          {tx.voucherRef}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${cat.badge}`}
                          >
                            {cat.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 max-w-[200px] truncate" title={tx.description}>
                          {tx.description}
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            Auth: {tx.authorizedBy}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-numbers whitespace-nowrap">
                          {tx.type === 'debit' ? (
                            <span className="font-semibold text-rose-700">
                              -{formatPHP(tx.amount)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-numbers whitespace-nowrap">
                          {tx.type === 'credit' ? (
                            <span className="font-semibold text-emerald-700">
                              +{formatPHP(tx.amount)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-numbers font-bold text-slate-900 whitespace-nowrap">
                          {formatPHP(runningBal)}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            title="Delete transaction"
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Official record • Seminario Mayor San Carlos Procuracy
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-lg transition"
          >
            Close Ledger Card
          </button>
        </div>
      </div>
    </div>
  );
};
