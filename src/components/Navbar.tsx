import React from 'react';
import {
  Download,
  Upload,
  Plus,
  Coins,
  FileSpreadsheet,
  RotateCcw,
  UserPlus,
  Printer,
  Sparkles,
} from 'lucide-react';

interface NavbarProps {
  onOpenAddTransaction: () => void;
  onOpenAddSeminarian: () => void;
  onOpenCsvImport: () => void;
  onExportSummaryCSV: () => void;
  onExportDetailedCSV: () => void;
  onOpenBatchDisburse: () => void;
  onResetData: () => void;
  onPrintBatchSummary: () => void;
  seminarianCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAddTransaction,
  onOpenAddSeminarian,
  onOpenCsvImport,
  onExportSummaryCSV,
  onExportDetailedCSV,
  onOpenBatchDisburse,
  onResetData,
  onPrintBatchSummary,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 text-white shadow-lg no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-3">
          {/* Logo & Seminary Branding */}
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 via-amber-600 to-amber-800 flex items-center justify-center shadow-md shadow-amber-950/40 border border-amber-400/30 shrink-0">
              <span className="text-xl font-serif-header font-bold text-amber-50 tracking-wider">☩</span>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[10px] sm:text-xs uppercase tracking-widest text-amber-400 font-semibold">
                  Seminario Mayor San Carlos
                </span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20">
                  Procurator's Office
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                Seminarian Financial &amp; Allowance Ledger
              </h1>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center flex-wrap gap-1.5">
            {/* Quick CSV Dropdown / Export Actions */}
            <div className="flex items-center space-x-1 bg-slate-800/80 p-1 rounded-lg border border-slate-700/60">
              <button
                type="button"
                onClick={onExportSummaryCSV}
                title="Export summary CSV exactly formatted as: Seminarian Name,Weekly Total (PHP)"
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-700 rounded-md transition"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={onExportDetailedCSV}
                title="Export detailed transactions CSV"
                className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-md transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden md:inline">Full Log</span>
              </button>

              <button
                type="button"
                onClick={onOpenCsvImport}
                title="Import or update ledger with CSV file"
                className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-md transition"
              >
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                <span>Import</span>
              </button>
            </div>

            {/* Mass Stipend Disburse */}
            <button
              type="button"
              onClick={onOpenBatchDisburse}
              className="hidden lg:flex items-center space-x-1.5 px-3 py-2 text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 rounded-lg transition shadow-sm"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>Disburse Stipends</span>
            </button>

            {/* Print Master Sheet */}
            <button
              type="button"
              onClick={onPrintBatchSummary}
              title="Print official weekly summary sheet"
              className="hidden sm:flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
            >
              <Printer className="w-3.5 h-3.5 text-slate-400" />
              <span>Print Sheet</span>
            </button>

            {/* Add Seminarian */}
            <button
              type="button"
              onClick={onOpenAddSeminarian}
              className="flex items-center space-x-1 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
            >
              <UserPlus className="w-3.5 h-3.5 text-slate-300" />
              <span className="hidden sm:inline">Add Seminarian</span>
            </button>

            {/* Record Transaction (Primary CTA) */}
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 rounded-lg shadow-md shadow-amber-950/30 transition transform active:scale-95"
            >
              <Plus className="w-4 h-4 text-slate-950 stroke-[2.5]" />
              <span>Record Transaction</span>
            </button>

            {/* Reset to Default Dataset */}
            <button
              type="button"
              onClick={onResetData}
              title="Reset to default seed data (including Adolfo Lennard Tura: ₱16)"
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
