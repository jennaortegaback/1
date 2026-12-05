export type EntryType = 'expense' | 'earning';
export type PaymentMode = 'UPI' | 'Cash' | 'Bank';
export type HeroScope = 'today' | 'week';
export type AppTab = 'record' | 'history' | 'calendar' | 'summary' | 'archive' | 'loans';
export type HistoryViewMode = 'list' | 'calendar';
export type SummaryPeriod = 'today' | 'week' | 'month' | 'all';
export type TodSlot = 'morning' | 'afternoon' | 'evening';
export type LoanDirection = 'borrow' | 'lend';
export type LoanFilter = 'ALL' | 'BORROW' | 'LEND' | 'PENDING' | 'SETTLED';
export type InvestFilter = 'ALL' | 'ACTIVE' | 'DUE_THIS_MONTH' | 'PAUSED';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';
export type RecurringFilter = 'ALL' | 'ACTIVE' | 'PAUSED' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type PeopleInvestSubtab = 'loans' | 'invest' | 'recurring';

export type CategoryGoals = Record<string, number>;

export interface ExpenseEntry {
  id: string;
  type: EntryType;
  category: string;
  amount: number;
  paymentMode: PaymentMode;
  note: string;
  date: string; // YYYY-MM-DD
  time: string;
  createdAt: string;
  deletedAt?: string;
  recurringRuleId?: string;
}

export interface RecurringRule {
  id: string;
  type: EntryType;
  category: string;
  amount: number;
  paymentMode: PaymentMode;
  note: string;
  frequency: RecurrenceFrequency;
  startDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  endDate?: string; // Optional YYYY-MM-DD stop date
  lastGeneratedDate?: string; // YYYY-MM-DD
  active: boolean;
  createdAt: string;
}

export interface AIInsightsResult {
  headline: string;
  highlights: string[];
  tip: string;
  generatedAt: string;
}

export interface CategoryMeta {
  id: string;
  label: string;
  type?: EntryType;
  tint: string;
  bar: string;
}

export interface CustomCategory extends CategoryMeta {
  type: EntryType;
}

export interface QuickPreset {
  id: string;
  label: string;
  amount: number;
  category: string;
  paymentMode: PaymentMode;
  type?: EntryType;
}

export interface FixedBillPaidInfo {
  paidAt: string;
  entryId: string | null;
}

export interface FixedBill {
  key: string;
  label: string;
  amount: number;
  paidMonths: Record<string, FixedBillPaidInfo>;
}

export interface TodSlotDefault {
  category: string;
  paymentMode: PaymentMode;
}

export interface TodDefaults {
  autoLearn?: boolean;
  morning?: TodSlotDefault;
  afternoon?: TodSlotDefault;
  evening?: TodSlotDefault;
}

export interface BackupMeta {
  lastBackupAt: number;
  entriesSinceBackup: number;
}

export interface LoanPayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  mode?: PaymentMode;
  note?: string;
  createdAt: string;
}

export interface LoanRecord {
  id: string;
  direction: LoanDirection;
  personName: string;
  date: string;
  dueDate?: string; // Optional YYYY-MM-DD repayment target date
  interestRate?: number; // Optional annual simple interest rate (% p.a.)
  reason: string;
  totalAmount: number;
  pendingAmount: number;
  payments?: LoanPayment[];
  createdAt: string;
}

export interface InvestmentPaidInfo {
  paidAt: string;
  amount: number;
}

export interface InvestmentRecord {
  id: string;
  name: string;
  category: string;
  monthlyAmount: number;
  totalInvested: number;
  purchasePrice?: number;
  currentValue?: number;
  lastValuedAt?: string;
  startDate: string;
  active: boolean;
  note: string;
  paidMonths: Record<string, InvestmentPaidInfo>;
  createdAt: string;
}

export interface ToastState {
  id: number;
  message: string;
  variant: '' | 'exp' | 'earn' | 'warn';
  undoLabel?: string;
  onUndo?: () => void;
  durationMs: number;
  isDestructive?: boolean;
}

export interface DroppedLoadCollection {
  storageKey: string;
  quarantineKey: string;
  label: string;
  droppedCount: number;
  rawDropped: unknown[];
}

export interface AppDataSnapshot {
  entries: ExpenseEntry[];
  trashEntries: ExpenseEntry[];
  monthlyBudget: number;
  customCategories: CustomCategory[];
  quickPresets: QuickPreset[];
  todDefaults: TodDefaults;
  fixedBills: FixedBill[];
  backupMeta: BackupMeta;
  privacyHidden: boolean;
  trackingStartDate: string;
  loanRecords: LoanRecord[];
  investmentRecords: InvestmentRecord[];
  categoryGoals: CategoryGoals;
  recurringRules: RecurringRule[];
  corruptedKeys: string[];
  droppedOnLoad: DroppedLoadCollection[];
  migratedOrRemapped: boolean;
}

export interface QuarantineEntry {
  key: string;
  label: string;
  quarantinedAt: string;
  reason: string;
  raw: string;
  isActiveCorrupt: boolean;
}

export type ImportConflictMode = 'merge-update' | 'merge-keep' | 'replace';

export interface PendingImportPreview {
  fileName: string;
  format: 'json' | 'csv';
  isBareArray: boolean;
  rawText: string;
  incomingEntries: number;
  newEntries: number;
  updatedEntries: number;
  incomingTrash: number;
  newTrash: number;
  updatedTrash: number;
  incomingLoans: number;
  newLoans: number;
  updatedLoans: number;
  incomingInvestments: number;
  newInvestments: number;
  updatedInvestments: number;
  incomingRecurring: number;
  newRecurring: number;
  updatedRecurring: number;
  incomingCats: number;
  newCats: number;
  incomingGoals: number;
  newGoals: number;
  incomingBills: number;
  incomingPresets: number;
  skippedDuplicates: number;
  fingerprintDeduped?: number;
  truncatedNotesCount?: number;
  goalRemapCollisions?: number;
  droppedRows: number;
  droppedReasons: string[];
  includesSettings: string[];
  coveredStorageKeys: string[];
  quarantinedKeysInBackup: number;
  totalIncomingRecords: number;
}

export type PreDeleteBackupMode = 'encrypted' | 'plaintext' | 'none';

export interface ConfirmActionResult {
  backupMode: PreDeleteBackupMode;
  passphrase?: string;
}


