import React, { useState, useMemo } from 'react';
import {
  User,
  ChevronDown,
  Search,
  Plus,
  Minus,
  ShoppingCart,
  CheckCircle,
  AlertTriangle,
  HelpCircle,
  X,
  Zap,
  Link2,
  CreditCard,
  LogIn,
  ArrowLeftRight,
  Receipt,
  HardDrive,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AppUserProfile,
  CartItem,
  CategoryType,
  DriveSyncConfig,
  FundType,
  ItemRequest,
  Member,
  OrderTransaction,
  SheetsSyncConfig,
  StoreItem,
} from '../types/canteen';
import { formatPeso, getAuditStandingStatus } from '../utils/canteenUtils';
import { isValidSheetsUrl } from '../utils/googleSheetsSync';

interface StoreTabProps {
  members: Member[];
  selectedMember: Member;
  onSelectMember: (member: Member) => void;
  onOpenAddMember: () => void;
  storeItems: StoreItem[];
  cart: CartItem[];
  onAddToCart: (item: StoreItem, qty?: number) => void;
  onQuickCheckoutItem: (item: StoreItem) => Promise<void>;
  onUpdateCartQuantity: (itemId: string, newQty: number) => void;
  onOpenCart: () => void;
  onDirectCheckout: () => Promise<boolean | void>;
  communityNotice: string;
  user: AppUserProfile | null;
  isAdmin: boolean;
  onSignInGoogle: () => void;
  onLinkMyMember: (memberId: string | null) => void;
  onOpenSettleModal: (member: Member) => void;
  onOpenMemberStatement?: (member: Member) => void;
  itemRequests?: ItemRequest[];
  onSubmitItemRequest?: (params: {
    memberName: string;
    itemName: string;
    notes: string;
  }) => Promise<boolean | void>;
  latestOrder?: OrderTransaction | null;
  onSwapOrder?: (order: OrderTransaction) => void;
  onOpenReceipt?: (order: OrderTransaction) => void;
  driveSyncConfig?: DriveSyncConfig | null;
  sheetsSyncConfig?: SheetsSyncConfig | null;
  isDriveBusy?: boolean;
  onSyncFromMasterDrive?: () => Promise<void> | void;
}

