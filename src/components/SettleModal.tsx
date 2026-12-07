import React, { useState, useEffect } from 'react';
import { X, CreditCard } from 'lucide-react';
import { motion } from 'motion/react';
import { FundType, Member } from '../types/canteen';
import { formatPeso } from '../utils/canteenUtils';

interface SettleModalProps {
  member: Member | null;
  onClose: () => void;
  onConfirmSettle: (memberId: string, amount: number, method: string, fund: FundType) => void;
}

export const SettleModal: React.FC<SettleModalProps> = ({
  member,
  onClose,
  onConfirmSettle,
}) => {
  const [amount, setAmount] = useState<string>('');
  const [method, setMethod] = useState<string>('Cash Payment');
  const [fund, setFund] = useState<FundType>('Store');

  useEffect(() => {
    if (member) {
      setAmount(member.lifetimeDebt.toString());
      setFund(
        (member.iceCreamDebt ?? 0) > 0 && (member.storeDebt ?? member.lifetimeDebt) === 0
          ? 'Ice Cream'
          : 'Store'
      );
    }
  }, [member]);

  if (!member) return null;

  const handleSettleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const settleAmt = parseFloat(amount);
    if (isNaN(settleAmt) || settleAmt <= 0) return;
    onConfirmSettle(member.id, settleAmt, method, fund);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden"
      >
        <div className="p-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-[#B46924] flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Settle Account Debt</h2>
              <p className="text-xs text-slate-500">Record cash or allowance payment</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settle modal"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSettleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 bg-[#F6F3EC] rounded-2xl border border-[#173D2F]/10 space-y-1">
            <span className="text-[11px] font-semibold text-[#173D2F]/65 block">
              Member Account
            </span>
            <div className="text-sm font-bold text-[#0E251C]">{member.name}</div>
            <div className="text-xs text-[#173D2F]/80 flex items-center justify-between pt-1">
              <span>Current Outstanding:</span>
              <strong className="text-[#0E251C] font-mono">
                {formatPeso(member.lifetimeDebt)}
              </strong>
            </div>
          </div>

          {/* Fund Selector */}
          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Apply Payment To</span>
            <div className="grid grid-cols-2 gap-2">
              {(['Store', 'Ice Cream'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFund(f)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    fund === f
                      ? 'bg-[#173D2F] text-white border-[#173D2F]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f} Fund
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="settle-amount-input"
                className="block text-xs font-bold text-slate-700"
              >
                Payment Amount (PHP)
              </label>
              <div className="flex items-center space-x-1">
                {[20, 50, 100].map(
                  (preset) =>
                    member.lifetimeDebt >= preset && (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmount(String(preset))}
                        className="text-[11px] font-mono font-bold text-[#173D2F] bg-[#EFECE3] px-2 py-0.5 rounded hover:bg-[#173D2F] hover:text-white transition"
                      >
                        ₱{preset}
                      </button>
                    )
                )}
                <button
                  type="button"
                  onClick={() => setAmount(Math.ceil(member.lifetimeDebt / 2).toString())}
                  className="text-[11px] font-bold text-[#173D2F] bg-[#EFECE3] px-2 py-0.5 rounded hover:bg-[#173D2F] hover:text-white transition"
                >
                  Half
                </button>
                <button
                  type="button"
                  onClick={() => setAmount(member.lifetimeDebt.toString())}
                  className="text-[11px] font-bold text-[#173D2F] bg-[#EFECE3] px-2 py-0.5 rounded hover:bg-[#173D2F] hover:text-white transition"
                >
                  Full
                </button>
              </div>
            </div>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center font-bold text-slate-400">
                ₱
              </span>
              <input
                id="settle-amount-input"
                type="number"
                step="any"
                min="1"
                max={member.lifetimeDebt}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-base font-bold font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settle-method-select"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Payment Method
            </label>
            <select
              id="settle-method-select"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
            >
              <option value="Cash Payment">Cash Payment (Over the Counter)</option>
              <option value="Seminary Allowance Deduction">Seminary Allowance Deduction</option>
              <option value="GCash / Bank Transfer">GCash / Online Transfer</option>
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-[#173D2F] hover:bg-[#2B664F] rounded-xl shadow-sm transition whitespace-nowrap"
            >
              Clear &amp; Settle Debt
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
