import React, { useState } from 'react';
import {
  X,
  Plus,
  Coins,
  BookOpen,
  Coffee,
  Sparkles,
  Check,
  AlertCircle,
} from 'lucide-react';
import { Seminarian, TransactionCategory } from '../types/ledger';
import { generateVoucherRef, getWeekIdentifier, CATEGORY_LABELS } from '../utils/ledgerUtils';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  seminarians: Seminarian[];
  preselectedSeminarianId?: string;
  onAddTransaction: (transactionData: {
    seminarianId: string;
    date: string;
    type: 'credit' | 'debit';
    category: TransactionCategory;
    amount: number;
    description: string;
    voucherRef: string;
    authorizedBy: string;
    weekIdentifier: string;
  }) => void;
}

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  seminarians,
  preselectedSeminarianId,
  onAddTransaction,
}) => {
  if (!isOpen) return null;

  const [seminarianId, setSeminarianId] = useState<string>(
    preselectedSeminarianId || seminarians[0]?.id || ''
  );
  const [type, setType] = useState<'credit' | 'debit'>('debit');
  const [category, setCategory] = useState<TransactionCategory>('canteen');
  const [amount, setAmount] = useState<string>('24');
  const [description, setDescription] = useState<string>('Tuck shop snacks & merienda');
  const [date, setDate] = useState<string>('2026-11-11');
  const [voucherRef, setVoucherRef] = useState<string>(generateVoucherRef());
  const [authorizedBy, setAuthorizedBy] = useState<string>('Rev. Fr. Procurator');
  const [error, setError] = useState<string>('');

  const quickAmounts = [10, 16, 20, 40, 50, 100, 120, 200];

  const handleCategoryChange = (newCat: TransactionCategory) => {
    setCategory(newCat);
    if (newCat === 'allowance') {
      setType('credit');
      setDescription('Weekly Formation Stipend / Pocket Allowance');
      setAmount('200');
    } else if (newCat === 'canteen') {
      setType('debit');
      setDescription('Tuck shop afternoon merienda & coffee');
      setAmount('24');
    } else if (newCat === 'laundry') {
      setType('debit');
      setDescription('Seminary laundry machine tokens');
      setAmount('40');
    } else if (newCat === 'books') {
      setType('debit');
      setDescription('Photocopied philosophical readings & thesis module');
      setAmount('120');
    } else if (newCat === 'transpo') {
      setType('debit');
      setDescription('Pastoral ministry parish apostolate jeepney fare');
      setAmount('65');
    } else if (newCat === 'hygiene') {
      setType('debit');
      setDescription('Seminary barber service & toiletries');
      setAmount('90');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!description.trim()) {
      setError('Please provide a brief description or particulars.');
      return;
    }
    if (!seminarianId) {
      setError('Please select a seminarian.');
      return;
    }

    const weekId = getWeekIdentifier(date);

    onAddTransaction({
      seminarianId,
      date,
      type,
      category,
      amount: numAmount,
      description: description.trim(),
      voucherRef: voucherRef.trim() || generateVoucherRef(),
      authorizedBy: authorizedBy.trim() || 'Rev. Fr. Procurator',
      weekIdentifier: weekId,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/30">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Record Ledger Transaction</h2>
              <p className="text-xs text-slate-400">Post allowance credit or expense deduction</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-lg flex items-center space-x-2 border border-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Seminarian Selection */}
          <div>
            <label htmlFor="tx-seminarian-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Seminarian
            </label>
            <select
              id="tx-seminarian-select"
              value={seminarianId}
              onChange={(e) => setSeminarianId(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 font-medium"
            >
              {seminarians.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name} — {sem.yearLevel} ({sem.diocese})
                </option>
              ))}
            </select>
          </div>

          {/* Type Toggle: Debit vs Credit */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Entry Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('debit')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center space-x-2 transition ${
                  type === 'debit'
                    ? 'bg-rose-50 border-rose-400 text-rose-800 shadow-xs ring-1 ring-rose-400/30'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>Debit / Deduction (Expense)</span>
              </button>
              <button
                type="button"
                onClick={() => setType('credit')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border flex items-center justify-center space-x-2 transition ${
                  type === 'credit'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 shadow-xs ring-1 ring-emerald-400/30'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>Credit (Allowance / Top-up)</span>
              </button>
            </div>
          </div>

          {/* Category */}
          <div>
            <label htmlFor="tx-category-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Category
            </label>
            <select
              id="tx-category-select"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as TransactionCategory)}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
            >
              {Object.entries(CATEGORY_LABELS).map(([catKey, info]) => (
                <option key={catKey} value={catKey}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>

          {/* Amount (PHP) & Presets */}
          <div>
            <label htmlFor="tx-amount-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Amount (PHP)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500 font-bold font-mono-numbers">
                ₱
              </span>
              <input
                id="tx-amount-input"
                type="number"
                step="any"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full pl-8 pr-3 py-2 text-base font-bold font-mono-numbers bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
            {/* Quick preset chips */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(amt.toString())}
                  className={`text-[11px] font-mono-numbers px-2 py-0.5 rounded-md border transition ${
                    amount === amt.toString()
                      ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ₱{amt}
                </button>
              ))}
            </div>
          </div>

          {/* Particulars / Description */}
          <div>
            <label htmlFor="tx-description-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Particulars / Description
            </label>
            <input
              id="tx-description-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Afternoon tuck shop snacks, Metaphysics readings..."
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
            />
          </div>

          {/* Date & Voucher Ref */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-date-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Date
              </label>
              <input
                id="tx-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 font-mono-numbers"
              />
            </div>
            <div>
              <label htmlFor="tx-voucher-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Voucher Ref #
              </label>
              <input
                id="tx-voucher-input"
                type="text"
                value={voucherRef}
                onChange={(e) => setVoucherRef(e.target.value)}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 font-mono-numbers"
              />
            </div>
          </div>

          {/* Authorized By */}
          <div>
            <label htmlFor="tx-authorized-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Authorized By
            </label>
            <input
              id="tx-authorized-input"
              type="text"
              value={authorizedBy}
              onChange={(e) => setAuthorizedBy(e.target.value)}
              placeholder="Rev. Fr. Procurator / House Prefect"
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 rounded-lg shadow-sm transition"
            >
              Record Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
