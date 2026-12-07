import React, { useState } from 'react';
import { Download, MonitorSmartphone, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isMobileBrowser, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Suppress button when already running in standalone installed PWA mode
  if (isInstalled) {
    return null;
  }

  const labelClass = compact ? 'hidden min-[390px]:inline md:hidden xl:inline' : '';

  // Chromium / Android / Desktop native one-click install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install SMSC Ledger App"
        title="Install SMSC Ledger App"
        className="flex items-center space-x-1.5 px-2 sm:px-2.5 py-1.5 bg-[#B46924] hover:bg-[#99571B] text-white text-xs font-bold rounded-lg shadow-xs transition whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={labelClass}>Install</span>
      </button>
    );
  }

  // Fallback guided install modal (iOS Safari, browsers before prompt, or embedded frames)
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        aria-label="Install SMSC Ledger App"
        title="Install SMSC Ledger on your device"
        className="flex items-center space-x-1.5 px-2 sm:px-2.5 py-1.5 bg-[#EFECE3] hover:bg-[#173D2F] hover:text-white text-[#173D2F] border border-[#173D2F]/15 text-xs font-bold rounded-lg transition whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={labelClass}>Install</span>
      </button>

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install SMSC Ledger App"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-[#173D2F]/15 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-[#173D2F] text-white flex items-center justify-center shrink-0">
                  {isMobileBrowser || isIOS ? (
                    <Smartphone className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <MonitorSmartphone className="w-4 h-4 text-emerald-300" />
                  )}
                </div>
                <h3 className="text-sm font-extrabold text-[#0E251C]">
                  Install SMSC Ledger App
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-[#173D2F]/85 leading-relaxed">
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">1.</span>
                  <span>
                    Tap the{' '}
                    <strong className="inline-flex items-center gap-1 text-[#0E251C]">
                      Share <Share2 className="w-3 h-3 inline" />
                    </strong>{' '}
                    button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-[#0E251C]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">3.</span>
                  <span>
                    Tap <strong className="text-[#0E251C]">Add</strong> to launch SMSC Ledger full-screen like a native app.
                  </span>
                </li>
              </ol>
            ) : isMobileBrowser ? (
              <ol className="space-y-2.5 text-xs text-[#173D2F]/85 leading-relaxed">
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">1.</span>
                  <span>
                    Open your browser menu (<strong className="text-[#0E251C]">⋮</strong> in Chrome or Edge).
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">2.</span>
                  <span>
                    Tap <strong className="text-[#0E251C]">Install app</strong> or{' '}
                    <strong className="text-[#0E251C]">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-[#173D2F]/85 leading-relaxed">
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">1.</span>
                  <span>
                    Open the app directly in Chrome or Edge (outside preview frames if needed).
                  </span>
                </li>
                <li className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-[#B46924] shrink-0">2.</span>
                  <span>
                    Click the <strong className="text-[#0E251C]">Install SMSC Ledger</strong> icon in the address bar or browser menu (<strong className="text-[#0E251C]">⋮ → Save and share → Install page as app</strong>).
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full rounded-xl bg-[#173D2F] hover:bg-[#2B664F] py-2.5 text-xs font-bold text-white transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
