import React, { useState } from 'react';
import { X, AlertTriangle, RotateCcw, ClipboardPaste } from 'lucide-react';

interface SyncPhotoAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmPhotoAuditSync: () => void;
  onApplyBulkPaste: (bulkText: string) => void;
}

export const SyncPhotoAuditModal: React.FC<SyncPhotoAuditModalProps> = ({
  isOpen,
  onClose,
  onConfirmPhotoAuditSync,
  onApplyBulkPaste,
}) => {
  const [mode, setMode] = useState<'photo' | 'paste'>('photo');
  const [pasteText, setPasteText] = useState('Royal Tru-Orange, 48\nSan Miguel Apple, 10\nYakult Bottle, 15');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-[#173D2F]/10 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-6 pb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 font-display tracking-tight">
              Sync Photo-Audited Stock?
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {mode === 'photo' ? (
                <>
                  This will <span className="font-bold text-rose-600">ERASE ALL CURRENT ITEMS</span> in the database and fully initialize the store inventory with the new catalog:
                </>
              ) : (
                'Paste comma-separated Item Name, Stock Count pairs to update existing inventory quantities.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stock sync modal"
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode toggle pill */}
        <div className="px-6 pb-3 flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setMode('photo')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full transition ${
              mode === 'photo'
                ? 'bg-[#173D2F] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Photo-Audited Catalog
          </button>
          <button
            type="button"
            onClick={() => setMode('paste')}
            className={`px-3 py-1 text-[11px] font-bold rounded-full transition flex items-center space-x-1 ${
              mode === 'paste'
                ? 'bg-[#173D2F] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>Paste Custom Stocks</span>
          </button>
        </div>

        {mode === 'photo' ? (
          <div className="px-6 pb-6 space-y-4">
            {/* Exact bullet summary card matching Screenshot_20261111_110955 */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 max-h-60 overflow-y-auto text-xs text-slate-700 leading-relaxed space-y-1.5">
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Bottled Drinks:</strong> Yakult (12), Mogu Mogu (2), White Milks (2), Pocari (3), Water (4), C2 (2), Vitamilk (3)</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Soft Drinks:</strong> Royal Glass (2), Red Horse Stallions (16), San Mig Apple (1)</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Canned Goods &amp; Noodles:</strong> Wow Ulam (6), Cup Noodles (5), Maggi Savor (1), 555 Fried Sardines (10 total)</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Sweets &amp; Cupcakes:</strong> Topps Sarap (1), Chocolate Bars/Wafers (8)</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Chichirya Snacks:</strong> Piattos, Chicharron Mang Juan, Oishi Prawn, Mr. Chips, Chippy BBQ, Boy Bawang, Tattoos</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Powdered Sachets:</strong> Milo (18), Bear Brand (8), Coffee (6)</p>
              </div>
              <div className="flex items-start space-x-2">
                <span className="text-slate-400">•</span>
                <p><strong className="text-slate-900">Ice Cream Products:</strong> Aice Sticks, Cones, Crispy Shaped Bars (372 total)</p>
              </div>
            </div>

            {/* Amber warning box matching Screenshot_20261111_110955 */}
            <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 text-xs text-amber-800 leading-relaxed flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <p>
                This preserves all Transaction history and Seminarian debt balances. It only replaces the item definitions and resets stocks to counted levels!
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-2xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmPhotoAuditSync();
                  onClose();
                }}
                className="py-3 px-4 bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-bold rounded-2xl shadow-md transition flex items-center justify-center space-x-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm Reset &amp; Sync</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="px-6 pb-6 space-y-4">
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={6}
              placeholder="Item Name, New Stock&#10;Yakult Bottle, 24"
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none text-slate-900"
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onClose}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-2xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyBulkPaste(pasteText);
                  onClose();
                }}
                className="py-3 px-4 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-2xl shadow-md transition"
              >
                Apply Stock Update
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
