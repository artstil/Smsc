import React from 'react';
import {
  Volume2,
  VolumeX,
  LogIn,
  LogOut,
  ShieldCheck,
  Store,
  PieChart,
  History,
  Wallet,
  Shield,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ActiveTab, AppUserProfile } from '../types/canteen';
import { PWAInstallButton } from './PWAInstallButton';

interface CanteenHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  user: AppUserProfile | null;
  isAuthLoading: boolean;
  isAdmin: boolean;
  isPrimaryAdmin?: boolean;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

export const CanteenHeader: React.FC<CanteenHeaderProps> = ({
  activeTab,
  onTabChange,
  soundEnabled,
  onToggleSound,
  user,
  isAuthLoading,
  isAdmin,
  isPrimaryAdmin = false,
  onSignInGoogle,
  onSignOut,
}) => {
  const tabs: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'store', label: 'Store', icon: Store },
    { id: 'transparency', label: 'Transparency', icon: PieChart },
    { id: 'history', label: 'History', icon: History },
    { id: 'finance', label: 'Finance', icon: Wallet },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-40 glass-card border-b border-[#173D2F]/10 pt-safe no-print">
        <div className="max-w-5xl mx-auto px-3 sm:px-6">
          <div className="flex items-center justify-between gap-2 h-14 md:h-16">
            {/* Zone 1: Brand wordmark */}
            <div className="flex items-center space-x-2 shrink-0 min-w-0">
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#B46924]/35 bg-[#173D2F] shrink-0">
                <img
                  src="/pwa-192x192.png"
                  alt="SMSC Seal"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-sm sm:text-lg font-extrabold text-[#0E251C] font-display tracking-tight whitespace-nowrap truncate">
                SMSC Ledger
              </span>
            </div>

            {/* Zone 2: Desktop Navigation Tabs */}
            <nav
              aria-label="Primary ledger navigation"
              role="tablist"
              className="hidden md:flex items-center gap-1 bg-[#EFECE3]/90 p-1 rounded-xl border border-[#173D2F]/10"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onTabChange(tab.id)}
                    className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#0E251C] font-bold'
                        : 'text-[#173D2F]/70 hover:text-[#0E251C]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="headerTabIndicator"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 bg-white rounded-lg shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Install App + Sound + Google Account Auth */}
            <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
              <PWAInstallButton compact />

              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                aria-pressed={soundEnabled}
                className={`flex items-center space-x-1 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition whitespace-nowrap shrink-0 ${
                  soundEnabled
                    ? 'bg-[#EFECE3]/80 text-[#173D2F] border-[#173D2F]/15 hover:bg-[#EFECE3]'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#173D2F]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span className="hidden lg:inline">{soundEnabled ? 'Sound' : 'Muted'}</span>
              </button>

              {user ? (
                <div className="flex items-center space-x-1.5 bg-white border border-[#173D2F]/15 rounded-lg pl-1.5 sm:pl-2 pr-1 py-1">
                  {user.photoUrl ? (
                    <img
                      src={user.photoUrl}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-md object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-md bg-[#173D2F] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'U')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="hidden sm:flex items-center space-x-1 max-w-[140px]">
                    <span className="text-xs font-bold text-[#0E251C] truncate">
                      {user.displayName.split(' ')[0]}
                    </span>
                    {isPrimaryAdmin ? (
                      <span className="inline-flex items-center space-x-0.5 px-1.5 py-0.5 rounded-md bg-[#F6ECE0] text-[#B46924] text-[10px] font-bold shrink-0">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        <span>Owner</span>
                      </span>
                    ) : isAdmin ? (
                      <span className="inline-flex items-center space-x-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#173D2F] text-[10px] font-bold shrink-0">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        <span>Admin</span>
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Sign out of Google account"
                    title={`Signed in as ${user.email} · Sign Out`}
                    className="p-1 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={isAuthLoading}
                  className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 bg-[#173D2F] hover:bg-[#2B664F] text-white text-xs font-bold rounded-lg shadow-xs transition whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="sm:hidden">Sign in</span>
                  <span className="hidden sm:inline">Sign in with Google</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (thumb-friendly across phones & small tablets) */}
      <nav
        aria-label="Mobile ledger navigation"
        role="tablist"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 glass-card border-t border-[#173D2F]/12 pb-safe no-print"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'} items-stretch px-1 pt-1`}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={tab.label}
                onClick={() => onTabChange(tab.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl transition-colors min-w-0 ${
                  isActive
                    ? 'text-[#0E251C] font-bold'
                    : 'text-[#173D2F]/60 hover:text-[#0E251C]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileTabIndicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute top-0.5 w-8 h-1 rounded-full bg-[#173D2F]"
                  />
                )}
                <Icon
                  className={`w-4 h-4 mb-0.5 shrink-0 transition-transform duration-150 ${
                    isActive ? 'text-[#173D2F] scale-110' : 'text-[#173D2F]/60'
                  }`}
                />
                <span className="text-[10px] min-[375px]:text-[11px] leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
