export type CategoryType =
  | 'All'
  | 'Soft Drinks'
  | 'Bottled Drinks'
  | 'Chichirya'
  | 'Sweets & Cupcakes'
  | 'Canned Goods & Noodles'
  | 'Powdered Sachets'
  | 'Ice Cream Products';

export type FundType = 'Store' | 'Ice Cream';

export interface StoreItem {
  id: string;
  name: string;
  category: Exclude<CategoryType, 'All'>;
  subCategory?: string;
  description: string;
  price: number;
  stock: number;
  icon: string;
  fund?: FundType;
  soldCount?: number;
  restockCount?: number;
  salesValue?: number;
}

export interface Member {
  id: string;
  name: string;
  cohort?: CohortGroup;
  weeklyTally: number;
  lifetimeDebt: number;
  storeDebt?: number;
  iceCreamDebt?: number;
  creditLimit: number; // default 1000
  isCustom?: boolean;
}

export interface CartItem {
  item: StoreItem;
  quantity: number;
}

export interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  icon: string;
  category: string;
  fund?: FundType;
}

export interface OrderTransaction {
  id: string;
  memberId: string;
  memberName: string;
  items: OrderItem[];
  totalAmount: number;
  timestamp: string; // YYYY-MM-DD HH:mm:ss
  date: string; // YYYY-MM-DD
  fund?: FundType;
}

export interface SettlementRecord {
  id: string;
  memberId?: string;
  memberName: string;
  fund: FundType;
  details: string;
  amount: number;
  timestamp: string; // YYYY-MM-DD HH:mm:ss
  date: string; // YYYY-MM-DD
  method?: string;
}

export interface DailyLedgerEntry {
  id: string;
  date: string;
  time: string;
  timestamp: string;
  memberName: string;
  entryType: 'buy' | 'settlement';
  fund: FundType;
  particulars: string[];
  amount: number; // positive for buys, negative or positive tracked via entryType
  orderRef?: OrderTransaction;
  settlementRef?: SettlementRecord;
}

export interface DailyLedgerDayGroup {
  date: string;
  label: string;
  entries: DailyLedgerEntry[];
  salesTotal: number;
  paidTotal: number;
  netTotal: number;
}

export interface InventoryLog {
  id: string;
  date: string;
  itemName: string;
  change: number;
  reason: 'Sale' | 'Restock' | 'Adjustment' | 'Swap Return' | 'Swap Out';
}

export interface ItemRequest {
  id: string;
  memberName: string;
  itemName: string;
  notes: string;
  status: 'pending' | 'approved' | 'dismissed';
  date: string;
}

export type ActiveTab = 'store' | 'transparency' | 'history' | 'finance' | 'admin';

export interface CategorySalesSummary {
  category: string;
  revenue: number;
  itemCount: number;
  percentage: number;
}

export type CohortGroup = 'Pre-Theo' | 'CS 1' | 'CS 2' | 'CS 3' | 'CS 4' | 'Formators';

export interface CohortDebtEntry {
  id: string;
  name: string;
  cohort: CohortGroup;
  amount: number; // Original Debt on Nov 11 sheet
  settled?: number; // Paid toward Past Semester
  noteDate?: string;
}

export interface PastSemesterPaymentLog {
  id: string;
  timestamp: string;
  memberName: string;
  cohort: CohortGroup;
  amountPaid: number;
  remainingAfter: number;
  note: string;
}

export interface IceCreamBudgetRow {
  id: string;
  name: string;
  unitCost: number;
  boxes: number;
  pieces: number;
  sellingPrice: number;
  totalSales: number;
  netProfit: number;
  icon: string;
}

export interface CashDenomination {
  label: string;
  value: number;
  count: number;
}

export interface EndingInventoryLine {
  name: string;
  pieces: number;
  unitPrice: number;
  subtotal: number;
}

export interface LiquidationSnapshot {
  reportTitle: string;
  termEnded: string;
  asOfDate: string;
  beginningCapital: number;
  endingInventoryNote: string;
  endingInventoryLines: EndingInventoryLine[];
  endingInventoryTotal: number;
  totalDebtsToCollect: number;
  denominations: CashDenomination[];
  signatories: { name: string; role: string }[];
}

