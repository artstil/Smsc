import React from 'react';
import { X, Printer, CheckCircle, ShieldCheck } from 'lucide-react';
import { Seminarian, Transaction } from '../types/ledger';
import { formatPHP, CATEGORY_LABELS } from '../utils/ledgerUtils';

interface PrintVoucherModalProps {
  seminarian: Seminarian | null;
  transactions: Transaction[];
  weekLabel: string;
  dateRange: string;
  onClose: () => void;
}

export const PrintVoucherModal: React.FC<PrintVoucherModalProps> = ({
  seminarian,
  transactions,
  weekLabel,
  dateRange,
  onClose,
}) => {
  if (!seminarian) return null;

  const semTxs = transactions.filter((tx) => tx.seminarianId === seminarian.id);
  let totalCredits = 0;
  let totalDebits = 0;

  semTxs.forEach((tx) => {
    if (tx.type === 'credit') totalCredits += tx.amount;
    else totalDebits += tx.amount;
  });

  const netWeeklyTotal = totalCredits - totalDebits;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-3xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Modal Toolbar (hidden when printing) */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between no-print">
          <div className="flex items-center space-x-2">
            <Printer className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Printable Seminary Voucher &amp; Statement
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Document</span>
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

        {/* The Printable Certificate / Voucher Container */}
        <div className="p-8 overflow-y-auto flex-1 bg-white text-slate-900 print-card" id="printable-voucher">
          {/* Header */}
          <div className="text-center pb-6 border-b-2 border-slate-900 relative">
            <div className="w-12 h-12 mx-auto mb-2 rounded-full border-2 border-slate-900 flex items-center justify-center font-serif-header text-xl font-black">
              ☩
            </div>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">
              Archdiocese of Cebu • Catholic Seminary Procuracy
            </div>
            <h1 className="text-xl sm:text-2xl font-serif-header font-bold text-slate-950 tracking-wide mt-1">
              SEMINARIO MAYOR DE SAN CARLOS
            </h1>
            <div className="text-xs font-semibold text-slate-700 uppercase tracking-widest mt-0.5">
              Office of the Procurator &amp; Treasurer • Allowance Disbursement Slip
            </div>
            <div className="mt-2 inline-flex items-center space-x-2 text-xs font-mono-numbers bg-slate-100 px-3 py-1 rounded border border-slate-300">
              <span>{weekLabel}</span>
              <span>•</span>
              <span>{dateRange}</span>
            </div>
          </div>

          {/* Seminarian Info Box */}
          <div className="grid grid-cols-2 gap-4 py-5 border-b border-slate-200 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Seminarian Name
              </span>
              <div className="text-base font-bold text-slate-950 font-serif-header mt-0.5">
                {seminarian.name}
              </div>
              <div className="text-slate-600 mt-0.5">
                {seminarian.yearLevel} • {seminarian.stage}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Seminary Records
              </span>
              <div className="font-mono-numbers font-bold text-slate-900 mt-0.5">
                ID: {seminarian.studentId}
              </div>
              <div className="text-slate-600 mt-0.5">
                {seminarian.diocese} • {seminarian.roomNumber}
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="py-5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
              Itemized Weekly Transactions &amp; Deductions
            </div>
            <table className="w-full text-left text-xs border border-slate-300 border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 font-bold text-slate-700">
                  <th scope="col" className="py-2 px-3">Date</th>
                  <th scope="col" className="py-2 px-3">Ref #</th>
                  <th scope="col" className="py-2 px-3">Category</th>
                  <th scope="col" className="py-2 px-3">Particulars</th>
                  <th scope="col" className="py-2 px-3 text-right">Debit (-)</th>
                  <th scope="col" className="py-2 px-3 text-right">Credit (+)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {semTxs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 px-3 font-mono-numbers text-slate-600">{tx.date}</td>
                    <td className="py-2 px-3 font-mono-numbers font-medium text-slate-800">{tx.voucherRef}</td>
                    <td className="py-2 px-3 uppercase text-[10px] font-semibold text-slate-700">
                      {CATEGORY_LABELS[tx.category]?.label || tx.category}
                    </td>
                    <td className="py-2 px-3 text-slate-900">{tx.description}</td>
                    <td className="py-2 px-3 text-right font-mono-numbers text-rose-800">
                      {tx.type === 'debit' ? formatPHP(tx.amount) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-numbers text-emerald-800 font-medium">
                      {tx.type === 'credit' ? formatPHP(tx.amount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-300 font-semibold text-slate-800">
                  <td colSpan={4} className="py-2 px-3 text-right">Subtotals:</td>
                  <td className="py-2 px-3 text-right font-mono-numbers text-rose-800">
                    -{formatPHP(totalDebits)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-numbers text-emerald-800">
                    +{formatPHP(totalCredits)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Grand Total Net Box */}
          <div className="my-4 p-4 rounded-xl bg-slate-50 border-2 border-slate-900 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Weekly Total Payout / Net Balance (PHP)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Amount payable in Philippine Peso (PHP)
              </div>
            </div>
            <div className="text-3xl font-black font-mono-numbers text-slate-950">
              {formatPHP(netWeeklyTotal)}
            </div>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-10 mt-6 border-t border-slate-300 text-xs text-center">
            <div>
              <div className="border-b border-slate-900 pb-1 mb-1 font-semibold text-slate-950">
                {seminarian.name}
              </div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                Seminarian Signature &amp; Acknowledgment
              </div>
            </div>
            <div>
              <div className="border-b border-slate-900 pb-1 mb-1 font-semibold text-slate-950">
                Rev. Fr. Procurator / Treasurer
              </div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                Approved &amp; Certified for Disbursement
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
