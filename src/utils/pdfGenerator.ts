import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CashDenomination,
  CohortDebtEntry,
  Member,
  OrderTransaction,
  PastSemesterPaymentLog,
  SemesterTransparencyState,
  SettlementRecord,
  StoreItem,
} from '../types/canteen';
import {
  buildDailyLedger,
  buildTransparencyReportSummary,
  calculateDenominationTotal,
  calculateEndToEndReconciliation,
  calculateIceCreamBudgetTotals,
  calculateLiquidationSummary,
  calculatePastSemesterTotals,
  calculateSemesterTransparencySummary,
  calculateSoldPiecesSummary,
  calculateTotalWeekDebt,
  getAuditStandingStatus,
} from './canteenUtils';
import {
  ICE_CREAM_BUDGET_ITEMS,
  INITIAL_SEMESTER_TRANSPARENCY,
  LIQUIDATION_SNAPSHOT,
  SUPPLIER_INVOICE_1112,
} from '../data/smscData';

const GREEN_DARK: [number, number, number] = [23, 61, 47];
const CREAM_SOFT: [number, number, number] = [239, 236, 227];
const AMBER_ACCENT: [number, number, number] = [180, 105, 36];
const INK_DARK: [number, number, number] = [14, 37, 28];

function pdfPeso(amount: number, showDecimals: boolean = true): string {
  const isNegative = amount < 0;
  const absVal = Math.abs(amount);
  const formatted = showDecimals
    ? absVal.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : Math.round(absVal).toLocaleString('en-US');
  return `${isNegative ? '-' : ''}PHP ${formatted}`;
}

