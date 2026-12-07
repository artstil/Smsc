import React, { useMemo, useState } from 'react';
import {
  X,
  Copy,
  Check,
  CreditCard,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  CohortDebtEntry,
  Member,
  OrderTransaction,
  SettlementRecord,
} from '../types/canteen';
import {
  computeMemberStatement,
  formatPeso,
  getAuditStandingStatus,
} from '../utils/canteenUtils';

interface MemberStatementModalProps {
  member: Member | null;
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastLedger: CohortDebtEntry[];
  isAdmin: boolean;
  onClose: () => void;
  onOpenSettle: (member: Member) => void;
  onOpenReceipt?: (order: OrderTransaction) => void;
}

export const MemberStatementModal: React.FC<MemberStatementModalProps> = ({
  member,
  orders,
  settlements,
  pastLedger,
  isAdmin,
  onClose,
  onOpenSettle,
  onOpenReceipt,
}) => {
  const [tab, setTab] = useState<'orders' | 'settlements'>('orders');
  const [copied, setCopied] = useState(false);

  const statement = useMemo(() => {
    if (!member) return null;
    return computeMemberStatement({
      member,
      orders,
      settlements,
      pastLedger,
    });
  }, [member, orders, settlements, pastLedger]);

  if (!member || !statement) return null;

  const standing = getAuditStandingStatus(
    statement.lifetimeDebt,
    statement.creditLimit,
    400
  );

  const handleCopyStatement = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(statement.statementText);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      // Ignore clipboard permission errors silently
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0E251C]/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-statement-title"
        className="bg-[#FAF8F4] rounded-3xl shadow-2xl border border-[#173D2F]/15 w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#173D2F] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="member-statement-title"
                className="text-sm sm:text-base font-extrabold truncate"
              >
                {member.name}
              </h2>
              <p className="text-[11px] text-emerald-100/80 font-mono truncate">
                {member.cohort ? `${member.cohort} · ` : ''}Chit Statement &amp; Credit Standing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member statement"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* Balance & Headroom Summary */}
          <div className="bg-white border border-[#173D2F]/15 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-[#173D2F]/65 uppercase tracking-wider">
                  Current Unpaid Balance
                </span>
                <div className="text-2xl font-black font-mono text-[#0E251C] mt-0.5">
                  {formatPeso(statement.lifetimeDebt)}
                </div>
                <div className="text-[11px] font-mono text-[#173D2F]/70 mt-0.5">
                  Store {formatPeso(statement.storeDebt)} · Ice Cream {formatPeso(statement.iceCreamDebt)}
                </div>
              </div>

              <div className="text-right space-y-1">
                <span
                  className={`inline-flex items-center space-x-1 text-xs font-bold ${standing.textClass}`}
                >
                  {standing.isBlocked || standing.isWarning ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{standing.label}</span>
                </span>
                <div className="text-[11px] font-mono text-[#173D2F]/70">
                  Headroom: <strong className="text-[#0E251C]">{formatPeso(statement.headroom)}</strong> /{' '}
                  {formatPeso(statement.creditLimit, false)}
                </div>
              </div>
            </div>

            <div className="w-full h-2 bg-[#EFECE3] rounded-full overflow-hidden border border-[#173D2F]/10">
              <div
                className={`h-full rounded-full transition-all ${
                  statement.isLimitBreached
                    ? 'bg-rose-600'
                    : statement.isWarningLevel
                    ? 'bg-[#B46924]'
                    : 'bg-[#173D2F]'
                }`}
                style={{ width: `${Math.max(statement.utilizationPercent, statement.lifetimeDebt > 0 ? 3 : 0)}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#173D2F]/10 text-xs">
              <div>
                <span className="text-[10px] text-[#173D2F]/60 uppercase font-bold block">
                  Total Bought
                </span>
                <span className="font-mono font-bold text-[#0E251C]">
                  {formatPeso(statement.totalPurchased)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#173D2F]/60 uppercase font-bold block">
                  Total Settled
                </span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatPeso(statement.totalSettled)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#173D2F]/60 uppercase font-bold block">
                  7-Day Net
                </span>
                <span className="font-mono font-bold text-[#B46924]">
                  {formatPeso(member.weeklyTally)}
                </span>
              </div>
            </div>
          </div>

          {/* Past Semester Linkage (if applicable) */}
          {statement.pastSemEntry && statement.pastSemEntry.amount > 0 && (
            <div className="p-3.5 rounded-2xl bg-[#F6ECE0] border border-[#B46924]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-[#0E251C]">
                  Past Semester Ledger ({statement.pastSemEntry.cohort})
                </span>
                <div className="text-[11px] font-mono text-[#173D2F]/75">
                  Orig {formatPeso(statement.pastSemEntry.amount)} · Paid{' '}
                  {formatPeso(statement.pastSemEntry.settled || 0)}
                </div>
              </div>
              <div className="font-mono font-black text-sm text-[#B46924]">
                Rem: {formatPeso(statement.pastSemEntry.remaining)}
              </div>
            </div>
          )}

          {/* Top Frequent Items */}
          {statement.topItems.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#173D2F]/70">
                Usual Picks ({statement.ordersCount} recorded orders)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {statement.topItems.map((it) => (
                  <span
                    key={it.name}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white border border-[#173D2F]/12 text-xs text-[#0E251C]"
                  >
                    <span>{it.icon}</span>
                    <span className="font-semibold">{it.name}</span>
                    <span className="font-mono text-[#173D2F]/70">
                      {it.quantity}x ({formatPeso(it.spend, false)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* History Sub-tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-[#EFECE3] p-1 rounded-xl border border-[#173D2F]/10 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setTab('orders')}
                  className={`px-3 py-1 rounded-lg transition ${
                    tab === 'orders'
                      ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                      : 'text-[#173D2F]/70'
                  }`}
                >
                  Purchases ({statement.ordersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('settlements')}
                  className={`px-3 py-1 rounded-lg transition ${
                    tab === 'settlements'
                      ? 'bg-white text-[#0E251C] shadow-2xs font-bold'
                      : 'text-[#173D2F]/70'
                  }`}
                >
                  Settlements ({statement.settlementsCount})
                </button>
              </div>
            </div>

            {tab === 'orders' ? (
              <div className="border border-[#173D2F]/15 rounded-2xl bg-white divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {statement.recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F6F3EC]/60 transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0E251C] truncate">
                        {o.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {o.timestamp} · {o.fund || 'Store'}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="font-mono font-bold text-[#0E251C]">
                        {formatPeso(o.totalAmount)}
                      </span>
                      {onOpenReceipt && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenReceipt(o);
                          }}
                          aria-label={`View receipt for order ${o.id.slice(-6)}`}
                          className="p-1.5 rounded-lg bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] transition"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {statement.recentOrders.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No itemized purchases recorded for this account yet.
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-[#173D2F]/15 rounded-2xl bg-white divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {statement.recentSettlements.map((s) => (
                  <div
                    key={s.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0E251C] truncate">
                        {s.details || s.method || 'Cash Settlement'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {s.timestamp} · {s.fund}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-emerald-700 shrink-0">
                      -{formatPeso(s.amount)}
                    </span>
                  </div>
                ))}
                {statement.recentSettlements.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No payments or settlements recorded yet.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-white border-t border-[#173D2F]/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyStatement}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] text-xs font-bold rounded-xl transition"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied Chit Summary</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Statement</span>
              </>
            )}
          </button>

          <div className="flex items-center space-x-2">
            {isAdmin && statement.lifetimeDebt > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettle(member);
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-xl transition"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Settle Account</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-xl transition"
            >
              Done
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
