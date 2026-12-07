import React from 'react';
import { X, Printer, Receipt, FileDown, ArrowLeftRight } from 'lucide-react';
import { OrderTransaction } from '../types/canteen';
import { formatPeso } from '../utils/canteenUtils';
import { downloadReceiptPDF } from '../utils/pdfGenerator';

interface ItemReceiptModalProps {
  order: OrderTransaction | null;
  onClose: () => void;
  canSwap?: boolean;
  onSwapOrder?: (order: OrderTransaction) => void;
  onRecordDownload?: (order: OrderTransaction) => void;
}

export const ItemReceiptModal: React.FC<ItemReceiptModalProps> = ({
  order,
  onClose,
  canSwap = true,
  onSwapOrder,
  onRecordDownload,
}) => {
  if (!order) return null;

  const handleDownloadReceipt = () => {
    downloadReceiptPDF(order);
    onRecordDownload?.(order);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between no-print">
          <div className="flex items-center space-x-2">
            <Receipt className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold uppercase tracking-wider">Canteen Chit Receipt</span>
          </div>
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={handleDownloadReceipt}
              title="Download Receipt PDF"
              aria-label="Download Receipt PDF"
              className="inline-flex items-center space-x-1 px-2.5 py-1 bg-[#B46924] hover:bg-[#99571B] text-white text-[11px] font-bold rounded-lg transition"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Print Receipt"
              aria-label="Print Receipt"
              className="p-1.5 text-slate-300 hover:text-white rounded-lg transition"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Receipt"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paper style slip */}
        <div className="p-6 text-center space-y-4">
          <div className="border-b-2 border-dashed border-slate-200 pb-4">
            <div className="w-10 h-10 rounded-full bg-slate-100 mx-auto mb-2 flex items-center justify-center font-bold text-slate-800">
              S
            </div>
            <h3 className="text-base font-black text-slate-900 tracking-tight">
              SMSC CANTEEN LEDGER
            </h3>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest mt-0.5">
              Seminario Mayor San Carlos Community
            </p>
            <div className="text-[11px] text-slate-400 font-mono mt-1">
              Order #{order.id.slice(-6)} • {order.timestamp}
            </div>
          </div>

          <div className="text-left text-xs space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Charged To:</span>
            <div className="font-bold text-slate-900">{order.memberName}</div>
          </div>

          <div className="border-t border-b border-dashed border-slate-200 py-3 text-xs space-y-2 text-left">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-800">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="text-[10px] text-slate-400 block font-mono">
                    @{formatPeso(item.price)} each
                  </span>
                </div>
                <span className="font-bold font-mono text-slate-900">
                  {formatPeso(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <span className="text-xs font-bold text-slate-700 uppercase">Total Chit:</span>
            <span className="text-xl font-black font-mono text-slate-950">
              {formatPeso(order.totalAmount)}
            </span>
          </div>

          {canSwap && onSwapOrder && (
            <div className="no-print pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwapOrder(order);
                }}
                className="w-full py-2 px-3 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-xs font-bold rounded-xl transition flex items-center justify-center space-x-1.5"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Wrong Item? Fix / Swap Item</span>
              </button>
            </div>
          )}

          <div className="pt-3 text-[10px] text-slate-400 text-center border-t border-slate-100">
            Recorded in SMSC Canteen Ledger • Thank you!
          </div>
        </div>
      </div>
    </div>
  );
};

