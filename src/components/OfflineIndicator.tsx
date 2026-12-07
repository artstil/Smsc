import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-3 md:top-auto md:bottom-4 md:left-4 z-50 flex items-center space-x-2 rounded-xl bg-[#B46924] px-3 py-2 text-xs font-bold text-white shadow-lg no-print max-w-[calc(100vw-1.5rem)]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Cached ledger active</span>
    </div>
  );
};
