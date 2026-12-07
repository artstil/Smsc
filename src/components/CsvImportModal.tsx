import React, { useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { parseLedgerSummaryCSV, formatPHP } from '../utils/ledgerUtils';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportData: (items: { name: string; weeklyTotal: number }[]) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onImportData,
}) => {
  if (!isOpen) return null;

  const defaultSample = `Seminarian Name,Weekly Total (PHP)
"Adolfo, Lennard Tura",16
"Bagtas, Rafael Maria",145
"Cabrera, Miguel Angel",80`;

  const [csvText, setCsvText] = useState<string>(
    'Seminarian Name,Weekly Total (PHP)\n"Adolfo, Lennard Tura",16'
  );
  const [parsedRows, setParsedRows] = useState<{ name: string; weeklyTotal: number }[]>(
    parseLedgerSummaryCSV('Seminarian Name,Weekly Total (PHP)\n"Adolfo, Lennard Tura",16')
  );
  const [error, setError] = useState<string>('');

  const handleTextChange = (text: string) => {
    setCsvText(text);
    try {
      const parsed = parseLedgerSummaryCSV(text);
      setParsedRows(parsed);
      setError(parsed.length === 0 ? 'No valid seminarian rows found. Check header format.' : '');
    } catch (err) {
      setError('Error parsing CSV text.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleTextChange(content);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (parsedRows.length === 0) {
      setError('Please provide valid CSV rows to import.');
      return;
    }
    onImportData(parsedRows);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg border border-blue-500/30">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Import Ledger CSV</h2>
              <p className="text-xs text-slate-400">Import or sync weekly totals</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600">
            <p className="font-semibold text-slate-800 mb-1">Expected CSV Header format:</p>
            <code className="text-amber-800 font-mono-numbers block bg-amber-50/70 p-1.5 rounded border border-amber-200">
              Seminarian Name,Weekly Total (PHP)
              <br />
              "Adolfo, Lennard Tura",16
            </code>
          </div>

          {/* File Upload Trigger */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Choose CSV File
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-100 file:text-amber-900 hover:file:bg-amber-200 cursor-pointer border border-slate-200 rounded-lg bg-slate-50"
            />
          </div>

          {/* CSV Text Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="csv-raw-textarea" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Or Paste CSV Text
              </label>
              <button
                type="button"
                onClick={() => handleTextChange(defaultSample)}
                className="text-[11px] text-amber-700 hover:text-amber-800 font-medium underline"
              >
                Insert Sample Data
              </button>
            </div>
            <textarea
              id="csv-raw-textarea"
              rows={4}
              value={csvText}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder='Seminarian Name,Weekly Total (PHP)&#10;"Adolfo, Lennard Tura",16'
              className="w-full p-2.5 text-xs font-mono-numbers bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900"
            />
          </div>

          {/* Parsed Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Parsed Preview ({parsedRows.length} valid rows)
              </span>
            </div>

            {error && (
              <div className="p-2.5 bg-rose-50 text-rose-700 text-xs rounded-lg flex items-center space-x-2 border border-rose-200 mb-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th scope="col" className="py-2 px-3">Seminarian Name</th>
                      <th scope="col" className="py-2 px-3 text-right">Weekly Total (PHP)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-numbers">
                    {parsedRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 font-sans font-medium text-slate-800">
                          {row.name}
                        </td>
                        <td className="py-1.5 px-3 text-right font-bold text-slate-900">
                          {formatPHP(row.weeklyTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={parsedRows.length === 0}
              className="px-5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-sm transition"
            >
              Sync &amp; Apply CSV ({parsedRows.length} Seminarians)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
