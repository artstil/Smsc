import React, { useState } from 'react';
import { X, Coins, CheckSquare, Square, AlertCircle } from 'lucide-react';
import { Seminarian } from '../types/ledger';
import { formatPHP } from '../utils/ledgerUtils';

interface BatchDisburseModalProps {
  isOpen: boolean;
  onClose: () => void;
  seminarians: Seminarian[];
  weekIdentifier: string;
  onConfirmBatchDisburse: (selectedIds: string[], defaultAmount: number, description: string) => void;
}

export const BatchDisburseModal: React.FC<BatchDisburseModalProps> = ({
  isOpen,
  onClose,
  seminarians,
  weekIdentifier,
  onConfirmBatchDisburse,
}) => {
  if (!isOpen) return null;

  const [selectedIds, setSelectedIds] = useState<string[]>(seminarians.map((s) => s.id));
  const [useCustomAmount, setUseCustomAmount] = useState<boolean>(false);
  const [uniformAmount, setUniformAmount] = useState<string>('200');
  const [description, setDescription] = useState<string>('Weekly Formation Stipend / Pocket Allowance');
  const [error, setError] = useState<string>('');

  const toggleAll = () => {
    if (selectedIds.length === seminarians.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(seminarians.map((s) => s.id));
    }
  };

  const toggleOne = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleConfirm = () => {
    if (selectedIds.length === 0) {
      setError('Please select at least one seminarian to receive the allowance.');
      return;
    }
    const amt = parseFloat(uniformAmount);
    if (isNaN(amt) || amt <= 0) {
      setError('Please enter a valid amount.');
      return;
    }

    onConfirmBatchDisburse(selectedIds, amt, description.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/30">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Batch Weekly Allowance Disbursement</h2>
              <p className="text-xs text-slate-400">Credit weekly stipends to seminarians for {weekIdentifier}</p>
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

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-lg flex items-center space-x-2 border border-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Amount settings */}
          <div>
            <label htmlFor="batch-disburse-amount" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Uniform Stipend Amount (PHP)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500 font-bold font-mono-numbers">
                ₱
              </span>
              <input
                id="batch-disburse-amount"
                type="number"
                value={uniformAmount}
                onChange={(e) => setUniformAmount(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-base font-bold font-mono-numbers bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Standard seminary stipend disbursed every Monday morning.
            </p>
          </div>

          <div>
            <label htmlFor="batch-disburse-particulars" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Description / Particulars
            </label>
            <input
              id="batch-disburse-particulars"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
            />
          </div>

          {/* Recipient Seminarian list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Recipients ({selectedIds.length} of {seminarians.length} selected)
              </span>
              <button
                type="button"
                onClick={toggleAll}
                className="text-xs text-amber-700 hover:text-amber-800 font-semibold"
              >
                {selectedIds.length === seminarians.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>

            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50">
              {seminarians.map((sem) => {
                const isSelected = selectedIds.includes(sem.id);
                return (
                  <div
                    key={sem.id}
                    onClick={() => toggleOne(sem.id)}
                    className="flex items-center justify-between p-2.5 hover:bg-slate-100/80 cursor-pointer text-xs"
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="text-amber-600">
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 fill-amber-500 text-white" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">{sem.name}</span>
                        <span className="text-[11px] text-slate-500 ml-2">({sem.yearLevel})</span>
                      </div>
                    </div>
                    <span className="font-mono-numbers text-slate-500">
                      Quota: {formatPHP(sem.weeklyAllowanceQuota)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 rounded-lg shadow-sm transition"
            >
              Disburse to {selectedIds.length} Seminarians (Total: {formatPHP(selectedIds.length * (parseFloat(uniformAmount) || 0))})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
