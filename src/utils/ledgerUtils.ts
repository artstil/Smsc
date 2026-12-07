import { Seminarian, Transaction, WeeklySummaryItem, TransactionCategory } from '../types/ledger';

/**
 * Format amounts in Philippine Peso (PHP)
 * e.g. 16 -> "₱16.00"
 */
export function formatPHP(amount: number): string {
  const isNegative = amount < 0;
  const absFormatted = Math.abs(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}₱${absFormatted}`;
}

/**
 * Parse standard CSV export matching:
 * Seminarian Name,Weekly Total (PHP)
 * "Adolfo, Lennard Tura",16
 */
export function parseLedgerSummaryCSV(csvText: string): { name: string; weeklyTotal: number }[] {
  if (!csvText || !csvText.trim()) return [];

  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const results: { name: string; weeklyTotal: number }[] = [];

  // Identify header index
  const header = lines[0];
  const isTargetFormat =
    header.toLowerCase().includes('seminarian') &&
    header.toLowerCase().includes('total');

  const startIndex = isTargetFormat ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    let name = '';
    let amountStr = '';

    // Handle CSV quoting e.g. "Adolfo, Lennard Tura",16
    if (line.startsWith('"')) {
      const endQuoteIdx = line.indexOf('"', 1);
      if (endQuoteIdx !== -1) {
        name = line.slice(1, endQuoteIdx).trim();
        const remainder = line.slice(endQuoteIdx + 1).replace(/^,/, '').trim();
        amountStr = remainder;
      } else {
        // malformed quote fallback
        const parts = line.split(',');
        name = parts.slice(0, parts.length - 1).join(',').replace(/^"|"$/g, '').trim();
        amountStr = parts[parts.length - 1]?.trim() || '0';
      }
    } else {
      const parts = line.split(',');
      if (parts.length >= 2) {
        // If there are multiple commas without quotes
        amountStr = parts[parts.length - 1].trim();
        name = parts.slice(0, parts.length - 1).join(',').trim();
      } else {
        continue;
      }
    }

    const cleanAmount = parseFloat(amountStr.replace(/[^0-9.-]+/g, ''));
    if (name) {
      results.push({
        name,
        weeklyTotal: isNaN(cleanAmount) ? 0 : cleanAmount,
      });
    }
  }

  return results;
}

/**
 * Export summary matching exact user format:
 * Seminarian Name,Weekly Total (PHP)
 * "Adolfo, Lennard Tura",16
 */
export function exportLedgerSummaryCSV(items: { name: string; weeklyTotal: number }[]): string {
  const header = 'Seminarian Name,Weekly Total (PHP)';
  const rows = items.map((item) => {
    // Quote name if it contains comma or space
    const safeName = item.name.includes(',') ? `"${item.name}"` : `"${item.name}"`;
    return `${safeName},${item.weeklyTotal}`;
  });
  return [header, ...rows].join('\n');
}

/**
 * Export detailed ledger transactions to CSV
 */
export function exportDetailedTransactionsCSV(
  seminarians: Seminarian[],
  transactions: Transaction[]
): string {
  const seminarianMap = new Map<string, Seminarian>();
  seminarians.forEach((s) => seminarianMap.set(s.id, s));

  const headers = [
    'Date',
    'Voucher Ref',
    'Seminarian ID',
    'Seminarian Name',
    'Stage / Year',
    'Diocese',
    'Type',
    'Category',
    'Particulars / Description',
    'Amount (PHP)',
    'Authorized By',
  ];

  const rows = transactions.map((tx) => {
    const sem = seminarianMap.get(tx.seminarianId);
    return [
      tx.date,
      `"${tx.voucherRef}"`,
      `"${sem?.studentId || ''}"`,
      `"${sem?.name || 'Unknown'}"`,
      `"${sem?.yearLevel || sem?.stage || ''}"`,
      `"${sem?.diocese || ''}"`,
      tx.type.toUpperCase(),
      tx.category,
      `"${tx.description.replace(/"/g, '""')}"`,
      tx.amount.toFixed(2),
      `"${tx.authorizedBy}"`,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Calculate weekly totals and net balances for each seminarian
 */
export function calculateWeeklyTotals(
  seminarians: Seminarian[],
  transactions: Transaction[],
  weekIdentifier?: string
): WeeklySummaryItem[] {
  return seminarians.map((sem) => {
    // Filter transactions for this seminarian and week if specified
    const semTxs = transactions.filter((tx) => {
      if (tx.seminarianId !== sem.id) return false;
      if (weekIdentifier && tx.weekIdentifier !== weekIdentifier) return false;
      return true;
    });

    let credits = 0;
    let debits = 0;

    for (const tx of semTxs) {
      if (tx.type === 'credit') {
        credits += tx.amount;
      } else {
        debits += tx.amount;
      }
    }

    const netWeeklyTotal = credits - debits;

    return {
      seminarianId: sem.id,
      seminarianName: sem.name,
      stage: sem.stage,
      diocese: sem.diocese,
      weeklyTotal: netWeeklyTotal,
      totalCredits: credits,
      totalDebits: debits,
      transactionCount: semTxs.length,
    };
  });
}

/**
 * Get ISO week identifier (e.g. 2026-W46)
 */
export function getWeekIdentifier(dateInput: Date | string = new Date()): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : new Date(dateInput);
  if (isNaN(date.getTime())) return '2026-W46';

  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo < 10 ? '0' : ''}${weekNo}`;
}

/**
 * Generate human-readable date range for a week identifier
 */
export function getWeekLabel(weekIdentifier: string): { label: string; dateRange: string } {
  const parts = weekIdentifier.match(/^(\d{4})-W(\d{2})$/);
  if (!parts) {
    return { label: 'Current Week', dateRange: 'Nov 8 – Nov 14, 2026' };
  }

  const year = parseInt(parts[1], 10);
  const week = parseInt(parts[2], 10);

  // Jan 4th is always in week 1
  const simple = new Date(year, 0, 1 + (week - 1) * 7);
  const dow = simple.getDay();
  const weekStart = new Date(simple);
  if (dow <= 4) {
    weekStart.setDate(simple.getDate() - simple.getDay() + 1);
  } else {
    weekStart.setDate(simple.getDate() + 8 - simple.getDay());
  }

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  const startStr = weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return {
    label: `Week ${week}, ${year}`,
    dateRange: `${startStr} – ${endStr}`,
  };
}

/**
 * Generate unique voucher reference string
 */
export function generateVoucherRef(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `VCH-${num}`;
}

export const CATEGORY_LABELS: Record<TransactionCategory, { label: string; color: string; badge: string }> = {
  allowance: { label: 'Allowance / Stipend', color: 'emerald', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  canteen: { label: 'Canteen & Tuck Shop', color: 'amber', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  laundry: { label: 'Laundry Tokens', color: 'cyan', badge: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  books: { label: 'Books & Photocopy', color: 'indigo', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  medical: { label: 'Medical & Dispensary', color: 'rose', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  transpo: { label: 'Pastoral / Transpo', color: 'blue', badge: 'bg-blue-100 text-blue-800 border-blue-200' },
  hygiene: { label: 'Personal & Hygiene', color: 'purple', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  contribution: { label: 'Community & Liturgy', color: 'teal', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  other: { label: 'Miscellaneous', color: 'slate', badge: 'bg-slate-100 text-slate-800 border-slate-200' },
};
