import React from 'react';
import {
  Coins,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  Wallet,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { formatPHP } from '../utils/ledgerUtils';

interface SummaryCardsProps {
  totalNetWeekly: number;
  totalCredits: number;
  totalDebits: number;
  activeCount: number;
  weekLabel: string;
  onSelectSeminarian?: (id: string) => void;
  featuredSeminarianName?: string;
  featuredWeeklyTotal?: number;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  totalNetWeekly,
  totalCredits,
  totalDebits,
  activeCount,
  weekLabel,
  onSelectSeminarian,
  featuredSeminarianName = 'Adolfo, Lennard Tura',
  featuredWeeklyTotal = 16,
}) => {
  const averagePerSeminarian = activeCount > 0 ? totalNetWeekly / activeCount : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Net Weekly Total Payout */}
      <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-amber-400/50 transition">
        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition" />
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Total Net Weekly Allowance
          </span>
          <div className="p-2 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/60">
            <Coins className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono-numbers">
          {formatPHP(totalNetWeekly)}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>{weekLabel}</span>
          <span className="text-amber-700 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/50">
            Avg: {formatPHP(averagePerSeminarian)}
          </span>
        </div>
      </div>

      {/* 2. Total Stipends Credited */}
      <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-emerald-400/50 transition">
        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition" />
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Formation Stipends Credited
          </span>
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl lg:text-3xl font-extrabold text-emerald-700 font-mono-numbers">
          {formatPHP(totalCredits)}
        </div>
        <div className="mt-2 flex items-center text-xs text-slate-500">
          <span className="text-emerald-700 font-medium">Disbursed by Procuracy</span>
          <span className="mx-1.5">•</span>
          <span>Seminary Fund</span>
        </div>
      </div>

      {/* 3. Total Deductions / Seminary Expenses */}
      <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-rose-400/50 transition">
        <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-2xl group-hover:bg-rose-500/10 transition" />
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Total Deductions / Expenses
          </span>
          <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200/60">
            <ArrowDownRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono-numbers">
          {formatPHP(totalDebits)}
        </div>
        <div className="mt-2 flex items-center text-xs text-slate-500">
          <span className="text-slate-600">Canteen, Laundry, Books, Transpo</span>
        </div>
      </div>

      {/* 4. Active Cohort & Target Seminarian Spotlight */}
      <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-blue-400/50 transition">
        <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition" />
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Active Seminarians
          </span>
          <div className="p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/60">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline justify-between">
          <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono-numbers">
            {activeCount}
            <span className="text-xs text-slate-500 font-normal ml-1.5">in residence</span>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-600 font-medium truncate max-w-[140px]" title={featuredSeminarianName}>
            {featuredSeminarianName}:
          </span>
          <span className="font-mono-numbers font-bold text-amber-800 bg-amber-100/70 px-1.5 py-0.5 rounded">
            {formatPHP(featuredWeeklyTotal)}
          </span>
        </div>
      </div>
    </div>
  );
};