export interface SupplierInvoiceItem {
  id: string;
  description: string;
  qtyDetail: string;
  amount: number;
  restockName: string;
  restockCategory: Exclude<CategoryType, 'All'>;
  restockUnits: number;
  retailPrice: number;
  icon: string;
}

export interface SupplierInvoice {
  invoiceNumber: string;
  refNumber: string;
  date: string;
  staff: string;
  subtotal: number;
  discount: number;
  totalPhp: number;
  cashTendered: number;
  change: number;
  items: SupplierInvoiceItem[];
}

export type AppActionCategory =
  | 'checkout'
  | 'settlement'
  | 'past_sem'
  | 'inventory'
  | 'catalog'
  | 'member'
  | 'notice'
  | 'auth'
  | 'report'
  | 'system';

export interface AppActionLog {
  id: string;
  timestamp: string;
  category: AppActionCategory;
  action: string;
  summary: string;
  targetName: string;
  amount?: number | null;
  actorUid: string;
  actorEmail: string;
  actorName: string;
}

export interface AppUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: 'admin' | 'member';
  linkedMemberId?: string | null;
  lastLoginAt?: string | null;
}

export interface AuthSessionState {
  user: AppUserProfile | null;
  isLoading: boolean;
  isAdmin: boolean;
}

export interface SemesterCashFlowEntry {
  id: string;
  date: string; // e.g. '11/12/26'
  title: string;
  category: 'purchase' | 'income' | 'collection';
  amount: number; // negative for purchases/outflows, positive for income/inflows
  note?: string;
}

export interface CashBundleEntry {
  id: string;
  label: string;
  group: 'counter' | 'coins_reserve';
  amount: number;
}

export interface SemesterTransparencyState {
  semesterLabel: string;
  asOfOpeningDate: string; // '10/30/2026'
  asOfClosingDate: string; // '11/30/2026'
  lastSemesterTotalDebt: number; // 14396
  pastCounterCoins: number; // 2000
  openingCashOnHand: number; // 19163
  cashFlowEntries: SemesterCashFlowEntry[];
  collectionsAsOfNov30: {
    currentDebtSettled: number; // 4616
    pastDebtSettled: number; // 5203
  };
  cashBundlesNov30: CashBundleEntry[];
  debtRemainingNov30: {
    pastSemesterRemaining: number; // 9192
    presentSemesterRemaining: number; // 9819
  };
}

export interface DriveSyncConfig {
  fileId: string;
  fileName: string;
  webViewLink: string;
  ownerEmail: string;
  lastSyncedAt: string;
  autoSync: boolean;
}

export interface SheetsSyncConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  ownerEmail: string;
  lastSyncedAt: string;
  autoSync: boolean;
  sheetNames?: string[];
  lastSyncSummary?: string;
}

export interface EverydayTopMover {
  name: string;
  icon: string;
  quantity: number;
  revenue: number;
}

export interface EverydayReportSummary {
  reportDate: string;
  latestActivityDate: string;
  todayOrdersCount: number;
  todaySalesTotal: number;
  todaySettlementsCount: number;
  todaySettlementsTotal: number;
  todayNetChange: number;
  todayItemsSold: number;
  topMoversToday: EverydayTopMover[];
  latestDayOrdersCount: number;
  latestDaySalesTotal: number;
  latestDaySettlementsTotal: number;
  totalCollectibleDebt: number;
  storeUnpaid: number;
  iceCreamUnpaid: number;
  activeDebtorsCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryRetailValue: number;
  allTimeOrdersCount: number;
  allTimeSalesTotal: number;
  allTimeSettlementsTotal: number;
}

export interface PastPresentEverydayRow {
  date: string;
  dateLabel: string;
  storeBuys: number;
  storePaid: number;
  storeNetChange: number;
  runningPresentDebt: number;
  pastSemPaid: number;
  runningPastSemRemaining: number;
  combinedOutstandingAfterDay: number;
  ordersCount: number;
  settlementsCount: number;
  pastSemCount: number;
  entriesCount: number;
}

export interface PastPresentEverydayTrack {
  rows: PastPresentEverydayRow[];
  currentStoreDebt: number;
  pastSemOrig: number;
  pastSemSettled: number;
  pastSemRemaining: number;
  combinedOutstanding: number;
  totalCashSettled: number;
  trackedDays: number;
}

