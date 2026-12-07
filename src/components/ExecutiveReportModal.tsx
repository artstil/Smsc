import React, { useState } from 'react';
import { X, Printer, FileDown } from 'lucide-react';
import { Member, OrderTransaction } from '../types/canteen';
import {
  calculateTotalWeekDebt,
  formatPeso,
  getAuditStandingStatus,
} from '../utils/canteenUtils';
import { downloadExecutivePDF } from '../utils/pdfGenerator';

interface ExecutiveReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  orders: OrderTransaction[];
  onRecordDownload?: () => void;
}

export const ExecutiveReportModal: React.FC<ExecutiveReportModalProps> = ({
  isOpen,
  onClose,
  members,
  orders,
  onRecordDownload,
}) => {
  const [showAllRoster, setShowAllRoster] = useState(true);

  if (!isOpen) return null;

  const totalWeekDebt = calculateTotalWeekDebt(members);
  const totalLifetime = members.reduce((sum, m) => sum + m.lifetimeDebt, 0);
  const activeCount = members.filter((m) => m.lifetimeDebt > 0).length;
  const rows = showAllRoster
    ? members
    : members.filter((m) => m.lifetimeDebt > 0 || m.weeklyTally !== 0);

  const handleDownloadPdf = () => {
    downloadExecutivePDF({ members, orders });
    onRecordDownload?.();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 bg-[#173D2F] text-white flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center space-x-2">
            <FileDown className="w-4 h-4 text-emerald-300" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Executive Standing Report
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setShowAllRoster((v) => !v)}
              className="px-3 py-1 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-semibold transition whitespace-nowrap"
            >
              {showAllRoster ? `All ${members.length} Members` : `Active Only (${activeCount})`}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 bg-[#B46924] hover:bg-[#99571B] text-white rounded-lg text-xs font-bold transition flex items-center space-x-1.5 whitespace-nowrap shadow-xs"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRecordDownload?.();
                window.print();
              }}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-semibold transition flex items-center space-x-1 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close executive report"
              className="p-1.5 text-emerald-100 hover:text-white rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-6 text-slate-900" id="executive-report-body">
          <div className="text-center border-b pb-4">
            <img
              src="/assets/aistudio/ledger_seal_emblem_1795147179591_40681860.jpg"
              alt="SMSC Seal"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover mx-auto mb-2 border border-[#B46924]/30"
            />
            <h2 className="text-xl font-bold font-serif-header">SEMINARIO MAYOR DE SAN CARLOS</h2>
            <p className="text-xs text-slate-600 uppercase tracking-widest mt-0.5">
              SMSC Community Canteen · Weekly Audit Sheet &amp; Executive Ledger
            </p>
            <div className="text-xs text-slate-500 font-mono mt-1">
              Report Date: December 1, 2026 · {members.length} Community Members
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-50 border rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Total Week Debt (7D)</span>
              <div className="text-base font-bold font-mono text-slate-900">
                {formatPeso(totalWeekDebt)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Active Balances</span>
              <div className="text-base font-bold font-mono text-slate-900">
                {activeCount} / {members.length}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Lifetime Balance</span>
              <div className="text-base font-bold font-mono text-slate-900">
                {formatPeso(totalLifetime)}
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2 text-slate-700">
              Seminarian Account Roster ({rows.length} accounts)
            </h4>
            <table className="w-full text-left text-xs border border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b font-bold text-slate-600">
                  <th scope="col" className="py-2 px-3 w-8">#</th>
                  <th scope="col" className="py-2 px-3">Seminarian Name</th>
                  <th scope="col" className="py-2 px-3 text-right">Weekly (7D Net)</th>
                  <th scope="col" className="py-2 px-3 text-right">Lifetime Balance</th>
                  <th scope="col" className="py-2 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((m, idx) => {
                  const st = getAuditStandingStatus(m.lifetimeDebt, m.creditLimit, 400);
                  return (
                    <tr key={m.id}>
                      <td className="py-1.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{m.name}</td>
                      <td
                        className={`py-1.5 px-3 text-right font-mono ${
                          m.weeklyTally < 0 ? 'text-emerald-700' : ''
                        }`}
                      >
                        {formatPeso(m.weeklyTally)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-bold">
                        {formatPeso(m.lifetimeDebt)}
                      </td>
                      <td className={`py-1.5 px-3 text-center font-semibold ${st.textClass}`}>
                        {st.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-8 border-t grid grid-cols-2 gap-8 text-center text-xs">
            <div>
              <div className="border-b pb-1 mb-1 font-semibold">Canteen Manager / In-Charge</div>
              <div className="text-[10px] text-slate-400 uppercase">Certified Correct</div>
            </div>
            <div>
              <div className="border-b pb-1 mb-1 font-semibold">Rev. Fr. Procurator</div>
              <div className="text-[10px] text-slate-400 uppercase">Noted &amp; Approved</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
