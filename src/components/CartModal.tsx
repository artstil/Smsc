import React, { useState } from 'react';
import { X, Minus, Plus, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { CartItem, Member } from '../types/canteen';
import { formatPeso } from '../utils/canteenUtils';

interface CartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  selectedMember: Member;
  isSignedIn?: boolean;
  onUpdateQuantity: (itemId: string, newQty: number) => void;
  onCheckout: () => Promise<boolean | void>;
}

export const CartModal: React.FC<CartModalProps> = ({
  isOpen,
  onClose,
  cart,
  selectedMember,
  isSignedIn = false,
  onUpdateQuantity,
  onCheckout,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const totalCharge = cart.reduce((sum, i) => sum + i.item.price * i.quantity, 0);
  const projectedBalance = selectedMember.lifetimeDebt + totalCharge;
  const remainingHeadroom = selectedMember.creditLimit - projectedBalance;
  const exceedsLimit = projectedBalance >= selectedMember.creditLimit;
  const entersWarning = !exceedsLimit && projectedBalance >= 400;

  const handleCheckoutClick = async () => {
    setIsSubmitting(true);
    try {
      const ok = await onCheckout();
      if (ok !== false) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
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
          <h2 className="text-base font-bold text-slate-900">Your Cart</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[58vh] overflow-y-auto">
          {cart.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              Your cart is empty. Add items from the store catalog.
            </div>
          ) : (
            cart.map(({ item, quantity }) => (
              <div key={item.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#EFECE3]/70 flex items-center justify-center text-xl shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-slate-900 leading-tight truncate">
                      {item.name}
                    </h4>
                    <span className="text-xs font-mono text-slate-500">
                      {formatPeso(item.price, false)} each
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200/90 rounded-lg p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.id, quantity - 1)}
                    aria-label={`Decrease ${item.name} quantity`}
                    className="w-7 h-7 rounded-md hover:bg-white text-slate-700 flex items-center justify-center transition"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-xs font-mono font-bold text-slate-900 w-5 text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.id, quantity + 1)}
                    disabled={quantity >= item.stock}
                    aria-label={`Increase ${item.name} quantity`}
                    className="w-7 h-7 rounded-md hover:bg-white text-slate-700 flex items-center justify-center transition disabled:opacity-30"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 bg-[#F6F3EC]/80 border-t border-slate-100 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-slate-600">Total Account Charge</span>
                <p className="text-[11px] text-slate-500 truncate">
                  Billed to: <strong className="text-slate-900">{selectedMember.name}</strong>
                </p>
              </div>
              <span className="text-2xl font-black text-slate-900 font-mono shrink-0">
                {formatPeso(totalCharge, false)}
              </span>
            </div>

            <div
              className={`rounded-xl px-3 py-2 text-[11px] font-mono flex items-center justify-between gap-2 border ${
                exceedsLimit
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : entersWarning
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-white border-[#173D2F]/12 text-[#173D2F]'
              }`}
            >
              <span>
                After checkout: <strong>{formatPeso(projectedBalance)}</strong>
              </span>
              <span className="shrink-0">
                {exceedsLimit
                  ? `Limit ₱${selectedMember.creditLimit.toLocaleString()} reached`
                  : `Headroom: ${formatPeso(remainingHeadroom, false)}`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCheckoutClick}
              disabled={isSubmitting}
              className="w-full py-3.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-sm font-bold rounded-2xl shadow-lg transition flex items-center justify-center space-x-2 disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <span>
                  {isSignedIn
                    ? `Confirm Checkout (${formatPeso(totalCharge, false)})`
                    : `Sign in with Google to Checkout (${formatPeso(totalCharge, false)})`}
                </span>
              )}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
