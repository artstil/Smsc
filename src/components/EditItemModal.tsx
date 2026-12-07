import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { StoreItem, CategoryType } from '../types/canteen';

interface EditItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: StoreItem | null;
  onSaveItem: (itemData: Omit<StoreItem, 'id'>, existingId?: string) => void;
}

export const EditItemModal: React.FC<EditItemModalProps> = ({
  isOpen,
  onClose,
  item,
  onSaveItem,
}) => {
  const [name, setName] = useState(item?.name || '');
  const [category, setCategory] = useState<Exclude<CategoryType, 'All'>>(
    item?.category || 'Soft Drinks'
  );
  const [description, setDescription] = useState(item?.description || '');
  const [price, setPrice] = useState(item?.price.toString() || '20');
  const [stock, setStock] = useState(item?.stock.toString() || '20');
  const [icon, setIcon] = useState(item?.icon || '🍊');

  useEffect(() => {
    if (!isOpen) return;
    if (item) {
      setName(item.name);
      setCategory(item.category);
      setDescription(item.description);
      setPrice(item.price.toString());
      setStock(item.stock.toString());
      setIcon(item.icon);
    } else {
      setName('');
      setCategory('Soft Drinks');
      setDescription('');
      setPrice('20');
      setStock('20');
      setIcon('🍊');
    }
  }, [item, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSaveItem(
      {
        name: name.trim(),
        category,
        description: description.trim() || 'Store item',
        price: parseFloat(price) || 20,
        stock: parseInt(stock, 10) || 0,
        icon: icon || '📦',
      },
      item?.id
    );

    onClose();
  };

  const sampleIcons = ['🍊', '🍎', '🥤', '🍋', '🍼', '🚰', '🍵', '🍓', '🍫', '🥔', '🌾', '🌽', '🧁', '🍪', '🍘', '🍜', '🍲', '🐟', '🍦', '🍨', '🍧', '☕', '🥛'];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 flex items-center justify-between border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">
            {item ? 'Edit Store Item' : 'Add New Store Item'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label htmlFor="edit-item-icon" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Icon Emoji
            </label>
            <div className="flex items-center space-x-2">
              <input
                id="edit-item-icon"
                type="text"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-12 h-10 text-center text-xl bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex flex-wrap gap-1 max-w-[220px]">
                {sampleIcons.slice(0, 10).map((emo) => (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => setIcon(emo)}
                    className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-sm"
                  >
                    {emo}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="edit-item-name" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Item Name *
            </label>
            <input
              id="edit-item-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Royal Tru-Orange"
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="edit-item-category" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Category
            </label>
            <select
              id="edit-item-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
            >
              <option value="Soft Drinks">Soft Drinks</option>
              <option value="Bottled Drinks">Bottled Drinks</option>
              <option value="Chichirya">Chichirya</option>
              <option value="Sweets & Cupcakes">Sweets &amp; Cupcakes</option>
              <option value="Canned Goods & Noodles">Canned Goods &amp; Noodles</option>
              <option value="Powdered Sachets">Powdered Sachets</option>
              <option value="Ice Cream Products">Ice Cream Products</option>
            </select>
          </div>

          <div>
            <label htmlFor="edit-item-desc" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Description
            </label>
            <input
              id="edit-item-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Glass Bottle Soda 237ml"
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-item-price" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Price (PHP)
              </label>
              <input
                id="edit-item-price"
                type="number"
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full py-2 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="edit-item-stock" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Stock Count
              </label>
              <input
                id="edit-item-stock"
                type="number"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full py-2 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none text-slate-900"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-[#143d2b] hover:bg-[#1b4e38] rounded-xl shadow-sm transition"
            >
              Save Item
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
