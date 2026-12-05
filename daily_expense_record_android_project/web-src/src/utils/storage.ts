import {
  AppDataSnapshot,
  BackupMeta,
  CategoryGoals,
  CategoryMeta,
  CustomCategory,
  DroppedLoadCollection,
  EntryType,
  ExpenseEntry,
  FixedBill,
  InvestmentRecord,
  LoanPayment,
  LoanRecord,
  PaymentMode,
  QuarantineEntry,
  QuickPreset,
  RecurrenceFrequency,
  RecurringRule,
  TodDefaults,
  TodSlot,
  TodSlotDefault,
} from '../types';

// Exact v2 storage keys preserved for full backwards compatibility with user backups & existing data
export const STORAGE_KEY = 'daily_expense_record_entries_v2';
export const TRASH_KEY = 'daily_expense_record_trash_v2';
export const BUDGET_KEY = 'daily_expense_record_budget_v2';
export const THEME_KEY = 'daily_expense_record_theme_v2';
export const CUSTOM_CATS_KEY = 'daily_expense_record_custom_cats_v2';
export const QUICK_PRESETS_KEY = 'daily_expense_record_quick_presets_v2';
export const TOD_DEFAULTS_KEY = 'daily_expense_record_tod_defaults_v2';
export const FIXED_BILLS_KEY = 'daily_expense_record_fixed_bills_v2';
export const BACKUP_META_KEY = 'daily_expense_record_backup_meta_v2';
export const PRIVACY_KEY = 'daily_expense_record_privacy_v2';
export const TRACKING_START_KEY = 'daily_expense_record_tracking_start_v2';
export const LOANS_KEY = 'daily_expense_record_loans_v2';
export const INVESTMENTS_KEY = 'daily_expense_record_investments_v2';
export const CATEGORY_GOALS_KEY = 'daily_expense_record_cat_goals_v2';
export const RECURRING_RULES_KEY = 'daily_expense_record_recurring_v2';
export const CORRUPT_QUARANTINE_KEY = 'daily_expense_record_quarantine_v2';

export const ALL_APP_STORAGE_KEYS: string[] = [
  STORAGE_KEY,
  TRASH_KEY,
  BUDGET_KEY,
  THEME_KEY,
  CUSTOM_CATS_KEY,
  QUICK_PRESETS_KEY,
  TOD_DEFAULTS_KEY,
  FIXED_BILLS_KEY,
  BACKUP_META_KEY,
  PRIVACY_KEY,
  TRACKING_START_KEY,
  LOANS_KEY,
  INVESTMENTS_KEY,
  CATEGORY_GOALS_KEY,
  RECURRING_RULES_KEY,
  CORRUPT_QUARANTINE_KEY,
  'daily_expense_record_entries_v1',
  'daily_expense_record_trash_v1',
  'daily_expense_record_budget_v1',
  'daily_expense_record_theme_v1',
];