export const StoreTab: React.FC<StoreTabProps> = ({
  members,
  selectedMember,
  onSelectMember,
  onOpenAddMember,
  storeItems,
  cart,
  onAddToCart,
  onQuickCheckoutItem,
  onUpdateCartQuantity,
  onOpenCart,
  onDirectCheckout,
  communityNotice,
  user,
  isAdmin,
  onSignInGoogle,
  onLinkMyMember,
  onOpenSettleModal,
  onOpenMemberStatement,
  itemRequests = [],
  onSubmitItemRequest,
  latestOrder,
  onSwapOrder,
  onOpenReceipt,
  driveSyncConfig = null,
  sheetsSyncConfig = null,
  isDriveBusy = false,
  onSyncFromMasterDrive,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [fundFilter, setFundFilter] = useState<'All' | FundType>('All');
  const [selectedCategory, setSelectedCategory] = useState<CategoryType>('All');
  const [showGuide, setShowGuide] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [lastOrderDismissedId, setLastOrderDismissedId] = useState<string | null>(null);
  const [showFastPicks, setShowFastPicks] = useState(true);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqItemName, setReqItemName] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqBusy, setReqBusy] = useState(false);

  const categories: CategoryType[] = [
    'All',
    'Soft Drinks',
    'Bottled Drinks',
    'Chichirya',
    'Sweets & Cupcakes',
    'Canned Goods & Noodles',
    'Powdered Sachets',
    'Ice Cream Products',
  ];

  // Filter members in dropdown
  const filteredMembers = useMemo(
    () =>
      members.filter((m) =>
        m.name.toLowerCase().includes(memberSearch.toLowerCase())
      ),
    [members, memberSearch]
  );

  // Popular quick-picks (top 6 in-stock items by soldCount)
  const fastPicks = useMemo(() => {
    return [...storeItems]
      .filter((i) => i.stock > 0)
      .sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0))
      .slice(0, 6);
  }, [storeItems]);

  // Filter store items by fund, category, and search query
  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return storeItems.filter((item) => {
      const itemFund: FundType =
        item.fund || (item.category === 'Ice Cream Products' ? 'Ice Cream' : 'Store');
      if (fundFilter !== 'All' && itemFund !== fundFilter) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [storeItems, fundFilter, selectedCategory, itemSearch]);

  const cartQtyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cart) m.set(c.item.id, c.quantity);
    return m;
  }, [cart]);

  const totalCartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const totalCartPrice = cart.reduce((sum, i) => sum + i.item.price * i.quantity, 0);

  const linkedMember = useMemo(() => {
    if (!user?.linkedMemberId) return null;
    return members.find((m) => m.id === user.linkedMemberId) || null;
  }, [user, members]);

  const creditPercent = Math.min(
    100,
    Math.max(0, (selectedMember.lifetimeDebt / selectedMember.creditLimit) * 100)
  );
  const standing = getAuditStandingStatus(
    selectedMember.lifetimeDebt,
    selectedMember.creditLimit,
    400
  );

  const handleInstantBuy = async (item: StoreItem) => {
    setQuickBusyId(item.id);
    try {
      await onQuickCheckoutItem(item);
    } finally {
      setQuickBusyId(null);
    }
  };

  const outOfStockItems = useMemo(
    () => storeItems.filter((i) => i.stock <= 0).slice(0, 6),
    [storeItems]
  );

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitItemRequest || !reqItemName.trim()) return;
    setReqBusy(true);
    try {
      const ok = await onSubmitItemRequest({
        memberName: selectedMember.name,
        itemName: reqItemName.trim(),
        notes: reqNotes.trim(),
      });
      if (ok !== false) {
        setReqItemName('');
        setReqNotes('');
        setShowRequestForm(false);
      }
    } finally {
      setReqBusy(false);
    }
  };

  const showLastRecorded =
    latestOrder && latestOrder.id !== lastOrderDismissedId;

  return (
    <div className="space-y-3 sm:space-y-4 pb-28 md:pb-24">
      {/* Compact Dismissible Community Notice & Shared Drive Sync Strip */}
      <AnimatePresence>
        {!noticeDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-between gap-2 bg-[#F6ECE0] border border-[#B46924]/25 rounded-2xl px-3 sm:px-4 py-2 text-xs text-[#0E251C]"
          >
            <div className="flex items-center space-x-2 min-w-0">
              <span className="hidden sm:inline font-bold text-[#B46924] uppercase tracking-wider text-[11px] shrink-0">
                Notice:
              </span>
              <span className="font-medium truncate">
                {communityNotice || 'Welcome to SMSC Community Canteen'}
              </span>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              {sheetsSyncConfig && isValidSheetsUrl(sheetsSyncConfig.spreadsheetUrl) && (
                <a
                  href={sheetsSyncConfig.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open Live Google Sheet: ${sheetsSyncConfig.title}`}
                  className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-800 hover:text-[#0E251C] whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Live Sheet</span>
                </a>
              )}
              {driveSyncConfig && onSyncFromMasterDrive && (
                <button
                  type="button"
                  disabled={isDriveBusy}
                  onClick={() => onSyncFromMasterDrive()}
                  title={`Connected to Owner's Google Drive (${driveSyncConfig.ownerEmail})`}
                  className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-800 hover:text-[#0E251C] whitespace-nowrap disabled:opacity-60"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  <RefreshCw className={`w-3 h-3 ${isDriveBusy ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Drive Sync</span>
                </button>
              )}
              {!user && (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="hidden sm:inline-flex items-center space-x-1 text-xs font-bold text-[#B46924] hover:text-[#0E251C] whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Google Sync</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                aria-expanded={showGuide}
                aria-label={showGuide ? 'Hide Guide' : 'How to Use'}
                className="inline-flex items-center space-x-1 text-xs font-bold text-[#173D2F] hover:text-[#0E251C] whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{showGuide ? 'Hide Guide' : 'How to Use'}</span>
              </button>
              <button
                type="button"
                onClick={() => setNoticeDismissed(true)}
                aria-label="Hide notice banner"
                className="p-0.5 text-[#173D2F]/50 hover:text-[#0E251C] rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsible 3-Step Guide */}
      <AnimatePresence>
        {showGuide && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="glass-card rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs"
          >
            <div className="p-3 rounded-xl bg-[#EFECE3]/70">
              <div className="font-bold text-[#173D2F]">01. Sign In &amp; Pick Name</div>
              <p className="text-[#173D2F]/75 mt-1 leading-relaxed">
                Sign in with Google to sync across devices and link your seminarian profile.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#EFECE3]/70">
              <div className="font-bold text-[#173D2F]">02. 1-Tap Buy or +Cart</div>
              <p className="text-[#173D2F]/75 mt-1 leading-relaxed">
                Tap +Add, +2, or the lightning Quick Buy button to charge items in 1 tap.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#EFECE3]/70">
              <div className="font-bold text-[#173D2F]">03. Live Audit &amp; Install</div>
              <p className="text-[#173D2F]/75 mt-1 leading-relaxed">
                Install this app to your home screen for quick offline-ready counter access.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editorial Hero Banner (hidden on phones to save vertical space and keep focus on buying) */}
      <div className="hidden md:block relative rounded-3xl overflow-hidden border border-[#173D2F]/15 shadow-sm h-32">
        <img
          src="/assets/aistudio/hero_canteen_still_life_1795147180267_6c7a45be.jpg"
          alt="SMSC Community Canteen Pantry"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="relative z-10 h-full bg-gradient-to-r from-[#0E251C]/95 via-[#0E251C]/82 to-[#0E251C]/30 flex items-center justify-between gap-3 px-6">
          <div className="text-white space-y-1 max-w-md">
            <span className="text-[11px] font-semibold tracking-wider text-[#F6ECE0]/90 block">
              Seminario Mayor de San Carlos · {storeItems.length} Items
            </span>
            <h1 className="text-xl font-extrabold font-display tracking-tight">
              SMSC Store Ledger
            </h1>
            <p className="text-xs text-slate-100 leading-relaxed">
              Pick your seminarian account, tap Quick Buy or build your cart, and charge directly.
            </p>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {linkedMember ? (
                <button
                  type="button"
                  onClick={() => onSelectMember(linkedMember)}
                  className="px-3 py-1.5 bg-white/95 hover:bg-white text-[#0E251C] text-xs font-bold rounded-xl shadow-sm transition whitespace-nowrap"
                >
                  My Chit: {linkedMember.name.split(',')[0]} ({formatPeso(linkedMember.lifetimeDebt)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onLinkMyMember(selectedMember.id)}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl shadow-sm transition whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Link to {selectedMember.name.split(',')[0]}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Account Selector + Standing Summary */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4">
        {/* Select Account Card */}
        <div className="md:col-span-5 glass-card rounded-2xl p-3.5 sm:p-4 relative z-20">
          <div className="flex items-center justify-between mb-2 gap-2">
            <label
              htmlFor="account-selector-btn"
              className="text-xs font-bold text-[#173D2F] tracking-wide"
            >
              1. Pick Buyer Name
            </label>
            <div className="flex items-center space-x-1.5">
              {user && linkedMember && linkedMember.id !== selectedMember.id && (
                <button
                  type="button"
                  onClick={() => onSelectMember(linkedMember)}
                  className="md:hidden text-[11px] font-bold text-[#B46924] bg-[#F6ECE0] px-2 py-1 rounded-lg whitespace-nowrap"
                >
                  My Chit
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() =>
                    onLinkMyMember(
                      user.linkedMemberId === selectedMember.id ? null : selectedMember.id
                    )
                  }
                  title="Link or unlink your Google account to this seminarian"
                  className={`flex items-center space-x-1 text-[11px] font-bold px-2 py-1 rounded-lg border transition whitespace-nowrap ${
                    user.linkedMemberId === selectedMember.id
                      ? 'bg-[#173D2F] text-white border-[#173D2F]'
                      : 'bg-white text-[#173D2F] border-[#173D2F]/15 hover:bg-[#EFECE3]'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  <span>{user.linkedMemberId === selectedMember.id ? 'Linked' : 'Set Mine'}</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAddMember}
                  className="flex items-center space-x-1 text-xs font-semibold text-[#173D2F] hover:text-[#0E251C] bg-white border border-[#173D2F]/15 hover:bg-[#EFECE3] px-2.5 py-1 rounded-lg transition whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#173D2F]" />
                  <span>New</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <button
              id="account-selector-btn"
              type="button"
              aria-expanded={isDropdownOpen}
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="w-full min-h-[44px] flex items-center justify-between p-2.5 sm:p-3 bg-white/95 border border-[#173D2F]/15 rounded-xl hover:bg-white transition text-left text-sm font-semibold text-[#0E251C]"
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#EFECE3] flex items-center justify-center text-[#173D2F] shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <span className="truncate">{selectedMember.name}</span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[#173D2F]/60 shrink-0 transition-transform duration-200 ${
                  isDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {isDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="absolute top-full left-0 right-0 mt-2 z-50 bg-white border border-[#173D2F]/15 rounded-2xl shadow-xl overflow-hidden"
                >
                  <div className="p-3 border-b border-slate-100">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search surname or first name..."
                        aria-label="Search seminarian account"
                        autoFocus
                        className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F6F3EC] border border-[#173D2F]/15 rounded-lg focus:outline-none text-[#0E251C]"
                      />
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectMember(m);
                          setIsDropdownOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-xs flex items-center justify-between hover:bg-[#F6F3EC]/80 transition ${
                          m.id === selectedMember.id
                            ? 'bg-emerald-50/70 font-bold text-[#173D2F]'
                            : 'text-[#0E251C]'
                        }`}
                      >
                        <span className="truncate pr-2">{m.name}</span>
                        <span
                          className={`text-xs font-mono shrink-0 ${
                            m.lifetimeDebt > 0
                              ? 'font-semibold text-[#B46924]'
                              : 'text-slate-400'
                          }`}
                        >
                          {formatPeso(m.lifetimeDebt)}
                        </span>
                      </button>
                    ))}
                    {filteredMembers.length === 0 && (
                      <div className="p-4 text-center text-xs text-slate-500">
                        No members match "{memberSearch}"
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <p className="hidden sm:block text-[11px] text-[#173D2F]/65 mt-2">
            {members.length} registered accounts · Tap to switch buyer
          </p>
        </div>

        {/* Account Credit Standing */}
        <div className="md:col-span-7 glass-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#173D2F]/70">
                <span className="hidden sm:inline whitespace-nowrap">Account Credit Standing</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span
                  className={`inline-flex items-center space-x-1 font-semibold whitespace-nowrap ${standing.textClass}`}
                >
                  {standing.isBlocked || standing.isWarning ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{standing.label}</span>
                </span>
              </div>
              <h2 className="text-sm sm:text-lg font-extrabold text-[#0E251C] font-display truncate mt-0.5">
                {selectedMember.name}
              </h2>
              <div className="text-[11px] sm:text-xs text-[#173D2F]/70 mt-0.5 font-mono truncate">
                7-Day Net: {formatPeso(selectedMember.weeklyTally)}
                {(selectedMember.iceCreamDebt ?? 0) > 0 && (
                  <>
                    {' '}
                    · Store {formatPeso(selectedMember.storeDebt ?? selectedMember.lifetimeDebt)} · IC{' '}
                    {formatPeso(selectedMember.iceCreamDebt ?? 0)}
                  </>
                )}
              </div>
            </div>

            <div className="text-right shrink-0 space-y-1">
              <div className="text-lg sm:text-2xl font-black text-[#0E251C] font-mono tracking-tight">
                {formatPeso(selectedMember.lifetimeDebt)}
              </div>
              <div className="flex items-center justify-end space-x-1.5">
                <span className="hidden sm:inline text-[11px] text-[#173D2F]/60 font-mono">
                  Limit {formatPeso(selectedMember.creditLimit, false)}
                </span>
                {onOpenMemberStatement && (
                  <button
                    type="button"
                    onClick={() => onOpenMemberStatement(selectedMember)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-[11px] font-bold rounded-lg transition"
                  >
                    <FileText className="w-3 h-3" />
                    <span>View Chit</span>
                  </button>
                )}
                {isAdmin && selectedMember.lifetimeDebt > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenSettleModal(selectedMember)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-[#173D2F] hover:bg-[#2B664F] text-white text-[11px] font-bold rounded-lg transition"
                  >
                    <CreditCard className="w-3 h-3" />
                    <span>Settle</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Credit Progress Bar */}
          <div className="mt-2.5 sm:mt-3">
            <div className="w-full h-1.5 sm:h-2 bg-[#EFECE3] rounded-full overflow-hidden border border-[#173D2F]/10">
              <motion.div
                initial={false}
                animate={{
                  width: `${Math.max(creditPercent, selectedMember.lifetimeDebt > 0 ? 3 : 0)}%`,
                }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className={`h-full rounded-full ${
                  standing.isBlocked
                    ? 'bg-rose-600'
                    : standing.isWarning
                    ? 'bg-[#B46924]'
                    : 'bg-[#173D2F]'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Latest Recorded Chit & Instant Wrong-Item Fix Bar (dismissible) */}
      <AnimatePresence>
        {showLastRecorded && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass-card rounded-2xl px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border border-[#173D2F]/12"
          >
            <div className="flex items-center space-x-2 min-w-0 text-xs flex-1">
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold text-[10px] uppercase tracking-wider shrink-0">
                Last
              </span>
              <span className="font-bold text-[#0E251C] truncate">
                {latestOrder.memberName.split(',')[0]}
              </span>
              <span className="text-[#173D2F]/75 truncate">
                {latestOrder.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
              </span>
              <span className="font-mono font-bold text-[#0E251C] shrink-0">
                ({formatPeso(latestOrder.totalAmount)})
              </span>
            </div>
            <div className="flex items-center space-x-1.5 shrink-0">
              {onOpenReceipt && (
                <button
                  type="button"
                  onClick={() => onOpenReceipt(latestOrder)}
                  className="inline-flex items-center space-x-1 px-2 py-1 bg-white hover:bg-[#EFECE3] border border-[#173D2F]/15 text-[#173D2F] text-[11px] font-bold rounded-lg transition"
                >
                  <Receipt className="w-3 h-3" />
                  <span className="hidden sm:inline">Receipt</span>
                </button>
              )}
              {isAdmin && onSwapOrder && (
                <button
                  type="button"
                  onClick={() => onSwapOrder(latestOrder)}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 bg-[#B46924] hover:bg-[#99571B] text-white text-[11px] font-bold rounded-lg transition whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Swap Item</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastOrderDismissedId(latestOrder.id)}
                aria-label="Hide last recorded order bar"
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Express Picks Quick-Charge Strip (collapsible) */}
      {fastPicks.length > 0 && (
        <div className="glass-card rounded-2xl p-3 sm:p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowFastPicks((v) => !v)}
              aria-expanded={showFastPicks}
              className="text-xs font-bold text-[#173D2F] flex items-center space-x-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-[#B46924]" />
              <span>Express Picks</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#173D2F]/60 transition-transform duration-200 ${
                  showFastPicks ? 'rotate-180' : ''
                }`}
              />
            </button>
            <span className="hidden sm:inline text-[11px] text-[#173D2F]/60">
              1-tap add top items
            </span>
          </div>
          <AnimatePresence initial={false}>
            {showFastPicks && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-0.5 hide-scrollbar">
                  {fastPicks.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onAddToCart(item, 1)}
                      className="flex items-center space-x-1.5 px-2.5 sm:px-3 min-h-[38px] py-1.5 bg-white hover:bg-[#173D2F] hover:text-white border border-[#173D2F]/15 rounded-xl text-xs font-semibold text-[#0E251C] transition whitespace-nowrap shrink-0"
                    >
                      <span>{item.icon}</span>
                      <span>{item.name}</span>
                      <span className="font-mono font-bold opacity-75">
                        {formatPeso(item.price, false)}
                      </span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Search Bar + Fund Selector + Category Filter */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          {/* Instant Item Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Search snacks, drinks, or ice cream..."
              aria-label="Search store items"
              className="w-full pl-10 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#173D2F]/15 rounded-xl focus:outline-none text-[#0E251C]"
            />
            {itemSearch && (
              <button
                type="button"
                onClick={() => setItemSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Fund Segmented Toggle */}
          <div className="flex items-center bg-[#EFECE3]/90 p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold shrink-0 self-start sm:self-auto">
            {(['All', 'Store', 'Ice Cream'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFundFilter(f);
                  if (f === 'Ice Cream') setSelectedCategory('Ice Cream Products');
                  else if (selectedCategory === 'Ice Cream Products' && f === 'Store')
                    setSelectedCategory('All');
                }}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${
                  fundFilter === f
                    ? 'bg-white text-[#0E251C] shadow-xs font-bold'
                    : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                }`}
              >
                {f === 'All' ? 'All Funds' : f}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition border ${
                selectedCategory === cat
                  ? 'bg-[#173D2F] text-white border-[#173D2F] shadow-xs'
                  : 'bg-white/80 text-[#173D2F]/80 border-[#173D2F]/10 hover:text-[#0E251C] hover:bg-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Special Ice Cream Banner */}
      {selectedCategory === 'Ice Cream Products' && (
        <div className="relative rounded-2xl overflow-hidden border border-[#173D2F]/15 shadow-xs h-24 sm:h-28">
          <img
            src="/assets/aistudio/ice_cream_banner_art_1795147180232_9cbdca4a.jpg"
            alt="SMSC Ice Cream Freezer Selection"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0E251C]/90 via-[#0E251C]/65 to-transparent flex items-center px-4 sm:px-5">
            <div className="text-white">
              <span className="text-[11px] font-semibold text-[#F6ECE0]">
                Freezer Stock · Aice Lineup
              </span>
              <h3 className="text-sm sm:text-base font-extrabold font-display">
                Aice Sticks, Cones &amp; Ube Sorbetes
              </h3>
              <p className="text-xs text-slate-200">
                ₱10 – ₱25 per serving · 8 flavors
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Catalog Section */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-bold text-[#173D2F]/75 tracking-wide">
            {selectedCategory === 'All' ? 'Store Catalog' : selectedCategory} ·{' '}
            <span className="font-mono">{filteredItems.length}</span>
          </h3>
        </div>

        {filteredItems.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#0E251C]">No matching items found</p>
            <p className="text-xs text-[#173D2F]/70">
              Try clearing your search or switching back to All Categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setItemSearch('');
                setFundFilter('All');
                setSelectedCategory('All');
              }}
              className="mt-2 px-4 py-2 bg-[#173D2F] text-white text-xs font-semibold rounded-lg transition"
            >
              Reset Catalog Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {filteredItems.map((item) => {
              const inCartQty = cartQtyMap.get(item.id) || 0;
              const isOut = item.stock <= 0;
              const isLow = item.stock > 0 && item.stock <= 4;

              return (
                <motion.div
                  key={item.id}
                  whileTap={isOut ? undefined : { scale: 0.98 }}
                  className={`glass-card glass-card-hover rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between text-left relative ${
                    inCartQty > 0 ? 'ring-2 ring-[#173D2F]' : ''
                  } ${isOut ? 'opacity-65' : ''}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#EFECE3]/90 flex items-center justify-center text-xl sm:text-2xl shrink-0">
                        {item.icon}
                      </div>
                      <span className="font-mono font-bold text-sm text-[#0E251C]">
                        {formatPeso(item.price, false)}
                      </span>
                    </div>

                    <h4 className="text-xs sm:text-sm font-bold text-[#0E251C] leading-snug line-clamp-2">
                      {item.name}
                    </h4>

                    <div className="hidden sm:block text-[11px] text-[#173D2F]/65 mt-1 truncate">
                      {item.category}
                    </div>

                    <div
                      className={`text-[11px] font-mono font-semibold mt-1 ${
                        isOut
                          ? 'text-rose-600'
                          : isLow
                          ? 'text-[#B46924]'
                          : 'text-[#173D2F]/75'
                      }`}
                    >
                      {isOut
                        ? 'Out of stock'
                        : isLow
                        ? `Low: ${item.stock}`
                        : `Stock: ${item.stock}`}
                    </div>
                  </div>

                  {/* Interactive Add / Stepper + 1-Tap Quick Buy */}
                  {inCartQty > 0 ? (
                    <div className="mt-2.5 sm:mt-3 flex items-center justify-between bg-[#173D2F] text-white rounded-lg p-1">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQuantity(item.id, inCartQty - 1)}
                        aria-label={`Remove one ${item.name}`}
                        className="w-8 h-8 rounded-md hover:bg-white/15 flex items-center justify-center transition"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-mono font-bold px-1.5">
                        {inCartQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddToCart(item, 1)}
                        disabled={inCartQty >= item.stock}
                        aria-label={`Add one more ${item.name}`}
                        className="w-8 h-8 rounded-md hover:bg-white/15 flex items-center justify-center transition disabled:opacity-35"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2.5 sm:mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddToCart(item, 1)}
                        disabled={isOut}
                        className="flex-1 min-h-[44px] sm:min-h-[38px] py-1.5 px-2 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-xs font-bold rounded-xl transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {isOut ? 'Out' : '+ Add'}
                      </button>
                      {!isOut && item.stock >= 2 && (
                        <button
                          type="button"
                          onClick={() => onAddToCart(item, 2)}
                          aria-label={`Add 2 ${item.name} to cart`}
                          className="min-h-[44px] sm:min-h-[38px] py-1.5 px-2.5 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-xs font-mono font-bold rounded-xl transition"
                        >
                          +2
                        </button>
                      )}
                      {!isOut && (
                        <button
                          type="button"
                          onClick={() => handleInstantBuy(item)}
                          disabled={quickBusyId === item.id}
                          title={
                            user
                              ? `Instant 1-tap charge ${formatPeso(item.price, false)} to ${selectedMember.name.split(',')[0]}`
                              : 'Sign in with Google to instant-buy this item'
                          }
                          aria-label={`Instant buy 1 ${item.name}`}
                          className="min-h-[44px] sm:min-h-[38px] py-1.5 px-3 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
                        >
                          <Zap className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Request Snack / Restock Section */}
      {onSubmitItemRequest && (
        <div className="glass-card rounded-2xl p-3.5 sm:p-4 space-y-3 border border-[#173D2F]/12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F6ECE0] text-[#B46924] flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#0E251C]">
                  Request a Snack or Restock
                </h3>
                <p className="text-[11px] text-[#173D2F]/65">
                  Missing a favorite drink or out-of-stock item? Ask the Store Admin for the next grocery run.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRequestForm((v) => !v)}
              aria-expanded={showRequestForm}
              className="px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition whitespace-nowrap"
            >
              {showRequestForm ? 'Close Form' : 'Request Item'}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {showRequestForm && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.16 }}
                onSubmit={handleRequestSubmit}
                className="overflow-hidden pt-2 border-t border-[#173D2F]/10 space-y-2.5"
              >
                {outOfStockItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#173D2F]/65">
                      Quick restock pick:
                    </span>
                    {outOfStockItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setReqItemName(it.name)}
                        className="px-2 py-0.5 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#0E251C] text-[11px] font-semibold rounded-lg transition"
                      >
                        {it.icon} {it.name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    required
                    value={reqItemName}
                    onChange={(e) => setReqItemName(e.target.value)}
                    placeholder="Item name (e.g. Royal Tru-Orange, Piattos Cheese)"
                    aria-label="Requested item name"
                    className="sm:col-span-5 px-3 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                  />
                  <input
                    type="text"
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder="Optional note (size, flavor, qty)"
                    aria-label="Request notes"
                    className="sm:col-span-5 px-3 py-2 text-xs bg-white border border-[#173D2F]/15 rounded-xl text-[#0E251C]"
                  />
                  <button
                    type="submit"
                    disabled={reqBusy || !reqItemName.trim()}
                    className="sm:col-span-2 inline-flex items-center justify-center space-x-1 px-3 py-2 bg-[#B46924] hover:bg-[#99571B] disabled:opacity-50 text-white text-xs font-bold rounded-xl transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{reqBusy ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {itemRequests.length > 0 && (
            <div className="pt-2 border-t border-[#173D2F]/10 space-y-1.5">
              <span className="text-[11px] font-bold text-[#173D2F]/70 uppercase tracking-wider block">
                Recent Community Requests ({itemRequests.length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {itemRequests.slice(0, 4).map((req) => (
                  <div
                    key={req.id}
                    className="px-3 py-2 rounded-xl bg-white/90 border border-[#173D2F]/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#0E251C] truncate">{req.itemName}</div>
                      <div className="text-[11px] text-[#173D2F]/65 truncate">
                        {req.memberName.split(',')[0]}
                        {req.notes ? ` · ${req.notes}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                        req.status === 'approved'
                          ? 'text-emerald-700'
                          : req.status === 'dismissed'
                          ? 'text-slate-400'
                          : 'text-[#B46924]'
                      }`}
                    >
                      {req.status === 'approved'
                        ? 'Approved'
                        : req.status === 'dismissed'
                        ? 'Closed'
                        : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Animated Sticky Bottom Cart Bar (lifts cleanly above mobile bottom nav) */}
      <AnimatePresence>
        {totalCartCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[4.5rem] md:bottom-4 left-0 right-0 z-40 max-w-lg mx-auto px-3 sm:px-4 pb-safe no-print"
          >
            <div className="w-full p-2 bg-[#173D2F] text-white rounded-2xl shadow-xl flex items-center justify-between gap-2 border border-white/20">
              <button
                type="button"
                onClick={onOpenCart}
                className="flex-1 flex items-center justify-between px-2.5 sm:px-3 py-2 rounded-xl hover:bg-white/10 transition text-left min-w-0"
              >
                <div className="flex items-center space-x-2 min-w-0">
                  <ShoppingCart className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="text-xs font-bold truncate">
                    {totalCartCount} {totalCartCount === 1 ? 'item' : 'items'} ·{' '}
                    {selectedMember.name.split(',')[0]}
                  </span>
                </div>
                <span className="font-bold font-mono text-sm whitespace-nowrap shrink-0 ml-2">
                  {formatPeso(totalCartPrice)}
                </span>
              </button>
              <button
                type="button"
                onClick={onDirectCheckout}
                className="px-3.5 sm:px-4 py-2.5 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 flex items-center space-x-1"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{user ? 'Charge Now' : 'Sign in to Charge'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