function pdfClean(text: string): string {
  return text
    .replace(/₱/g, 'PHP ')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function todayFileDate(): string {
  return new Date().toISOString().split('T')[0];
}

function todayFormatted(): string {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function drawReportHeader(doc: jsPDF, subtitle: string, title: string, rightMeta: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...GREEN_DARK);
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(246, 236, 224);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(subtitle.toUpperCase(), 14, 9);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(title, 14, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(220, 235, 226);
  doc.text(rightMeta, pageWidth - 14, 17, { align: 'right' });

  doc.setFillColor(...AMBER_ACCENT);
  doc.rect(0, 26, pageWidth, 1.5, 'F');
}

function drawFooterPages(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 120, 115);
    doc.text(
      `Seminario Mayor de San Carlos · Community Canteen Ledger · Generated ${todayFormatted()}`,
      14,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }
}

export function downloadTransparencyPDF(params: {
  members: Member[];
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  semesterTransparency?: SemesterTransparencyState;
}): string {
  const { members, orders, settlements, pastSemesterLedger } = params;
  const semState = params.semesterTransparency || INITIAL_SEMESTER_TRANSPARENCY;
  const semSummary = calculateSemesterTransparencySummary(semState);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const summary = buildTransparencyReportSummary(
    members,
    orders,
    settlements,
    pastSemesterLedger
  );

  drawReportHeader(
    doc,
    'Seminario Mayor de San Carlos · Official Community Audit',
    'Community Canteen Transparency Report',
    `As of ${todayFormatted()}`
  );

  // 4 Summary KPI Boxes
  const boxes = [
    {
      label: 'CURRENT UNPAID CHITS',
      val: pdfPeso(
        summary.reconciliation.currentStoreUnpaid +
          summary.reconciliation.currentIceCreamUnpaid
      ),
      sub: `${summary.reconciliation.activeCurrentBalanceCount} / ${members.length} accounts`,
    },
    {
      label: 'PAST SEM REMAINING',
      val: pdfPeso(summary.reconciliation.pastSemRemaining),
      sub: `Orig ${pdfPeso(summary.reconciliation.pastSemOrig, false)}`,
    },
    {
      label: 'TOTAL CASH SETTLED',
      val: pdfPeso(summary.reconciliation.totalCashSettled),
      sub: `Collection ${summary.collectionRatePercent.toFixed(1)}%`,
    },
    {
      label: '11/30 CASH ON HAND',
      val: pdfPeso(semSummary.totalCashOnHandClosing, false),
      sub: `Coins ${pdfPeso(semState.pastCounterCoins, false)} · Rem ${pdfPeso(
        semSummary.totalDebtRemainingClosing,
        false
      )}`,
    },
  ];

  const boxWidth = 43.5;
  const startX = 14;
  boxes.forEach((b, idx) => {
    const x = startX + idx * (boxWidth + 2.5);
    doc.setFillColor(...CREAM_SOFT);
    doc.roundedRect(x, 32, boxWidth, 19, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(70, 90, 80);
    doc.text(b.label, x + 2.5, 37);
    doc.setFontSize(9.5);
    doc.setTextColor(...INK_DARK);
    doc.text(b.val, x + 2.5, 43.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(95, 105, 100);
    doc.text(b.sub, x + 2.5, 48.2);
  });

  // Section 0: Current Semester Cash Flow & Nov 30 Cash Count
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text(
    `0. Current Semester Cash Flow & Physical Cash Count (${semState.asOfOpeningDate} - ${semState.asOfClosingDate})`,
    14,
    59
  );

  autoTable(doc, {
    startY: 62,
    head: [['Date', 'Particulars', 'Cash Change', 'Running Bal']],
    body: [
      [
        semState.asOfOpeningDate,
        `Opening Money Cash on Hand (1st Sem Debt: ${pdfPeso(
          semState.lastSemesterTotalDebt,
          false
        )} | Past Coins: ${pdfPeso(semState.pastCounterCoins, false)})`,
        `+${pdfPeso(semSummary.openingCashOnHand, false)}`,
        pdfPeso(semSummary.openingCashOnHand, false),
      ],
      ...semSummary.rows.map((r) => [
        pdfClean(r.date),
        pdfClean(r.note ? `${r.title} (${r.note})` : r.title),
        r.amount < 0
          ? `-${pdfPeso(Math.abs(r.amount), false)}`
          : `+${pdfPeso(r.amount, false)}`,
        pdfPeso(r.runningBalance, false),
      ]),
      [
        semState.asOfClosingDate,
        `Debt Settled (Curr ${pdfPeso(
          semState.collectionsAsOfNov30.currentDebtSettled,
          false
        )} + Past ${pdfPeso(semState.collectionsAsOfNov30.pastDebtSettled, false)})`,
        `+${pdfPeso(semSummary.collectionsCombined, false)}`,
        `11/30 Cash: ${pdfPeso(semSummary.totalCashOnHandClosing, false)}`,
      ],
      [
        semState.asOfClosingDate,
        `11/30 Debt Remaining: Past ${pdfPeso(
          semState.debtRemainingNov30.pastSemesterRemaining,
          false
        )} | Present ${pdfPeso(semState.debtRemainingNov30.presentSemesterRemaining, false)}`,
        `Bundles ${pdfPeso(semSummary.cashBundlesCounterSubtotal, false)} + ${pdfPeso(
          semSummary.cashBundlesReserveSubtotal,
          false
        )}`,
        `Rem Total ${pdfPeso(semSummary.totalDebtRemainingClosing, false)}`,
      ],
    ],
    styles: { fontSize: 8.1, cellPadding: 2.1 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 22 },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  const afterSemY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110) + 9;

  // Section 1: Category Sales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text(
    `1. Sales by Category (${orders.length} Orders · ${summary.totalPiecesSold} Pieces · ${pdfPeso(
      summary.totalSalesRevenue
    )})`,
    14,
    afterSemY
  );

  autoTable(doc, {
    startY: afterSemY + 3,
    head: [['Category', 'Pieces Sold', 'Sales Share', 'Revenue (PHP)']],
    body: summary.categorySales.map((c) => [
      pdfClean(c.category),
      String(c.itemCount),
      `${c.percentage.toFixed(1)}%`,
      pdfPeso(c.revenue),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  // Section 2: Past Semester Cohorts
  const afterCatY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text('2. Past Semester Debt Collection Progress (Nov 11 Sheet)', 14, afterCatY + 9);

  const cohorts = ['Pre-Theo', 'CS 1', 'CS 2', 'CS 3', 'CS 4', 'Formators'] as const;
  autoTable(doc, {
    startY: afterCatY + 12,
    head: [['Cohort', 'Accounts', 'Original Debt', 'Settled', 'Remaining']],
    body: [
      ...cohorts.map((cohort) => {
        const g = summary.pastTotals.byCohort[cohort];
        return [
          cohort,
          String(g.count),
          pdfPeso(g.original),
          pdfPeso(g.settled),
          pdfPeso(g.remaining),
        ];
      }),
      [
        'TOTAL',
        String(pastSemesterLedger.length),
        pdfPeso(summary.pastTotals.originalTotal),
        pdfPeso(summary.pastTotals.settledTotal),
        pdfPeso(summary.pastTotals.remainingTotal),
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  // Section 3: Active Seminarian Balances
  const afterCohortY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 170;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text(
    `3. Active Seminarian Balances (${summary.debtors.length} Active Accounts)`,
    14,
    afterCohortY + 9
  );

  autoTable(doc, {
    startY: afterCohortY + 12,
    head: [['#', 'Seminarian Name', '7-Day Net', 'Status', 'Total Balance']],
    body: summary.debtors.map((d, idx) => {
      const st = getAuditStandingStatus(d.lifetimeDebt, d.creditLimit, 400);
      return [
        String(idx + 1),
        pdfClean(d.name),
        pdfPeso(d.weeklyTally),
        st.label,
        pdfPeso(d.lifetimeDebt),
      ];
    }),
    styles: { fontSize: 8.2, cellPadding: 2.2 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  drawFooterPages(doc);
  const filename = `SMSC-Transparency-Report-${todayFileDate()}.pdf`;
  doc.save(filename);
  return filename;
}

export function downloadExecutivePDF(params: {
  members: Member[];
  orders: OrderTransaction[];
}): string {
  const { members, orders } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const totalWeekDebt = calculateTotalWeekDebt(members);
  const totalLifetimeDebt = members.reduce((s, m) => s + m.lifetimeDebt, 0);
  const activeDebtors = members.filter((m) => m.lifetimeDebt > 0).length;
  const sortedMembers = [...members].sort((a, b) => b.lifetimeDebt - a.lifetimeDebt);

  drawReportHeader(
    doc,
    'Seminario Mayor de San Carlos · Executive Audit',
    'SMSC Canteen Executive Ledger Report',
    `Report Date: ${todayFormatted()}`
  );

  const summaryRows = [
    ['Total Accounts', String(members.length)],
    ['Active Balances', `${activeDebtors} seminarians`],
    ['Total Recorded Orders', String(orders.length)],
    ['7-Day Net Tally', pdfPeso(totalWeekDebt)],
    ['Total Outstanding Debt', pdfPeso(totalLifetimeDebt)],
  ];

  autoTable(doc, {
    startY: 33,
    head: [['Ledger Audit Metric', 'Current Value']],
    body: summaryRows,
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    tableWidth: 110,
  });

  const startRosterY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 82) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text('Complete Roster & Credit Standing', 14, startRosterY);

  autoTable(doc, {
    startY: startRosterY + 3,
    head: [['#', 'Seminarian Name', '7-Day Net', 'Total Balance', 'Standing']],
    body: sortedMembers.map((m, idx) => {
      const st = getAuditStandingStatus(m.lifetimeDebt, m.creditLimit, 400);
      return [
        String(idx + 1),
        pdfClean(m.name),
        pdfPeso(m.weeklyTally),
        pdfPeso(m.lifetimeDebt),
        st.label,
      ];
    }),
    styles: { fontSize: 8.2, cellPadding: 2.1 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  drawFooterPages(doc);
  const filename = `SMSC-Executive-Ledger-Report-${todayFileDate()}.pdf`;
  doc.save(filename);
  return filename;
}

export function downloadReceiptPDF(order: OrderTransaction): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  drawReportHeader(
    doc,
    'Seminario Mayor de San Carlos',
    `Canteen Chit Receipt #${order.id.slice(-6)}`,
    order.timestamp
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK_DARK);
  doc.text(`Charged To: ${pdfClean(order.memberName)}`, 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Fund: ${order.fund || 'Store'} · Order Date: ${order.date}`, 14, 42);

  autoTable(doc, {
    startY: 47,
    head: [['Qty', 'Item', 'Unit Price', 'Line Total']],
    body: order.items.map((it) => [
      String(it.quantity),
      pdfClean(it.name),
      pdfPeso(it.price),
      pdfPeso(it.price * it.quantity),
    ]),
    styles: { fontSize: 8.8, cellPadding: 2.5 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const endY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 90) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...INK_DARK);
  doc.text(`TOTAL CHIT: ${pdfPeso(order.totalAmount)}`, 14, endY);

  drawFooterPages(doc);
  const filename = `SMSC-Receipt-${order.id.slice(-6)}.pdf`;
  doc.save(filename);
  return filename;
}

export function downloadDailyTransactionsPDF(params: {
  orders: OrderTransaction[];
  settlements: SettlementRecord[];
  selectedDate?: string;
}): string {
  const { orders, settlements, selectedDate } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ledger = buildDailyLedger(orders, settlements);
  const days = selectedDate
    ? ledger.days.filter((d) => d.date === selectedDate)
    : ledger.days;

  const titleSuffix = selectedDate ? `(${selectedDate})` : '(All Recorded Days)';
  drawReportHeader(
    doc,
    'Seminario Mayor de San Carlos · Daily Journal',
    `Daily Transactions Ledger ${titleSuffix}`,
    `Records: ${days.reduce((s, d) => s + d.entries.length, 0)}`
  );

  const rows: Array<string[]> = [];
  for (const day of days) {
    for (const entry of day.entries) {
      rows.push([
        day.date,
        entry.time,
        pdfClean(entry.memberName),
        entry.entryType === 'buy' ? 'Purchase' : 'Settlement',
        entry.fund,
        pdfClean(entry.particulars.join(', ')),
        entry.entryType === 'settlement' ? `-${pdfPeso(entry.amount)}` : pdfPeso(entry.amount),
      ]);
    }
  }

  autoTable(doc, {
    startY: 33,
    head: [['Date', 'Time', 'Member', 'Type', 'Fund', 'Particulars', 'Amount']],
    body: rows.length > 0 ? rows : [['—', '—', 'No records', '—', '—', '—', 'PHP 0.00']],
    styles: { fontSize: 7.5, cellPadding: 1.9 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 16 },
      3: { cellWidth: 18 },
      4: { cellWidth: 16 },
      6: { halign: 'right', fontStyle: 'bold', cellWidth: 24 },
    },
    alternateRowStyles: { fillColor: [248, 246, 241] },
  });

  drawFooterPages(doc);
  const filename = `SMSC-Daily-Transactions-${selectedDate || todayFileDate()}.pdf`;
  doc.save(filename);
  return filename;
}

export function downloadFinanceReportPDF(params: {
  subTab: 'settlements' | 'tally' | 'liquidation' | 'icecream' | 'invoice';
  members: Member[];
  storeItems: StoreItem[];
  settlements: SettlementRecord[];
  pastSemesterLedger: CohortDebtEntry[];
  pastSemesterLogs: PastSemesterPaymentLog[];
  denominations: CashDenomination[];
  useLiveRosterDebts: boolean;
  semesterTransparency?: SemesterTransparencyState;
}): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { subTab } = params;

  if (subTab === 'settlements') {
    const rec = calculateEndToEndReconciliation(
      params.members,
      params.settlements,
      params.pastSemesterLedger
    );
    const pastTotals = calculatePastSemesterTotals(params.pastSemesterLedger);
    drawReportHeader(
      doc,
      'Ministry on Finance · Debt Settlements',
      'Complete Debt Settlement Records',
      `Settled ${pdfPeso(rec.totalCashSettled)} · Rem ${pdfPeso(rec.totalCommunityDebtRemaining)}`
    );

    autoTable(doc, {
      startY: 34,
      head: [['Date & Time', 'Member', 'Fund', 'Details', 'Amount Paid']],
      body: params.settlements.map((s) => [
        s.timestamp,
        pdfClean(s.memberName),
        s.fund,
        pdfClean(s.details),
        pdfPeso(s.amount),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
    });

    const y2 =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...INK_DARK);
    doc.text(
      `Past Semester Ledger (${pastTotals.paidPercent.toFixed(1)}% Settled · Rem ${pdfPeso(
        pastTotals.remainingTotal
      )})`,
      14,
      y2
    );

    autoTable(doc, {
      startY: y2 + 3,
      head: [['Cohort', 'Member', 'Orig Debt', 'Settled', 'Remaining']],
      body: params.pastSemesterLedger
        .filter((e) => e.amount > 0)
        .map((e) => {
          const paid = Math.min(e.amount, e.settled || 0);
          return [
            e.cohort,
            pdfClean(e.name),
            pdfPeso(e.amount),
            pdfPeso(paid),
            pdfPeso(Math.max(0, e.amount - paid)),
          ];
        }),
      styles: { fontSize: 7.8, cellPadding: 1.8 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
    });
    drawFooterPages(doc);
    const fn = `SMSC-Debt-Settlements-${todayFileDate()}.pdf`;
    doc.save(fn);
    return fn;
  }

  if (subTab === 'tally') {
    const soldSummary = calculateSoldPiecesSummary(params.storeItems);
    drawReportHeader(
      doc,
      'Ministry on Finance · Inventory Audit',
      'Sold Pieces Tally & Live Stock',
      `Sold ${soldSummary.totalSold} pcs · Live ${soldSummary.totalLiveStock} pcs`
    );
    const sorted = [...params.storeItems].sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    autoTable(doc, {
      startY: 34,
      head: [['#', 'Item Name', 'Category', 'Price', 'Sold', 'Restock', 'Live', 'Sales Value']],
      body: sorted.map((it, idx) => [
        String(idx + 1),
        pdfClean(it.name),
        pdfClean(it.category),
        pdfPeso(it.price, false),
        String(it.soldCount ?? 0),
        String(it.restockCount ?? 0),
        String(it.stock),
        pdfPeso(it.salesValue ?? (it.soldCount ?? 0) * it.price),
      ]),
      styles: { fontSize: 7.6, cellPadding: 1.8 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
      },
    });
    drawFooterPages(doc);
    const fn = `SMSC-Sold-Pieces-Tally-${todayFileDate()}.pdf`;
    doc.save(fn);
    return fn;
  }

  if (subTab === 'liquidation') {
    const cashOnHand = calculateDenominationTotal(params.denominations);
    const liveDebt = params.members.reduce((s, m) => s + m.lifetimeDebt, 0);
    const activeDebt = params.useLiveRosterDebts
      ? liveDebt
      : LIQUIDATION_SNAPSHOT.totalDebtsToCollect;
    const liq = calculateLiquidationSummary(
      LIQUIDATION_SNAPSHOT.beginningCapital,
      LIQUIDATION_SNAPSHOT.endingInventoryTotal,
      activeDebt,
      cashOnHand
    );
    drawReportHeader(
      doc,
      'Ministry on Finance · Official Liquidation',
      LIQUIDATION_SNAPSHOT.reportTitle,
      `As of ${LIQUIDATION_SNAPSHOT.asOfDate}`
    );

    autoTable(doc, {
      startY: 34,
      head: [['Liquidation Component', 'Amount (PHP)']],
      body: [
        ['Beginning Capital', pdfPeso(LIQUIDATION_SNAPSHOT.beginningCapital)],
        ['Ending Inventory Value', pdfPeso(LIQUIDATION_SNAPSHOT.endingInventoryTotal)],
        ['Debts to Collect (Receivables)', pdfPeso(activeDebt)],
        ['Cash on Hand (Denominations)', pdfPeso(cashOnHand)],
        ['Total Liquidation Assets', pdfPeso(liq.totalLiquidation)],
        ['Net Profit (Gain)', pdfPeso(liq.netProfit)],
      ],
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });

    const y2 =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100) + 8;
    autoTable(doc, {
      startY: y2,
      head: [['Denomination', 'Pieces', 'Subtotal']],
      body: params.denominations.map((d) => [
        pdfClean(d.label),
        String(d.count),
        pdfPeso(d.value * d.count),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
    });

    const semState = params.semesterTransparency || INITIAL_SEMESTER_TRANSPARENCY;
    const semSummary = calculateSemesterTransparencySummary(semState);
    const y3 =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 170) + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...INK_DARK);
    doc.text(
      `Current Semester Cash Flow (${semState.asOfOpeningDate} - ${semState.asOfClosingDate}) · 11/30 Cash: ${pdfPeso(
        semSummary.totalCashOnHandClosing,
        false
      )}`,
      14,
      y3
    );

    autoTable(doc, {
      startY: y3 + 3,
      head: [['Date', 'Particulars', 'Amount', 'Running Balance']],
      body: [
        [
          semState.asOfOpeningDate,
          'Opening Cash on Hand',
          `+${pdfPeso(semSummary.openingCashOnHand, false)}`,
          pdfPeso(semSummary.openingCashOnHand, false),
        ],
        ...semSummary.rows.map((r) => [
          pdfClean(r.date),
          pdfClean(r.title),
          r.amount < 0
            ? `-${pdfPeso(Math.abs(r.amount), false)}`
            : `+${pdfPeso(r.amount, false)}`,
          pdfPeso(r.runningBalance, false),
        ]),
      ],
      styles: { fontSize: 8.2, cellPadding: 2 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
    });

    drawFooterPages(doc);
    const fn = `SMSC-Liquidation-Report-${todayFileDate()}.pdf`;
    doc.save(fn);
    return fn;
  }

  if (subTab === 'icecream') {
    const icTotals = calculateIceCreamBudgetTotals(ICE_CREAM_BUDGET_ITEMS);
    drawReportHeader(
      doc,
      'Ministry on Finance · Ice Cream Budget',
      'Aice Ice Cream Budget & Profit Report',
      `Sales ${pdfPeso(icTotals.totalSales)} · Net Profit ${pdfPeso(icTotals.totalNetProfit)}`
    );
    autoTable(doc, {
      startY: 34,
      head: [['Product', 'Boxes', 'Pieces', 'Unit Cost', 'Price', 'Total Sales', 'Net Profit']],
      body: ICE_CREAM_BUDGET_ITEMS.map((r) => [
        pdfClean(r.name),
        String(r.boxes),
        String(r.pieces),
        pdfPeso(r.unitCost),
        pdfPeso(r.sellingPrice),
        pdfPeso(r.totalSales),
        pdfPeso(r.netProfit),
      ]),
      styles: { fontSize: 8.3, cellPadding: 2.2 },
      headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
      },
    });
    drawFooterPages(doc);
    const fn = `SMSC-Ice-Cream-Budget-${todayFileDate()}.pdf`;
    doc.save(fn);
    return fn;
  }

  // invoice
  drawReportHeader(
    doc,
    'Ministry on Finance · Supplier Invoice',
    `Supplier Invoice #${SUPPLIER_INVOICE_1112.invoiceNumber}`,
    `Date ${SUPPLIER_INVOICE_1112.date} · Total ${pdfPeso(SUPPLIER_INVOICE_1112.totalPhp)}`
  );
  autoTable(doc, {
    startY: 34,
    head: [['Description', 'Qty Detail', 'Restock Units', 'Retail Price', 'Line Total']],
    body: SUPPLIER_INVOICE_1112.items.map((it) => [
      pdfClean(it.description),
      pdfClean(it.qtyDetail),
      `+${it.restockUnits}`,
      pdfPeso(it.retailPrice),
      pdfPeso(it.amount),
    ]),
    styles: { fontSize: 8.2, cellPadding: 2.1 },
    headStyles: { fillColor: GREEN_DARK, textColor: [255, 255, 255] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
  });
  drawFooterPages(doc);
  const fn = `SMSC-Supplier-Invoice-${SUPPLIER_INVOICE_1112.invoiceNumber}.pdf`;
  doc.save(fn);
  return fn;
}