export function clearAllAppStorage(): number {
  let removed = 0;
  for (const key of ALL_APP_STORAGE_KEYS) {
    try {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        removed++;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return removed;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const TINT_OPTIONS = [
  {tint: 'tint-orange', bar: '#f97316'},
  {tint: 'tint-green', bar: '#16a34a'},
  {tint: 'tint-blue', bar: '#2563eb'},
  {tint: 'tint-indigo', bar: '#4f46e5'},
  {tint: 'tint-rose', bar: '#e11d48'},
  {tint: 'tint-amber', bar: '#d97706'},
  {tint: 'tint-sky', bar: '#0284c7'},
  {tint: 'tint-purple', bar: '#7e22ce'},
  {tint: 'tint-teal', bar: '#0d9488'},
  {tint: 'tint-emerald', bar: '#059669'},
  {tint: 'tint-orangered', bar: '#dc2626'},
  {tint: 'tint-slate', bar: '#475569'},
];

export const DEFAULT_EXPENSE_CATEGORIES: CategoryMeta[] = [
  {id: 'Rent', label: 'Rent', tint: 'tint-indigo', bar: '#4f46e5'},
  {id: 'Gas Pipe Bill', label: 'Gas Pipe Bill', tint: 'tint-orangered', bar: '#dc2626'},
  {id: 'Electricity Bill', label: 'Electricity Bill', tint: 'tint-amber', bar: '#d97706'},
  {id: 'Mechanic', label: 'Mechanic', tint: 'tint-slate', bar: '#475569'},
  {id: 'Market', label: 'Market', tint: 'tint-orange', bar: '#f97316'},
  {id: 'Foods', label: 'Foods', tint: 'tint-green', bar: '#16a34a'},
  {id: 'Recharge', label: 'Recharge', tint: 'tint-sky', bar: '#0284c7'},
  {id: 'Uber', label: 'Uber', tint: 'tint-blue', bar: '#2563eb'},
];

export const DEFAULT_EARNING_CATEGORIES: CategoryMeta[] = [
  {id: 'Customer', label: 'From Customer', tint: 'tint-emerald', bar: '#059669'},
  {id: 'UberEarn', label: 'Uber', tint: 'tint-purple', bar: '#7e22ce'},
];

export const DEFAULT_QUICK_PRESETS: QuickPreset[] = [
  {id: 'p1', label: 'Chai', amount: 100, category: 'Foods', paymentMode: 'UPI'},
  {id: 'p2', label: 'Petrol', amount: 500, category: 'Uber', paymentMode: 'Cash'},
  {id: 'p3', label: 'Lunch', amount: 200, category: 'Foods', paymentMode: 'UPI'},
];

export const DEFAULT_FIXED_BILLS: FixedBill[] = [
  {key: 'Rent', label: 'Rent', amount: 8000, paidMonths: {}},
  {key: 'Electricity Bill', label: 'Electricity Bill', amount: 1500, paidMonths: {}},
  {key: 'Gas Pipe Bill', label: 'Gas Pipe Bill', amount: 700, paidMonths: {}},
];

export const DEFAULT_TOD_DEFAULTS: Record<TodSlot, TodSlotDefault> = {
  morning: {category: 'Foods', paymentMode: 'UPI'},
  afternoon: {category: 'Market', paymentMode: 'Cash'},
  evening: {category: 'Uber', paymentMode: 'UPI'},
};

export const INVESTMENT_CATEGORY_OPTIONS = [
  'Mutual Fund / SIP',
  'Stocks / ETF',
  'Gold / Silver',
  'PPF / FD / RD',
  'Crypto',
  'Real Estate / Land',
  'Business / Other',
];

// =========================================================
// DATE, TIME & CURRENCY UTILITIES
// =========================================================
export function formatDateYMD(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getTodayStr(): string {
  return formatDateYMD(new Date());
}

export function getYesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatDateYMD(d);
}

export function getCurrentMonthKey(): string {
  return getTodayStr().slice(0, 7);
}

export function getStartOfWeekStr(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 6 : day - 1;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
  return formatDateYMD(mon);
}

export function getTimeOfDaySlot(now = new Date()): TodSlot {
  const hr = now.getHours();
  if (hr >= 5 && hr < 12) return 'morning';
  if (hr >= 12 && hr < 17) return 'afternoon';
  return 'evening';
}

export function formatCurrency(num: number, privacyHidden: boolean): string {
  if (privacyHidden) return '₹••••';
  const val = Number(num) || 0;
  return '₹' + val.toLocaleString('en-IN', {maximumFractionDigits: 2});
}

export function formatSignedCurrency(num: number, privacyHidden: boolean): string {
  if (privacyHidden) {
    if (num > 0) return '+₹••••';
    if (num < 0) return '-₹••••';
    return '₹••••';
  }
  const val = Number(num) || 0;
  const abs = '₹' + Math.abs(val).toLocaleString('en-IN', {maximumFractionDigits: 2});
  if (val > 0) return '+' + abs;
  if (val < 0) return '-' + abs;
  return abs;
}

export const MAX_NOTE_LENGTH = 80;

export function clampNote(val: unknown, maxLen = MAX_NOTE_LENGTH): string {
  const str = String(val ?? '').trim();
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

/**
 * Validates that a string is a real Gregorian calendar date in YYYY-MM-DD format
 * (rejects non-existent dates like 2024-02-30 or 2024-13-45, handles leap years).
 */
export function isValidCalendarDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1000 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return 'Today';
  if (dateStr === getTodayStr()) return 'Today';
  if (dateStr === getYesterdayStr()) return 'Yesterday';
  if (!isValidCalendarDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
}

export function formatMonthLabel(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${MONTH_NAMES[m - 1] || ''} ${y}`;
}

export function daysBetweenYMD(earlierYmd: string, laterYmd: string): number {
  if (!isValidCalendarDate(earlierYmd) || !isValidCalendarDate(laterYmd)) return 0;
  const [y1, m1, d1] = earlierYmd.split('-').map(Number);
  const [y2, m2, d2] = laterYmd.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86400000);
}

// =========================================================
// CATEGORY HELPERS
// =========================================================
export function getExpenseCategories(customCategories: CustomCategory[]): CategoryMeta[] {
  return [...DEFAULT_EXPENSE_CATEGORIES, ...customCategories.filter((c) => c.type === 'expense')];
}

export function getEarningCategories(customCategories: CustomCategory[]): CategoryMeta[] {
  return [...DEFAULT_EARNING_CATEGORIES, ...customCategories.filter((c) => c.type === 'earning')];
}

export function getAllCategories(customCategories: CustomCategory[]): CategoryMeta[] {
  const map = new Map<string, CategoryMeta>();
  [...getExpenseCategories(customCategories), ...getEarningCategories(customCategories)].forEach(
    (c) => {
      if (!map.has(c.id)) {
        map.set(c.id, c.id === 'UberEarn' ? {...c, label: `${c.label} (Earning)`} : c);
      }
    }
  );
  return Array.from(map.values());
}

export function getCategoryMeta(
  id: string,
  customCategories: CustomCategory[],
  typeHint: EntryType | null = null
): CategoryMeta {
  const lookupId = typeHint === 'earning' && id === 'Uber' ? 'UberEarn' : id;
  if (typeHint === 'earning') {
    const earnCats = getEarningCategories(customCategories);
    const found =
      earnCats.find((c) => c.id === lookupId || c.id === id) ||
      earnCats.find((c) => c.label === id || c.label === lookupId);
    if (found) return found;
  } else if (typeHint === 'expense') {
    const expCats = getExpenseCategories(customCategories);
    const found =
      expCats.find((c) => c.id === lookupId || c.id === id) ||
      expCats.find((c) => c.label === id || c.label === lookupId);
    if (found) return found;
  }
  const allCats = getAllCategories(customCategories);
  return (
    allCats.find((c) => c.id === lookupId) ||
    allCats.find((c) => c.id === id) ||
    allCats.find((c) => c.label === id || c.label === lookupId) || {
      id: id || 'Other',
      label: id || 'Other',
      tint: 'tint-slate',
      bar: '#64748b',
    }
  );
}

// =========================================================
// SAFE ARITHMETIC EXPRESSION PARSER (NO eval())
// =========================================================
export function parseMathExpression(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/\u00d7/g, '*')
    .replace(/\u00f7/g, '/')
    .replace(/\u2212/g, '-')
    .replace(/[,\s\u20b9]/g, '');

  if (!cleaned) return null;
  if (!/^[0-9+\-*/.()]+$/.test(cleaned)) return null;

  const tokens: Array<string | number> = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i++;
    } else {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += cleaned[i++];
      }
      if (numStr === '.') return null;
      tokens.push(parseFloat(numStr));
    }
  }

  let pos = 0;
  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return null;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (tok === '+') {
      pos++;
      return parseFactor();
    }
    if (tok === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }
    if (tok === '(') {
      pos++;
      const val = parseExpr();
      if (val === null || tokens[pos] !== ')') return null;
      pos++;
      return val;
    }
    if (typeof tok === 'number' && !isNaN(tok)) {
      pos++;
      return tok;
    }
    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

export function hasMathOperator(str: string): boolean {
  return /[+\-*/\u00d7\u00f7\u2212]/.test(String(str || '').replace(/^-/, ''));
}

// =========================================================
// ID & NORMALIZATION HELPERS
// =========================================================
let recordIdCounter = 0;

export function sanitizeRecordId(rawId: unknown): string | null {
  const cleaned = String(rawId || '').trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(cleaned) ? cleaned : null;
}

export function generateRecordId(suffix = ''): string {
  recordIdCounter = (recordIdCounter + 1) % 1679616;
  const ctrPart = recordIdCounter.toString(36).padStart(4, '0');
  let randPart = '';
  try {
    if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
      randPart = window.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    } else if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(6);
      window.crypto.getRandomValues(buf);
      randPart = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    randPart = '';
  }
  if (!randPart) {
    randPart = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  }
  const safeSuffix = String(suffix || '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 12);
  return `r_${Date.now().toString(36)}_${ctrPart}_${randPart}${safeSuffix ? '_' + safeSuffix : ''}`;
}

export function makeCategoryId(
  rawName: string,
  typePrefix = 'cat',
  existingIds: Set<string> | null = null
): string {
  const base = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const root = base ? `${typePrefix}_${base}` : `${typePrefix}_${Date.now().toString(36)}`;
  if (!existingIds) return root;
  if (!existingIds.has(root)) return root;
  let n = 2;
  while (existingIds.has(`${root}-${n}`)) {
    n++;
  }
  return `${root}-${n}`;
}

export function normalizeEntry(item: unknown, fallbackIdSuffix = ''): ExpenseEntry | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const rawAmt = parseFloat(String(obj.amount ?? ''));
  if (!Number.isFinite(rawAmt)) return null;
  const parsedAmt = Math.abs(rawAmt);
  const type: EntryType = obj.type === 'earning' ? 'earning' : 'expense';

  let dateStr: string;
  if (obj.date === undefined || obj.date === null || String(obj.date).trim() === '') {
    dateStr = getTodayStr();
  } else {
    const trimmedDate = String(obj.date).trim();
    if (!isValidCalendarDate(trimmedDate)) return null;
    dateStr = trimmedDate;
  }

  const modeRaw = String(obj.paymentMode || 'UPI').trim();
  const paymentMode: PaymentMode =
    modeRaw === 'Cash' || modeRaw === 'Bank' || modeRaw === 'UPI' ? modeRaw : 'UPI';

  const normalized: ExpenseEntry = {
    id: sanitizeRecordId(obj.id) || generateRecordId(fallbackIdSuffix),
    type,
    category:
      String(obj.category || (type === 'earning' ? 'Customer' : 'Market')).trim() || 'Market',
    amount: Math.round(parsedAmt * 100) / 100,
    paymentMode,
    note: clampNote(obj.note, MAX_NOTE_LENGTH),
    date: dateStr,
    time: String(obj.time || '').slice(0, 24),
    createdAt: obj.createdAt ? String(obj.createdAt) : new Date().toISOString(),
  };
  if (obj.deletedAt) normalized.deletedAt = String(obj.deletedAt);
  if (obj.recurringRuleId) {
    const cleanRuleId = sanitizeRecordId(obj.recurringRuleId);
    if (cleanRuleId) normalized.recurringRuleId = cleanRuleId;
  }
  return normalized;
}

export function normalizeCustomCategory(
  cc: unknown,
  existingIds: Set<string> | null = null
): CustomCategory | null {
  if (!cc || typeof cc !== 'object') return null;
  const obj = cc as Record<string, unknown>;
  const label = String(obj.label || obj.id || '').trim();
  if (!label) return null;
  const type: EntryType = obj.type === 'earning' ? 'earning' : 'expense';
  const rawId = sanitizeRecordId(obj.id);
  const id =
    rawId && (!existingIds || !existingIds.has(rawId))
      ? rawId
      : makeCategoryId(label, type === 'earning' ? 'earn' : 'exp', existingIds);
  const tintValid = TINT_OPTIONS.find((t) => t.tint === obj.tint);
  const fallback = TINT_OPTIONS[0];
  return {
    id,
    label,
    type,
    tint: tintValid ? tintValid.tint : fallback.tint,
    bar:
      typeof obj.bar === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.bar)
        ? obj.bar
        : tintValid
          ? tintValid.bar
          : fallback.bar,
  };
}

export function normalizeQuickPreset(p: unknown, idx = 0): QuickPreset | null {
  if (!p || typeof p !== 'object') return null;
  const obj = p as Record<string, unknown>;
  const label = String(obj.label || '').trim();
  const amount = Math.round(Math.abs(parseFloat(String(obj.amount ?? 0)) || 0) * 100) / 100;
  if (!label || amount <= 0) return null;
  const modeRaw = String(obj.paymentMode || 'UPI').trim();
  const paymentMode: PaymentMode =
    modeRaw === 'Cash' || modeRaw === 'Bank' || modeRaw === 'UPI' ? modeRaw : 'UPI';
  return {
    id: obj.id ? String(obj.id) : `p${idx + 1}`,
    label,
    amount,
    category: String(obj.category || 'Foods').trim() || 'Foods',
    paymentMode,
    type: obj.type === 'earning' ? 'earning' : 'expense',
  };
}

export function normalizeFixedBill(b: unknown): FixedBill | null {
  if (!b || typeof b !== 'object') return null;
  const obj = b as Record<string, unknown>;
  const key = String(obj.key || obj.label || '').trim();
  if (!key) return null;
  const amount = Math.round(Math.max(0, parseFloat(String(obj.amount ?? 0)) || 0) * 100) / 100;
  const paidMonths: FixedBill['paidMonths'] = {};
  if (obj.paidMonths && typeof obj.paidMonths === 'object' && !Array.isArray(obj.paidMonths)) {
    Object.entries(obj.paidMonths as Record<string, unknown>).forEach(([ym, info]) => {
      if (/^\d{4}-\d{2}$/.test(ym) && info) {
        const infoObj = typeof info === 'object' ? (info as Record<string, unknown>) : null;
        paidMonths[ym] = infoObj
          ? {
              paidAt: infoObj.paidAt ? String(infoObj.paidAt) : new Date().toISOString(),
              entryId: infoObj.entryId ? String(infoObj.entryId) : null,
            }
          : {paidAt: new Date().toISOString(), entryId: null};
      }
    });
  }
  return {
    key,
    label: String(obj.label || key).trim() || key,
    amount,
    paidMonths,
  };
}

export function normalizeTodDefaults(tod: unknown, fallbackAutoLearn = true): TodDefaults {
  const clean: TodDefaults = {autoLearn: Boolean(fallbackAutoLearn)};
  if (!tod || typeof tod !== 'object' || Array.isArray(tod)) return clean;
  const obj = tod as Record<string, unknown>;
  if (typeof obj.autoLearn === 'boolean') {
    clean.autoLearn = obj.autoLearn;
  }
  (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
    const val = obj[slot];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const slotObj = val as Record<string, unknown>;
      const cat = String(slotObj.category ?? '').trim();
      if (cat) {
        const modeRaw = String(slotObj.paymentMode || 'UPI').trim();
        clean[slot] = {
          category: cat,
          paymentMode:
            modeRaw === 'Cash' || modeRaw === 'Bank' || modeRaw === 'UPI' ? modeRaw : 'UPI',
        };
      }
    }
  });
  return clean;
}

export function normalizeLoanRecord(item: unknown, fallbackSuffix = ''): LoanRecord | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const direction = obj.direction === 'lend' ? 'lend' : 'borrow';
  const personName = String(obj.personName || obj.person || obj.name || '').trim();
  if (!personName) return null;

  const rawTotal = parseFloat(String(obj.totalAmount ?? obj.total ?? obj.amount ?? ''));
  if (isNaN(rawTotal) || !isFinite(rawTotal) || rawTotal <= 0) return null;
  const totalAmount = Math.round(Math.abs(rawTotal) * 100) / 100;

  const pendingSrc =
    obj.pendingAmount !== undefined && obj.pendingAmount !== null && obj.pendingAmount !== ''
      ? obj.pendingAmount
      : obj.pending !== undefined && obj.pending !== null && obj.pending !== ''
        ? obj.pending
        : totalAmount;
  const rawPending = parseFloat(String(pendingSrc));
  const pendingAmount =
    !isNaN(rawPending) && isFinite(rawPending)
      ? Math.round(Math.max(0, Math.min(totalAmount, rawPending)) * 100) / 100
      : totalAmount;

  let dateStr: string;
  if (obj.date === undefined || obj.date === null || String(obj.date).trim() === '') {
    dateStr = getTodayStr();
  } else {
    const trimmedDate = String(obj.date).trim();
    if (!isValidCalendarDate(trimmedDate)) return null;
    dateStr = trimmedDate;
  }

  const payments: LoanPayment[] = [];
  if (Array.isArray(obj.payments)) {
    obj.payments.forEach((rawP, idx) => {
      if (!rawP || typeof rawP !== 'object') return;
      const pObj = rawP as Record<string, unknown>;
      const amt = parseFloat(String(pObj.amount ?? 0));
      if (!Number.isFinite(amt) || amt <= 0) return;
      const rawPDate = typeof pObj.date === 'string' ? pObj.date.trim() : '';
      const pDate = isValidCalendarDate(rawPDate) ? rawPDate : dateStr;
      const modeRaw = String(pObj.mode || '').trim();
      const mode: PaymentMode | undefined =
        modeRaw === 'Cash' || modeRaw === 'Bank' || modeRaw === 'UPI' ? modeRaw : undefined;
      const cleanPNote = clampNote(pObj.note, MAX_NOTE_LENGTH);
      payments.push({
        id: sanitizeRecordId(pObj.id) || generateRecordId(`lp${idx}`),
        amount: Math.round(amt * 100) / 100,
        date: pDate,
        mode,
        note: cleanPNote || undefined,
        createdAt: pObj.createdAt ? String(pObj.createdAt) : new Date().toISOString(),
      });
    });
  }

  let dueDate: string | undefined = undefined;
  if (obj.dueDate !== undefined && obj.dueDate !== null && String(obj.dueDate).trim() !== '') {
    const trimmedDue = String(obj.dueDate).trim();
    if (!isValidCalendarDate(trimmedDue)) return null;
    dueDate = trimmedDue;
  }

  const hasRate =
    obj.interestRate !== undefined && obj.interestRate !== null && obj.interestRate !== '';
  const rawRate = hasRate ? parseFloat(String(obj.interestRate)) : NaN;
  const interestRate =
    Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 1000
      ? Math.round(rawRate * 100) / 100
      : undefined;

  return {
    id: sanitizeRecordId(obj.id) || generateRecordId('ln' + fallbackSuffix),
    direction,
    personName: personName.slice(0, 60),
    date: dateStr,
    dueDate,
    interestRate,
    reason: clampNote(obj.reason || obj.note, 100),
    totalAmount,
    pendingAmount,
    payments: payments.length > 0 ? payments : undefined,
    createdAt: obj.createdAt ? String(obj.createdAt) : new Date().toISOString(),
  };
}

export function normalizeInvestmentRecord(
  item: unknown,
  fallbackSuffix = ''
): InvestmentRecord | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const name = String(obj.name || obj.place || obj.title || '').trim();
  if (!name) return null;

  const rawMonthly = parseFloat(String(obj.monthlyAmount ?? obj.monthly ?? 0));
  const monthlyAmount =
    !isNaN(rawMonthly) && isFinite(rawMonthly) && rawMonthly >= 0
      ? Math.round(rawMonthly * 100) / 100
      : 0;

  const rawTotal = parseFloat(String(obj.totalInvested ?? obj.totalAmount ?? obj.amount ?? 0));
  const totalInvested =
    !isNaN(rawTotal) && isFinite(rawTotal) && rawTotal >= 0
      ? Math.round(rawTotal * 100) / 100
      : 0;

  const hasPurchasePrice =
    obj.purchasePrice !== undefined && obj.purchasePrice !== null && obj.purchasePrice !== '';
  const rawPurchase = hasPurchasePrice ? parseFloat(String(obj.purchasePrice)) : NaN;
  const purchasePrice =
    Number.isFinite(rawPurchase) && rawPurchase >= 0
      ? Math.round(rawPurchase * 100) / 100
      : undefined;

  const hasCurrentVal =
    obj.currentValue !== undefined && obj.currentValue !== null && obj.currentValue !== '';
  const rawCurrent = hasCurrentVal ? parseFloat(String(obj.currentValue)) : NaN;
  const currentValue =
    Number.isFinite(rawCurrent) && rawCurrent >= 0
      ? Math.round(rawCurrent * 100) / 100
      : undefined;

  let lastValuedAt: string | undefined = undefined;
  if (typeof obj.lastValuedAt === 'string' && obj.lastValuedAt.trim() !== '') {
    if (isValidCalendarDate(obj.lastValuedAt.trim())) {
      lastValuedAt = obj.lastValuedAt.trim();
    }
  }

  let startDate: string;
  const rawStart =
    obj.startDate !== undefined && obj.startDate !== null && String(obj.startDate).trim() !== ''
      ? String(obj.startDate).trim()
      : obj.date !== undefined && obj.date !== null && String(obj.date).trim() !== ''
        ? String(obj.date).trim()
        : '';
  if (!rawStart) {
    startDate = getTodayStr();
  } else {
    if (!isValidCalendarDate(rawStart)) return null;
    startDate = rawStart;
  }

  const paidMonths: InvestmentRecord['paidMonths'] = {};
  if (obj.paidMonths && typeof obj.paidMonths === 'object' && !Array.isArray(obj.paidMonths)) {
    Object.entries(obj.paidMonths as Record<string, unknown>).forEach(([ym, val]) => {
      if (/^\d{4}-\d{2}$/.test(ym) && val) {
        const valObj = typeof val === 'object' ? (val as Record<string, unknown>) : null;
        const amt = valObj ? parseFloat(String(valObj.amount ?? monthlyAmount)) || monthlyAmount : monthlyAmount;
        paidMonths[ym] = {
          paidAt: valObj && valObj.paidAt ? String(valObj.paidAt) : new Date().toISOString(),
          amount: Math.round(Math.max(0, amt) * 100) / 100,
        };
      }
    });
  }

  return {
    id: sanitizeRecordId(obj.id) || generateRecordId('inv' + fallbackSuffix),
    name: name.slice(0, 60),
    category: String(obj.category || 'Mutual Fund / SIP').trim() || 'Mutual Fund / SIP',
    monthlyAmount,
    totalInvested,
    purchasePrice,
    currentValue,
    lastValuedAt,
    startDate,
    active: obj.active !== false,
    note: clampNote(obj.note || obj.reason, 100),
    paidMonths,
    createdAt: obj.createdAt ? String(obj.createdAt) : new Date().toISOString(),
  };
}

export function normalizeCategoryGoals(raw: unknown): CategoryGoals {
  const clean: CategoryGoals = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  Object.entries(raw as Record<string, unknown>).forEach(([catId, val]) => {
    const key = String(catId || '').trim();
    const num = parseFloat(String(val ?? 0));
    if (key && Number.isFinite(num) && num > 0) {
      clean[key] = Math.round(num * 100) / 100;
    }
  });
  return clean;
}

export function normalizeRecurringRule(item: unknown, fallbackSuffix = ''): RecurringRule | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const type: EntryType = obj.type === 'earning' ? 'earning' : 'expense';
  const rawAmt = parseFloat(String(obj.amount ?? 0));
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) return null;
  const amount = Math.round(Math.abs(rawAmt) * 100) / 100;

  const freqRaw = String(obj.frequency || 'monthly').toLowerCase();
  const frequency: RecurrenceFrequency =
    freqRaw === 'daily' || freqRaw === 'weekly' || freqRaw === 'monthly' ? freqRaw : 'monthly';

  const modeRaw = String(obj.paymentMode || 'UPI').trim();
  const paymentMode: PaymentMode =
    modeRaw === 'Cash' || modeRaw === 'Bank' || modeRaw === 'UPI' ? modeRaw : 'UPI';

  const today = getTodayStr();
  let startDate = today;
  if (obj.startDate !== undefined && obj.startDate !== null && String(obj.startDate).trim() !== '') {
    const trimmed = String(obj.startDate).trim();
    if (!isValidCalendarDate(trimmed)) return null;
    startDate = trimmed;
  }

  let nextDueDate = startDate;
  if (obj.nextDueDate !== undefined && obj.nextDueDate !== null && String(obj.nextDueDate).trim() !== '') {
    const trimmed = String(obj.nextDueDate).trim();
    if (!isValidCalendarDate(trimmed)) return null;
    nextDueDate = trimmed;
  }

  let endDate: string | undefined = undefined;
  if (obj.endDate !== undefined && obj.endDate !== null && String(obj.endDate).trim() !== '') {
    const trimmed = String(obj.endDate).trim();
    if (!isValidCalendarDate(trimmed)) return null;
    endDate = trimmed;
  }

  let lastGeneratedDate: string | undefined = undefined;
  if (
    typeof obj.lastGeneratedDate === 'string' &&
    isValidCalendarDate(obj.lastGeneratedDate.trim())
  ) {
    lastGeneratedDate = obj.lastGeneratedDate.trim();
  }

  return {
    id: sanitizeRecordId(obj.id) || generateRecordId('rr' + fallbackSuffix),
    type,
    category:
      String(obj.category || (type === 'earning' ? 'Customer' : 'Rent')).trim() || 'Rent',
    amount,
    paymentMode,
    note: clampNote(obj.note, MAX_NOTE_LENGTH),
    frequency,
    startDate,
    nextDueDate,
    endDate,
    lastGeneratedDate,
    active: obj.active !== false,
    createdAt: obj.createdAt ? String(obj.createdAt) : new Date().toISOString(),
  };
}

export function sortEntriesNewestFirst(list: ExpenseEntry[]): ExpenseEntry[] {
  return [...list].sort((a, b) => {
    const dateCmp = (b.date || '').localeCompare(a.date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

// =========================================================
// STORAGE IO WITH QUARANTINE & ATOMIC ROLLBACK
// =========================================================
let quarantineWriteQuotaFull = false;

export function setStorageDirectSafe(key: string, val: string): boolean {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
}

function quarantineCorruptStorage(
  corruptedKeys: Set<string>,
  key: string,
  rawValue: string | null,
  reason: string
) {
  if (!key) return;
  corruptedKeys.add(key);
  if (quarantineWriteQuotaFull) return;
  if (typeof rawValue !== 'string' || !rawValue.length) return;
  try {
    const rawQ = localStorage.getItem(CORRUPT_QUARANTINE_KEY);
    const parsedQ = rawQ ? JSON.parse(rawQ) : {};
    const box =
      parsedQ && typeof parsedQ === 'object' && !Array.isArray(parsedQ)
        ? (parsedQ as Record<string, unknown[]>)
        : {};
    const list = Array.isArray(box[key]) ? box[key].slice(0, 1) : [];
    list.unshift({
      quarantinedAt: new Date().toISOString(),
      reason: String(reason || 'parse_error'),
      raw: rawValue.slice(0, 120000),
    });
    box[key] = list;
    setStorageDirectSafe(CORRUPT_QUARANTINE_KEY, JSON.stringify(box));
  } catch {
    quarantineWriteQuotaFull = true;
  }
}

export const DROPPED_ROWS_PREFIX = 'dropped_rows:';

export function isDroppedRowsQuarantineKey(key: string): boolean {
  return typeof key === 'string' && key.startsWith(DROPPED_ROWS_PREFIX);
}

export function getTargetKeyFromQuarantineKey(key: string): string {
  return isDroppedRowsQuarantineKey(key) ? key.slice(DROPPED_ROWS_PREFIX.length) : key;
}

export function upsertQuarantinedKeyRecord(
  key: string,
  rawValue: string,
  reason: string
): boolean {
  if (!key || typeof rawValue !== 'string' || !rawValue.length) return false;
  if (quarantineWriteQuotaFull) return false;
  try {
    const rawQ = localStorage.getItem(CORRUPT_QUARANTINE_KEY);
    const parsedQ = rawQ ? JSON.parse(rawQ) : {};
    const box =
      parsedQ && typeof parsedQ === 'object' && !Array.isArray(parsedQ)
        ? (parsedQ as Record<string, unknown[]>)
        : {};
    box[key] = [
      {
        quarantinedAt: new Date().toISOString(),
        reason: String(reason || 'validation_dropped'),
        raw: rawValue.slice(0, 500000),
      },
    ];
    return setStorageDirectSafe(CORRUPT_QUARANTINE_KEY, JSON.stringify(box));
  } catch {
    quarantineWriteQuotaFull = true;
    return false;
  }
}

export const STORAGE_KEY_LABELS: Record<string, string> = {
  [STORAGE_KEY]: 'Active Transactions',
  [TRASH_KEY]: 'Trash Bin',
  [BUDGET_KEY]: 'Monthly Budget',
  [THEME_KEY]: 'Theme Preference',
  [CUSTOM_CATS_KEY]: 'Custom Categories',
  [QUICK_PRESETS_KEY]: 'Quick-Add Presets',
  [TOD_DEFAULTS_KEY]: 'Smart Time-of-Day Defaults',
  [FIXED_BILLS_KEY]: 'Monthly Fixed Bills',
  [BACKUP_META_KEY]: 'Backup Metadata',
  [PRIVACY_KEY]: 'Privacy Preference',
  [TRACKING_START_KEY]: 'Tracking Start Date',
  [LOANS_KEY]: 'Borrow / Lend Records',
  [INVESTMENTS_KEY]: 'Investment Records',
  [CATEGORY_GOALS_KEY]: 'Category Monthly Goals',
  [RECURRING_RULES_KEY]: 'Recurring Rules',
};

export function getStorageKeyLabel(key: string): string {
  if (isDroppedRowsQuarantineKey(key)) {
    const baseKey = getTargetKeyFromQuarantineKey(key);
    return `${STORAGE_KEY_LABELS[baseKey] || baseKey} (Dropped Rows)`;
  }
  return STORAGE_KEY_LABELS[key] || key;
}

export function getQuarantinedEntries(activeCorruptedKeys: Iterable<string> = []): QuarantineEntry[] {
  const activeSet = new Set(activeCorruptedKeys);
  const result: QuarantineEntry[] = [];
  const seenKeys = new Set<string>();

  try {
    const rawQ = localStorage.getItem(CORRUPT_QUARANTINE_KEY);
    if (rawQ) {
      const parsedQ = JSON.parse(rawQ);
      if (parsedQ && typeof parsedQ === 'object' && !Array.isArray(parsedQ)) {
        Object.entries(parsedQ as Record<string, unknown>).forEach(([key, listVal]) => {
          const list = Array.isArray(listVal) ? listVal : [];
          const latest = list[0] as
            | {quarantinedAt?: unknown; reason?: unknown; raw?: unknown}
            | undefined;
          if (!latest || typeof latest !== 'object') return;
          seenKeys.add(key);
          result.push({
            key,
            label: getStorageKeyLabel(key),
            quarantinedAt: String(latest.quarantinedAt || ''),
            reason: String(latest.reason || 'parse_error'),
            raw: typeof latest.raw === 'string' ? latest.raw : '',
            isActiveCorrupt: activeSet.has(key),
          });
        });
      }
    }
  } catch {
    // Ignore malformed quarantine container
  }

  // Also surface any key currently marked corrupt in memory whose raw string is still in localStorage
  activeSet.forEach((key) => {
    if (seenKeys.has(key)) return;
    let raw = '';
    try {
      raw = localStorage.getItem(key) || '';
    } catch {
      raw = '';
    }
    result.push({
      key,
      label: getStorageKeyLabel(key),
      quarantinedAt: new Date().toISOString(),
      reason: 'storage_read_or_shape_error',
      raw,
      isActiveCorrupt: true,
    });
  });

  return result;
}

export function removeQuarantinedKeyRecord(key: string): void {
  try {
    const rawQ = localStorage.getItem(CORRUPT_QUARANTINE_KEY);
    if (!rawQ) return;
    const parsedQ = JSON.parse(rawQ);
    if (parsedQ && typeof parsedQ === 'object' && !Array.isArray(parsedQ)) {
      const box = {...(parsedQ as Record<string, unknown>)};
      delete box[key];
      if (Object.keys(box).length === 0) {
        localStorage.removeItem(CORRUPT_QUARANTINE_KEY);
      } else {
        setStorageDirectSafe(CORRUPT_QUARANTINE_KEY, JSON.stringify(box));
      }
    }
  } catch {
    // Ignore
  }
}

/**
 * Attempts to salvage valid JSON array objects or valid values from a quarantined raw payload.
 * Handles truncated JSON arrays by scanning for balanced top-level `{ ... }` objects.
 */
export function salvageJsonArrayObjects(raw: string): unknown[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];

  // First try direct JSON.parse
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') return [parsed];
  } catch {
    // Fall through to object-by-object salvage
  }

  const salvaged: unknown[] = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let objStart = -1;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const candidate = trimmed.slice(objStart, i + 1);
        try {
          const parsedObj = JSON.parse(candidate);
          if (parsedObj && typeof parsedObj === 'object') {
            salvaged.push(parsedObj);
          }
        } catch {
          // Skip malformed object fragment
        }
        objStart = -1;
      } else if (depth < 0) {
        depth = 0;
        objStart = -1;
      }
    }
  }

  return salvaged;
}

function readJsonKeySafe<T>(
  corruptedKeys: Set<string>,
  key: string,
  fallback: T,
  validatorFn?: (val: unknown) => boolean
): {value: T; present: boolean; corrupt: boolean} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    corruptedKeys.add(key);
    return {value: fallback, present: false, corrupt: true};
  }
  if (raw === null || raw === '') {
    return {value: fallback, present: false, corrupt: false};
  }
  try {
    const parsed = JSON.parse(raw);
    if (validatorFn && !validatorFn(parsed)) {
      quarantineCorruptStorage(corruptedKeys, key, raw, 'invalid_shape');
      return {value: fallback, present: true, corrupt: true};
    }
    return {value: parsed as T, present: true, corrupt: false};
  } catch (err) {
    quarantineCorruptStorage(
      corruptedKeys,
      key,
      raw,
      err instanceof Error ? err.message : 'json_parse_error'
    );
    return {value: fallback, present: true, corrupt: true};
  }
}

function readNumberKeySafe(
  corruptedKeys: Set<string>,
  key: string,
  fallback: number
): {value: number; present: boolean; corrupt: boolean} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    corruptedKeys.add(key);
    return {value: fallback, present: false, corrupt: true};
  }
  if (raw === null || raw === '') {
    return {value: fallback, present: false, corrupt: false};
  }
  const trimmed = String(raw).trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    quarantineCorruptStorage(corruptedKeys, key, raw, 'invalid_number');
    return {value: fallback, present: true, corrupt: true};
  }
  const num = parseFloat(trimmed);
  if (!isFinite(num) || num < 0) {
    quarantineCorruptStorage(corruptedKeys, key, raw, 'out_of_range_number');
    return {value: fallback, present: true, corrupt: true};
  }
  return {value: Math.round(num * 100) / 100, present: true, corrupt: false};
}

export function remapLegacyCustomCategoryRefs(state: {
  customCategories: CustomCategory[];
  entries: ExpenseEntry[];
  trashEntries: ExpenseEntry[];
  quickPresets: QuickPreset[];
  todDefaults: TodDefaults;
  fixedBills: FixedBill[];
  categoryGoals?: CategoryGoals;
  recurringRules?: RecurringRule[];
  onGoalCollision?: (collision: {
    category: string;
    targetId: string;
    previousGoal: number;
    existingGoal: number;
    keptGoal: number;
    supersededGoal: number;
  }) => void;
}): boolean {
  if (!Array.isArray(state.customCategories) || state.customCategories.length === 0) return false;
  let remappedCount = 0;

  const expLabelToId = new Map<string, string>();
  const earnLabelToId = new Map<string, string>();

  state.customCategories.forEach((c) => {
    if (!c || !c.id || !c.label) return;
    if (c.type === 'earning') {
      if (!earnLabelToId.has(c.label)) earnLabelToId.set(c.label, c.id);
    } else {
      if (!expLabelToId.has(c.label)) expLabelToId.set(c.label, c.id);
    }
  });

  const validExpIds = new Set(getExpenseCategories(state.customCategories).map((c) => c.id));
  const validEarnIds = new Set(getEarningCategories(state.customCategories).map((c) => c.id));

  const remapList = (list: ExpenseEntry[]) => {
    list.forEach((item) => {
      if (item.type === 'earning') {
        if (!validEarnIds.has(item.category) && earnLabelToId.has(item.category)) {
          item.category = earnLabelToId.get(item.category)!;
          remappedCount++;
        }
      } else {
        if (!validExpIds.has(item.category) && expLabelToId.has(item.category)) {
          item.category = expLabelToId.get(item.category)!;
          remappedCount++;
        }
      }
    });
  };

  remapList(state.entries);
  remapList(state.trashEntries);

  state.quickPresets.forEach((p) => {
    if (p.type === 'earning') {
      if (!validEarnIds.has(p.category) && earnLabelToId.has(p.category)) {
        p.category = earnLabelToId.get(p.category)!;
        remappedCount++;
      }
    } else {
      if (!validExpIds.has(p.category) && expLabelToId.has(p.category)) {
        p.category = expLabelToId.get(p.category)!;
        remappedCount++;
      }
    }
  });

  (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
    const slotDef = state.todDefaults[slot];
    if (slotDef && !validExpIds.has(slotDef.category) && expLabelToId.has(slotDef.category)) {
      slotDef.category = expLabelToId.get(slotDef.category)!;
      remappedCount++;
    }
  });

  state.fixedBills.forEach((b) => {
    if (!validExpIds.has(b.key) && expLabelToId.has(b.key)) {
      b.key = expLabelToId.get(b.key)!;
      remappedCount++;
    }
  });

  if (Array.isArray(state.recurringRules)) {
    state.recurringRules.forEach((rule) => {
      if (rule.type === 'earning') {
        if (!validEarnIds.has(rule.category) && earnLabelToId.has(rule.category)) {
          rule.category = earnLabelToId.get(rule.category)!;
          remappedCount++;
        }
      } else {
        if (!validExpIds.has(rule.category) && expLabelToId.has(rule.category)) {
          rule.category = expLabelToId.get(rule.category)!;
          remappedCount++;
        }
      }
    });
  }

  if (state.categoryGoals && typeof state.categoryGoals === 'object') {
    Object.keys(state.categoryGoals).forEach((goalKey) => {
      if (!validExpIds.has(goalKey) && expLabelToId.has(goalKey)) {
        const targetId = expLabelToId.get(goalKey)!;
        const oldVal = state.categoryGoals![goalKey];
        delete state.categoryGoals![goalKey];
        const existingVal = state.categoryGoals![targetId];
        if (existingVal === undefined) {
          state.categoryGoals![targetId] = oldVal;
        } else {
          const keptGoal = Math.max(existingVal, oldVal);
          state.categoryGoals![targetId] = keptGoal;
          if (existingVal !== oldVal && state.onGoalCollision) {
            state.onGoalCollision({
              category: goalKey,
              targetId,
              previousGoal: oldVal,
              existingGoal: existingVal,
              keptGoal,
              supersededGoal: Math.min(existingVal, oldVal),
            });
          }
        }
        remappedCount++;
      }
    });
  }

  return remappedCount > 0;
}

export function loadInitialData(): AppDataSnapshot {
  let migratedFromV1 = false;
  const corruptedSet = new Set<string>();
  const droppedOnLoad: DroppedLoadCollection[] = [];

  const normalizeCollection = <T,>(
    storageKey: string,
    rawList: unknown[],
    normalizer: (item: unknown, idx: number) => T | null
  ): T[] => {
    const valid: T[] = [];
    const dropped: unknown[] = [];
    rawList.forEach((item, idx) => {
      const norm = normalizer(item, idx);
      if (norm !== null) {
        valid.push(norm);
      } else {
        dropped.push(item);
      }
    });
    if (dropped.length > 0) {
      const qKey = `${DROPPED_ROWS_PREFIX}${storageKey}`;
      upsertQuarantinedKeyRecord(
        qKey,
        JSON.stringify(dropped, null, 2),
        `${dropped.length} row${dropped.length === 1 ? '' : 's'} failed validation on load`
      );
      droppedOnLoad.push({
        storageKey,
        quarantineKey: qKey,
        label: getStorageKeyLabel(storageKey),
        droppedCount: dropped.length,
        rawDropped: dropped,
      });
    }
    return valid;
  };

  // 1. Entries
  let entries: ExpenseEntry[] = [];
  const v2EntriesRes = readJsonKeySafe<unknown[] | null>(corruptedSet, STORAGE_KEY, null, Array.isArray);
  if (v2EntriesRes.present && !v2EntriesRes.corrupt && v2EntriesRes.value) {
    entries = normalizeCollection(STORAGE_KEY, v2EntriesRes.value, (item, idx) =>
      normalizeEntry(item, String(idx))
    );
  } else if (!v2EntriesRes.present) {
    const v1EntriesRes = readJsonKeySafe<unknown[] | null>(
      corruptedSet,
      'daily_expense_record_entries_v1',
      null,
      Array.isArray
    );
    if (v1EntriesRes.present && !v1EntriesRes.corrupt && v1EntriesRes.value) {
      entries = normalizeCollection(STORAGE_KEY, v1EntriesRes.value, (item, idx) =>
        normalizeEntry(item, String(idx))
      );
      migratedFromV1 = true;
    }
  }

  // 2. Trash Entries
  let trashEntries: ExpenseEntry[] = [];
  const v2TrashRes = readJsonKeySafe<unknown[] | null>(corruptedSet, TRASH_KEY, null, Array.isArray);
  if (v2TrashRes.present && !v2TrashRes.corrupt && v2TrashRes.value) {
    trashEntries = normalizeCollection(TRASH_KEY, v2TrashRes.value, (item, idx) =>
      normalizeEntry(item, 't' + idx)
    );
  } else if (!v2TrashRes.present) {
    const v1TrashRes = readJsonKeySafe<unknown[] | null>(
      corruptedSet,
      'daily_expense_record_trash_v1',
      null,
      Array.isArray
    );
    if (v1TrashRes.present && !v1TrashRes.corrupt && v1TrashRes.value) {
      trashEntries = normalizeCollection(TRASH_KEY, v1TrashRes.value, (item, idx) =>
        normalizeEntry(item, 't' + idx)
      );
      migratedFromV1 = true;
    }
  }

  // Cross-dedupe Active and Trash so the same ID never lives in both collections (L4)
  if (entries.length > 0 && trashEntries.length > 0) {
    const activeIds = new Set(entries.map((e) => e.id));
    trashEntries = trashEntries.filter((t) => !activeIds.has(t.id));
  }

  // 3. Budget
  let monthlyBudget = 0;
  const v2BudgetRes = readNumberKeySafe(corruptedSet, BUDGET_KEY, 0);
  if (v2BudgetRes.present && !v2BudgetRes.corrupt) {
    monthlyBudget = v2BudgetRes.value;
  } else if (!v2BudgetRes.present) {
    const v1BudgetRes = readNumberKeySafe(corruptedSet, 'daily_expense_record_budget_v1', 0);
    if (v1BudgetRes.present && !v1BudgetRes.corrupt) {
      monthlyBudget = v1BudgetRes.value;
      migratedFromV1 = true;
    }
  }

  // 4. Custom Categories
  let customCategories: CustomCategory[] = [];
  const ccRes = readJsonKeySafe<unknown[]>(corruptedSet, CUSTOM_CATS_KEY, [], Array.isArray);
  if (!ccRes.corrupt && Array.isArray(ccRes.value)) {
    const seenCatIds = new Set([
      ...DEFAULT_EXPENSE_CATEGORIES.map((c) => c.id),
      ...DEFAULT_EARNING_CATEGORIES.map((c) => c.id),
    ]);
    customCategories = normalizeCollection(CUSTOM_CATS_KEY, ccRes.value, (cc) => {
      const norm = normalizeCustomCategory(cc, seenCatIds);
      if (norm) seenCatIds.add(norm.id);
      return norm;
    });
  }

  // 5. Quick Presets
  const qpRes = readJsonKeySafe<unknown[] | null>(corruptedSet, QUICK_PRESETS_KEY, null, Array.isArray);
  const cleanQP =
    !qpRes.corrupt && Array.isArray(qpRes.value)
      ? normalizeCollection(QUICK_PRESETS_KEY, qpRes.value, (p, i) => normalizeQuickPreset(p, i))
      : [];
  const quickPresets = cleanQP.length > 0 ? cleanQP : DEFAULT_QUICK_PRESETS.map((p) => ({...p}));

  // 6. Smart TOD Defaults
  const todRes = readJsonKeySafe<Record<string, unknown> | null>(
    corruptedSet,
    TOD_DEFAULTS_KEY,
    null,
    (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))
  );
  let todDefaults: TodDefaults = {autoLearn: true};
  if (!todRes.corrupt && todRes.value) {
    todDefaults = normalizeTodDefaults(todRes.value);
    const droppedTod: Array<{field: string; value: unknown; reason: string}> = [];
    const rawTod = todRes.value;
    if (rawTod.autoLearn !== undefined && typeof rawTod.autoLearn !== 'boolean') {
      droppedTod.push({field: 'autoLearn', value: rawTod.autoLearn, reason: 'expected boolean'});
    }
    (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
      const val = rawTod[slot];
      if (val === undefined) return;
      const isObj = Boolean(val && typeof val === 'object' && !Array.isArray(val));
      const cat = isObj ? String((val as Record<string, unknown>).category ?? '').trim() : '';
      if (!isObj || !cat) {
        droppedTod.push({
          field: slot,
          value: val,
          reason: !isObj ? 'invalid slot object' : 'missing category',
        });
      }
    });
    if (droppedTod.length > 0) {
      const qKey = `${DROPPED_ROWS_PREFIX}${TOD_DEFAULTS_KEY}`;
      upsertQuarantinedKeyRecord(
        qKey,
        JSON.stringify(droppedTod, null, 2),
        `${droppedTod.length} smart default setting${droppedTod.length === 1 ? '' : 's'} failed validation on load`
      );
      droppedOnLoad.push({
        storageKey: TOD_DEFAULTS_KEY,
        quarantineKey: qKey,
        label: getStorageKeyLabel(TOD_DEFAULTS_KEY),
        droppedCount: droppedTod.length,
        rawDropped: droppedTod,
      });
    }
  }

  // 7. Fixed Bills
  const fbRes = readJsonKeySafe<unknown[] | null>(corruptedSet, FIXED_BILLS_KEY, null, Array.isArray);
  const cleanFB =
    !fbRes.corrupt && Array.isArray(fbRes.value)
      ? normalizeCollection(FIXED_BILLS_KEY, fbRes.value, (b) => normalizeFixedBill(b))
      : [];
  const fixedBills =
    cleanFB.length > 0 ? cleanFB : DEFAULT_FIXED_BILLS.map((b) => ({...b, paidMonths: {}}));

  // 8. Backup Metadata
  const bmRes = readJsonKeySafe<Record<string, unknown> | null>(
    corruptedSet,
    BACKUP_META_KEY,
    null,
    (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))
  );
  const backupMeta: BackupMeta =
    !bmRes.corrupt && bmRes.value
      ? {
          lastBackupAt: Number(bmRes.value.lastBackupAt) || 0,
          entriesSinceBackup: Number(bmRes.value.entriesSinceBackup) || 0,
        }
      : {lastBackupAt: 0, entriesSinceBackup: 0};

  // 9. Privacy
  let privacyHidden = false;
  try {
    privacyHidden = localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    privacyHidden = false;
  }

  // 10. Tracking start date
  let trackingStartDate = '';
  try {
    const ts = localStorage.getItem(TRACKING_START_KEY);
    if (ts && !isValidCalendarDate(ts)) {
      quarantineCorruptStorage(corruptedSet, TRACKING_START_KEY, ts, 'invalid_calendar_date');
      trackingStartDate = '';
    } else {
      trackingStartDate = ts || '';
    }
  } catch {
    trackingStartDate = '';
  }

  // 11. Loans
  const lnRes = readJsonKeySafe<unknown[]>(corruptedSet, LOANS_KEY, [], Array.isArray);
  const loanRecords =
    !lnRes.corrupt && Array.isArray(lnRes.value)
      ? normalizeCollection(LOANS_KEY, lnRes.value, (item, idx) =>
          normalizeLoanRecord(item, String(idx))
        )
      : [];

  // 12. Investments
  const invRes = readJsonKeySafe<unknown[]>(corruptedSet, INVESTMENTS_KEY, [], Array.isArray);
  const investmentRecords =
    !invRes.corrupt && Array.isArray(invRes.value)
      ? normalizeCollection(INVESTMENTS_KEY, invRes.value, (item, idx) =>
          normalizeInvestmentRecord(item, String(idx))
        )
      : [];

  // 13. Category Spending Goals
  const goalsRes = readJsonKeySafe<Record<string, unknown>>(
    corruptedSet,
    CATEGORY_GOALS_KEY,
    {},
    (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))
  );
  let categoryGoals: CategoryGoals = {};
  const droppedGoals: Array<Record<string, unknown>> = [];
  if (!goalsRes.corrupt && goalsRes.present && goalsRes.value) {
    categoryGoals = normalizeCategoryGoals(goalsRes.value);
    Object.entries(goalsRes.value).forEach(([catId, val]) => {
      const key = String(catId || '').trim();
      const num = parseFloat(String(val ?? ''));
      if (!key) {
        droppedGoals.push({category: catId, value: val, reason: 'empty category key'});
      } else if (!Number.isFinite(num) || num <= 0) {
        droppedGoals.push({
          category: key,
          value: val,
          reason: 'invalid or non-positive goal amount',
        });
      }
    });
  }

  // 14. Recurring Transaction Rules
  const recRes = readJsonKeySafe<unknown[]>(corruptedSet, RECURRING_RULES_KEY, [], Array.isArray);
  const recurringRules =
    !recRes.corrupt && Array.isArray(recRes.value)
      ? normalizeCollection(RECURRING_RULES_KEY, recRes.value, (item, idx) =>
          normalizeRecurringRule(item, String(idx))
        )
      : [];

  const didRemapLegacyCats = remapLegacyCustomCategoryRefs({
    customCategories,
    entries,
    trashEntries,
    quickPresets,
    todDefaults,
    fixedBills,
    categoryGoals,
    recurringRules,
    onGoalCollision: (collision) => {
      droppedGoals.push({
        ...collision,
        reason: `goal_remap_collision (kept larger goal ${collision.keptGoal}, archived ${collision.supersededGoal})`,
      });
    },
  });

  if (droppedGoals.length > 0) {
    const qKey = `${DROPPED_ROWS_PREFIX}${CATEGORY_GOALS_KEY}`;
    upsertQuarantinedKeyRecord(
      qKey,
      JSON.stringify(droppedGoals, null, 2),
      `${droppedGoals.length} category goal${droppedGoals.length === 1 ? '' : 's'} needed review on load`
    );
    droppedOnLoad.push({
      storageKey: CATEGORY_GOALS_KEY,
      quarantineKey: qKey,
      label: getStorageKeyLabel(CATEGORY_GOALS_KEY),
      droppedCount: droppedGoals.length,
      rawDropped: droppedGoals,
    });
  }

  return {
    entries,
    trashEntries,
    monthlyBudget,
    customCategories,
    quickPresets,
    todDefaults,
    fixedBills,
    backupMeta,
    privacyHidden,
    trackingStartDate,
    loanRecords,
    investmentRecords,
    categoryGoals,
    recurringRules,
    corruptedKeys: Array.from(corruptedSet),
    droppedOnLoad,
    migratedOrRemapped: migratedFromV1 || didRemapLegacyCats,
  };
}

export function loadInitialTheme(): boolean {
  try {
    let saved = localStorage.getItem(THEME_KEY);
    if (saved === null) {
      const v1Theme = localStorage.getItem('daily_expense_record_theme_v1');
      if (v1Theme === 'dark' || v1Theme === 'light') {
        saved = v1Theme;
        setStorageDirectSafe(THEME_KEY, saved);
      }
    }
    if (saved) return saved === 'dark';
  } catch {
    // ignore
  }
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

export function buildPersistKeyMap(data: {
  entries: ExpenseEntry[];
  trashEntries: ExpenseEntry[];
  monthlyBudget: number;
  isDark: boolean;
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
}): Array<[string, string]> {
  return [
    [STORAGE_KEY, JSON.stringify(data.entries)],
    [TRASH_KEY, JSON.stringify(data.trashEntries)],
    [BUDGET_KEY, String(data.monthlyBudget)],
    [THEME_KEY, data.isDark ? 'dark' : 'light'],
    [CUSTOM_CATS_KEY, JSON.stringify(data.customCategories)],
    [QUICK_PRESETS_KEY, JSON.stringify(data.quickPresets)],
    [TOD_DEFAULTS_KEY, JSON.stringify(data.todDefaults)],
    [FIXED_BILLS_KEY, JSON.stringify(data.fixedBills)],
    [BACKUP_META_KEY, JSON.stringify(data.backupMeta)],
    [PRIVACY_KEY, data.privacyHidden ? '1' : '0'],
    [TRACKING_START_KEY, data.trackingStartDate || ''],
    [LOANS_KEY, JSON.stringify(data.loanRecords)],
    [INVESTMENTS_KEY, JSON.stringify(data.investmentRecords)],
    [CATEGORY_GOALS_KEY, JSON.stringify(data.categoryGoals)],
    [RECURRING_RULES_KEY, JSON.stringify(data.recurringRules)],
  ];
}

export function persistAllSnapshot(
  data: {
    entries: ExpenseEntry[];
    trashEntries: ExpenseEntry[];
    monthlyBudget: number;
    isDark: boolean;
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
  },
  corruptedKeys: Set<string>,
  lastWrittenMap?: Map<string, string>
): 'ok' | 'quota_error' | 'corrupt_blocked' {
  const keyMap = buildPersistKeyMap(data);

  const snapshots: Array<{
    key: string;
    serialized: string;
    prevVal: string | null;
    hadPrev: boolean;
  }> = [];
  let blockedCorruptOverwrite = false;

  for (const [key, serialized] of keyMap) {
    if (corruptedKeys.has(key)) {
      blockedCorruptOverwrite = true;
      continue;
    }
    // Fast skip when unchanged from last successful write
    if (lastWrittenMap && lastWrittenMap.get(key) === serialized) {
      continue;
    }
    let prevVal: string | null = null;
    let hadPrev = false;
    try {
      prevVal = localStorage.getItem(key);
      hadPrev = prevVal !== null;
    } catch {
      // ignore
    }
    // Also skip writing if localStorage already holds the exact same string
    if (hadPrev && prevVal === serialized) {
      lastWrittenMap?.set(key, serialized);
      continue;
    }
    snapshots.push({key, serialized, prevVal, hadPrev});
  }

  if (snapshots.length === 0) {
    return blockedCorruptOverwrite ? 'corrupt_blocked' : 'ok';
  }

  let failedIdx = -1;
  for (let i = 0; i < snapshots.length; i++) {
    const item = snapshots[i];
    try {
      localStorage.setItem(item.key, item.serialized);
    } catch {
      failedIdx = i;
      break;
    }
  }

  if (failedIdx !== -1) {
    for (let j = failedIdx - 1; j >= 0; j--) {
      const prevItem = snapshots[j];
      try {
        if (prevItem.hadPrev && prevItem.prevVal !== null) {
          localStorage.setItem(prevItem.key, prevItem.prevVal);
        } else {
          localStorage.removeItem(prevItem.key);
        }
      } catch {
        // best-effort rollback
      }
    }
    return 'quota_error';
  }

  if (lastWrittenMap) {
    for (const item of snapshots) {
      lastWrittenMap.set(item.key, item.serialized);
    }
  }

  return blockedCorruptOverwrite ? 'corrupt_blocked' : 'ok';
}

// =========================================================
// NO-SPEND STREAK & ACTIVE TRACKING WINDOW
// =========================================================
export interface NoSpendStats {
  hasHistory: boolean;
  isStaleHistory: boolean;
  activeStartDate: string | null;
  monthWindowStart: string | null;
  streak: number;
  noSpendThisMonth: number;
  trackedDaysThisMonth: number;
  startedThisMonth: boolean;
  ignoredSparseOlder: boolean;
  isManualStart: boolean;
}

export function calculateNoSpendStats(
  entriesList: ExpenseEntry[],
  nowDate = new Date(),
  manualStartDate = ''
): NoSpendStats {
  const today = formatDateYMD(nowDate);
  const curMonth = today.slice(0, 7);
  const monthStart = `${curMonth}-01`;
  const dayOfMonth = nowDate.getDate();
  const SPARSE_GAP_THRESHOLD_DAYS = 30;

  const allActivityDatesSet = new Set<string>();
  const allSpentDays = new Set<string>();

  for (const e of entriesList) {
    if (!e || !isValidCalendarDate(e.date)) continue;
    if (e.date > today) continue;
    allActivityDatesSet.add(e.date);
    const amt = Math.abs(Number(e.amount) || 0);
    if (e.type === 'expense' && amt > 0) {
      allSpentDays.add(e.date);
    }
  }

  const hasValidManualStart = Boolean(
    isValidCalendarDate(manualStartDate) && manualStartDate <= today
  );

  let activeStartDate: string | null = null;
  let ignoredSparseOlder = false;

  if (hasValidManualStart) {
    activeStartDate = manualStartDate;
  } else {
    const sortedDesc = Array.from(allActivityDatesSet).sort((a, b) => b.localeCompare(a));
    if (sortedDesc.length === 0) {
      return {
        hasHistory: false,
        isStaleHistory: false,
        activeStartDate: null,
        monthWindowStart: null,
        streak: 0,
        noSpendThisMonth: 0,
        trackedDaysThisMonth: 0,
        startedThisMonth: false,
        ignoredSparseOlder: false,
        isManualStart: false,
      };
    }

    if (daysBetweenYMD(sortedDesc[0], today) > SPARSE_GAP_THRESHOLD_DAYS) {
      return {
        hasHistory: false,
        isStaleHistory: true,
        activeStartDate: null,
        monthWindowStart: null,
        streak: 0,
        noSpendThisMonth: 0,
        trackedDaysThisMonth: 0,
        startedThisMonth: false,
        ignoredSparseOlder: true,
        isManualStart: false,
      };
    }

    activeStartDate = sortedDesc[0];
    for (let i = 1; i < sortedDesc.length; i++) {
      const gap = daysBetweenYMD(sortedDesc[i], sortedDesc[i - 1]);
      if (gap > SPARSE_GAP_THRESHOLD_DAYS) {
        ignoredSparseOlder = true;
        break;
      }
      activeStartDate = sortedDesc[i];
    }
  }

  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - i);
    const ds = formatDateYMD(d);
    if (activeStartDate && ds < activeStartDate) break;
    if (!allSpentDays.has(ds)) streak++;
    else break;
  }

  const startedThisMonth = Boolean(activeStartDate && activeStartDate > monthStart);
  const monthWindowStart = startedThisMonth && activeStartDate ? activeStartDate : monthStart;
  const windowStartDay = parseInt(monthWindowStart.slice(8, 10), 10) || 1;
  const trackedDaysThisMonth = Math.max(0, dayOfMonth - windowStartDay + 1);

  let spentDaysInWindow = 0;
  allSpentDays.forEach((d) => {
    if (d >= monthWindowStart && d <= today) spentDaysInWindow++;
  });
  const noSpendThisMonth = Math.max(0, trackedDaysThisMonth - spentDaysInWindow);

  return {
    hasHistory: true,
    isStaleHistory: false,
    activeStartDate,
    monthWindowStart,
    streak,
    noSpendThisMonth,
    trackedDaysThisMonth,
    startedThisMonth,
    ignoredSparseOlder,
    isManualStart: hasValidManualStart,
  };
}

// =========================================================
// OFFLINE / STANDALONE RUNTIME DETECTION
// =========================================================
export function isOfflineStandaloneRuntime(): boolean {
  if (typeof window === 'undefined') return true;
  const proto = window.location.protocol;
  if (proto !== 'http:' && proto !== 'https:') return true;
  const host = (window.location.hostname || '').toLowerCase();
  if (host === 'appassets.androidplatform.net') return true;
  if (typeof (window as unknown as {AndroidExport?: unknown}).AndroidExport !== 'undefined') {
    return true;
  }
  return false;
}

// =========================================================
// CSV / JSON IMPORT & EXPORT HELPERS
// =========================================================
const CSV_FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@]|^[\t\r]/;

export function escapeCSVField(val: unknown): string {
  if (val === null || val === undefined) return '';
  let str = String(val);
  // Guard against spreadsheet formula injection in Excel / Google Sheets for string cells
  if (typeof val !== 'number' && CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function parseCSVLine(line: string): string[] {
  const rows = parseCSVDocument(line);
  return rows.length > 0 ? rows[0] : [''];
}

/**
 * Parses an entire RFC-4180 CSV document cleanly with full quoted-newline support,
 * handling leading spaces before quotes (e.g. `, "a,b"`) and preserving intentional
 * whitespace inside quoted fields while trimming unquoted fields.
 */
export function parseCSVDocument(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let wasQuoted = false;
  let afterClosingQuote = false;

  const commitField = () => {
    row.push(wasQuoted ? field : field.trim());
    field = '';
    wasQuoted = false;
    afterClosingQuote = false;
  };

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
        }
      } else {
        field += ch;
      }
    } else if (afterClosingQuote) {
      if (ch === ',') {
        commitField();
      } else if (ch === '\r') {
        if (csvText[i + 1] === '\n') i++;
        commitField();
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
      } else if (ch === '\n') {
        commitField();
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
      } else if (ch === ' ' || ch === '\t') {
        // Ignore insignificant trailing spaces after closing quote before delimiter
      } else {
        // Malformed content after closing quote — append literally
        afterClosingQuote = false;
        field += ch;
      }
    } else {
      if (ch === '"' && !wasQuoted && field.trim().length === 0) {
        field = '';
        inQuotes = true;
        wasQuoted = true;
      } else if (ch === ',') {
        commitField();
      } else if (ch === '\r') {
        if (csvText[i + 1] === '\n') i++;
        commitField();
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
      } else if (ch === '\n') {
        commitField();
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
      } else {
        field += ch;
      }
    }
  }

  commitField();
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export interface CSVHeaderMap {
  id: number;
  date: number;
  time: number;
  type: number;
  category: number;
  amount: number;
  paymentMode: number;
  note: number;
  status: number;
}

/**
 * Validates CSV header names and resolves column indices dynamically.
 * Requires at least Date, Category, and Amount headers.
 */
export function validateExpenseCSVHeaders(headerRow: string[]): {
  valid: boolean;
  map: CSVHeaderMap;
  missingRequired: string[];
} {
  const normalized = headerRow.map((h) =>
    String(h || '')
      .replace(/^\uFEFF/, '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ' ')
  );

  const findIdx = (aliases: string[]): number =>
    normalized.findIndex((h) => aliases.includes(h));

  const map: CSVHeaderMap = {
    id: findIdx(['id', 'entry id', 'record id']),
    date: findIdx(['date', 'entry date', 'transaction date']),
    time: findIdx(['time', 'entry time']),
    type: findIdx(['type', 'entry type', 'kind']),
    category: findIdx(['category', 'cat']),
    amount: findIdx(['amount', 'value', 'sum', 'inr']),
    paymentMode: findIdx(['payment mode', 'mode', 'payment', 'method']),
    note: findIdx(['note', 'notes', 'description', 'memo']),
    status: findIdx(['status', 'state']),
  };

  const missingRequired: string[] = [];
  if (map.date === -1) missingRequired.push('Date');
  if (map.category === -1) missingRequired.push('Category');
  if (map.amount === -1) missingRequired.push('Amount');

  return {
    valid: missingRequired.length === 0,
    map,
    missingRequired,
  };
}

export function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revocation generously so async Android WebView bridge fetches finish even for large exports
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function mergeFixedBills(existingBills: FixedBill[], importedBills: unknown[]): FixedBill[] {
  const normalized = importedBills
    .map(normalizeFixedBill)
    .filter((x): x is FixedBill => x !== null);
  if (normalized.length === 0) return existingBills;
  const map = new Map<string, FixedBill>();
  existingBills.forEach((b) => map.set(b.key, {...b, paidMonths: {...(b.paidMonths || {})}}));
  normalized.forEach((ib) => {
    if (map.has(ib.key)) {
      const existing = map.get(ib.key)!;
      map.set(ib.key, {
        key: ib.key,
        label: ib.label,
        amount: ib.amount,
        paidMonths: {...existing.paidMonths, ...ib.paidMonths},
      });
    } else {
      map.set(ib.key, ib);
    }
  });
  return Array.from(map.values());
}
