import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ArrowLeftRight,
  Search,
  Plus,
  Minus,
  CheckCircle2,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import type { Member, OrderTransaction, StoreItem } from '../types/canteen';
import { formatPeso } from '../utils/canteenUtils';

interface SwapOrderItemModalProps {
  order: OrderTransaction | null;
  initialItemIndex?: number;
  storeItems: StoreItem[];
  members: Member[];
  onClose: () => void;
  onConfirmSwap: (params: {
    orderId: string;
    itemIndex: number;
    newItemId: string;
    newQuantity: number;
    newMemberId?: string;
    note?: string;
  }) => Promise<void>;
}

const QUICK_REASONS = [
  'Customer changed item',
  'Wrong item tapped',
  'Wrong quantity',
  'Wrong buyer',
];

export const SwapOrderItemModal: React.FC<SwapOrderItemModalProps> = ({
  order,
  initialItemIndex = 0,
  storeItems,
  members,
  onClose,
  onConfirmSwap,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedNewItemId, setSelectedNewItemId] = useState<string>('');
  const [newQuantity, setNewQuantity] = useState<number>(1);
  const [newMemberId, setNewMemberId] = useState<string>('');
  const [showBuyerPicker, setShowBuyerPicker] = useState(false);
  const [note, setNote] = useState('Customer changed item');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!order) return;
    const safeIdx =
      initialItemIndex >= 0 && initialItemIndex < order.items.length ? initialItemIndex : 0;
    setSelectedIndex(safeIdx);
    const targetLine = order.items[safeIdx];
    const matchedCatalog = storeItems.find(
      (s) => s.name.trim().toLowerCase() === targetLine?.name.trim().toLowerCase()
    );
    setSelectedNewItemId(matchedCatalog?.id || storeItems.find((s) => s.stock > 0)?.id || '');
    setNewQuantity(targetLine?.quantity || 1);
    setNewMemberId(order.memberId);
    setSearchQuery('');
    setCategoryFilter('All');
    setShowBuyerPicker(false);
    setNote('Customer changed item');
    setErrorMsg(null);
  }, [order, initialItemIndex, storeItems]);

  const oldLine = order?.items[selectedIndex] || order?.items[0] || null;

  const oldCatalogItem = useMemo(() => {
    if (!oldLine) return null;
    return (
      storeItems.find(
        (s) => s.name.trim().toLowerCase() === oldLine.name.trim().toLowerCase()
      ) || null
    );
  }, [oldLine, storeItems]);

  const categories = useMemo(() => {
    const set = new Set(storeItems.map((s) => s.category));
    return ['All', ...Array.from(set)];
  }, [storeItems]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return storeItems
      .filter((item) => {
        if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
        const available =
          oldCatalogItem && oldCatalogItem.id === item.id
            ? item.stock + (oldLine?.quantity || 0)
            : item.stock;
        if (available <= 0) return false;
        if (q) {
          return (
            item.name.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        // Put same price or same category near the top for fast wrong-item swaps
        const oldPrice = oldLine?.price ?? 0;
        const aSamePrice = a.price === oldPrice ? 1 : 0;
        const bSamePrice = b.price === oldPrice ? 1 : 0;
        if (aSamePrice !== bSamePrice) return bSamePrice - aSamePrice;
        return (b.soldCount ?? 0) - (a.soldCount ?? 0);
      });
  }, [storeItems, searchQuery, categoryFilter, oldCatalogItem, oldLine]);

  const replacementItem = useMemo(
    () => storeItems.find((s) => s.id === selectedNewItemId) || null,
    [storeItems, selectedNewItemId]
  );

  const maxAvailableStock = useMemo(() => {
    if (!replacementItem) return 1;
    const isSame = oldCatalogItem && oldCatalogItem.id === replacementItem.id;
    return isSame ? replacementItem.stock + (oldLine?.quantity || 0) : replacementItem.stock;
  }, [replacementItem, oldCatalogItem, oldLine]);

  if (!order || !oldLine) return null;

  const oldLineTotal = oldLine.price * oldLine.quantity;
  const newLineTotal = replacementItem ? replacementItem.price * newQuantity : oldLineTotal;
  const lineDelta = newLineTotal - oldLineTotal;
  const newOrderTotal = order.totalAmount + lineDelta;
  const isSameExactSelection =
    oldCatalogItem?.id === replacementItem?.id &&
    newQuantity === oldLine.quantity &&
    newMemberId === order.memberId;

  const handleSelectLine = (idx: number) => {
    setSelectedIndex(idx);
    const line = order.items[idx];
    const match = storeItems.find(
      (s) => s.name.trim().toLowerCase() === line.name.trim().toLowerCase()
    );
    if (match) setSelectedNewItemId(match.id);
    setNewQuantity(line.quantity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacementItem) {
      setErrorMsg('Please select a replacement item.');
      return;
    }
    if (isSameExactSelection) {
      setErrorMsg('Select a different item, quantity, or buyer to swap.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onConfirmSwap({
        orderId: order.id,
        itemIndex: selectedIndex,
        newItemId: replacementItem.id,
        newQuantity,
        newMemberId: newMemberId !== order.memberId ? newMemberId : undefined,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete item swap.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0E251C]/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-[#FAF8F4] rounded-3xl shadow-2xl border border-[#173D2F]/15 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#173D2F] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                Fix / Swap Wrong Item
              </h3>
              <p className="text-[11px] text-emerald-100/80 font-mono truncate">
                Order #{order.id.slice(-6)} · {order.memberName} · {order.timestamp}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close swap modal"
            className="p-1.5 text-white/75 hover:text-white rounded-lg hover:bg-white/10 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Pick which item line in order if multiple */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#173D2F]">
                1. Original Item to Change ({order.items.length} line
                {order.items.length > 1 ? 's' : ''})
              </span>
              <button
                type="button"
                onClick={() => setShowBuyerPicker((v) => !v)}
                className="inline-flex items-center space-x-1 text-[11px] font-bold text-[#B46924] hover:text-[#0E251C]"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{showBuyerPicker ? 'Hide Buyer Fix' : 'Wrong Buyer?'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {order.items.map((line, idx) => (
                <button
                  key={`${line.name}-${idx}`}
                  type="button"
                  onClick={() => handleSelectLine(idx)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-xl border text-xs transition ${
                    selectedIndex === idx
                      ? 'bg-[#173D2F] text-white border-[#173D2F] font-bold shadow-xs'
                      : 'bg-white text-[#0E251C] border-[#173D2F]/15 hover:bg-[#EFECE3]'
                  }`}
                >
                  <span>{line.icon || '🛒'}</span>
                  <span>
                    {line.quantity}x {line.name}
                  </span>
                  <span className="font-mono opacity-80">
                    ({formatPeso(line.price * line.quantity, false)})
                  </span>
                </button>
              ))}
            </div>

            {showBuyerPicker && (
              <div className="p-3 rounded-xl bg-[#EFECE3]/80 border border-[#173D2F]/15 space-y-1.5">
                <label
                  htmlFor="swap-buyer-select"
                  className="block text-[11px] font-bold text-[#173D2F]"
                >
                  Reassign Order to Correct Seminarian
                </label>
                <select
                  id="swap-buyer-select"
                  value={newMemberId}
                  onChange={(e) => setNewMemberId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-lg text-[#0E251C] font-semibold"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (Bal: {formatPeso(m.lifetimeDebt, false)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step 2: Search & pick replacement item */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#173D2F]">
                2. Select Replacement Item
              </span>
              <span className="text-[11px] text-[#173D2F]/65">
                Same-price items sorted first · Stock auto-adjusts
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search replacement snack, soda, noodles, or ice cream..."
                  aria-label="Search replacement item"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter replacement category"
                className="px-3 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C] font-semibold"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-52 overflow-y-auto border border-[#173D2F]/15 rounded-2xl bg-white divide-y divide-slate-100">
              {filteredCatalog.map((item) => {
                const isSelected = item.id === selectedNewItemId;
                const unitDiff = item.price - oldLine.price;
                const available =
                  oldCatalogItem && oldCatalogItem.id === item.id
                    ? item.stock + oldLine.quantity
                    : item.stock;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedNewItemId(item.id);
                      const maxAvail =
                        oldCatalogItem && oldCatalogItem.id === item.id
                          ? item.stock + oldLine.quantity
                          : item.stock;
                      if (newQuantity > maxAvail) setNewQuantity(Math.max(1, maxAvail));
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                      isSelected ? 'bg-emerald-50/90' : 'hover:bg-[#F6F3EC]/70'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span className="text-lg shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0E251C] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#173D2F]/65">
                          {item.category} · <span className="font-mono">Stock: {available}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          unitDiff === 0
                            ? 'bg-slate-100 text-slate-600'
                            : unitDiff > 0
                            ? 'bg-amber-50 text-[#B46924]'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {unitDiff === 0
                          ? 'Same'
                          : unitDiff > 0
                          ? `+${formatPeso(unitDiff, false)}`
                          : formatPeso(unitDiff, false)}
                      </span>
                      <span className="font-mono text-xs font-black text-[#0E251C] w-12 text-right">
                        {formatPeso(item.price, false)}
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredCatalog.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  No in-stock items match your search.
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Quantity & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5 bg-white border border-[#173D2F]/15 rounded-xl p-3 flex items-center justify-between">
              <span className="text-xs font-bold text-[#173D2F]">Quantity</span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setNewQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease replacement quantity"
                  className="w-7 h-7 rounded-lg bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white flex items-center justify-center transition"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-7 text-center font-mono font-black text-sm text-[#0E251C]">
                  {newQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setNewQuantity((q) => Math.min(maxAvailableStock, q + 1))}
                  disabled={newQuantity >= maxAvailableStock}
                  aria-label="Increase replacement quantity"
                  className="w-7 h-7 rounded-lg bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white flex items-center justify-center transition disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {QUICK_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setNote(r)}
                    className={`px-2 py-1 text-[10px] font-bold rounded-md border transition ${
                      note === r
                        ? 'bg-[#173D2F] text-white border-[#173D2F]'
                        : 'bg-white text-[#173D2F]/75 border-[#173D2F]/15 hover:bg-[#EFECE3]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason / note (recorded in Admin Action Memory)"
                aria-label="Swap reason note"
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#173D2F]/15 rounded-lg text-[#0E251C]"
              />
            </div>
          </div>

          {/* Live Impact Summary */}
          <div className="rounded-2xl p-3.5 bg-[#EFECE3] border border-[#173D2F]/15 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-[#0E251C]">
              <span>
                {oldLine.quantity}x {oldLine.name} ({formatPeso(oldLineTotal, false)})
              </span>
              <span className="text-[#B46924] px-2">→</span>
              <span>
                {newQuantity}x {replacementItem?.name || '—'} ({formatPeso(newLineTotal, false)})
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#173D2F]/80 pt-1.5 border-t border-[#173D2F]/10">
              <span>
                Return +{oldLine.quantity} {oldLine.name} · Deduct -{newQuantity}{' '}
                {replacementItem?.name || ''}
              </span>
              <span
                className={`font-bold ${
                  lineDelta === 0
                    ? 'text-[#173D2F]'
                    : lineDelta > 0
                    ? 'text-[#B46924]'
                    : 'text-emerald-700'
                }`}
              >
                Order Total: {formatPeso(newOrderTotal)} (
                {lineDelta === 0
                  ? 'No change'
                  : lineDelta > 0
                  ? `+${formatPeso(lineDelta)}`
                  : `-${formatPeso(Math.abs(lineDelta))}`}
                )
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-[#173D2F] bg-white border border-[#173D2F]/15 rounded-xl hover:bg-[#EFECE3] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !replacementItem || isSameExactSelection}
              className="px-5 py-2.5 bg-[#173D2F] hover:bg-[#2B664F] disabled:opacity-45 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              <span>{submitting ? 'Swapping...' : 'Confirm Item Swap'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
