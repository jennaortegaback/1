import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BudgetModal,
  CategoryGoalsModal,
  ConfirmActionModal,
  CustomCategoryModal,
  DataBackupModal,
  DecryptImportModal,
  EditEntryModal,
  EncryptedExportModal,
  FixedBillModal,
  ImportPreviewModal,
  InvestmentModal,
  LoanModal,
  LoanPaymentModal,
  PresetModal,
  QuarantineModal,
  RecurringRuleModal,
  ShareHtmlModal,
  SmartDefaultsModal,
  TrackingStartModal,
} from './components/AppModals';
import {ArchiveTab} from './components/ArchiveTab';
import {CalendarTab} from './components/CalendarTab';
import {HistoryTab} from './components/HistoryTab';
import {LoansInvestTab} from './components/LoansInvestTab';
import {
  generateMonthlyPdf,
  MonthlyPdfModal,
  MonthlyPrintSheet,
} from './components/MonthlyPdfReport';
import {OfflineBanner} from './components/OfflineBanner';
import {PWAInstallModal} from './components/PWAInstallModal';
import {RecordTab} from './components/RecordTab';
import {SummaryTab} from './components/SummaryTab';
import {usePWAInstall} from './hooks/usePWAInstall';
import {
  AppTab,
  BackupMeta,
  CategoryGoals,
  ConfirmActionResult,
  CustomCategory,
  DroppedLoadCollection,
  EntryType,
  ExpenseEntry,
  FixedBill,
  HeroScope,
  ImportConflictMode,
  InvestmentRecord,
  LoanDirection,
  LoanPayment,
  LoanRecord,
  PaymentMode,
  PendingImportPreview,
  PeopleInvestSubtab,
  QuarantineEntry,
  QuickPreset,
  RecurrenceFrequency,
  RecurringRule,
  SummaryPeriod,
  ToastState,
  TodDefaults,
  TodSlot,
} from './types';
import {
  decryptBackupEnvelope,
  encryptBackupJson,
  EncryptedBackupEnvelope,
  inspectEncryptedEnvelope,
  isEncryptedBackupEnvelope,
} from './utils/cryptoBackup';
import {
  downloadAndroidProjectZip,
  downloadFreshHtmlFile,
  downloadGitHubPagesZip,
  shareFreshHtmlFile,
} from './utils/freshHtml';
import {
  hapticDelete,
  hapticRestore,
  hapticSave,
  hapticTap,
  hapticWarn,
} from './utils/haptics';
import {
  computeNextOccurrenceDate,
  countDueOccurrences,
  extractAnchorDay,
  processDueRecurringRules,
} from './utils/recurring';
import {
  BUDGET_KEY,
  buildPersistKeyMap,
  CATEGORY_GOALS_KEY,
  clearAllAppStorage,
  CUSTOM_CATS_KEY,
  DEFAULT_FIXED_BILLS,
  DEFAULT_QUICK_PRESETS,
  DEFAULT_TOD_DEFAULTS,
  DROPPED_ROWS_PREFIX,
  escapeCSVField,
  FIXED_BILLS_KEY,
  formatCurrency,
  formatDateYMD,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  generateRecordId,
  getAllCategories,
  getCategoryMeta,
  getCurrentMonthKey,
  getEarningCategories,
  getExpenseCategories,
  getQuarantinedEntries,
  getStartOfWeekStr,
  getTargetKeyFromQuarantineKey,
  getTimeOfDaySlot,
  getTodayStr,
  INVESTMENTS_KEY,
  isDroppedRowsQuarantineKey,
  isValidCalendarDate,
  loadInitialData,
  loadInitialTheme,
  LOANS_KEY,
  makeCategoryId,
  MAX_NOTE_LENGTH,
  mergeFixedBills,
  normalizeCategoryGoals,
  normalizeCustomCategory,
  normalizeEntry,
  normalizeFixedBill,
  normalizeInvestmentRecord,
  normalizeLoanRecord,
  normalizeQuickPreset,
  normalizeRecurringRule,
  normalizeTodDefaults,
  parseCSVDocument,
  parseMathExpression,
  persistAllSnapshot,
  PRIVACY_KEY,
  QUICK_PRESETS_KEY,
  RECURRING_RULES_KEY,
  remapLegacyCustomCategoryRefs,
  removeQuarantinedKeyRecord,
  salvageJsonArrayObjects,
  setStorageDirectSafe,
  sortEntriesNewestFirst,
  STORAGE_KEY,
  THEME_KEY,
  TINT_OPTIONS,
  TOD_DEFAULTS_KEY,
  TRACKING_START_KEY,
  TRASH_KEY,
  triggerDownload,
  upsertQuarantinedKeyRecord,
  validateExpenseCSVHeaders,
} from './utils/storage';

function entriesDiffer(a: ExpenseEntry, b: ExpenseEntry): boolean {
  return (
    a.type !== b.type ||
    a.category !== b.category ||
    Number(a.amount) !== Number(b.amount) ||
    a.paymentMode !== b.paymentMode ||
    (a.note || '') !== (b.note || '') ||
    a.date !== b.date ||
    (a.time || '') !== (b.time || '') ||
    (a.deletedAt || '') !== (b.deletedAt || '')
  );
}

function loansDiffer(a: LoanRecord, b: LoanRecord): boolean {
  return (
    a.direction !== b.direction ||
    a.personName !== b.personName ||
    a.date !== b.date ||
    (a.dueDate || '') !== (b.dueDate || '') ||
    (a.interestRate ?? null) !== (b.interestRate ?? null) ||
    (a.reason || '') !== (b.reason || '') ||
    Number(a.totalAmount) !== Number(b.totalAmount) ||
    Number(a.pendingAmount) !== Number(b.pendingAmount) ||
    JSON.stringify(a.payments || []) !== JSON.stringify(b.payments || [])
  );
}

function investmentsDiffer(a: InvestmentRecord, b: InvestmentRecord): boolean {
  return (
    a.name !== b.name ||
    a.category !== b.category ||
    Number(a.monthlyAmount) !== Number(b.monthlyAmount) ||
    Number(a.totalInvested) !== Number(b.totalInvested) ||
    (a.purchasePrice ?? null) !== (b.purchasePrice ?? null) ||
    (a.currentValue ?? null) !== (b.currentValue ?? null) ||
    (a.lastValuedAt || '') !== (b.lastValuedAt || '') ||
    a.startDate !== b.startDate ||
    Boolean(a.active) !== Boolean(b.active) ||
    (a.note || '') !== (b.note || '') ||
    JSON.stringify(a.paidMonths || {}) !== JSON.stringify(b.paidMonths || {})
  );
}

function recurringDiffer(a: RecurringRule, b: RecurringRule): boolean {
  return (
    a.type !== b.type ||
    a.category !== b.category ||
    Number(a.amount) !== Number(b.amount) ||
    a.paymentMode !== b.paymentMode ||
    a.frequency !== b.frequency ||
    a.startDate !== b.startDate ||
    a.nextDueDate !== b.nextDueDate ||
    (a.note || '') !== (b.note || '') ||
    Boolean(a.active) !== Boolean(b.active)
  );
}

function getClockLabel(now = new Date()): string {
  const datePart = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} • ${timePart}`;
}

export default function App() {
  // Initial persisted snapshot
  const initialSnapshot = useMemo(() => loadInitialData(), []);
  const corruptedKeysRef = useRef<Set<string>>(new Set(initialSnapshot.corruptedKeys));
  // N1: Block overwriting any collection that dropped rows on load until the user acknowledges the warning
  const [droppedLoadNotices, setDroppedLoadNotices] = useState<DroppedLoadCollection[]>(
    initialSnapshot.droppedOnLoad
  );
  const unacknowledgedDroppedKeysRef = useRef<Set<string>>(
    new Set(initialSnapshot.droppedOnLoad.map((d) => d.storageKey))
  );

  // Core persisted data states
  const [entries, setEntries] = useState<ExpenseEntry[]>(initialSnapshot.entries);
  const [trashEntries, setTrashEntries] = useState<ExpenseEntry[]>(initialSnapshot.trashEntries);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(initialSnapshot.monthlyBudget);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>(
    initialSnapshot.customCategories
  );
  const [quickPresets, setQuickPresets] = useState<QuickPreset[]>(initialSnapshot.quickPresets);
  const [todDefaults, setTodDefaults] = useState<TodDefaults>(initialSnapshot.todDefaults);
  const [fixedBills, setFixedBills] = useState<FixedBill[]>(initialSnapshot.fixedBills);
  const [backupMeta, setBackupMeta] = useState<BackupMeta>(initialSnapshot.backupMeta);
  const [privacyHidden, setPrivacyHidden] = useState<boolean>(initialSnapshot.privacyHidden);
  const [trackingStartDate, setTrackingStartDate] = useState<string>(
    initialSnapshot.trackingStartDate
  );
  const [loanRecords, setLoanRecords] = useState<LoanRecord[]>(initialSnapshot.loanRecords);
  const [investmentRecords, setInvestmentRecords] = useState<InvestmentRecord[]>(
    initialSnapshot.investmentRecords
  );
  const [categoryGoals, setCategoryGoals] = useState<CategoryGoals>(initialSnapshot.categoryGoals);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>(
    initialSnapshot.recurringRules
  );
  const [isDark, setIsDark] = useState<boolean>(() => loadInitialTheme());

  // UI navigation & view states
  const [heroScope, setHeroScope] = useState<HeroScope>('today');
  const [activeTab, setActiveTab] = useState<AppTab>('record');
  const [historyFilter, setHistoryFilter] = useState<string>('ALL');
  const [historyDateFilter, setHistoryDateFilter] = useState<string | null>(null);
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriod>('today');
  const [selectedSummaryMonth, setSelectedSummaryMonth] = useState<string>(getCurrentMonthKey);
  const [peopleInvestSubtab, setPeopleInvestSubtab] = useState<PeopleInvestSubtab>('loans');
  const [backupBannerDismissed, setBackupBannerDismissed] = useState(false);

  // Record form states
  const resolveEffectiveTod = useCallback(
    (slot: TodSlot, tod: TodDefaults, _cats?: CustomCategory[]) => {
      const base = DEFAULT_TOD_DEFAULTS[slot] || DEFAULT_TOD_DEFAULTS.evening;
      const saved = tod && tod[slot];
      const chosen = saved && saved.category && saved.category.trim() ? saved : base;
      return {
        category: chosen.category.trim() || base.category,
        paymentMode: (['UPI', 'Cash', 'Bank'].includes(chosen.paymentMode)
          ? chosen.paymentMode
          : base.paymentMode) as PaymentMode,
      };
    },
    []
  );

  const initialSlot = getTimeOfDaySlot();
  const initialTod = resolveEffectiveTod(
    initialSlot,
    initialSnapshot.todDefaults,
    initialSnapshot.customCategories
  );

  const [entryType, setEntryType] = useState<EntryType>('expense');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialTod.category);
  const [selectedPaymentMode, setSelectedPaymentMode] = useState<PaymentMode>(
    initialTod.paymentMode
  );
  const [amountText, setAmountText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [entryDate, setEntryDate] = useState<string>(getTodayStr);
  const [recurringFrequency, setRecurringFrequency] = useState<RecurrenceFrequency | null>(null);
  const [amountFocused, setAmountFocused] = useState(false);

  // Clock & midnight rollover refs
  const [clockLabel, setClockLabel] = useState<string>(() => getClockLabel());
  const [currentTodSlot, setCurrentTodSlot] = useState<TodSlot>(initialSlot);
  const lastSyncedDateRef = useRef<string>(getTodayStr());
  const lastSyncedSlotRef = useRef<TodSlot>(initialSlot);
  const entryDateManuallySetRef = useRef<boolean>(false);
  const pendingMidnightAdvanceRef = useRef<boolean>(false);
  const recurringRulesRef = useRef<RecurringRule[]>(recurringRules);
  recurringRulesRef.current = recurringRules;

  // Refs for FAB jump-to-amount
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const amountCardRef = useRef<HTMLElement | null>(null);

  // Modals state
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingPresetIndex, setEditingPresetIndex] = useState<number | null>(null);
  const [customCatModalOpen, setCustomCatModalOpen] = useState(false);
  const [editingBillKey, setEditingBillKey] = useState<string | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [smartDefaultsModalOpen, setSmartDefaultsModalOpen] = useState(false);
  const [trackingStartModalOpen, setTrackingStartModalOpen] = useState(false);
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [goalsFocusCategory, setGoalsFocusCategory] = useState<string | null>(null);
  const [loanModalState, setLoanModalState] = useState<{
    open: boolean;
    editingId: string | null;
    defaultDir: LoanDirection;
  }>({open: false, editingId: null, defaultDir: 'borrow'});
  const [investModalState, setInvestModalState] = useState<{
    open: boolean;
    editingId: string | null;
  }>({open: false, editingId: null});
  const [recurringModalState, setRecurringModalState] = useState<{
    open: boolean;
    editingId: string | null;
  }>({open: false, editingId: null});
  const [pdfModalState, setPdfModalState] = useState<{
    open: boolean;
    month: string;
  }>({open: false, month: getCurrentMonthKey()});
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [shareHtmlModalOpen, setShareHtmlModalOpen] = useState(false);
  const [htmlActionBusy, setHtmlActionBusy] = useState(false);

  // Safety & recovery modals (C1, C2, C3)
  const [confirmModalState, setConfirmModalState] = useState<{
    title: string;
    message: string;
    detail?: string;
    confirmLabel: string;
    danger?: boolean;
    requireTypedConfirm?: string;
    autoBackupNotice?: boolean;
    secondaryLabel?: string;
    onSecondary?: () => void;
    onConfirm: (result: ConfirmActionResult) => void | Promise<void>;
  } | null>(null);
  const [quarantineModalOpen, setQuarantineModalOpen] = useState(false);
  const [quarantineRefreshTick, setQuarantineRefreshTick] = useState(0);
  const [pendingImport, setPendingImport] = useState<PendingImportPreview | null>(null);
  const [loanPaymentTargetId, setLoanPaymentTargetId] = useState<string | null>(null);
  const [encryptedExportOpen, setEncryptedExportOpen] = useState(false);
  const [pendingEncryptedImport, setPendingEncryptedImport] = useState<{
    fileName: string;
    envelope: EncryptedBackupEnvelope;
    warning: string | null;
    blockedReason: string | null;
    error: string | null;
    busy: boolean;
  } | null>(null);

  // In-memory-only backup passphrase (never stored in localStorage/sessionStorage)
  const sessionBackupPassphraseRef = useRef<string>('');
  const [hasSessionPassphrase, setHasSessionPassphrase] = useState(false);
  const skipNextPersistRef = useRef(false);

  const quarantinedItems = useMemo(() => {
    const activeLockedKeys = new Set<string>(corruptedKeysRef.current);
    unacknowledgedDroppedKeysRef.current.forEach((k) => {
      activeLockedKeys.add(`${DROPPED_ROWS_PREFIX}${k}`);
    });
    return getQuarantinedEntries(activeLockedKeys);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quarantineRefreshTick, quarantineModalOpen, droppedLoadNotices]);

  // Toast state: regular info/warn toast + separate un-clobberable UNDO toast stack (H2)
  const [toast, setToast] = useState<ToastState | null>(null);
  const [undoToasts, setUndoToasts] = useState<ToastState[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const undoTimersRef = useRef<Map<number, number>>(new Map());
  const toastSeqRef = useRef(0);

  // PWA install hook
  const pwa = usePWAInstall();

  const recordDataMutation = useCallback((delta = 1) => {
    if (delta <= 0) return;
    setBackupMeta((prev) => ({
      ...prev,
      entriesSinceBackup: (prev.entriesSinceBackup || 0) + delta,
    }));
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const dismissUndoToast = useCallback((id: number) => {
    const timer = undoTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      undoTimersRef.current.delete(id);
    }
    setUndoToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timersMap = undoTimersRef.current;
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
    };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      variant: '' | 'exp' | 'earn' | 'warn' = '',
      undoOpts?: {label: string; onUndo: () => void; durationMs?: number; isDestructive?: boolean}
    ) => {
      toastSeqRef.current += 1;
      const id = Date.now() * 1000 + (toastSeqRef.current % 1000);

      if (undoOpts) {
        const durationMs = undoOpts.durationMs ?? 15000;
        const isDestructive = undoOpts.isDestructive ?? durationMs >= 20000;
        const item: ToastState = {
          id,
          message,
          variant,
          undoLabel: undoOpts.label,
          onUndo: () => {
            dismissUndoToast(id);
            undoOpts.onUndo();
          },
          durationMs,
          isDestructive,
        };
        setUndoToasts((prev) => {
          const next = [...prev, item];
          // N7: Raise cap to 5 and never evict a destructive UNDO toast when non-destructive toasts arrive
          while (next.length > 5) {
            const evictIdx = next.findIndex((t) => !t.isDestructive && t.id !== id);
            if (evictIdx === -1) break;
            const [dropped] = next.splice(evictIdx, 1);
            if (dropped) {
              const oldTimer = undoTimersRef.current.get(dropped.id);
              if (oldTimer !== undefined) {
                window.clearTimeout(oldTimer);
                undoTimersRef.current.delete(dropped.id);
              }
            }
          }
          return next;
        });
        const timerId = window.setTimeout(() => {
          undoTimersRef.current.delete(id);
          setUndoToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
        undoTimersRef.current.set(id, timerId);
        return;
      }

      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const durationMs = 2800;
      setToast({
        id,
        message,
        variant,
        durationMs,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    [dismissUndoToast]
  );

  // Apply theme class & sync browser/PWA status bar theme-color for Android & iOS
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0f172a' : '#ffffff');
    }
  }, [isDark]);

  // Warn once if corrupted storage or invalid rows were quarantined on startup
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    const totalDropped = initialSnapshot.droppedOnLoad.reduce((s, d) => s + d.droppedCount, 0);
    if (totalDropped > 0) {
      showToast(
        `Warning: ${totalDropped} record${totalDropped > 1 ? 's' : ''} failed validation on load and were moved to Quarantine (auto-save paused for those collections).`,
        'warn'
      );
    } else if (initialSnapshot.corruptedKeys.length > 0) {
      const n = initialSnapshot.corruptedKeys.length;
      showToast(
        `Warning: Corrupt storage quarantined (${n} key${n > 1 ? 's' : ''}). Export or import a backup.`,
        'warn'
      );
    }
  }, [initialSnapshot.corruptedKeys.length, initialSnapshot.droppedOnLoad, showToast]);

  // Save failure lock state & diff-only debounced persistence
  const [saveError, setSaveError] = useState<string | null>(null);
  const lastPersistedMapRef = useRef<Map<string, string>>(new Map());
  const saveTimerRef = useRef<number | null>(null);
  const mainViewportRef = useRef<HTMLElement | null>(null);

  const latestPersistPayloadRef = useRef({
    entries,
    trashEntries,
    monthlyBudget,
    isDark,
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
  });
  latestPersistPayloadRef.current = {
    entries,
    trashEntries,
    monthlyBudget,
    isDark,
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
  };

  const flushPersistNow = useCallback(
    (quiet = false) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const blockedKeys = new Set<string>([
        ...corruptedKeysRef.current,
        ...unacknowledgedDroppedKeysRef.current,
      ]);
      const res = persistAllSnapshot(
        latestPersistPayloadRef.current,
        blockedKeys,
        lastPersistedMapRef.current
      );
      if (res === 'quota_error') {
        setSaveError(
          'Storage save failed (browser quota full or storage blocked). Editing is paused to prevent silent data loss — export a JSON backup now.'
        );
        if (!quiet) {
          hapticWarn();
          showToast('Save failed — editing paused. Export a JSON backup now.', 'warn');
        }
      } else {
        setSaveError(null);
        if (res === 'corrupt_blocked' && !quiet) {
          hapticWarn();
          if (corruptedKeysRef.current.size > 0) {
            showToast('Corrupt storage data quarantined — open Quarantine to inspect or restore.', 'warn');
          } else if (unacknowledgedDroppedKeysRef.current.size > 0) {
            showToast(
              'Auto-save paused for collections with dropped rows — review the banner above before resuming.',
              'warn'
            );
          }
        }
      }
      return res;
    },
    [showToast]
  );

  const handleDownloadDroppedLoadRaw = useCallback(() => {
    if (droppedLoadNotices.length === 0) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      reason: 'Records that failed validation on load (quarantined before any overwrite)',
      collections: droppedLoadNotices.map((d) => ({
        storageKey: d.storageKey,
        label: d.label,
        droppedCount: d.droppedCount,
        rows: d.rawDropped,
      })),
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `dropped-rows-raw-${getTodayStr()}.json`,
      'application/json'
    );
    hapticSave();
    showToast('Downloaded raw dropped rows JSON!', 'earn');
  }, [droppedLoadNotices, showToast]);

  const handleAcknowledgeDroppedLoad = useCallback(() => {
    unacknowledgedDroppedKeysRef.current.clear();
    setDroppedLoadNotices([]);
    setQuarantineRefreshTick((t) => t + 1);
    const res = flushPersistNow(true);
    hapticSave();
    if (res === 'quota_error') {
      showToast('Auto-save resumed, but storage quota failed — export a backup now.', 'warn');
    } else {
      showToast(
        'Auto-save resumed. Dropped raw rows remain safely archived in Quarantine until discarded.',
        'earn'
      );
    }
  }, [flushPersistNow, showToast]);

  // Apply inert attribute to <main> while editing is blocked by a storage save failure
  useEffect(() => {
    const el = mainViewportRef.current as (HTMLElement & {inert?: boolean}) | null;
    if (el) {
      el.inert = Boolean(saveError);
    }
  }, [saveError]);

  // Debounced diff-only persistence whenever persisted data changes
  const isFirstPersistRef = useRef(true);
  useEffect(() => {
    if (isFirstPersistRef.current) {
      isFirstPersistRef.current = false;
      if (!initialSnapshot.migratedOrRemapped) return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      // Keep localStorage completely empty after Lock & Clear until the user edits or adds data
      const cleanMap = buildPersistKeyMap(latestPersistPayloadRef.current);
      lastPersistedMapRef.current.clear();
      for (const [k, v] of cleanMap) {
        lastPersistedMapRef.current.set(k, v);
      }
      return;
    }
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    // Adaptive debounce for large datasets (500ms for 500+ records, 280ms otherwise)
    const debounceMs = entries.length >= 500 ? 500 : 280;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      flushPersistNow(false);
    }, debounceMs);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    entries,
    trashEntries,
    monthlyBudget,
    isDark,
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
    initialSnapshot.migratedOrRemapped,
    flushPersistNow,
  ]);

  // Flush any pending debounced save immediately when closing/backgrounding the app
  useEffect(() => {
    const handleFlushOnExit = () => {
      if (saveTimerRef.current !== null) {
        flushPersistNow(true);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && saveTimerRef.current !== null) {
        flushPersistNow(true);
      }
    };
    window.addEventListener('beforeunload', handleFlushOnExit);
    window.addEventListener('pagehide', handleFlushOnExit);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', handleFlushOnExit);
      window.removeEventListener('pagehide', handleFlushOnExit);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushPersistNow]);

  // Process any due recurring rules (daily/weekly/monthly) automatically
  const syncDueRecurring = useCallback(
    (sourceRules?: RecurringRule[], targetDateStr?: string) => {
      const rulesToCheck = sourceRules ?? recurringRulesRef.current;
      if (!rulesToCheck || rulesToCheck.length === 0) return;
      const todayStr = targetDateStr || getTodayStr();
      const {updatedRules, generatedEntries, didChange, cappedNotices} = processDueRecurringRules(
        rulesToCheck,
        todayStr
      );
      if (!didChange) return;

      recurringRulesRef.current = updatedRules;
      setRecurringRules(updatedRules);
      if (generatedEntries.length > 0) {
        setEntries((prev) => sortEntriesNewestFirst([...generatedEntries, ...prev]));
        setBackupMeta((prev) => ({
          ...prev,
          entriesSinceBackup: (prev.entriesSinceBackup || 0) + generatedEntries.length,
        }));
        hapticSave();
        if (cappedNotices.length > 0) {
          const totalGen = cappedNotices.reduce((acc, c) => acc + c.generated, 0);
          const totalDue = cappedNotices.reduce((acc, c) => acc + c.totalDue, 0);
          const totalRem = cappedNotices.reduce((acc, c) => acc + c.remaining, 0);
          showToast(
            `Recurring cap reached: ${totalGen} of ${totalDue} generated, ${totalRem} remaining.`,
            'warn'
          );
        } else {
          showToast(
            `Auto-logged ${generatedEntries.length} recurring ${
              generatedEntries.length === 1 ? 'entry' : 'entries'
            }`,
            'earn'
          );
        }
      }
    },
    [showToast]
  );

  // Run recurring check once on startup
  const didRecurringInitRef = useRef(false);
  useEffect(() => {
    if (didRecurringInitRef.current) return;
    didRecurringInitRef.current = true;
    syncDueRecurring();
  }, [syncDueRecurring]);

  // Sync live clock + handle midnight rollover & time-of-day slot shifts
  const formStateRef = useRef({amountText, noteText, entryDate, entryType, todDefaults, customCategories});
  formStateRef.current = {amountText, noteText, entryDate, entryType, todDefaults, customCategories};

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setClockLabel(getClockLabel(now));

      const todayStr = formatDateYMD(now);
      const curSlot = getTimeOfDaySlot(now);
      const prevDate = lastSyncedDateRef.current;
      const prevSlot = lastSyncedSlotRef.current;
      const dateRolledOver = Boolean(prevDate && prevDate !== todayStr);
      const slotChanged = Boolean(prevSlot && prevSlot !== curSlot);

      syncDueRecurring(undefined, todayStr);

      const fs = formStateRef.current;
      const isIdleForm = !fs.amountText.trim() && !fs.noteText.trim();

      if (dateRolledOver) {
        const wasTrackingPrevDay = !entryDateManuallySetRef.current && fs.entryDate === prevDate;
        if (wasTrackingPrevDay) {
          if (isIdleForm) {
            setEntryDate(todayStr);
            pendingMidnightAdvanceRef.current = false;
          } else {
            pendingMidnightAdvanceRef.current = true;
          }
        }
        setSelectedSummaryMonth((prevYm) =>
          prevYm === prevDate.slice(0, 7) ? todayStr.slice(0, 7) : prevYm
        );
        lastSyncedDateRef.current = todayStr;
        lastSyncedSlotRef.current = curSlot;
        setCurrentTodSlot(curSlot);

        if (fs.entryType === 'expense' && isIdleForm && !entryDateManuallySetRef.current) {
          const eff = resolveEffectiveTod(curSlot, fs.todDefaults, fs.customCategories);
          setSelectedCategory(eff.category);
          setSelectedPaymentMode(eff.paymentMode);
        }
      } else {
        lastSyncedDateRef.current = todayStr;
        if (slotChanged) {
          lastSyncedSlotRef.current = curSlot;
          setCurrentTodSlot(curSlot);
          if (fs.entryType === 'expense' && isIdleForm && !entryDateManuallySetRef.current) {
            const eff = resolveEffectiveTod(curSlot, fs.todDefaults, fs.customCategories);
            setSelectedCategory(eff.category);
            setSelectedPaymentMode(eff.paymentMode);
          }
        }
      }
    };

    const intervalId = window.setInterval(syncClock, 30000);
    const onVis = () => {
      if (!document.hidden) syncClock();
    };
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [resolveEffectiveTod, syncDueRecurring]);

  // Hero dashboard stats
  const heroStats = useMemo(() => {
    const today = getTodayStr();
    const weekStart = getStartOfWeekStr();
    const monthPrefix = today.slice(0, 7);

    let scopeEarned = 0;
    let scopeSpent = 0;
    let monthEarned = 0;
    let monthSpent = 0;

    for (const item of entries) {
      const amt = Math.abs(Number(item.amount) || 0);
      const isEarn = item.type === 'earning';
      const inScope =
        heroScope === 'today' ? item.date === today : item.date >= weekStart && item.date <= today;

      if (inScope) {
        if (isEarn) scopeEarned += amt;
        else scopeSpent += amt;
      }
      if (item.date && item.date.startsWith(monthPrefix)) {
        if (isEarn) monthEarned += amt;
        else monthSpent += amt;
      }
    }

    const scopeNet = scopeEarned - scopeSpent;
    const monthAvailable = monthlyBudget + monthEarned - monthSpent;
    const totalPool = monthlyBudget + monthEarned;
    const budgetPct =
      monthlyBudget > 0
        ? totalPool > 0
          ? Math.min(100, Math.round((monthSpent / totalPool) * 100))
          : 100
        : 0;
    const budgetBarColor =
      budgetPct >= 90 ? '#fb7185' : budgetPct >= 70 ? '#fbbf24' : '#34d399';

    return {
      scopeEarned,
      scopeSpent,
      scopeNet,
      monthEarned,
      monthSpent,
      monthAvailable,
      budgetPct,
      budgetBarColor,
    };
  }, [entries, heroScope, monthlyBudget]);

  // Backup reminder check (M5: tracks all mutations, not just adds)
  const backupReminder = useMemo(() => {
    const hasAnyData =
      entries.length > 0 ||
      trashEntries.length > 0 ||
      loanRecords.length > 0 ||
      investmentRecords.length > 0 ||
      recurringRules.length > 0;
    if (backupBannerDismissed || !hasAnyData) return null;
    const daysSince = backupMeta.lastBackupAt
      ? Math.floor((Date.now() - backupMeta.lastBackupAt) / (1000 * 60 * 60 * 24))
      : 999;
    const changeCount = backupMeta.entriesSinceBackup || 0;
    const needByCount = changeCount >= 20;
    const needByTime = backupMeta.lastBackupAt > 0 && daysSince >= 7;
    if (!needByCount && !needByTime) return null;
    return needByCount
      ? `${changeCount} changes since your last backup.`
      : `It's been ${daysSince} days since your last backup.`;
  }, [
    backupBannerDismissed,
    entries.length,
    trashEntries.length,
    loanRecords.length,
    investmentRecords.length,
    recurringRules.length,
    backupMeta,
  ]);

  const customCategoryUsageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of entries) {
      counts[e.category] = (counts[e.category] || 0) + 1;
    }
    for (const t of trashEntries) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, [entries, trashEntries]);

  const pendingLoansCount = useMemo(
    () => loanRecords.filter((r) => (Number(r.pendingAmount) || 0) > 0).length,
    [loanRecords]
  );

  const availableReportMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthKey(), pdfModalState.month]);
    entries.forEach((e) => {
      if (e.date && /^\d{4}-\d{2}/.test(e.date)) {
        set.add(e.date.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries, pdfModalState.month]);

  // Smart default pill text
  const smartPillLabel = useMemo(() => {
    const chosen = resolveEffectiveTod(currentTodSlot, todDefaults, customCategories);
    const slotCap = currentTodSlot.charAt(0).toUpperCase() + currentTodSlot.slice(1);
    const catMeta = getCategoryMeta(chosen.category, customCategories, 'expense');
    return `${slotCap}: ${catMeta.label} • ${chosen.paymentMode} ✎`;
  }, [currentTodSlot, todDefaults, customCategories, resolveEffectiveTod]);

  // =========================================================
  // HANDLERS: RECORDING, QUICK ADD, FIXED BILLS
  // =========================================================
  const handleSetEntryMode = (type: EntryType) => {
    hapticTap();
    setEntryType(type);
    if (type === 'earning') {
      setSelectedCategory('Customer');
    } else {
      const slot = getTimeOfDaySlot();
      setCurrentTodSlot(slot);
      const eff = resolveEffectiveTod(slot, todDefaults, customCategories);
      setSelectedCategory(eff.category);
      setSelectedPaymentMode(eff.paymentMode);
    }
  };

  const quickLogRecord = (opts: {
    type: EntryType;
    category: string;
    amount: number;
    paymentMode: PaymentMode;
    note: string;
  }) => {
    const now = new Date();
    const record: ExpenseEntry = {
      id: generateRecordId(),
      type: opts.type === 'earning' ? 'earning' : 'expense',
      category: opts.category,
      amount: Math.round(Math.abs(opts.amount) * 100) / 100,
      paymentMode: opts.paymentMode || 'UPI',
      note: (opts.note || '').trim().slice(0, MAX_NOTE_LENGTH),
      date: formatDateYMD(now),
      time: now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}),
      createdAt: now.toISOString(),
    };

    setEntries((prev) => [record, ...prev]);
    recordDataMutation(1);
    hapticSave();

    const label = getCategoryMeta(record.category, customCategories, record.type).label;
    const sign = record.type === 'earning' ? '+' : '-';
    showToast(
      `Added ${label}: ${sign}${formatCurrency(record.amount, privacyHidden)}`,
      record.type === 'earning' ? 'earn' : 'exp',
      {
        label: 'UNDO',
        onUndo: () => {
          hapticRestore();
          setEntries((prev) => prev.filter((e) => e.id !== record.id));
          recordDataMutation(1);
          showToast('Entry undone');
        },
      }
    );
  };

  const commitSaveEntry = (
    isEarn: boolean,
    targetCat: string,
    parsedAmt: number,
    recordDate: string
  ) => {
    const now = new Date();
    const createdRuleId = recurringFrequency ? generateRecordId('rec') : undefined;
    const record: ExpenseEntry = {
      id: generateRecordId(),
      type: isEarn ? 'earning' : 'expense',
      category: targetCat,
      amount: parsedAmt,
      paymentMode: selectedPaymentMode,
      note: noteText.trim().slice(0, MAX_NOTE_LENGTH),
      date: recordDate,
      time: now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}),
      createdAt: now.toISOString(),
      ...(createdRuleId ? {recurringRuleId: createdRuleId} : {}),
    };

    setEntries((prev) => sortEntriesNewestFirst([record, ...prev]));
    recordDataMutation(1);

    if (recurringFrequency && createdRuleId) {
      const nextDue = computeNextOccurrenceDate(recordDate, recurringFrequency);
      const newRule: RecurringRule = {
        id: createdRuleId,
        type: record.type,
        category: record.category,
        amount: record.amount,
        paymentMode: record.paymentMode,
        note: record.note,
        frequency: recurringFrequency,
        startDate: recordDate,
        nextDueDate: nextDue,
        lastGeneratedDate: recordDate,
        active: true,
        createdAt: now.toISOString(),
      };
      const updatedList = [newRule, ...recurringRulesRef.current];
      recurringRulesRef.current = updatedList;
      setRecurringRules(updatedList);
      setRecurringFrequency(null);
      if (nextDue <= getTodayStr()) {
        syncDueRecurring(updatedList, getTodayStr());
      }
    }

    if (!isEarn && todDefaults.autoLearn !== false) {
      const slot = getTimeOfDaySlot();
      setCurrentTodSlot(slot);
      setTodDefaults((prev) => ({
        ...prev,
        [slot]: {category: targetCat, paymentMode: selectedPaymentMode},
      }));
    } else if (!isEarn && todDefaults.autoLearn === false) {
      const slot = getTimeOfDaySlot();
      const eff = resolveEffectiveTod(slot, todDefaults, customCategories);
      setSelectedCategory(eff.category);
      setSelectedPaymentMode(eff.paymentMode);
    }

    hapticSave();
    const catLabel = getCategoryMeta(record.category, customCategories, record.type).label;
    const sign = isEarn ? '+' : '-';
    const repeatSuffix = recurringFrequency ? ` (repeats ${recurringFrequency})` : '';
    showToast(
      `Saved ${catLabel}: ${sign}${formatCurrency(parsedAmt, privacyHidden)}${repeatSuffix}`,
      isEarn ? 'earn' : 'exp'
    );

    setAmountText('');
    setNoteText('');
    if (pendingMidnightAdvanceRef.current && !entryDateManuallySetRef.current) {
      setEntryDate(getTodayStr());
      pendingMidnightAdvanceRef.current = false;
    }
  };

  const handleSaveEntry = () => {
    const isEarn = entryType === 'earning';
    const targetCat = selectedCategory || (isEarn ? 'Customer' : null);
    if (!targetCat) {
      hapticWarn();
      showToast('Please select a category first!', 'warn');
      return;
    }

    const parsedAmt = parseMathExpression(amountText.trim());
    if (parsedAmt === null || parsedAmt <= 0) {
      hapticWarn();
      showToast('Please enter a valid amount greater than ₹0', 'warn');
      amountInputRef.current?.focus();
      return;
    }

    const todayStr = getTodayStr();
    const recordDate = entryDate || todayStr;
    if (!isValidCalendarDate(recordDate)) {
      hapticWarn();
      showToast('Please select a valid calendar date.', 'warn');
      return;
    }

    if (recordDate > todayStr) {
      hapticTap();
      setConfirmModalState({
        title: 'Future Date Selected',
        message: `${formatDisplayDate(recordDate)} (${recordDate}) is in the future. Future entries count in that month's totals.`,
        detail: `${getCategoryMeta(targetCat, customCategories, entryType).label} • ${isEarn ? '+' : '-'}${formatCurrency(parsedAmt, privacyHidden)}`,
        confirmLabel: 'Save Anyway',
        danger: false,
        onConfirm: () => {
          setConfirmModalState(null);
          commitSaveEntry(isEarn, targetCat, parsedAmt, recordDate);
        },
      });
      return;
    }

    commitSaveEntry(isEarn, targetCat, parsedAmt, recordDate);
  };

  const handleToggleBillPaid = (billKey: string) => {
    const bill = fixedBills.find((b) => b.key === billKey);
    if (!bill) return;
    const ym = getCurrentMonthKey();

    if (bill.paidMonths && bill.paidMonths[ym]) {
      const linkedId = bill.paidMonths[ym].entryId;
      setFixedBills((prev) =>
        prev.map((b) => {
          if (b.key !== billKey) return b;
          const nextPaid = {...b.paidMonths};
          delete nextPaid[ym];
          return {...b, paidMonths: nextPaid};
        })
      );
      if (linkedId) {
        const target = entries.find((e) => e.id === linkedId);
        if (target) {
          setEntries((prev) => prev.filter((e) => e.id !== linkedId));
          // M3 fix: never prepend a duplicate if this entry is already in Trash
          setTrashEntries((prev) =>
            prev.some((t) => t.id === target.id)
              ? prev
              : [{...target, deletedAt: new Date().toISOString()}, ...prev]
          );
        }
      }
      recordDataMutation(1);
      hapticDelete();
      showToast(`Unmarked ${bill.label} for this month`);
    } else {
      if (!bill.amount || bill.amount <= 0) {
        hapticTap();
        setEditingBillKey(billKey);
        return;
      }
      const now = new Date();
      const entryId = generateRecordId('bill');
      const newEntry: ExpenseEntry = {
        id: entryId,
        type: 'expense',
        category: bill.key,
        amount: bill.amount,
        paymentMode: 'UPI',
        note: `Monthly ${bill.label} (${formatMonthLabel(ym)})`.slice(0, MAX_NOTE_LENGTH),
        date: formatDateYMD(now),
        time: now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}),
        createdAt: now.toISOString(),
      };
      setEntries((prev) => [newEntry, ...prev]);
      setFixedBills((prev) =>
        prev.map((b) =>
          b.key === billKey
            ? {
                ...b,
                paidMonths: {
                  ...(b.paidMonths || {}),
                  [ym]: {paidAt: now.toISOString(), entryId},
                },
              }
            : b
        )
      );
      recordDataMutation(1);
      hapticSave();
      showToast(
        `Marked ${bill.label} paid (-${formatCurrency(bill.amount, privacyHidden)})`,
        'earn'
      );
    }
  };

  // =========================================================
  // HANDLERS: TRASH, RESTORE, RECURRING & SHARE
  // =========================================================
  const restoreFromTrash = useCallback(
    (id: string) => {
      hapticRestore();
      setTrashEntries((prevTrash) => {
        const target = prevTrash.find((t) => t.id === id);
        if (!target) return prevTrash;
        const restored: ExpenseEntry = {...target};
        delete restored.deletedAt;
        setEntries((prevEntries) =>
          sortEntriesNewestFirst(
            prevEntries.some((e) => e.id === restored.id)
              ? prevEntries
              : [restored, ...prevEntries]
          )
        );
        recordDataMutation(1);
        const lbl = getCategoryMeta(restored.category, customCategories, restored.type).label;
        showToast(
          `Restored ${lbl} (${formatCurrency(restored.amount, privacyHidden)})`,
          'earn'
        );
        return prevTrash.filter((t) => t.id !== id);
      });
    },
    [customCategories, privacyHidden, recordDataMutation, showToast]
  );

  const moveToTrash = useCallback(
    (id: string) => {
      const target = entries.find((e) => e.id === id);
      if (!target) return;
      hapticDelete();
      const removed: ExpenseEntry = {...target, deletedAt: new Date().toISOString()};
      setEntries((prev) => prev.filter((e) => e.id !== id));
      setTrashEntries((prev) =>
        prev.some((t) => t.id === removed.id) ? prev : [removed, ...prev]
      );
      recordDataMutation(1);
      showToast('Moved to Trash', '', {
        label: 'UNDO',
        durationMs: 15000,
        onUndo: () => restoreFromTrash(removed.id),
      });
    },
    [entries, recordDataMutation, restoreFromTrash, showToast]
  );

  const executeRunRecurringNow = (rule: RecurringRule) => {
    const now = new Date();
    const todayStr = formatDateYMD(now);
    const anchorDay = extractAnchorDay(rule.startDate, rule.nextDueDate || todayStr);
    const newEntry: ExpenseEntry = {
      id: generateRecordId('recrun'),
      type: rule.type,
      category: rule.category,
      amount: rule.amount,
      paymentMode: rule.paymentMode,
      note: (rule.note || `Auto (${rule.frequency})`).slice(0, MAX_NOTE_LENGTH),
      date: todayStr,
      time: now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'}),
      createdAt: now.toISOString(),
      recurringRuleId: rule.id,
    };
    const nextDue = computeNextOccurrenceDate(todayStr, rule.frequency, anchorDay);
    setEntries((prev) => sortEntriesNewestFirst([newEntry, ...prev]));
    const updatedRules = recurringRulesRef.current.map((r) =>
      r.id === rule.id ? {...r, lastGeneratedDate: todayStr, nextDueDate: nextDue} : r
    );
    recurringRulesRef.current = updatedRules;
    setRecurringRules(updatedRules);
    recordDataMutation(1);
    hapticSave();
    const lbl = getCategoryMeta(rule.category, customCategories, rule.type).label;
    showToast(`Logged ${lbl} (${formatCurrency(rule.amount, privacyHidden)})`, 'earn');
  };

  const handleRunRecurringNow = (ruleId: string) => {
    const rule = recurringRulesRef.current.find((r) => r.id === ruleId);
    if (!rule) return;
    const todayStr = getTodayStr();
    const lbl = getCategoryMeta(rule.category, customCategories, rule.type).label;

    // Guard 1: Must be active & not past endDate
    if (rule.endDate && rule.nextDueDate > rule.endDate) {
      hapticWarn();
      showToast(`"${rule.note || lbl}" has reached its end date (${formatDisplayDate(rule.endDate)}).`, 'warn');
      return;
    }
    if (!rule.active) {
      hapticWarn();
      showToast(`"${rule.note || lbl}" is paused — resume it first before logging now.`, 'warn');
      return;
    }

    // Guard 2: Already logged today
    const alreadyLoggedToday =
      rule.lastGeneratedDate === todayStr ||
      entries.some((e) => e.recurringRuleId === rule.id && e.date === todayStr);

    // Guard 3: Overdue rule confirmation (respecting endDate)
    const effectiveCutoff = rule.endDate && rule.endDate < todayStr ? rule.endDate : todayStr;
    const isOverdue = Boolean(rule.nextDueDate && rule.nextDueDate < effectiveCutoff);
    const anchorDay = extractAnchorDay(rule.startDate, rule.nextDueDate);
    const overdueCount = isOverdue
      ? countDueOccurrences(rule.nextDueDate, effectiveCutoff, rule.frequency, anchorDay)
      : 0;

    if (alreadyLoggedToday) {
      hapticTap();
      setConfirmModalState({
        title: 'Already Logged Today',
        message: `"${rule.note || lbl}" was already logged today (${formatDisplayDate(todayStr)}). Do you want to log another entry right now?`,
        detail: `Amount: ${formatCurrency(rule.amount, privacyHidden)} • Mode: ${rule.paymentMode}`,
        confirmLabel: 'Log Again',
        danger: false,
        onConfirm: () => {
          setConfirmModalState(null);
          executeRunRecurringNow(rule);
        },
      });
      return;
    }

    if (isOverdue) {
      hapticTap();
      setConfirmModalState({
        title: 'Rule Has Overdue Occurrences',
        message: `"${rule.note || lbl}" has ${overdueCount} overdue occurrence${overdueCount === 1 ? '' : 's'} since ${formatDisplayDate(rule.nextDueDate)}.`,
        detail: `Logging now will record 1 entry for today (${formatDisplayDate(todayStr)}) and advance the next due date from today.`,
        confirmLabel: 'Log Today Only',
        danger: false,
        secondaryLabel: 'Catch Up All Due Instead',
        onSecondary: () => {
          setConfirmModalState(null);
          syncDueRecurring(recurringRulesRef.current, todayStr);
        },
        onConfirm: () => {
          setConfirmModalState(null);
          executeRunRecurringNow(rule);
        },
      });
      return;
    }

    executeRunRecurringNow(rule);
  };

  const handleMakeEntryRecurring = (entry: ExpenseEntry, freq: RecurrenceFrequency) => {
    const baseDate = entry.date || getTodayStr();
    const anchorDay = extractAnchorDay(baseDate);
    const nextDue = computeNextOccurrenceDate(baseDate, freq, anchorDay);
    const ruleId = generateRecordId('rec');
    const newRule: RecurringRule = {
      id: ruleId,
      type: entry.type,
      category: entry.category,
      amount: entry.amount,
      paymentMode: entry.paymentMode || 'UPI',
      note: entry.note || '',
      frequency: freq,
      startDate: baseDate,
      nextDueDate: nextDue,
      lastGeneratedDate: baseDate,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const updatedRules = [newRule, ...recurringRulesRef.current];
    recurringRulesRef.current = updatedRules;
    setRecurringRules(updatedRules);
    setEntries((prev) =>
      prev.map((e) => (e.id === entry.id ? {...e, recurringRuleId: ruleId} : e))
    );
    setEditingEntryId(null);
    hapticSave();
    const lbl = getCategoryMeta(entry.category, customCategories, entry.type).label;
    showToast(`Added ${freq} auto-repeat for ${lbl}!`, 'earn');
    if (nextDue <= getTodayStr()) {
      syncDueRecurring(updatedRules, getTodayStr());
    }
  };

  const handleShareMonthlyText = async (summaryText: string) => {
    hapticTap();
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Daily Expense Record — ${formatMonthLabel(pdfModalState.month)}`,
          text: summaryText,
        });
        showToast('Monthly summary shared!', 'earn');
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
        showToast('Monthly digest copied to clipboard!', 'earn');
        return;
      }
    } catch {
      // User cancelled share or clipboard blocked — fall through gently
    }
    showToast('Tap Print / Save as PDF to save your report.');
  };

  const handleGenerateMonthlyPdf = (ym: string) => {
    const targetYm = ym || getCurrentMonthKey();
    hapticTap();
    generateMonthlyPdf(targetYm, (monthToPrint) => {
      setPdfModalState((prev) => ({...prev, month: monthToPrint}));
    });
  };

  // =========================================================
  // HANDLERS: EXPORT & IMPORT
  // =========================================================
  const markBackupDone = () => {
    setBackupMeta({lastBackupAt: Date.now(), entriesSinceBackup: 0});
    setBackupBannerDismissed(true);
  };

  const handleExportCSV = () => {
    if (entries.length === 0 && trashEntries.length === 0) {
      showToast('No records to export yet!', 'warn');
      return;
    }
    // Includes ID column for clean lossless CSV export/import round-trips
    const headers = [
      'ID',
      'Date',
      'Time',
      'Type',
      'Category',
      'Amount',
      'Payment Mode',
      'Note',
      'Status',
    ];
    const toRow = (e: ExpenseEntry, status: string) => [
      escapeCSVField(e.id),
      escapeCSVField(e.date),
      escapeCSVField(e.time || ''),
      escapeCSVField(e.type === 'earning' ? 'Earning' : 'Expense'),
      escapeCSVField(e.category),
      e.type === 'earning' ? e.amount : -e.amount,
      escapeCSVField(e.paymentMode || 'UPI'),
      escapeCSVField(e.note || ''),
      escapeCSVField(status),
    ];
    const rows = [
      ...entries.map((e) => toRow(e, 'Active').join(',')),
      ...trashEntries.map((e) => toRow(e, 'Trash').join(',')),
    ];
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    triggerDownload(csv, `daily-expense-record-${getTodayStr()}.csv`, 'text/csv;charset=utf-8;');
    markBackupDone();
    showToast('CSV exported successfully (with IDs preserved)!', 'earn');
  };

  const buildFullBackupPayload = (metaOverride?: BackupMeta) => {
    const qItems = getQuarantinedEntries(corruptedKeysRef.current);
    const payload: Record<string, unknown> = {
      app: 'Daily Expense Record',
      version: 2,
      schema: 'v2-full',
      exportedAt: new Date().toISOString(),
      monthlyBudget,
      theme: isDark ? 'dark' : 'light',
      privacyHidden,
      trackingStartDate,
      entries,
      trashEntries,
      customCategories,
      quickPresets,
      fixedBills,
      todDefaults,
      loanRecords,
      investmentRecords,
      categoryGoals,
      recurringRules,
      backupMeta: metaOverride || backupMeta,
    };
    if (qItems.length > 0) {
      payload._quarantinedCorruptData = qItems.map((q) => ({
        key: q.key,
        label: q.label,
        quarantinedAt: q.quarantinedAt,
        reason: q.reason,
        raw: q.raw,
      }));
    }
    return {payload, quarantinedCount: qItems.length};
  };

  // Auto-downloads a JSON safety snapshot before destructive actions or imports (never alters quarantine)
  const downloadSafetyBackup = (tag: string) => {
    const {payload} = buildFullBackupPayload();
    const now = new Date();
    const stamp = `${getTodayStr()}-${String(now.getHours()).padStart(2, '0')}${String(
      now.getMinutes()
    ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `daily-expense-${tag}-${stamp}.json`,
      'application/json'
    );
  };

  const handleExportJSON = () => {
    const nextMeta = {lastBackupAt: Date.now(), entriesSinceBackup: 0};
    setBackupMeta(nextMeta);
    setBackupBannerDismissed(true);
    const {payload, quarantinedCount} = buildFullBackupPayload(nextMeta);
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `daily-expense-backup-${getTodayStr()}.json`,
      'application/json'
    );
    hapticSave();
    if (quarantinedCount > 0) {
      showToast(
        `Backup downloaded (preserved ${quarantinedCount} quarantined key${quarantinedCount > 1 ? 's' : ''} untouched — open Quarantine to restore).`,
        'warn'
      );
    } else {
      showToast('Full JSON backup downloaded!', 'earn');
    }
  };

  const handleExportEncryptedJSON = async (passphrase: string) => {
    try {
      const nextMeta = {lastBackupAt: Date.now(), entriesSinceBackup: 0};
      const {payload, quarantinedCount} = buildFullBackupPayload(nextMeta);
      const envelope = await encryptBackupJson(JSON.stringify(payload), passphrase);
      sessionBackupPassphraseRef.current = passphrase;
      setHasSessionPassphrase(true);
      setBackupMeta(nextMeta);
      setBackupBannerDismissed(true);
      triggerDownload(
        JSON.stringify(envelope, null, 2),
        `daily-expense-backup-${getTodayStr()}.enc.json`,
        'application/json'
      );
      setEncryptedExportOpen(false);
      hapticSave();
      showToast(
        quarantinedCount > 0
          ? `Encrypted AES-GCM backup downloaded (with ${quarantinedCount} quarantined key${quarantinedCount > 1 ? 's' : ''} preserved).`
          : 'Encrypted AES-GCM backup downloaded!',
        'earn'
      );
    } catch (err) {
      hapticWarn();
      showToast(err instanceof Error ? err.message : 'Failed to encrypt backup.', 'warn');
    }
  };

  // Optional encrypted or plaintext pre-delete safety backup helper
  const runPreDeleteBackup = async (
    tag: string,
    result: ConfirmActionResult
  ): Promise<{ok: boolean; summary: string}> => {
    if (result.backupMode === 'none') {
      return {ok: true, summary: 'no backup downloaded'};
    }
    if (result.backupMode === 'encrypted') {
      const pass = result.passphrase || sessionBackupPassphraseRef.current;
      try {
        const {payload} = buildFullBackupPayload();
        const envelope = await encryptBackupJson(JSON.stringify(payload), pass);
        sessionBackupPassphraseRef.current = pass;
        setHasSessionPassphrase(true);
        const now = new Date();
        const stamp = `${getTodayStr()}-${String(now.getHours()).padStart(2, '0')}${String(
          now.getMinutes()
        ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        triggerDownload(
          JSON.stringify(envelope, null, 2),
          `daily-expense-${tag}-${stamp}.enc.json`,
          'application/json'
        );
        return {ok: true, summary: 'encrypted backup downloaded'};
      } catch (err) {
        hapticWarn();
        showToast(
          err instanceof Error
            ? err.message
            : 'Encrypted backup failed — delete cancelled for safety.',
          'warn'
        );
        return {ok: false, summary: ''};
      }
    }
    downloadSafetyBackup(tag);
    return {ok: true, summary: 'plaintext JSON backup downloaded'};
  };

  const handleLockAndClearLocalData = () => {
    setConfirmModalState({
      title: 'Lock & Clear All Local Data?',
      message:
        'This wipes all app keys from localStorage and resets this session to an empty slate. Download an encrypted backup first if you want to restore later.',
      detail: `${entries.length} active • ${trashEntries.length} trash • ${loanRecords.length} borrow/lend • ${investmentRecords.length} investments • ${recurringRules.length} recurring rules`,
      confirmLabel: 'Backup & Clear Data',
      danger: true,
      requireTypedConfirm: 'CLEAR',
      autoBackupNotice: true,
      onConfirm: async (res) => {
        const b = await runPreDeleteBackup('pre-clear-local', res);
        if (!b.ok) return;

        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        skipNextPersistRef.current = true;
        clearAllAppStorage();
        corruptedKeysRef.current.clear();
        unacknowledgedDroppedKeysRef.current.clear();
        setDroppedLoadNotices([]);
        lastPersistedMapRef.current.clear();
        sessionBackupPassphraseRef.current = '';
        setHasSessionPassphrase(false);

        setEntries([]);
        setTrashEntries([]);
        setMonthlyBudget(0);
        setCustomCategories([]);
        setQuickPresets(DEFAULT_QUICK_PRESETS.map((p) => ({...p})));
        setTodDefaults({autoLearn: true});
        setFixedBills(DEFAULT_FIXED_BILLS.map((bill) => ({...bill, paidMonths: {}})));
        setBackupMeta({lastBackupAt: 0, entriesSinceBackup: 0});
        setTrackingStartDate('');
        setLoanRecords([]);
        setInvestmentRecords([]);
        setCategoryGoals({});
        recurringRulesRef.current = [];
        setRecurringRules([]);
        setSaveError(null);
        setQuarantineRefreshTick((t) => t + 1);
        setConfirmModalState(null);
        hapticDelete();
        showToast(`Local storage cleared & locked (${b.summary})`, 'earn');
      },
    });
  };

  // =========================================================
  // QUARANTINE RECOVERY HANDLERS (C2 + R2 NON-DESTRUCTIVE MERGE + N1 INVALID-ROW PRESERVATION)
  // =========================================================
  const handleRestoreQuarantineKey = (item: QuarantineEntry) => {
    const raw = item.raw || '';
    if (!raw.trim()) {
      hapticWarn();
      showToast('Quarantined payload is empty — nothing to restore.', 'warn');
      return;
    }

    const targetKey = getTargetKeyFromQuarantineKey(item.key);
    let recoveredCount = 0;
    let skippedExistingCount = 0;
    const invalidItems: unknown[] = [];

    const finalizeKeyQuarantine = (hadValidAction: boolean) => {
      if (!hadValidAction) return;
      if (invalidItems.length > 0) {
        // N1: Preserve invalid rows in Quarantine instead of destroying raw evidence
        const droppedKey = `${DROPPED_ROWS_PREFIX}${targetKey}`;
        upsertQuarantinedKeyRecord(
          droppedKey,
          JSON.stringify(invalidItems, null, 2),
          `${invalidItems.length} invalid row${invalidItems.length === 1 ? '' : 's'} kept after repair`
        );
        if (item.key !== droppedKey) {
          corruptedKeysRef.current.delete(item.key);
          removeQuarantinedKeyRecord(item.key);
        }
      } else {
        corruptedKeysRef.current.delete(item.key);
        corruptedKeysRef.current.delete(targetKey);
        removeQuarantinedKeyRecord(item.key);
        if (isDroppedRowsQuarantineKey(item.key)) {
          unacknowledgedDroppedKeysRef.current.delete(targetKey);
          setDroppedLoadNotices((prev) => prev.filter((d) => d.quarantineKey !== item.key));
        }
      }
    };

    try {
      if (targetKey === STORAGE_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set(entries.map((x) => x.id));
        const salvaged: ExpenseEntry[] = [];
        objects.forEach((obj, idx) => {
          const norm = normalizeEntry(obj, 'qrec' + idx);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            salvaged.push(norm);
            existingIds.add(norm.id);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            const salvagedIds = new Set(salvaged.map((s) => s.id));
            setEntries((prev) => sortEntriesNewestFirst([...prev, ...salvaged]));
            // L4: ensure recovered Active IDs don't also linger in Trash
            setTrashEntries((prev) => prev.filter((t) => !salvagedIds.has(t.id)));
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === TRASH_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set([...entries.map((x) => x.id), ...trashEntries.map((x) => x.id)]);
        const salvaged: ExpenseEntry[] = [];
        objects.forEach((obj, idx) => {
          const norm = normalizeEntry(obj, 'qtr' + idx);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            if (!norm.deletedAt) norm.deletedAt = new Date().toISOString();
            salvaged.push(norm);
            existingIds.add(norm.id);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            setTrashEntries((prev) => [...prev, ...salvaged]);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === LOANS_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set(loanRecords.map((x) => x.id));
        const salvaged: LoanRecord[] = [];
        objects.forEach((obj, idx) => {
          const norm = normalizeLoanRecord(obj, 'ql' + idx);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            salvaged.push(norm);
            existingIds.add(norm.id);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            setLoanRecords((prev) => [...prev, ...salvaged]);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === INVESTMENTS_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set(investmentRecords.map((x) => x.id));
        const salvaged: InvestmentRecord[] = [];
        objects.forEach((obj, idx) => {
          const norm = normalizeInvestmentRecord(obj, 'qi' + idx);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            salvaged.push(norm);
            existingIds.add(norm.id);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            setInvestmentRecords((prev) => [...prev, ...salvaged]);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === RECURRING_RULES_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set(recurringRulesRef.current.map((x) => x.id));
        const salvaged: RecurringRule[] = [];
        objects.forEach((obj, idx) => {
          const norm = normalizeRecurringRule(obj, 'qr' + idx);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            salvaged.push(norm);
            existingIds.add(norm.id);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            const merged = [...recurringRulesRef.current, ...salvaged];
            recurringRulesRef.current = merged;
            setRecurringRules(merged);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === CUSTOM_CATS_KEY) {
        const objects = salvageJsonArrayObjects(raw);
        const existingCatIds = new Set(
          getAllCategories(customCategories).map((c) => c.id.toLowerCase())
        );
        const salvaged: CustomCategory[] = [];
        objects.forEach((obj) => {
          const rawObj = obj && typeof obj === 'object' ? (obj as Record<string, unknown>) : null;
          const rawId = rawObj && typeof rawObj.id === 'string' ? rawObj.id.trim().toLowerCase() : '';
          if (rawId && existingCatIds.has(rawId)) {
            skippedExistingCount++;
            return;
          }
          const cc = normalizeCustomCategory(obj, existingCatIds);
          if (!cc) {
            invalidItems.push(obj);
            return;
          }
          if (existingCatIds.has(cc.id.toLowerCase())) {
            skippedExistingCount++;
          } else {
            existingCatIds.add(cc.id.toLowerCase());
            salvaged.push(cc);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            setCustomCategories((prev) => [...prev, ...salvaged]);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === QUICK_PRESETS_KEY) {
        // R2: Merge quick presets by ID — never replace the collection during repair
        const objects = salvageJsonArrayObjects(raw);
        const existingIds = new Set(quickPresets.map((p) => p.id));
        const salvaged: QuickPreset[] = [];
        objects.forEach((p, idx) => {
          const norm = normalizeQuickPreset(p, idx);
          if (!norm) {
            invalidItems.push(p);
            return;
          }
          if (existingIds.has(norm.id)) {
            skippedExistingCount++;
          } else {
            existingIds.add(norm.id);
            salvaged.push(norm);
          }
        });
        if (salvaged.length > 0 || skippedExistingCount > 0) {
          recoveredCount = salvaged.length;
          finalizeKeyQuarantine(true);
          if (salvaged.length > 0) {
            setQuickPresets((prev) => [...prev, ...salvaged]);
            recordDataMutation(salvaged.length);
          }
        }
      } else if (targetKey === FIXED_BILLS_KEY) {
        // R2: Merge fixed bills by key — add missing bills & missing paidMonths without overwriting existing bill amounts/labels
        const objects = salvageJsonArrayObjects(raw);
        const existingByKey = new Map(fixedBills.map((b) => [b.key, b]));
        const newBills: FixedBill[] = [];
        const extraPaidMonths = new Map<string, FixedBill['paidMonths']>();
        objects.forEach((obj) => {
          const norm = normalizeFixedBill(obj);
          if (!norm) {
            invalidItems.push(obj);
            return;
          }
          const existing = existingByKey.get(norm.key);
          if (existing) {
            skippedExistingCount++;
            const missingMonths: FixedBill['paidMonths'] = {};
            Object.entries(norm.paidMonths || {}).forEach(([ym, info]) => {
              if (!existing.paidMonths?.[ym]) {
                missingMonths[ym] = info;
              }
            });
            if (Object.keys(missingMonths).length > 0) {
              extraPaidMonths.set(norm.key, {
                ...(extraPaidMonths.get(norm.key) || {}),
                ...missingMonths,
              });
            }
          } else {
            existingByKey.set(norm.key, norm);
            newBills.push(norm);
          }
        });
        if (newBills.length > 0 || extraPaidMonths.size > 0 || skippedExistingCount > 0) {
          recoveredCount = newBills.length + extraPaidMonths.size;
          finalizeKeyQuarantine(true);
          if (newBills.length > 0 || extraPaidMonths.size > 0) {
            setFixedBills((prev) => [
              ...prev.map((b) =>
                extraPaidMonths.has(b.key)
                  ? {...b, paidMonths: {...(b.paidMonths || {}), ...extraPaidMonths.get(b.key)}}
                  : b
              ),
              ...newBills,
            ]);
            recordDataMutation(newBills.length + extraPaidMonths.size);
          }
        }
      } else if (targetKey === CATEGORY_GOALS_KEY) {
        // R2: Merge only missing goal keys — never silently overwrite existing goals
        const parsed = JSON.parse(raw);
        const normalized = normalizeCategoryGoals(parsed);
        const toAdd: CategoryGoals = {};
        Object.entries(normalized).forEach(([catId, limit]) => {
          if (categoryGoals[catId] !== undefined) {
            skippedExistingCount++;
          } else {
            toAdd[catId] = limit;
          }
        });
        const addedCount = Object.keys(toAdd).length;
        if (addedCount > 0 || skippedExistingCount > 0) {
          recoveredCount = addedCount;
          finalizeKeyQuarantine(true);
          if (addedCount > 0) {
            setCategoryGoals((prev) => ({...toAdd, ...prev}));
            recordDataMutation(addedCount);
          }
        }
      } else if (targetKey === TOD_DEFAULTS_KEY) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeTodDefaults(parsed, todDefaults.autoLearn !== false);
          const mergedSlots: TodDefaults = {...todDefaults};
          (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
            if (normalized[slot]) {
              if (todDefaults[slot]) {
                skippedExistingCount++;
              } else {
                mergedSlots[slot] = normalized[slot];
                recoveredCount++;
              }
            }
          });
          if (recoveredCount > 0 || skippedExistingCount > 0) {
            finalizeKeyQuarantine(true);
            if (recoveredCount > 0) {
              setTodDefaults(mergedSlots);
              recordDataMutation(recoveredCount);
            }
          }
        }
      } else if (targetKey === BUDGET_KEY) {
        const b = parseFloat(raw);
        if (!isNaN(b) && isFinite(b) && b >= 0) {
          finalizeKeyQuarantine(true);
          if (monthlyBudget > 0) {
            skippedExistingCount = 1;
          } else {
            recoveredCount = 1;
            const clean = Math.round(b * 100) / 100;
            setMonthlyBudget(clean);
            setStorageDirectSafe(BUDGET_KEY, String(clean));
            recordDataMutation(1);
          }
        }
      }
    } catch {
      recoveredCount = 0;
      skippedExistingCount = 0;
    }

    const invalidCount = invalidItems.length;
    if (recoveredCount > 0 || skippedExistingCount > 0) {
      setQuarantineRefreshTick((t) => t + 1);
      const parts: string[] = [];
      if (recoveredCount > 0) parts.push(`restored ${recoveredCount}`);
      if (skippedExistingCount > 0) {
        parts.push(
          `skipped ${skippedExistingCount} existing ID${skippedExistingCount > 1 ? 's' : ''}`
        );
      }
      if (invalidCount > 0) {
        parts.push(
          `${invalidCount} invalid row${invalidCount > 1 ? 's' : ''} kept in Quarantine`
        );
        hapticWarn();
        showToast(
          `${item.label}: ${parts.join(', ')}. Use "Download Raw" to inspect invalid rows.`,
          'warn'
        );
      } else {
        hapticRestore();
        showToast(`${item.label}: ${parts.join(', ')} — key unlocked!`, 'earn');
      }
    } else if (invalidCount > 0) {
      hapticWarn();
      showToast(
        `${item.label}: 0 restored — ${invalidCount} invalid row${invalidCount > 1 ? 's' : ''} failed validation and were kept in Quarantine. Use "Download Raw" to inspect.`,
        'warn'
      );
    } else {
      hapticWarn();
      showToast(
        `Could not auto-parse ${item.label}. Use "Download Raw" to inspect or recover manually.`,
        'warn'
      );
    }
  };

  const handleDownloadQuarantineRaw = (item: QuarantineEntry) => {
    const safeKey = item.key.replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerDownload(
      item.raw || '',
      `quarantined-${safeKey}-${getTodayStr()}.txt`,
      'text/plain;charset=utf-8;'
    );
    showToast(`Downloaded raw payload for ${item.label}`);
  };

  const handleDiscardQuarantineKey = (item: QuarantineEntry) => {
    const targetKey = getTargetKeyFromQuarantineKey(item.key);
    setConfirmModalState({
      title: `Discard "${item.label}" Quarantine?`,
      message:
        'This will permanently clear the quarantined raw data and unlock the storage key for future saves.',
      detail: `Key: ${item.key}`,
      confirmLabel: 'Backup & Discard',
      danger: true,
      requireTypedConfirm: 'DELETE',
      autoBackupNotice: true,
      secondaryLabel: 'Download Raw Payload First',
      onSecondary: () => handleDownloadQuarantineRaw(item),
      onConfirm: async (res) => {
        const b = await runPreDeleteBackup('pre-discard-quarantine', res);
        if (!b.ok) return;
        corruptedKeysRef.current.delete(item.key);
        unacknowledgedDroppedKeysRef.current.delete(targetKey);
        setDroppedLoadNotices((prev) =>
          prev.filter((d) => d.quarantineKey !== item.key && d.storageKey !== targetKey)
        );
        removeQuarantinedKeyRecord(item.key);
        setQuarantineRefreshTick((t) => t + 1);
        setConfirmModalState(null);
        hapticDelete();
        showToast(`Discarded quarantine and unlocked ${item.label} (${b.summary})`);
      },
    });
  };

  // =========================================================
  // IMPORT PREVIEW & APPLICATION (C3 + C2 SELECTIVE UNLOCK)
  // =========================================================
  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '')
        .replace(/^\uFEFF/, '')
        .trim();
      try {
        if (
          file.name.toLowerCase().endsWith('.csv') ||
          (!text.startsWith('{') && !text.startsWith('['))
        ) {
          prepareCSVImportPreview(file.name, text);
        } else {
          const parsed = JSON.parse(text);
          if (isEncryptedBackupEnvelope(parsed)) {
            const inspection = inspectEncryptedEnvelope(parsed);
            setDataModalOpen(false);
            setPendingEncryptedImport({
              fileName: file.name,
              envelope: parsed,
              warning: inspection.warning,
              blockedReason: inspection.blockedReason,
              error: null,
              busy: false,
            });
            return;
          }
          prepareJSONImportPreview(file.name, text);
        }
      } catch {
        hapticWarn();
        showToast('Could not read file. Ensure valid JSON, encrypted backup, or CSV.', 'warn');
      }
    };
    reader.readAsText(file);
  };

  const handleDecryptPendingImport = async (passphrase: string) => {
    if (!pendingEncryptedImport) return;
    setPendingEncryptedImport((prev) => (prev ? {...prev, busy: true, error: null} : null));
    try {
      const plainJson = await decryptBackupEnvelope(pendingEncryptedImport.envelope, passphrase);
      const fileName = pendingEncryptedImport.fileName;
      sessionBackupPassphraseRef.current = passphrase;
      setHasSessionPassphrase(true);
      setPendingEncryptedImport(null);
      hapticSave();
      prepareJSONImportPreview(fileName, plainJson);
    } catch (err) {
      hapticWarn();
      const msg =
        err instanceof Error ? err.message : 'Incorrect passphrase or corrupted backup.';
      setPendingEncryptedImport((prev) => (prev ? {...prev, busy: false, error: msg} : null));
    }
  };

  const prepareJSONImportPreview = (fileName: string, text: string) => {
    const parsed = JSON.parse(text);
    const isBareArray = Array.isArray(parsed);
    const isObj = Boolean(parsed && typeof parsed === 'object' && !isBareArray);

    const hasEntriesArr = isBareArray || (isObj && Array.isArray(parsed.entries));
    const hasAnyKnownCollection =
      hasEntriesArr ||
      (isObj &&
        (Array.isArray(parsed.trashEntries) ||
          Array.isArray(parsed.loanRecords) ||
          Array.isArray(parsed.investmentRecords) ||
          Array.isArray(parsed.recurringRules) ||
          Array.isArray(parsed.customCategories) ||
          Array.isArray(parsed.fixedBills) ||
          Array.isArray(parsed.quickPresets) ||
          (parsed.categoryGoals && typeof parsed.categoryGoals === 'object')));

    if (!hasAnyKnownCollection) {
      hapticWarn();
      showToast('Invalid JSON backup structure.', 'warn');
      return;
    }

    const droppedReasons: string[] = [];
    let droppedRows = 0;
    let skippedDuplicates = 0;
    let truncatedNotesCount = 0;
    const coveredStorageKeys: string[] = [];

    // 1. Entries
    const existingEntriesMap = new Map(entries.map((e) => [e.id, e]));
    const seenIncomingEntryIds = new Set<string>();
    const rawEntries: unknown[] = isBareArray
      ? parsed
      : Array.isArray(parsed.entries)
        ? parsed.entries
        : [];
    let incomingEntries = 0;
    let newEntries = 0;
    let updatedEntries = 0;
    if (hasEntriesArr) {
      coveredStorageKeys.push(STORAGE_KEY);
      rawEntries.forEach((item, idx) => {
        const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
        if (!obj || typeof obj.amount === 'undefined') {
          droppedRows++;
          if (droppedReasons.length < 6) droppedReasons.push(`Entry #${idx + 1}: missing amount`);
          return;
        }
        if (
          obj.date !== undefined &&
          obj.date !== null &&
          String(obj.date).trim() !== '' &&
          !isValidCalendarDate(String(obj.date).trim())
        ) {
          droppedRows++;
          if (droppedReasons.length < 6) {
            droppedReasons.push(`Entry #${idx + 1}: invalid calendar date "${String(obj.date)}"`);
          }
          return;
        }
        const norm = normalizeEntry(item, 'imp' + idx);
        if (!norm) {
          droppedRows++;
          if (droppedReasons.length < 6) droppedReasons.push(`Entry #${idx + 1}: invalid fields`);
          return;
        }
        if (String(obj.note ?? '').trim().length > MAX_NOTE_LENGTH) {
          truncatedNotesCount++;
        }
        if (seenIncomingEntryIds.has(norm.id)) {
          skippedDuplicates++;
          return;
        }
        seenIncomingEntryIds.add(norm.id);
        incomingEntries++;
        const existing = existingEntriesMap.get(norm.id);
        if (!existing) {
          newEntries++;
        } else if (entriesDiffer(existing, norm)) {
          updatedEntries++;
        } else {
          skippedDuplicates++;
        }
      });
    }

    // 2. Trash
    const existingTrashMap = new Map(trashEntries.map((e) => [e.id, e]));
    let incomingTrash = 0;
    let newTrash = 0;
    let updatedTrash = 0;
    if (isObj && Array.isArray(parsed.trashEntries)) {
      coveredStorageKeys.push(TRASH_KEY);
      const seenTrashIds = new Set<string>();
      parsed.trashEntries.forEach((t: unknown, idx: number) => {
        const obj = t && typeof t === 'object' ? (t as Record<string, unknown>) : null;
        if (!obj || typeof obj.amount === 'undefined') {
          droppedRows++;
          if (droppedReasons.length < 6) droppedReasons.push(`Trash #${idx + 1}: missing amount`);
          return;
        }
        if (
          obj.date !== undefined &&
          obj.date !== null &&
          String(obj.date).trim() !== '' &&
          !isValidCalendarDate(String(obj.date).trim())
        ) {
          droppedRows++;
          if (droppedReasons.length < 6) {
            droppedReasons.push(`Trash #${idx + 1}: invalid calendar date "${String(obj.date)}"`);
          }
          return;
        }
        const norm = normalizeEntry(t, 'tr' + idx);
        if (!norm) {
          droppedRows++;
          if (droppedReasons.length < 6) droppedReasons.push(`Trash #${idx + 1}: invalid fields`);
          return;
        }
        if (String(obj.note ?? '').trim().length > MAX_NOTE_LENGTH) {
          truncatedNotesCount++;
        }
        if (seenTrashIds.has(norm.id) || seenIncomingEntryIds.has(norm.id)) {
          skippedDuplicates++;
          return;
        }
        seenTrashIds.add(norm.id);
        incomingTrash++;
        const existing = existingTrashMap.get(norm.id);
        if (!existing) {
          if (existingEntriesMap.has(norm.id)) {
            skippedDuplicates++;
          } else {
            newTrash++;
          }
        } else if (entriesDiffer(existing, norm)) {
          updatedTrash++;
        } else {
          skippedDuplicates++;
        }
      });
    }

    // 3. Loans
    const existingLoansMap = new Map(loanRecords.map((l) => [l.id, l]));
    let incomingLoans = 0;
    let newLoans = 0;
    let updatedLoans = 0;
    if (isObj && Array.isArray(parsed.loanRecords)) {
      coveredStorageKeys.push(LOANS_KEY);
      const seenLoanIds = new Set<string>();
      parsed.loanRecords.forEach((rawLn: unknown, idx: number) => {
        const ln = normalizeLoanRecord(rawLn, 'l' + idx);
        if (!ln) {
          droppedRows++;
          if (droppedReasons.length < 6) droppedReasons.push(`Loan #${idx + 1}: invalid record`);
          return;
        }
        const rawObj = rawLn && typeof rawLn === 'object' ? (rawLn as Record<string, unknown>) : null;
        if (rawObj && String(rawObj.reason || rawObj.note || '').trim().length > 100) {
          truncatedNotesCount++;
        }
        if (rawObj && Array.isArray(rawObj.payments)) {
          rawObj.payments.forEach((rp) => {
            if (rp && typeof rp === 'object' && String((rp as Record<string, unknown>).note ?? '').trim().length > MAX_NOTE_LENGTH) {
              truncatedNotesCount++;
            }
          });
        }
        if (seenLoanIds.has(ln.id)) {
          skippedDuplicates++;
          return;
        }
        seenLoanIds.add(ln.id);
        incomingLoans++;
        const existing = existingLoansMap.get(ln.id);
        if (!existing) newLoans++;
        else if (loansDiffer(existing, ln)) updatedLoans++;
        else skippedDuplicates++;
      });
    }

    // 4. Investments
    const existingInvMap = new Map(investmentRecords.map((i) => [i.id, i]));
    let incomingInvestments = 0;
    let newInvestments = 0;
    let updatedInvestments = 0;
    if (isObj && Array.isArray(parsed.investmentRecords)) {
      coveredStorageKeys.push(INVESTMENTS_KEY);
      const seenInvIds = new Set<string>();
      parsed.investmentRecords.forEach((rawInv: unknown, idx: number) => {
        const inv = normalizeInvestmentRecord(rawInv, 'i' + idx);
        if (!inv) {
          droppedRows++;
          if (droppedReasons.length < 6)
            droppedReasons.push(`Investment #${idx + 1}: invalid record`);
          return;
        }
        const rawObj = rawInv && typeof rawInv === 'object' ? (rawInv as Record<string, unknown>) : null;
        if (rawObj && String(rawObj.note || rawObj.reason || '').trim().length > 100) {
          truncatedNotesCount++;
        }
        if (seenInvIds.has(inv.id)) {
          skippedDuplicates++;
          return;
        }
        seenInvIds.add(inv.id);
        incomingInvestments++;
        const existing = existingInvMap.get(inv.id);
        if (!existing) newInvestments++;
        else if (investmentsDiffer(existing, inv)) updatedInvestments++;
        else skippedDuplicates++;
      });
    }

    // 5. Recurring Rules
    const existingRecMap = new Map(recurringRules.map((r) => [r.id, r]));
    let incomingRecurring = 0;
    let newRecurring = 0;
    let updatedRecurring = 0;
    if (isObj && Array.isArray(parsed.recurringRules)) {
      coveredStorageKeys.push(RECURRING_RULES_KEY);
      const seenRecIds = new Set<string>();
      parsed.recurringRules.forEach((rawRec: unknown, idx: number) => {
        const rec = normalizeRecurringRule(rawRec, 'r' + idx);
        if (!rec) {
          droppedRows++;
          if (droppedReasons.length < 6)
            droppedReasons.push(`Recurring #${idx + 1}: invalid rule`);
          return;
        }
        const rawObj = rawRec && typeof rawRec === 'object' ? (rawRec as Record<string, unknown>) : null;
        if (rawObj && String(rawObj.note ?? '').trim().length > MAX_NOTE_LENGTH) {
          truncatedNotesCount++;
        }
        if (seenRecIds.has(rec.id)) {
          skippedDuplicates++;
          return;
        }
        seenRecIds.add(rec.id);
        incomingRecurring++;
        const existing = existingRecMap.get(rec.id);
        if (!existing) newRecurring++;
        else if (recurringDiffer(existing, rec)) updatedRecurring++;
        else skippedDuplicates++;
      });
    }

    // 6. Custom Categories
    let incomingCats = 0;
    let newCats = 0;
    const previewCustomCats: CustomCategory[] = [...customCategories];
    if (isObj && Array.isArray(parsed.customCategories)) {
      coveredStorageKeys.push(CUSTOM_CATS_KEY);
      const seenCatIds = new Set(getAllCategories(customCategories).map((c) => c.id));
      parsed.customCategories.forEach((rawCC: unknown, idx: number) => {
        const cc = normalizeCustomCategory(rawCC, seenCatIds);
        if (!cc) {
          droppedRows++;
          if (droppedReasons.length < 6)
            droppedReasons.push(`Custom category #${idx + 1}: invalid`);
          return;
        }
        incomingCats++;
        seenCatIds.add(cc.id);
        if (
          !customCategories.some(
            (x) => x.id.toLowerCase() === cc.id.toLowerCase() && x.type === cc.type
          )
        ) {
          newCats++;
          previewCustomCats.push(cc);
        } else {
          skippedDuplicates++;
        }
      });
    }

    // 7. Category Goals
    let incomingGoals = 0;
    let newGoals = 0;
    let importedGoals: CategoryGoals = {};
    if (isObj && parsed.categoryGoals && typeof parsed.categoryGoals === 'object') {
      coveredStorageKeys.push(CATEGORY_GOALS_KEY);
      importedGoals = normalizeCategoryGoals(parsed.categoryGoals);
      Object.entries(importedGoals).forEach(([k, v]) => {
        incomingGoals++;
        if (categoryGoals[k] !== v) newGoals++;
      });
    }
    let goalRemapCollisions = 0;
    if (
      previewCustomCats.length > 0 &&
      (incomingGoals > 0 || Object.keys(categoryGoals).length > 0)
    ) {
      remapLegacyCustomCategoryRefs({
        customCategories: previewCustomCats,
        entries: [],
        trashEntries: [],
        quickPresets: [],
        todDefaults: {},
        fixedBills: [],
        categoryGoals: {...categoryGoals, ...importedGoals},
        onGoalCollision: () => {
          goalRemapCollisions++;
        },
      });
    }

    // 8. Fixed Bills & Quick Presets & Settings
    let incomingBills = 0;
    let incomingPresets = 0;
    const includesSettings: string[] = [];
    if (isObj) {
      if (Array.isArray(parsed.fixedBills)) {
        coveredStorageKeys.push(FIXED_BILLS_KEY);
        incomingBills = parsed.fixedBills.map(normalizeFixedBill).filter(Boolean).length;
        if (incomingBills > 0) includesSettings.push('Fixed Bills');
      }
      if (Array.isArray(parsed.quickPresets)) {
        coveredStorageKeys.push(QUICK_PRESETS_KEY);
        incomingPresets = parsed.quickPresets
          .map((p: unknown, i: number) => normalizeQuickPreset(p, i))
          .filter(Boolean).length;
        if (incomingPresets > 0) includesSettings.push('Quick Chips');
      }
      if (parsed.todDefaults && typeof parsed.todDefaults === 'object') {
        coveredStorageKeys.push(TOD_DEFAULTS_KEY);
        includesSettings.push('Smart Defaults');
      }
      if (parsed.monthlyBudget !== undefined && parsed.monthlyBudget !== null && parsed.monthlyBudget !== '') {
        const bNum = parseFloat(String(parsed.monthlyBudget));
        if (!isNaN(bNum) && isFinite(bNum) && bNum >= 0) {
          coveredStorageKeys.push(BUDGET_KEY);
          includesSettings.push('Monthly Budget');
        } else {
          droppedRows++;
          if (droppedReasons.length < 6) {
            droppedReasons.push(
              `Settings: invalid monthlyBudget "${String(parsed.monthlyBudget)}" ignored`
            );
          }
        }
      }
      if (parsed.theme === 'dark' || parsed.theme === 'light') {
        coveredStorageKeys.push(THEME_KEY);
        includesSettings.push('Theme');
      }
      if (typeof parsed.privacyHidden === 'boolean') {
        coveredStorageKeys.push(PRIVACY_KEY);
        includesSettings.push('Privacy Mode');
      }
      if (
        parsed.trackingStartDate !== undefined &&
        parsed.trackingStartDate !== null &&
        String(parsed.trackingStartDate).trim() !== ''
      ) {
        const rawTs = String(parsed.trackingStartDate).trim();
        if (isValidCalendarDate(rawTs) && rawTs <= getTodayStr()) {
          coveredStorageKeys.push(TRACKING_START_KEY);
          includesSettings.push('Tracking Start');
        } else {
          droppedRows++;
          if (droppedReasons.length < 6) {
            droppedReasons.push(
              `Settings: invalid or future trackingStartDate "${rawTs}" ignored`
            );
          }
        }
      }
    }

    const quarantinedKeysInBackup =
      isObj && Array.isArray(parsed._quarantinedCorruptData)
        ? parsed._quarantinedCorruptData.length
        : 0;

    setDataModalOpen(false);
    setPendingImport({
      fileName,
      format: 'json',
      isBareArray,
      rawText: text,
      incomingEntries,
      newEntries,
      updatedEntries,
      incomingTrash,
      newTrash,
      updatedTrash,
      incomingLoans,
      newLoans,
      updatedLoans,
      incomingInvestments,
      newInvestments,
      updatedInvestments,
      incomingRecurring,
      newRecurring,
      updatedRecurring,
      incomingCats,
      newCats,
      incomingGoals,
      newGoals,
      incomingBills,
      incomingPresets,
      skippedDuplicates,
      truncatedNotesCount,
      goalRemapCollisions,
      droppedRows,
      droppedReasons,
      includesSettings,
      coveredStorageKeys,
      quarantinedKeysInBackup,
      totalIncomingRecords:
        incomingEntries +
        incomingTrash +
        incomingLoans +
        incomingInvestments +
        incomingRecurring +
        incomingCats +
        incomingGoals,
    });
  };

  const prepareCSVImportPreview = (fileName: string, csvText: string) => {
    const parsedRows = parseCSVDocument(csvText);
    if (parsedRows.length < 2) {
      hapticWarn();
      showToast('CSV file has no data rows.', 'warn');
      return;
    }

    const headerCheck = validateExpenseCSVHeaders(parsedRows[0]);
    if (!headerCheck.valid) {
      hapticWarn();
      showToast(
        `Invalid CSV headers — missing required column(s): ${headerCheck.missingRequired.join(', ')}.`,
        'warn'
      );
      return;
    }

    const col = headerCheck.map;
    const existingEntriesById = new Map(entries.map((e) => [e.id, e]));
    const existingTrashById = new Map(trashEntries.map((e) => [e.id, e]));
    const seenIncomingIds = new Set<string>();

    const seenSignatures = new Set(
      entries.map(
        (e) =>
          `${e.date}|${e.time || ''}|${e.type}|${e.category}|${Number(e.amount) || 0}|${e.paymentMode || 'UPI'}|${e.note || ''}`
      )
    );
    const seenTrashSignatures = new Set(
      trashEntries.map(
        (e) =>
          `${e.date}|${e.time || ''}|${e.type}|${e.category}|${Number(e.amount) || 0}|${e.paymentMode || 'UPI'}|${e.note || ''}`
      )
    );

    let incomingEntries = 0;
    let newEntries = 0;
    let updatedEntries = 0;
    let incomingTrash = 0;
    let newTrash = 0;
    let updatedTrash = 0;
    let skippedDuplicates = 0;
    let fingerprintDeduped = 0;
    let truncatedNotesCount = 0;
    let droppedRows = 0;
    const droppedReasons: string[] = [];

    for (let i = 1; i < parsedRows.length; i++) {
      const cols = parsedRows[i];
      const cell = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx] : '');
      const rawId = cell(col.id).trim();
      const dateStr = cell(col.date).trim();
      const timeStr = cell(col.time).trim();
      const typeStr = cell(col.type).trim();
      const catStr = cell(col.category).trim();
      const amtStr = cell(col.amount).trim();
      const modeStr = cell(col.paymentMode).trim();
      const noteStr = cell(col.note);
      const statusStr = cell(col.status).trim();

      const rawNum = parseFloat(amtStr);
      if (isNaN(rawNum) || !isFinite(rawNum)) {
        droppedRows++;
        if (droppedReasons.length < 6) droppedReasons.push(`Row ${i + 1}: invalid amount "${amtStr}"`);
        continue;
      }
      if (rawNum === 0) {
        droppedRows++;
        if (droppedReasons.length < 6) {
          droppedReasons.push(`Row ${i + 1}: ₹0 amount skipped (entries require amount > 0)`);
        }
        continue;
      }
      if (dateStr && !isValidCalendarDate(dateStr)) {
        droppedRows++;
        if (droppedReasons.length < 6) {
          droppedReasons.push(`Row ${i + 1}: invalid calendar date "${dateStr}"`);
        }
        continue;
      }

      const typeLower = typeStr.toLowerCase();
      const isEarn =
        typeLower.includes('earn') || typeLower.includes('income') || typeLower.includes('credit')
          ? true
          : typeLower.includes('exp') || typeLower.includes('spend') || typeLower.includes('debit')
            ? false
            : rawNum > 0;

      const rec = normalizeEntry({
        id: rawId || 'csv_preview_' + i,
        type: isEarn ? 'earning' : 'expense',
        category: catStr === 'From Customer' ? 'Customer' : catStr || 'Market',
        amount: Math.abs(rawNum),
        paymentMode: modeStr || 'UPI',
        note: String(noteStr || ''),
        date: isValidCalendarDate(dateStr) ? dateStr : getTodayStr(),
        time: timeStr || '',
        createdAt: new Date().toISOString(),
      });
      if (!rec) {
        droppedRows++;
        if (droppedReasons.length < 6) droppedReasons.push(`Row ${i + 1}: could not normalize`);
        continue;
      }
      if (String(noteStr || '').trim().length > MAX_NOTE_LENGTH) {
        truncatedNotesCount++;
      }

      const isTrashRow = statusStr.toLowerCase() === 'trash';

      if (rawId) {
        if (seenIncomingIds.has(rec.id)) {
          skippedDuplicates++;
          continue;
        }
        seenIncomingIds.add(rec.id);

        if (isTrashRow) {
          incomingTrash++;
          const existingTrash = existingTrashById.get(rec.id);
          if (existingTrash) {
            if (entriesDiffer({...existingTrash, deletedAt: undefined}, {...rec, deletedAt: undefined})) {
              updatedTrash++;
            } else {
              skippedDuplicates++;
            }
          } else if (existingEntriesById.has(rec.id)) {
            skippedDuplicates++;
          } else {
            newTrash++;
          }
        } else {
          incomingEntries++;
          const existingActive = existingEntriesById.get(rec.id);
          if (existingActive) {
            if (entriesDiffer({...existingActive, deletedAt: undefined}, {...rec, deletedAt: undefined})) {
              updatedEntries++;
            } else {
              skippedDuplicates++;
            }
          } else {
            newEntries++;
          }
        }
      } else {
        const sig = `${rec.date}|${rec.time || ''}|${rec.type}|${rec.category}|${Number(rec.amount) || 0}|${rec.paymentMode || 'UPI'}|${rec.note || ''}`;
        if (isTrashRow) {
          incomingTrash++;
          if (seenTrashSignatures.has(sig) || seenSignatures.has(sig)) {
            fingerprintDeduped++;
          } else {
            newTrash++;
            seenTrashSignatures.add(sig);
          }
        } else {
          incomingEntries++;
          if (seenSignatures.has(sig)) {
            fingerprintDeduped++;
          } else {
            newEntries++;
            seenSignatures.add(sig);
          }
        }
      }
    }

    const coveredStorageKeys: string[] = [];
    if (incomingEntries > 0) coveredStorageKeys.push(STORAGE_KEY);
    if (incomingTrash > 0) coveredStorageKeys.push(TRASH_KEY);

    setDataModalOpen(false);
    setPendingImport({
      fileName,
      format: 'csv',
      isBareArray: false,
      rawText: csvText,
      incomingEntries,
      newEntries,
      updatedEntries,
      incomingTrash,
      newTrash,
      updatedTrash,
      incomingLoans: 0,
      newLoans: 0,
      updatedLoans: 0,
      incomingInvestments: 0,
      newInvestments: 0,
      updatedInvestments: 0,
      incomingRecurring: 0,
      newRecurring: 0,
      updatedRecurring: 0,
      incomingCats: 0,
      newCats: 0,
      incomingGoals: 0,
      newGoals: 0,
      incomingBills: 0,
      incomingPresets: 0,
      skippedDuplicates,
      fingerprintDeduped,
      truncatedNotesCount,
      droppedRows,
      droppedReasons,
      includesSettings: [],
      coveredStorageKeys,
      quarantinedKeysInBackup: 0,
      totalIncomingRecords: incomingEntries + incomingTrash,
    });
  };

  const applyPendingImport = (mode: ImportConflictMode) => {
    if (!pendingImport) return;
    const currentPreview = pendingImport;

    // 1. Pre-import auto-backup (Requirement #3)
    downloadSafetyBackup('pre-import-backup');

    // 2. Full pre-import snapshot for 6-second UNDO
    const prevSnapshot = {
      entries: [...entries],
      trashEntries: [...trashEntries],
      monthlyBudget,
      isDark,
      privacyHidden,
      trackingStartDate,
      customCategories: [...customCategories],
      quickPresets: [...quickPresets],
      fixedBills: fixedBills.map((b) => ({...b, paidMonths: {...(b.paidMonths || {})}})),
      todDefaults: {...todDefaults},
      loanRecords: [...loanRecords],
      investmentRecords: [...investmentRecords],
      categoryGoals: {...categoryGoals},
      recurringRules: [...recurringRulesRef.current],
      backupMeta: {...backupMeta},
      corruptedKeys: Array.from(corruptedKeysRef.current),
    };

    const restorePreImportSnapshot = () => {
      corruptedKeysRef.current = new Set(prevSnapshot.corruptedKeys);
      setEntries(prevSnapshot.entries);
      setTrashEntries(prevSnapshot.trashEntries);
      setMonthlyBudget(prevSnapshot.monthlyBudget);
      setStorageDirectSafe(BUDGET_KEY, String(prevSnapshot.monthlyBudget));
      setIsDark(prevSnapshot.isDark);
      setStorageDirectSafe(THEME_KEY, prevSnapshot.isDark ? 'dark' : 'light');
      setPrivacyHidden(prevSnapshot.privacyHidden);
      setStorageDirectSafe(PRIVACY_KEY, prevSnapshot.privacyHidden ? '1' : '0');
      setTrackingStartDate(prevSnapshot.trackingStartDate);
      setStorageDirectSafe(TRACKING_START_KEY, prevSnapshot.trackingStartDate);
      setCustomCategories(prevSnapshot.customCategories);
      setQuickPresets(prevSnapshot.quickPresets);
      setFixedBills(prevSnapshot.fixedBills);
      setTodDefaults(prevSnapshot.todDefaults);
      setLoanRecords(prevSnapshot.loanRecords);
      setInvestmentRecords(prevSnapshot.investmentRecords);
      setCategoryGoals(prevSnapshot.categoryGoals);
      recurringRulesRef.current = prevSnapshot.recurringRules;
      setRecurringRules(prevSnapshot.recurringRules);
      setBackupMeta(prevSnapshot.backupMeta);
      setQuarantineRefreshTick((t) => t + 1);
      hapticRestore();
      showToast('Import undone — previous data restored!', 'earn');
    };

    const unlockCoveredKey = (key: string) => {
      if (corruptedKeysRef.current.has(key)) {
        corruptedKeysRef.current.delete(key);
        removeQuarantinedKeyRecord(key);
      }
    };

    try {
      if (currentPreview.format === 'csv') {
        const parsedRows = parseCSVDocument(currentPreview.rawText);
        const headerCheck = validateExpenseCSVHeaders(parsedRows[0] || []);
        if (!headerCheck.valid) {
          hapticWarn();
          showToast(
            `Invalid CSV headers — missing: ${headerCheck.missingRequired.join(', ')}.`,
            'warn'
          );
          return;
        }
        const col = headerCheck.map;
        const shouldUpdateConflicts = mode === 'merge-update';

        const nextEntries = [...entries];
        const nextTrash = [...trashEntries];
        const entryIdxById = new Map<string, number>();
        nextEntries.forEach((e, idx) => entryIdxById.set(e.id, idx));
        const trashIdxById = new Map<string, number>();
        nextTrash.forEach((e, idx) => trashIdxById.set(e.id, idx));

        const seenSignatures = new Set(
          nextEntries.map(
            (e) =>
              `${e.date}|${e.time || ''}|${e.type}|${e.category}|${Number(e.amount) || 0}|${e.paymentMode || 'UPI'}|${e.note || ''}`
          )
        );
        const seenTrashSignatures = new Set(
          nextTrash.map(
            (e) =>
              `${e.date}|${e.time || ''}|${e.type}|${e.category}|${Number(e.amount) || 0}|${e.paymentMode || 'UPI'}|${e.note || ''}`
          )
        );

        let addedEntries = 0;
        let updatedEntries = 0;
        let addedTrash = 0;
        let updatedTrash = 0;
        let skippedDuplicates = 0;
        let droppedInvalid = 0;

        for (let i = 1; i < parsedRows.length; i++) {
          const cols = parsedRows[i];
          const cell = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx] : '');
          const rawId = cell(col.id).trim();
          const dateStr = cell(col.date).trim();
          const timeStr = cell(col.time).trim();
          const typeStr = cell(col.type).trim();
          const catStr = cell(col.category).trim();
          const amtStr = cell(col.amount).trim();
          const modeStr = cell(col.paymentMode).trim();
          const noteStr = cell(col.note);
          const statusStr = cell(col.status).trim();

          const rawNum = parseFloat(amtStr);
          if (isNaN(rawNum) || !isFinite(rawNum) || rawNum === 0) {
            droppedInvalid++;
            continue;
          }
          if (dateStr && !isValidCalendarDate(dateStr)) {
            droppedInvalid++;
            continue;
          }

          const typeLower = typeStr.toLowerCase();
          const isEarn =
            typeLower.includes('earn') ||
            typeLower.includes('income') ||
            typeLower.includes('credit')
              ? true
              : typeLower.includes('exp') ||
                  typeLower.includes('spend') ||
                  typeLower.includes('debit')
                ? false
                : rawNum > 0;

          const rec = normalizeEntry({
            id: rawId || generateRecordId('c' + i),
            type: isEarn ? 'earning' : 'expense',
            category: catStr === 'From Customer' ? 'Customer' : catStr || 'Market',
            amount: Math.abs(rawNum),
            paymentMode: modeStr || 'UPI',
            note: String(noteStr || ''),
            date: isValidCalendarDate(dateStr) ? dateStr : getTodayStr(),
            time: timeStr || '',
            createdAt: new Date().toISOString(),
          });
          if (!rec) {
            droppedInvalid++;
            continue;
          }

          const isTrashRow = statusStr.toLowerCase() === 'trash';

          if (rawId) {
            if (isTrashRow) {
              const existingIdx = trashIdxById.get(rec.id);
              if (existingIdx !== undefined) {
                if (
                  shouldUpdateConflicts &&
                  entriesDiffer(
                    {...nextTrash[existingIdx], deletedAt: undefined},
                    {...rec, deletedAt: undefined}
                  )
                ) {
                  nextTrash[existingIdx] = {
                    ...rec,
                    deletedAt: nextTrash[existingIdx].deletedAt || new Date().toISOString(),
                  };
                  updatedTrash++;
                } else {
                  skippedDuplicates++;
                }
              } else if (entryIdxById.has(rec.id)) {
                skippedDuplicates++;
              } else {
                rec.deletedAt = new Date().toISOString();
                trashIdxById.set(rec.id, nextTrash.length);
                nextTrash.push(rec);
                addedTrash++;
              }
            } else {
              const existingIdx = entryIdxById.get(rec.id);
              if (existingIdx !== undefined) {
                if (
                  shouldUpdateConflicts &&
                  entriesDiffer(
                    {...nextEntries[existingIdx], deletedAt: undefined},
                    {...rec, deletedAt: undefined}
                  )
                ) {
                  nextEntries[existingIdx] = {
                    ...rec,
                    createdAt: nextEntries[existingIdx].createdAt || rec.createdAt,
                  };
                  updatedEntries++;
                } else {
                  skippedDuplicates++;
                }
              } else {
                entryIdxById.set(rec.id, nextEntries.length);
                nextEntries.push(rec);
                addedEntries++;
              }
            }
          } else {
            const sig = `${rec.date}|${rec.time || ''}|${rec.type}|${rec.category}|${Number(rec.amount) || 0}|${rec.paymentMode || 'UPI'}|${rec.note || ''}`;
            if (isTrashRow) {
              if (seenTrashSignatures.has(sig) || seenSignatures.has(sig)) {
                skippedDuplicates++;
                continue;
              }
              rec.deletedAt = new Date().toISOString();
              nextTrash.unshift(rec);
              seenTrashSignatures.add(sig);
              addedTrash++;
            } else {
              if (seenSignatures.has(sig)) {
                skippedDuplicates++;
                continue;
              }
              nextEntries.unshift(rec);
              seenSignatures.add(sig);
              addedEntries++;
            }
          }
        }

        // L4: ensure no entry ID exists in both Active and Trash after CSV import
        const csvActiveIds = new Set(nextEntries.map((e) => e.id));
        const dedupedNextTrash = nextTrash.filter((t) => !csvActiveIds.has(t.id));

        // Selective unlock: only unlock storage keys actually covered by CSV
        if (addedEntries > 0 || updatedEntries > 0) unlockCoveredKey(STORAGE_KEY);
        if (addedTrash > 0 || updatedTrash > 0) unlockCoveredKey(TRASH_KEY);

        setEntries(sortEntriesNewestFirst(nextEntries));
        setTrashEntries(dedupedNextTrash);
        setPendingImport(null);
        setQuarantineRefreshTick((t) => t + 1);
        const totalCsvChanges = addedEntries + updatedEntries + addedTrash + updatedTrash;
        if (totalCsvChanges > 0) {
          recordDataMutation(totalCsvChanges);
        }
        hapticSave();

        const totalAdded = addedEntries + addedTrash;
        const totalUpdated = updatedEntries + updatedTrash;
        const parts: string[] = [`${totalAdded} added`];
        if (totalUpdated > 0) parts.push(`${totalUpdated} updated`);
        if (skippedDuplicates > 0) parts.push(`${skippedDuplicates} duplicate(s) skipped`);
        if (droppedInvalid > 0) parts.push(`${droppedInvalid} invalid row(s) dropped`);
        showToast(`CSV import: ${parts.join(', ')}`, 'earn', {
          label: 'UNDO',
          durationMs: 25000,
          onUndo: restorePreImportSnapshot,
        });
        return;
      }

      // JSON IMPORT
      const parsed = JSON.parse(currentPreview.rawText);
      const isBareArray = Array.isArray(parsed);
      const isReplace = mode === 'replace' && !isBareArray;
      const shouldUpdateConflicts = mode === 'merge-update';

      // 1. Active Entries
      let nextEntries = isReplace && Array.isArray(parsed.entries) ? [] : [...entries];
      let addedEntries = 0;
      let updatedEntries = 0;
      const importedActive: unknown[] | null = isBareArray
        ? parsed
        : Array.isArray(parsed.entries)
          ? parsed.entries
          : null;
      if (importedActive) {
        const idxById = new Map<string, number>();
        nextEntries.forEach((e, idx) => idxById.set(e.id, idx));
        importedActive.forEach((item, idx) => {
          if (!item || typeof (item as Record<string, unknown>).amount === 'undefined') return;
          const norm = normalizeEntry(item, 'imp' + idx);
          if (!norm) return;
          const existingIdx = idxById.get(norm.id);
          if (existingIdx === undefined) {
            idxById.set(norm.id, nextEntries.length);
            nextEntries.push(norm);
            addedEntries++;
          } else if (shouldUpdateConflicts && entriesDiffer(nextEntries[existingIdx], norm)) {
            nextEntries[existingIdx] = norm;
            updatedEntries++;
          }
        });
        if (isReplace || addedEntries > 0 || updatedEntries > 0 || importedActive.length > 0) {
          unlockCoveredKey(STORAGE_KEY);
        }
      }
      const finalActiveIds = new Set(nextEntries.map((x) => x.id));

      // 2. Trash Entries (L4: cross-dedupe against Active IDs so no ID exists in both)
      let nextTrash =
        isReplace && Array.isArray(parsed.trashEntries)
          ? []
          : trashEntries.filter((t) => !finalActiveIds.has(t.id));
      let addedTrash = 0;
      let updatedTrash = 0;
      if (!isBareArray && Array.isArray(parsed.trashEntries)) {
        const trashIdxById = new Map<string, number>();
        nextTrash.forEach((e, idx) => trashIdxById.set(e.id, idx));
        parsed.trashEntries.forEach((t: unknown, idx: number) => {
          if (!t || typeof (t as Record<string, unknown>).amount === 'undefined') return;
          const norm = normalizeEntry(t, 'tr' + idx);
          if (!norm || finalActiveIds.has(norm.id)) return;
          if (!norm.deletedAt) norm.deletedAt = new Date().toISOString();
          const existingIdx = trashIdxById.get(norm.id);
          if (existingIdx === undefined) {
            trashIdxById.set(norm.id, nextTrash.length);
            nextTrash.push(norm);
            addedTrash++;
          } else if (shouldUpdateConflicts && entriesDiffer(nextTrash[existingIdx], norm)) {
            nextTrash[existingIdx] = norm;
            updatedTrash++;
          }
        });
        unlockCoveredKey(TRASH_KEY);
      }

      // 3. Custom Categories
      let nextCustomCats =
        isReplace && Array.isArray(parsed.customCategories) ? [] : [...customCategories];
      let addedCats = 0;
      if (!isBareArray && Array.isArray(parsed.customCategories)) {
        const seenCatIds = new Set(getAllCategories(nextCustomCats).map((c) => c.id));
        parsed.customCategories.forEach((rawCC: unknown) => {
          const cc = normalizeCustomCategory(rawCC, seenCatIds);
          if (cc) {
            seenCatIds.add(cc.id);
            if (
              !nextCustomCats.some(
                (x) => x.id.toLowerCase() === cc.id.toLowerCase() && x.type === cc.type
              )
            ) {
              nextCustomCats.push(cc);
              addedCats++;
            }
          }
        });
        unlockCoveredKey(CUSTOM_CATS_KEY);
      }

      // 4. Quick Presets
      let nextPresets = [...quickPresets];
      let restoredPresets = false;
      if (!isBareArray && Array.isArray(parsed.quickPresets) && parsed.quickPresets.length > 0) {
        const cleanQP = parsed.quickPresets
          .map((p: unknown, i: number) => normalizeQuickPreset(p, i))
          .filter((x: QuickPreset | null): x is QuickPreset => x !== null);
        if (cleanQP.length > 0) {
          nextPresets = cleanQP;
          restoredPresets = true;
          unlockCoveredKey(QUICK_PRESETS_KEY);
        }
      }

      // 5. Fixed Bills
      let nextBills = fixedBills;
      let restoredBills = false;
      if (!isBareArray && Array.isArray(parsed.fixedBills)) {
        if (isReplace) {
          const cleanBills = parsed.fixedBills
            .map(normalizeFixedBill)
            .filter((x: FixedBill | null): x is FixedBill => x !== null);
          if (cleanBills.length > 0) {
            nextBills = cleanBills;
            restoredBills = true;
          }
        } else if (parsed.fixedBills.length > 0) {
          nextBills = mergeFixedBills(fixedBills, parsed.fixedBills);
          restoredBills = true;
        }
        unlockCoveredKey(FIXED_BILLS_KEY);
      }

      // 6. Loans
      let nextLoans = isReplace && Array.isArray(parsed.loanRecords) ? [] : [...loanRecords];
      let addedLoans = 0;
      let updatedLoans = 0;
      if (!isBareArray && Array.isArray(parsed.loanRecords)) {
        const loanIdxById = new Map<string, number>();
        nextLoans.forEach((l, idx) => loanIdxById.set(l.id, idx));
        parsed.loanRecords.forEach((rawLn: unknown, idx: number) => {
          const ln = normalizeLoanRecord(rawLn, 'l' + idx);
          if (!ln) return;
          const existingIdx = loanIdxById.get(ln.id);
          if (existingIdx === undefined) {
            loanIdxById.set(ln.id, nextLoans.length);
            nextLoans.push(ln);
            addedLoans++;
          } else if (shouldUpdateConflicts && loansDiffer(nextLoans[existingIdx], ln)) {
            nextLoans[existingIdx] = ln;
            updatedLoans++;
          }
        });
        unlockCoveredKey(LOANS_KEY);
      }

      // 7. Investments
      let nextInvestments =
        isReplace && Array.isArray(parsed.investmentRecords) ? [] : [...investmentRecords];
      let addedInv = 0;
      let updatedInv = 0;
      if (!isBareArray && Array.isArray(parsed.investmentRecords)) {
        const invIdxById = new Map<string, number>();
        nextInvestments.forEach((i, idx) => invIdxById.set(i.id, idx));
        parsed.investmentRecords.forEach((rawInv: unknown, idx: number) => {
          const inv = normalizeInvestmentRecord(rawInv, 'i' + idx);
          if (!inv) return;
          const existingIdx = invIdxById.get(inv.id);
          if (existingIdx === undefined) {
            invIdxById.set(inv.id, nextInvestments.length);
            nextInvestments.push(inv);
            addedInv++;
          } else if (shouldUpdateConflicts && investmentsDiffer(nextInvestments[existingIdx], inv)) {
            nextInvestments[existingIdx] = inv;
            updatedInv++;
          }
        });
        unlockCoveredKey(INVESTMENTS_KEY);
      }

      // 8. Category Goals
      let nextCategoryGoals =
        isReplace && parsed.categoryGoals && typeof parsed.categoryGoals === 'object'
          ? {}
          : {...categoryGoals};
      let addedGoals = 0;
      if (!isBareArray && parsed.categoryGoals && typeof parsed.categoryGoals === 'object') {
        const importedGoals = normalizeCategoryGoals(parsed.categoryGoals);
        Object.entries(importedGoals).forEach(([k, v]) => {
          if (nextCategoryGoals[k] !== v) addedGoals++;
          nextCategoryGoals[k] = v;
        });
        unlockCoveredKey(CATEGORY_GOALS_KEY);
      }

      // 9. Recurring Rules
      let nextRecurring =
        isReplace && Array.isArray(parsed.recurringRules) ? [] : [...recurringRulesRef.current];
      let addedRecurring = 0;
      let updatedRecurring = 0;
      if (!isBareArray && Array.isArray(parsed.recurringRules)) {
        const recIdxById = new Map<string, number>();
        nextRecurring.forEach((r, idx) => recIdxById.set(r.id, idx));
        parsed.recurringRules.forEach((rawRec: unknown, idx: number) => {
          const rec = normalizeRecurringRule(rawRec, 'r' + idx);
          if (!rec) return;
          const existingIdx = recIdxById.get(rec.id);
          if (existingIdx === undefined) {
            recIdxById.set(rec.id, nextRecurring.length);
            nextRecurring.push(rec);
            addedRecurring++;
          } else if (shouldUpdateConflicts && recurringDiffer(nextRecurring[existingIdx], rec)) {
            nextRecurring[existingIdx] = rec;
            updatedRecurring++;
          }
        });
        unlockCoveredKey(RECURRING_RULES_KEY);
      }

      // 10. Settings
      let nextTod = {...todDefaults};
      if (!isBareArray && parsed.todDefaults && typeof parsed.todDefaults === 'object') {
        const localAutoLearn = todDefaults.autoLearn !== false;
        nextTod = isReplace
          ? normalizeTodDefaults(parsed.todDefaults, localAutoLearn)
          : {...nextTod, ...normalizeTodDefaults(parsed.todDefaults, localAutoLearn)};
        unlockCoveredKey(TOD_DEFAULTS_KEY);
      }

      if (!isBareArray && parsed.monthlyBudget !== undefined && parsed.monthlyBudget !== null) {
        const bNum = parseFloat(String(parsed.monthlyBudget));
        if (!isNaN(bNum) && isFinite(bNum) && bNum >= 0) {
          const cleanB = Math.round(bNum * 100) / 100;
          setMonthlyBudget(cleanB);
          setStorageDirectSafe(BUDGET_KEY, String(cleanB));
          unlockCoveredKey(BUDGET_KEY);
        }
      }

      if (!isBareArray && (parsed.theme === 'dark' || parsed.theme === 'light')) {
        setIsDark(parsed.theme === 'dark');
        setStorageDirectSafe(THEME_KEY, parsed.theme);
        unlockCoveredKey(THEME_KEY);
      }

      if (!isBareArray && typeof parsed.privacyHidden === 'boolean') {
        setPrivacyHidden(parsed.privacyHidden);
        setStorageDirectSafe(PRIVACY_KEY, parsed.privacyHidden ? '1' : '0');
        unlockCoveredKey(PRIVACY_KEY);
      }

      if (
        !isBareArray &&
        isValidCalendarDate(parsed.trackingStartDate) &&
        parsed.trackingStartDate <= getTodayStr()
      ) {
        setTrackingStartDate(parsed.trackingStartDate);
        setStorageDirectSafe(TRACKING_START_KEY, parsed.trackingStartDate);
        unlockCoveredKey(TRACKING_START_KEY);
      }

      const importGoalCollisions: Array<Record<string, unknown>> = [];
      remapLegacyCustomCategoryRefs({
        customCategories: nextCustomCats,
        entries: nextEntries,
        trashEntries: nextTrash,
        quickPresets: nextPresets,
        todDefaults: nextTod,
        fixedBills: nextBills,
        categoryGoals: nextCategoryGoals,
        recurringRules: nextRecurring,
        onGoalCollision: (collision) => {
          importGoalCollisions.push({
            ...collision,
            reason: `goal_remap_collision during import (kept larger goal ${collision.keptGoal}, archived ${collision.supersededGoal})`,
          });
        },
      });
      if (importGoalCollisions.length > 0) {
        const qKey = `${DROPPED_ROWS_PREFIX}${CATEGORY_GOALS_KEY}`;
        const existingItem = getQuarantinedEntries().find((q) => q.key === qKey);
        let mergedArchived: unknown[] = importGoalCollisions;
        if (existingItem?.raw) {
          try {
            const prevParsed = JSON.parse(existingItem.raw);
            if (Array.isArray(prevParsed)) {
              mergedArchived = [...prevParsed, ...importGoalCollisions];
            }
          } catch {
            // Preserve incoming collisions if existing raw payload wasn't a JSON array
          }
        }
        upsertQuarantinedKeyRecord(
          qKey,
          JSON.stringify(mergedArchived, null, 2),
          `${mergedArchived.length} category goal collision${mergedArchived.length === 1 ? '' : 's'} archived`
        );
      }

      const totalUpdated = updatedEntries + updatedTrash + updatedLoans + updatedInv + updatedRecurring;
      const totalMergedChanges =
        addedEntries +
        addedTrash +
        addedLoans +
        addedInv +
        addedCats +
        addedGoals +
        addedRecurring +
        totalUpdated;

      recurringRulesRef.current = nextRecurring;
      setEntries(sortEntriesNewestFirst(nextEntries));
      setTrashEntries(nextTrash);
      setCustomCategories(nextCustomCats);
      setQuickPresets(nextPresets);
      setFixedBills(nextBills);
      setTodDefaults(nextTod);
      setLoanRecords(nextLoans);
      setInvestmentRecords(nextInvestments);
      setCategoryGoals(nextCategoryGoals);
      setRecurringRules(nextRecurring);
      // H3 fix: Only reset lastBackupAt on Replace-All; on Merge, local state is now a new combination not on disk!
      if (isReplace) {
        setBackupMeta({lastBackupAt: Date.now(), entriesSinceBackup: 0});
      } else if (totalMergedChanges > 0) {
        recordDataMutation(totalMergedChanges);
      }
      setPendingImport(null);
      setQuarantineRefreshTick((t) => t + 1);
      hapticSave();

      if (entryType === 'expense' && !amountText.trim()) {
        const eff = resolveEffectiveTod(getTimeOfDaySlot(), nextTod, nextCustomCats);
        setSelectedCategory(eff.category);
        setSelectedPaymentMode(eff.paymentMode);
      }

      const summaryParts: string[] = [];
      if (addedEntries > 0) summaryParts.push(`${addedEntries} new entries`);
      if (totalUpdated > 0) summaryParts.push(`${totalUpdated} updated`);
      if (addedTrash > 0) summaryParts.push(`${addedTrash} trash`);
      if (addedLoans > 0) summaryParts.push(`${addedLoans} loans`);
      if (addedInv > 0) summaryParts.push(`${addedInv} investments`);
      if (addedCats > 0) summaryParts.push(`${addedCats} categories`);
      if (addedGoals > 0) summaryParts.push(`${addedGoals} goals`);
      if (addedRecurring > 0) summaryParts.push(`${addedRecurring} recurring`);
      if (restoredPresets || restoredBills) summaryParts.push('chips & bills');
      if (importGoalCollisions.length > 0) {
        summaryParts.push(
          `${importGoalCollisions.length} goal ${importGoalCollisions.length === 1 ? 'collision' : 'collisions'} archived in Quarantine`
        );
      }

      const labelPrefix = isReplace
        ? 'Replaced'
        : isBareArray
          ? 'Array backup imported'
          : 'Imported';
      const detailText = summaryParts.length > 0 ? summaryParts.join(', ') : 'up to date';
      showToast(
        `${labelPrefix}: ${detailText}`,
        isBareArray || importGoalCollisions.length > 0 ? 'warn' : 'earn',
        {
          label: 'UNDO',
          durationMs: 25000,
          onUndo: restorePreImportSnapshot,
        }
      );
    } catch {
      hapticWarn();
      showToast('Import failed — previous data untouched.', 'warn');
    }
  };

  // =========================================================
  // PWA INSTALL TRIGGER (ANDROID 1-TAP & iOS SAFARI GUIDE)
  // =========================================================
  const handleInstallAction = async () => {
    if (pwa.isInstallable && pwa.isPwaSupported) {
      const outcome = await pwa.install();
      if (outcome === 'accepted') {
        setInstallModalOpen(false);
        showToast('Daily Expense Record installed as an app!', 'earn');
      } else if (outcome === 'unavailable') {
        setInstallModalOpen(true);
      }
    } else {
      setInstallModalOpen(true);
    }
  };

  const handleDownloadFreshHtml = async () => {
    if (htmlActionBusy) return;
    setHtmlActionBusy(true);
    try {
      const {sizeKb} = await downloadFreshHtmlFile();
      hapticSave();
      showToast(
        `Fresh standalone HTML downloaded (${sizeKb} KB — clean copy, no personal data).`,
        'earn'
      );
    } catch (err) {
      hapticWarn();
      showToast(
        err instanceof Error ? err.message : 'Could not download fresh HTML file.',
        'warn'
      );
    } finally {
      setHtmlActionBusy(false);
    }
  };

  const handleShareFreshHtml = async () => {
    if (htmlActionBusy) return;
    setHtmlActionBusy(true);
    try {
      const {mode, sizeKb} = await shareFreshHtmlFile();
      if (mode === 'shared') {
        hapticSave();
        showToast(`Fresh HTML app shared (${sizeKb} KB — zero personal data).`, 'earn');
      } else if (mode === 'downloaded') {
        hapticSave();
        showToast(
          `Fresh HTML downloaded (${sizeKb} KB) — attach daily_expense_record.html in WhatsApp, Email, or AirDrop to share!`,
          'earn'
        );
      }
    } catch (err) {
      hapticWarn();
      showToast(
        err instanceof Error ? err.message : 'Could not prepare fresh HTML file to share.',
        'warn'
      );
    } finally {
      setHtmlActionBusy(false);
    }
  };

  const handleCopyFreshHtmlLink = async () => {
    const url = `${window.location.origin}/api/download-html`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      hapticSave();
      showToast('Direct fresh HTML download link copied!', 'earn');
    } catch {
      hapticWarn();
      showToast('Could not copy link automatically.', 'warn');
    }
  };

  const handleDownloadAndroidProject = async () => {
    if (htmlActionBusy) return;
    setHtmlActionBusy(true);
    try {
      const {sizeKb} = await downloadAndroidProjectZip();
      hapticSave();
      showToast(`Downloaded Android APK project ZIP (${sizeKb} KB)!`, 'earn');
    } catch (err) {
      hapticWarn();
      showToast(
        err instanceof Error
          ? err.message
          : 'Android APK project ZIP is unavailable on this host.',
        'warn'
      );
    } finally {
      setHtmlActionBusy(false);
    }
  };

  const handleDownloadGitHubPages = async () => {
    if (htmlActionBusy) return;
    setHtmlActionBusy(true);
    try {
      const {sizeKb} = await downloadGitHubPagesZip();
      hapticSave();
      showToast(`Downloaded GitHub Pages site ZIP (${sizeKb} KB)!`, 'earn');
    } catch (err) {
      hapticWarn();
      showToast(
        err instanceof Error
          ? err.message
          : 'GitHub Pages site ZIP is unavailable on this host.',
        'warn'
      );
    } finally {
      setHtmlActionBusy(false);
    }
  };

  const anyModalOpen = Boolean(
    editingEntryId ||
      editingPresetIndex !== null ||
      customCatModalOpen ||
      editingBillKey ||
      dataModalOpen ||
      budgetModalOpen ||
      smartDefaultsModalOpen ||
      trackingStartModalOpen ||
      goalsModalOpen ||
      loanModalState.open ||
      investModalState.open ||
      recurringModalState.open ||
      pdfModalState.open ||
      installModalOpen ||
      shareHtmlModalOpen ||
      confirmModalState ||
      quarantineModalOpen ||
      pendingImport
  );

  const hideFab =
    anyModalOpen || amountFocused || Boolean(toast) || undoToasts.length > 0 || Boolean(saveError);

  const editingEntry = editingEntryId
    ? entries.find((e) => e.id === editingEntryId) || null
    : null;
  const editingPreset =
    editingPresetIndex !== null ? quickPresets[editingPresetIndex] || null : null;
  const editingBill = editingBillKey
    ? fixedBills.find((b) => b.key === editingBillKey) || null
    : null;
  const editingLoan = loanModalState.editingId
    ? loanRecords.find((r) => r.id === loanModalState.editingId) || null
    : null;
  const editingInvest = investModalState.editingId
    ? investmentRecords.find((r) => r.id === investModalState.editingId) || null
    : null;
  const editingRecurring = recurringModalState.editingId
    ? recurringRules.find((r) => r.id === recurringModalState.editingId) || null
    : null;

  return (
    <>
    <div className="app-shell">
      {/* STICKY HEADER */}
      <header className="app-header">
        <div className="brand-wrap">
          <div className="brand-icon" aria-hidden="true">
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 11-6 0H5.25A2.25 2.25 0 003 12m18 0v6a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 9m18 0V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v3"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="brand-title">Daily Expense Record</h1>
            <p className="brand-date">{clockLabel}</p>
          </div>
        </div>

        <div className="header-actions">
          {/* Privacy Toggle */}
          <button
            type="button"
            className={`icon-btn ${privacyHidden ? 'active-privacy' : ''}`}
            onClick={() => {
              hapticTap();
              const next = !privacyHidden;
              setPrivacyHidden(next);
              setStorageDirectSafe(PRIVACY_KEY, next ? '1' : '0');
              showToast(next ? 'Balances hidden for privacy' : 'Balances visible');
            }}
            aria-label="Hide or Show Balances"
            title="Hide/Show Balances"
          >
            {privacyHidden ? (
              <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                />
              </svg>
            ) : (
              <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            )}
          </button>

          {/* Download & Share Fresh HTML App Button */}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              hapticTap();
              setShareHtmlModalOpen(true);
            }}
            aria-label="Download or Share Fresh HTML App"
            title="Download & Share Fresh HTML"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
          </button>

          {/* Backup Button */}
          <button
            type="button"
            className="header-data-btn"
            onClick={() => {
              hapticTap();
              setDataModalOpen(true);
            }}
            aria-label="Import and Export Data"
          >
            <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
              />
            </svg>
            <span>Backup</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              hapticTap();
              const next = !isDark;
              setIsDark(next);
              setStorageDirectSafe(THEME_KEY, next ? 'dark' : 'light');
            }}
            aria-label="Toggle Dark Mode"
          >
            {isDark ? (
              <svg width="17" height="17" fill="none" stroke="#fbbf24" strokeWidth="2.2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z"
                />
              </svg>
            ) : (
              <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z"
                />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* OFFLINE CONNECTIVITY INDICATOR */}
      <OfflineBanner />

      {/* DROPPED-ON-LOAD VALIDATION WARNING BANNER (N1) */}
      {droppedLoadNotices.length > 0 && (
        <div
          role="alert"
          className="backup-banner !border-rose-500/50 !bg-rose-500/10"
        >
          <div className="leading-snug">
            <strong className="text-[var(--expense)]">
              ⚠{' '}
              {droppedLoadNotices.reduce((sum, d) => sum + d.droppedCount, 0)}{' '}
              {droppedLoadNotices.reduce((sum, d) => sum + d.droppedCount, 0) === 1
                ? 'record'
                : 'records'}{' '}
              could not be loaded
            </strong>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {droppedLoadNotices.map((d) => `${d.label}: ${d.droppedCount}`).join(' • ')} — moved
              to Quarantine. Auto-save is paused for these collections so nothing is overwritten
              until you review.
            </div>
          </div>
          <div className="backup-banner-actions flex-wrap">
            <button
              type="button"
              className="backup-now-btn !bg-[var(--expense)]"
              onClick={() => {
                hapticTap();
                handleDownloadDroppedLoadRaw();
              }}
            >
              Download Raw
            </button>
            <button
              type="button"
              className="backup-now-btn !bg-amber-600"
              onClick={() => {
                hapticTap();
                setQuarantineModalOpen(true);
              }}
            >
              View Quarantine
            </button>
            <button
              type="button"
              className="backup-now-btn !bg-[var(--accent)]"
              onClick={() => {
                hapticTap();
                const totalDropped = droppedLoadNotices.reduce((sum, d) => sum + d.droppedCount, 0);
                setConfirmModalState({
                  title: 'Resume Auto-Save?',
                  message: `Auto-save will overwrite browser storage without the ${totalDropped} dropped ${totalDropped === 1 ? 'record' : 'records'}.`,
                  detail:
                    'The dropped raw records will remain safely archived in Quarantine (and can still be downloaded anytime) until you explicitly discard them.',
                  confirmLabel: 'Resume Auto-Save',
                  danger: true,
                  secondaryLabel: 'Download Raw First',
                  onSecondary: () => {
                    handleDownloadDroppedLoadRaw();
                  },
                  onConfirm: () => {
                    handleAcknowledgeDroppedLoad();
                    setConfirmModalState(null);
                  },
                });
              }}
            >
              Resume Auto-Save
            </button>
          </div>
        </div>
      )}

      {/* QUARANTINED CORRUPT STORAGE ALERT BANNER (C2) */}
      {quarantinedItems.length > 0 && (
        <div className="backup-banner !border-amber-500/45 !bg-amber-500/10">
          <div className="leading-snug">
            <strong className="text-amber-700 dark:text-amber-300">
              ⚠ {quarantinedItems.length} Quarantined Storage{' '}
              {quarantinedItems.length === 1 ? 'Key' : 'Keys'}
            </strong>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Corrupted storage data is locked &amp; protected from overwrite. Inspect or restore it
              now.
            </div>
          </div>
          <div className="backup-banner-actions">
            <button
              type="button"
              className="backup-now-btn !bg-amber-600"
              onClick={() => {
                hapticTap();
                setQuarantineModalOpen(true);
              }}
            >
              View / Restore
            </button>
          </div>
        </div>
      )}

      {/* STORAGE SAVE FAILURE LOCK BANNER */}
      {saveError && (
        <div
          role="alert"
          className="backup-banner !border-[var(--expense)] !bg-[var(--expense-soft)]"
        >
          <div className="leading-snug">
            <strong className="text-[var(--expense)]">Save Failed — Editing Paused</strong>
            <div className="text-[12px] text-[var(--text-primary)]">{saveError}</div>
          </div>
          <div className="backup-banner-actions">
            <button
              type="button"
              className="backup-now-btn !bg-[var(--expense)]"
              onClick={handleExportJSON}
            >
              Export JSON
            </button>
            <button
              type="button"
              className="backup-now-btn !bg-[var(--accent)]"
              onClick={() => {
                hapticTap();
                const res = flushPersistNow(false);
                if (res === 'ok' || res === 'corrupt_blocked') {
                  showToast('Save succeeded — editing unlocked!', 'earn');
                }
              }}
            >
              Retry Save
            </button>
          </div>
        </div>
      )}

      {/* BACKUP REMINDER BANNER */}
      {backupReminder && !saveError && (
        <div className="backup-banner">
          <div className="leading-snug">
            <strong>Time for a quick backup!</strong>
            <div className="text-[11px] text-[var(--text-secondary)]">{backupReminder}</div>
          </div>
          <div className="backup-banner-actions">
            <button type="button" className="backup-now-btn" onClick={handleExportJSON}>
              Backup Now
            </button>
            <button
              type="button"
              className="backup-dismiss-btn"
              onClick={() => setBackupBannerDismissed(true)}
              aria-label="Dismiss"
            >
              &times;
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT (locked when storage save fails so edits cannot be silently lost) */}
      <main
        ref={mainViewportRef}
        className={`app-main ${saveError ? 'pointer-events-none select-none opacity-55' : ''}`}
        aria-disabled={Boolean(saveError)}
      >
        {/* HERO LIVE CASH FLOW CARD */}
        <section className="hero-card">
          <div className="hero-controls-row">
            <div className="hero-scope-toggle" role="tablist" aria-label="Hero Dashboard Scope">
              <button
                type="button"
                className={`hero-scope-btn ${heroScope === 'today' ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  setHeroScope('today');
                }}
              >
                Today
              </button>
              <button
                type="button"
                className={`hero-scope-btn ${heroScope === 'week' ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  setHeroScope('week');
                }}
              >
                This Week
              </button>
            </div>

            <button
              type="button"
              className="budget-pill-btn"
              onClick={() => {
                hapticTap();
                setBudgetModalOpen(true);
              }}
            >
              <div className="budget-pill-top">
                <span>Month Budget</span>
                <svg width="11" height="11" fill="none" stroke="#a5b4fc" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z"
                  />
                </svg>
              </div>
              <div className="budget-pill-val">
                {monthlyBudget > 0 ? formatCurrency(monthlyBudget, privacyHidden) : 'Set Budget'}
              </div>
            </button>
          </div>

          <div className="hero-top">
            <div>
              <div className="hero-label">
                {heroScope === 'week' ? "This Week's Net Balance" : "Today's Net Balance"}
              </div>
              <div
                className={`hero-net ${
                  heroStats.scopeNet > 0
                    ? 'text-pos'
                    : heroStats.scopeNet < 0
                      ? 'text-neg'
                      : 'text-neutral'
                }`}
              >
                {formatSignedCurrency(heroStats.scopeNet, privacyHidden)}
              </div>
            </div>
          </div>

          <div className="hero-stats-grid">
            <div className="stat-box-earn">
              <div className="stat-title-earn">
                <span className="dot-earn" />
                <span>{heroScope === 'week' ? 'Week Earned' : 'Today Earned'}</span>
              </div>
              <div className="stat-val-earn">
                +{formatCurrency(heroStats.scopeEarned, privacyHidden)}
              </div>
            </div>
            <div className="stat-box-exp">
              <div className="stat-title-exp">
                <span className="dot-exp" />
                <span>{heroScope === 'week' ? 'Week Spent' : 'Today Spent'}</span>
              </div>
              <div className="stat-val-exp">
                -{formatCurrency(heroStats.scopeSpent, privacyHidden)}
              </div>
            </div>
          </div>

          <div className="month-summary-bar">
            <div className="month-summary-row">
              <span>
                Month: +{formatCurrency(heroStats.monthEarned, privacyHidden)} in / -
                {formatCurrency(heroStats.monthSpent, privacyHidden)} out
              </span>
              <span
                className="font-extrabold"
                style={{color: heroStats.monthAvailable >= 0 ? '#34d399' : '#fb7185'}}
              >
                Available: {heroStats.monthAvailable < 0 ? '-' : ''}
                {formatCurrency(Math.abs(heroStats.monthAvailable), privacyHidden)}
              </span>
            </div>
            {monthlyBudget > 0 && (
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${heroStats.budgetPct}%`,
                    backgroundColor: heroStats.budgetBarColor,
                  }}
                />
              </div>
            )}
          </div>
        </section>

        {/* ACTIVE TAB VIEW */}
        {activeTab === 'record' && (
          <RecordTab
            entries={entries}
            customCategories={customCategories}
            quickPresets={quickPresets}
            fixedBills={fixedBills}
            privacyHidden={privacyHidden}
            entryType={entryType}
            selectedCategory={selectedCategory}
            selectedPaymentMode={selectedPaymentMode}
            amountText={amountText}
            noteText={noteText}
            entryDate={entryDate}
            recurringFrequency={recurringFrequency}
            smartPillLabel={smartPillLabel}
            amountInputRef={amountInputRef}
            amountCardRef={amountCardRef}
            onQuickLogPreset={(idx) => {
              const p = quickPresets[idx];
              if (!p) return;
              quickLogRecord({
                type: 'expense',
                category: p.category,
                amount: p.amount,
                paymentMode: p.paymentMode,
                note: p.label,
              });
            }}
            onOpenPresetModal={(idx) => {
              hapticTap();
              setEditingPresetIndex(idx);
            }}
            onRepeatRecent={(item) =>
              quickLogRecord({
                type: item.type,
                category: item.category,
                amount: item.amount,
                paymentMode: item.paymentMode || 'UPI',
                note: item.note || '',
              })
            }
            onSetEntryMode={handleSetEntryMode}
            onSelectCategory={(catId) => {
              hapticTap();
              setSelectedCategory(catId);
            }}
            onOpenCustomCatModal={() => {
              hapticTap();
              setCustomCatModalOpen(true);
            }}
            onOpenSmartDefaultsModal={() => {
              hapticTap();
              setSmartDefaultsModalOpen(true);
            }}
            onAmountChange={setAmountText}
            onAmountFocus={() => setAmountFocused(true)}
            onAmountBlur={() => setAmountFocused(false)}
            onNoteChange={setNoteText}
            onDateChange={(val) => {
              setEntryDate(val);
              entryDateManuallySetRef.current = Boolean(val && val !== getTodayStr());
              pendingMidnightAdvanceRef.current = false;
            }}
            onResetDateToday={() => {
              hapticTap();
              setEntryDate(getTodayStr());
              entryDateManuallySetRef.current = false;
              pendingMidnightAdvanceRef.current = false;
            }}
            onSelectPaymentMode={(mode) => {
              hapticTap();
              setSelectedPaymentMode(mode);
            }}
            onSelectRecurringFrequency={(freq) => {
              hapticTap();
              setRecurringFrequency(freq);
            }}
            onSaveEntry={handleSaveEntry}
            onOpenBillModal={(key) => {
              hapticTap();
              setEditingBillKey(key);
            }}
            onToggleBillPaid={handleToggleBillPaid}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            entries={entries}
            trashEntries={trashEntries}
            customCategories={customCategories}
            privacyHidden={privacyHidden}
            historyFilter={historyFilter}
            selectedDateFilter={historyDateFilter}
            onSetHistoryFilter={(f) => {
              hapticTap();
              setHistoryFilter(f);
            }}
            onClearDateFilter={() => {
              hapticTap();
              setHistoryDateFilter(null);
            }}
            onOpenCalendarTab={() => {
              hapticTap();
              setActiveTab('calendar');
            }}
            onEditEntry={(id) => {
              hapticTap();
              setEditingEntryId(id);
            }}
            onMoveToTrash={moveToTrash}
            onRestoreFromTrash={restoreFromTrash}
            onDeleteForever={(id) => {
              const target = trashEntries.find((t) => t.id === id);
              if (!target) return;
              const meta = getCategoryMeta(target.category, customCategories);
              hapticTap();
              setConfirmModalState({
                title: 'Delete Forever?',
                message: 'This will permanently remove this record from Trash.',
                detail: `${meta.label} • ${formatCurrency(target.amount, privacyHidden)} • ${formatDisplayDate(target.date)}${target.note ? ` • ${target.note}` : ''}`,
                confirmLabel: 'Backup & Delete',
                danger: true,
                requireTypedConfirm: 'DELETE',
                autoBackupNotice: true,
                onConfirm: async (res) => {
                  const b = await runPreDeleteBackup('pre-delete-entry', res);
                  if (!b.ok) return;
                  const deletedItem = target;
                  hapticDelete();
                  setTrashEntries((prev) => prev.filter((t) => t.id !== id));
                  recordDataMutation(1);
                  setConfirmModalState(null);
                  showToast(`Permanently deleted (${b.summary})`, '', {
                    label: 'UNDO',
                    durationMs: 25000,
                    onUndo: () => {
                      setTrashEntries((prev) =>
                        prev.some((x) => x.id === deletedItem.id) ? prev : [deletedItem, ...prev]
                      );
                      recordDataMutation(1);
                      hapticRestore();
                      showToast('Restored back to Trash', 'earn');
                    },
                  });
                },
              });
            }}
            onEmptyTrash={() => {
              if (trashEntries.length === 0) return;
              const count = trashEntries.length;
              hapticTap();
              setConfirmModalState({
                title: `Empty Trash (${count} ${count === 1 ? 'item' : 'items'})?`,
                message: `This will permanently delete all ${count} record${count === 1 ? '' : 's'} currently in Trash.`,
                confirmLabel: 'Backup & Empty',
                danger: true,
                requireTypedConfirm: 'DELETE',
                autoBackupNotice: true,
                onConfirm: async (res) => {
                  const b = await runPreDeleteBackup('pre-empty-trash', res);
                  if (!b.ok) return;
                  const prevTrash = [...trashEntries];
                  hapticDelete();
                  setTrashEntries([]);
                  recordDataMutation(count);
                  setConfirmModalState(null);
                  showToast(
                    `Emptied ${count} Trash item${count === 1 ? '' : 's'} (${b.summary})`,
                    '',
                    {
                      label: 'UNDO',
                      durationMs: 25000,
                      onUndo: () => {
                        setTrashEntries(prevTrash);
                        recordDataMutation(1);
                        hapticRestore();
                        showToast('Trash restored!', 'earn');
                      },
                    }
                  );
                },
              });
            }}
            onGoToRecord={() => {
              hapticTap();
              setActiveTab('record');
            }}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab
            entries={entries}
            customCategories={customCategories}
            privacyHidden={privacyHidden}
            activeHistoryDateFilter={historyDateFilter}
            onSelectDateForHistory={(ymd) => {
              hapticTap();
              setHistoryDateFilter(ymd);
              if (historyFilter === 'TRASH') {
                setHistoryFilter('ALL');
              }
              setActiveTab('history');
            }}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryTab
            entries={entries}
            customCategories={customCategories}
            monthlyBudget={monthlyBudget}
            categoryGoals={categoryGoals}
            privacyHidden={privacyHidden}
            trackingStartDate={trackingStartDate}
            summaryPeriod={summaryPeriod}
            selectedSummaryMonth={selectedSummaryMonth}
            onSetSummaryPeriod={(p) => {
              hapticTap();
              setSummaryPeriod(p);
            }}
            onSelectSummaryMonth={(ym) => {
              hapticTap();
              setSelectedSummaryMonth(ym);
            }}
            onOpenTrackingStartModal={() => {
              hapticTap();
              setTrackingStartModalOpen(true);
            }}
            onOpenGoalsModal={(categoryId) => {
              hapticTap();
              setGoalsFocusCategory(categoryId || null);
              setGoalsModalOpen(true);
            }}
            onOpenPdfModal={(ym) => {
              hapticTap();
              setPdfModalState({open: true, month: ym || getCurrentMonthKey()});
            }}
            onGenerateMonthlyPdf={handleGenerateMonthlyPdf}
          />
        )}

        {activeTab === 'archive' && (
          <ArchiveTab
            entries={entries}
            customCategories={customCategories}
            privacyHidden={privacyHidden}
            onEditEntry={(id) => {
              hapticTap();
              setEditingEntryId(id);
            }}
          />
        )}

        {activeTab === 'loans' && (
          <LoansInvestTab
            subtab={peopleInvestSubtab}
            loanRecords={loanRecords}
            investmentRecords={investmentRecords}
            recurringRules={recurringRules}
            customCategories={customCategories}
            privacyHidden={privacyHidden}
            onSetSubtab={(sub) => {
              hapticTap();
              setPeopleInvestSubtab(sub);
            }}
            onOpenNewLoan={(dir) => {
              hapticTap();
              setLoanModalState({open: true, editingId: null, defaultDir: dir});
            }}
            onOpenEditLoan={(id) => {
              hapticTap();
              setLoanModalState({open: true, editingId: id, defaultDir: 'borrow'});
            }}
            onOpenLoanPayment={(id) => {
              hapticTap();
              setLoanPaymentTargetId(id);
            }}
            onDeleteLoanPayment={(loanId, paymentId) => {
              const rec = loanRecords.find((r) => r.id === loanId);
              if (!rec || !Array.isArray(rec.payments)) return;
              const targetPay = rec.payments.find((p) => p.id === paymentId);
              if (!targetPay) return;
              hapticDelete();
              const prevRec = rec;
              setLoanRecords((prev) =>
                prev.map((r) => {
                  if (r.id !== loanId) return r;
                  const nextPayments = (r.payments || []).filter((p) => p.id !== paymentId);
                  const nextPending = Math.min(
                    r.totalAmount,
                    Math.round(((Number(r.pendingAmount) || 0) + targetPay.amount) * 100) / 100
                  );
                  return {
                    ...r,
                    pendingAmount: nextPending,
                    payments: nextPayments.length > 0 ? nextPayments : undefined,
                  };
                })
              );
              recordDataMutation(1);
              showToast(`Removed ${formatCurrency(targetPay.amount, privacyHidden)} payment`, '', {
                label: 'UNDO',
                durationMs: 20000,
                onUndo: () => {
                  setLoanRecords((prev) => prev.map((r) => (r.id === loanId ? prevRec : r)));
                  recordDataMutation(1);
                  hapticRestore();
                  showToast('Loan payment restored!', 'earn');
                },
              });
            }}
            onMarkLoanSettled={(id) => {
              const rec = loanRecords.find((r) => r.id === id);
              if (!rec) return;
              const rem = Math.max(0, Number(rec.pendingAmount) || 0);
              hapticSave();
              const finalPayment: LoanPayment | null =
                rem > 0
                  ? {
                      id: generateRecordId('lp'),
                      amount: rem,
                      date: getTodayStr(),
                      note: 'Settled remaining balance',
                      createdAt: new Date().toISOString(),
                    }
                  : null;
              setLoanRecords((prev) =>
                prev.map((r) =>
                  r.id === id
                    ? {
                        ...r,
                        pendingAmount: 0,
                        payments: finalPayment
                          ? [finalPayment, ...(r.payments || [])]
                          : r.payments,
                      }
                    : r
                )
              );
              recordDataMutation(1);
              showToast(`Marked settled with ${rec.personName}`, 'earn');
            }}
            onDeleteLoan={(id) => {
              const target = loanRecords.find((r) => r.id === id);
              if (!target) return;
              hapticTap();
              setConfirmModalState({
                title: 'Delete Borrow / Lend Record?',
                message: `Permanently delete the ${target.direction === 'borrow' ? 'borrowed' : 'lent'} record for "${target.personName}"?`,
                detail: `Total: ${formatCurrency(target.totalAmount, privacyHidden)} • Pending: ${formatCurrency(target.pendingAmount, privacyHidden)}${target.reason ? ` • ${target.reason}` : ''}`,
                confirmLabel: 'Backup & Delete',
                danger: true,
                requireTypedConfirm: 'DELETE',
                autoBackupNotice: true,
                onConfirm: async (res) => {
                  const b = await runPreDeleteBackup('pre-delete-loan', res);
                  if (!b.ok) return;
                  const deletedLoan = target;
                  hapticDelete();
                  setLoanRecords((prev) => prev.filter((r) => r.id !== id));
                  recordDataMutation(1);
                  setConfirmModalState(null);
                  showToast(`Loan record deleted (${b.summary})`, '', {
                    label: 'UNDO',
                    durationMs: 25000,
                    onUndo: () => {
                      setLoanRecords((prev) =>
                        prev.some((x) => x.id === deletedLoan.id) ? prev : [deletedLoan, ...prev]
                      );
                      recordDataMutation(1);
                      hapticRestore();
                      showToast('Borrow / Lend record restored!', 'earn');
                    },
                  });
                },
              });
            }}
            onOpenNewInvest={() => {
              hapticTap();
              setInvestModalState({open: true, editingId: null});
            }}
            onOpenEditInvest={(id) => {
              hapticTap();
              setInvestModalState({open: true, editingId: id});
            }}
            onToggleMonthlyInvest={(id) => {
              const rec = investmentRecords.find((r) => r.id === id);
              if (!rec) return;
              const ym = getCurrentMonthKey();
              const isPaid = Boolean(rec.paidMonths && rec.paidMonths[ym]);
              if (isPaid) {
                const prevAmt = Number(rec.paidMonths[ym].amount) || Number(rec.monthlyAmount) || 0;
                hapticDelete();
                setInvestmentRecords((prev) =>
                  prev.map((r) => {
                    if (r.id !== id) return r;
                    const nextPaid = {...r.paidMonths};
                    delete nextPaid[ym];
                    const nextInvested = Math.max(
                      0,
                      Math.round(((Number(r.totalInvested) || 0) - prevAmt) * 100) / 100
                    );
                    const nextCurrent =
                      typeof r.currentValue === 'number' && Number.isFinite(r.currentValue)
                        ? Math.max(0, Math.round((r.currentValue - prevAmt) * 100) / 100)
                        : undefined;
                    return {
                      ...r,
                      paidMonths: nextPaid,
                      totalInvested: nextInvested,
                      currentValue: nextCurrent,
                    };
                  })
                );
                recordDataMutation(1);
                showToast(`Unmarked ${rec.name} for ${formatMonthLabel(ym)}`);
              } else {
                const addAmt = Number(rec.monthlyAmount) || 0;
                if (addAmt <= 0) return;
                setInvestmentRecords((prev) =>
                  prev.map((r) =>
                    r.id === id
                      ? {
                          ...r,
                          paidMonths: {
                            ...(r.paidMonths || {}),
                            [ym]: {paidAt: new Date().toISOString(), amount: addAmt},
                          },
                          totalInvested:
                            Math.round(((Number(r.totalInvested) || 0) + addAmt) * 100) / 100,
                          currentValue:
                            typeof r.currentValue === 'number' && Number.isFinite(r.currentValue)
                              ? Math.round((r.currentValue + addAmt) * 100) / 100
                              : undefined,
                        }
                      : r
                  )
                );
                recordDataMutation(1);
                hapticSave();
                showToast(
                  `Logged ${formatCurrency(addAmt, privacyHidden)} invested in ${rec.name}!`,
                  'earn'
                );
              }
            }}
            onDeleteInvest={(id) => {
              const target = investmentRecords.find((r) => r.id === id);
              if (!target) return;
              hapticTap();
              setConfirmModalState({
                title: 'Delete Investment?',
                message: `Permanently delete investment "${target.name}"?`,
                detail: `${target.category} • Invested: ${formatCurrency(target.totalInvested, privacyHidden)}`,
                confirmLabel: 'Backup & Delete',
                danger: true,
                requireTypedConfirm: 'DELETE',
                autoBackupNotice: true,
                onConfirm: async (res) => {
                  const b = await runPreDeleteBackup('pre-delete-investment', res);
                  if (!b.ok) return;
                  const deletedInv = target;
                  hapticDelete();
                  setInvestmentRecords((prev) => prev.filter((r) => r.id !== id));
                  recordDataMutation(1);
                  setConfirmModalState(null);
                  showToast(`Investment deleted (${b.summary})`, '', {
                    label: 'UNDO',
                    durationMs: 25000,
                    onUndo: () => {
                      setInvestmentRecords((prev) =>
                        prev.some((x) => x.id === deletedInv.id) ? prev : [deletedInv, ...prev]
                      );
                      recordDataMutation(1);
                      hapticRestore();
                      showToast('Investment restored!', 'earn');
                    },
                  });
                },
              });
            }}
            onOpenNewRecurring={() => {
              hapticTap();
              setRecurringModalState({open: true, editingId: null});
            }}
            onOpenEditRecurring={(id) => {
              hapticTap();
              setRecurringModalState({open: true, editingId: id});
            }}
            onToggleRecurringActive={(id) => {
              const target = recurringRules.find((r) => r.id === id);
              if (!target) return;
              hapticTap();
              const nextActive = !target.active;
              const updatedList = recurringRules.map((r) =>
                r.id === id ? {...r, active: nextActive} : r
              );
              recurringRulesRef.current = updatedList;
              setRecurringRules(updatedList);
              recordDataMutation(1);
              showToast(nextActive ? 'Recurring rule resumed' : 'Recurring rule paused');
              if (nextActive && target.nextDueDate <= getTodayStr()) {
                syncDueRecurring(updatedList, getTodayStr());
              }
            }}
            onRunRecurringNow={handleRunRecurringNow}
            onDeleteRecurring={(id) => {
              const target = recurringRulesRef.current.find((r) => r.id === id);
              if (!target) return;
              const meta = getCategoryMeta(target.category, customCategories);
              hapticTap();
              setConfirmModalState({
                title: 'Delete Recurring Rule?',
                message: `Permanently delete this ${target.frequency} auto-repeat rule?`,
                detail: `${target.note || meta.label} • ${formatCurrency(target.amount, privacyHidden)} (${target.paymentMode})`,
                confirmLabel: 'Backup & Delete',
                danger: true,
                requireTypedConfirm: 'DELETE',
                autoBackupNotice: true,
                onConfirm: async (res) => {
                  const b = await runPreDeleteBackup('pre-delete-recurring', res);
                  if (!b.ok) return;
                  const deletedRule = target;
                  hapticDelete();
                  const nextList = recurringRulesRef.current.filter((r) => r.id !== id);
                  recurringRulesRef.current = nextList;
                  setRecurringRules(nextList);
                  recordDataMutation(1);
                  setConfirmModalState(null);
                  showToast(`Recurring rule deleted (${b.summary})`, '', {
                    label: 'UNDO',
                    durationMs: 25000,
                    onUndo: () => {
                      const restored = recurringRulesRef.current.some(
                        (x) => x.id === deletedRule.id
                      )
                        ? recurringRulesRef.current
                        : [deletedRule, ...recurringRulesRef.current];
                      recurringRulesRef.current = restored;
                      setRecurringRules(restored);
                      recordDataMutation(1);
                      hapticRestore();
                      showToast('Recurring rule restored!', 'earn');
                    },
                  });
                },
              });
            }}
          />
        )}
      </main>

      {/* FLOATING ACTION BUTTON (+) */}
      <button
        type="button"
        className={`fab-btn ${hideFab ? 'hide-fab' : ''}`}
        onClick={() => {
          hapticTap();
          if (activeTab !== 'record') setActiveTab('record');
          window.setTimeout(() => {
            amountCardRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
            window.setTimeout(() => amountInputRef.current?.focus(), 160);
          }, 30);
        }}
        aria-label="Quick Add Expense"
      >
        <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
      </button>

      {/* FIXED 6-TAB BOTTOM NAVIGATION BAR */}
      <nav className="bottom-nav">
        <div className="bottom-nav-grid">
          <button
            type="button"
            className={`nav-btn ${activeTab === 'record' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'record') hapticTap();
              setActiveTab('record');
            }}
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Record</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'history') hapticTap();
              setActiveTab('history');
            }}
          >
            {trashEntries.length > 0 && <span className="nav-badge">{trashEntries.length}</span>}
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
              />
            </svg>
            <span>History</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'calendar' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'calendar') hapticTap();
              setActiveTab('calendar');
            }}
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
              />
            </svg>
            <span>Calendar</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'summary' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'summary') hapticTap();
              setActiveTab('summary');
            }}
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
            </svg>
            <span>Summary</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'archive' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'archive') hapticTap();
              setActiveTab('archive');
            }}
          >
            <svg width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
              />
            </svg>
            <span>Archive</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'loans' ? 'active' : ''}`}
            onClick={() => {
              if (activeTab !== 'loans') hapticTap();
              setActiveTab('loans');
            }}
          >
            {pendingLoansCount > 0 && <span className="nav-badge">{pendingLoansCount}</span>}
            <svg width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
              />
            </svg>
            <span>Invest/Loan</span>
          </button>
        </div>
      </nav>

      {/* UN-CLOBBERABLE UNDO TOAST STACK + INFO TOAST (H2) */}
      {(undoToasts.length > 0 || toast) && (
        <div className="toast-wrap">
          {undoToasts.map((ut) => (
            <div key={ut.id} className={`toast-box ${ut.variant}`}>
              <div className="toast-inner">
                <span>{ut.message}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {ut.undoLabel && ut.onUndo && (
                    <button type="button" className="toast-undo-btn" onClick={ut.onUndo}>
                      {ut.undoLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    className="toast-dismiss-btn"
                    aria-label="Dismiss undo notification"
                    onClick={() => dismissUndoToast(ut.id)}
                  >
                    &times;
                  </button>
                </div>
              </div>
              <div
                className="toast-progress"
                style={{'--toast-duration': `${ut.durationMs}ms`} as React.CSSProperties}
              />
            </div>
          ))}
          {toast && (
            <div key={toast.id} className={`toast-box ${toast.variant}`}>
              <div className="toast-inner">
                <span>{toast.message}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ALL MODALS */}
      <EditEntryModal
        entry={editingEntry}
        customCategories={customCategories}
        onClose={() => setEditingEntryId(null)}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(updated) => {
          const applyEdit = () => {
            hapticSave();
            setEntries((prev) =>
              sortEntriesNewestFirst(
                prev.map((e) => (e.id === updated.id ? {...e, ...updated} : e))
              )
            );
            recordDataMutation(1);
            setEditingEntryId(null);
            showToast('Entry updated!', 'earn');
          };
          const prevEntry = entries.find((e) => e.id === updated.id);
          if (updated.date > getTodayStr() && prevEntry?.date !== updated.date) {
            setEditingEntryId(null);
            hapticTap();
            setConfirmModalState({
              title: 'Future Date Selected',
              message: `${formatDisplayDate(updated.date)} (${updated.date}) is in the future. Save this edit anyway?`,
              confirmLabel: 'Save Anyway',
              danger: false,
              onConfirm: () => {
                setConfirmModalState(null);
                applyEdit();
              },
            });
            return;
          }
          applyEdit();
        }}
        onTrash={(id) => {
          setEditingEntryId(null);
          moveToTrash(id);
        }}
        onMakeRecurring={handleMakeEntryRecurring}
      />

      <PresetModal
        preset={editingPreset}
        customCategories={customCategories}
        onClose={() => setEditingPresetIndex(null)}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(updated) => {
          if (editingPresetIndex === null) return;
          hapticSave();
          setQuickPresets((prev) =>
            prev.map((p, i) => (i === editingPresetIndex ? {...p, ...updated} : p))
          );
          recordDataMutation(1);
          setEditingPresetIndex(null);
          showToast(`Updated quick-add chip: ${updated.label}`);
        }}
      />

      <CustomCategoryModal
        open={customCatModalOpen}
        entryType={entryType}
        customCategories={customCategories}
        entryUsageCounts={customCategoryUsageCounts}
        categoryGoals={categoryGoals}
        privacyHidden={privacyHidden}
        onClose={() => setCustomCatModalOpen(false)}
        onAdd={(rawName, tintIdx) => {
          const name = rawName.trim();
          if (!name) {
            hapticWarn();
            showToast('Enter a category name', 'warn');
            return;
          }
          const typeCats =
            entryType === 'earning'
              ? getEarningCategories(customCategories)
              : getExpenseCategories(customCategories);
          if (typeCats.some((c) => c.label.toLowerCase() === name.toLowerCase())) {
            hapticWarn();
            showToast('Category already exists!', 'warn');
            return;
          }
          const existingIds = new Set(getAllCategories(customCategories).map((c) => c.id));
          const catId = makeCategoryId(
            name,
            entryType === 'earning' ? 'earn' : 'exp',
            existingIds
          );
          const chosen = TINT_OPTIONS[tintIdx] || TINT_OPTIONS[0];
          setCustomCategories((prev) => [
            ...prev,
            {id: catId, label: name, type: entryType, tint: chosen.tint, bar: chosen.bar},
          ]);
          // N1: Immediately adopt any existing plain-label records matching the new category name
          setEntries((prev) =>
            prev.some((e) => e.type === entryType && e.category === name)
              ? prev.map((e) =>
                  e.type === entryType && e.category === name ? {...e, category: catId} : e
                )
              : prev
          );
          setTrashEntries((prev) =>
            prev.some((e) => e.type === entryType && e.category === name)
              ? prev.map((e) =>
                  e.type === entryType && e.category === name ? {...e, category: catId} : e
                )
              : prev
          );
          setQuickPresets((prev) =>
            prev.some((p) => p.type === entryType && p.category === name)
              ? prev.map((p) =>
                  p.type === entryType && p.category === name ? {...p, category: catId} : p
                )
              : prev
          );
          if (recurringRulesRef.current.some((r) => r.type === entryType && r.category === name)) {
            const nextRec = recurringRulesRef.current.map((r) =>
              r.type === entryType && r.category === name ? {...r, category: catId} : r
            );
            recurringRulesRef.current = nextRec;
            setRecurringRules(nextRec);
          }
          if (entryType === 'expense') {
            setTodDefaults((prev) => {
              let changed = false;
              const next: TodDefaults = {...prev};
              (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
                if (next[slot]?.category === name) {
                  next[slot] = {...next[slot]!, category: catId};
                  changed = true;
                }
              });
              return changed ? next : prev;
            });
            setCategoryGoals((prev) => {
              if (prev[name] === undefined) return prev;
              const next = {...prev};
              const oldGoal = next[name];
              delete next[name];
              if (next[catId] === undefined) {
                next[catId] = oldGoal;
              }
              return next;
            });
          }
          recordDataMutation(1);
          setSelectedCategory(catId);
          setCustomCatModalOpen(false);
          hapticSave();
          showToast(`Added category "${name}"`, 'earn');
        }}
        onRename={(catId, rawNewName, tintIdx) => {
          const newName = rawNewName.trim();
          if (!newName) {
            hapticWarn();
            showToast('Enter a category name', 'warn');
            return false;
          }
          const target = customCategories.find((c) => c.id === catId);
          if (!target) return false;
          const typeCats =
            target.type === 'earning'
              ? getEarningCategories(customCategories)
              : getExpenseCategories(customCategories);
          if (
            typeCats.some(
              (c) => c.id !== catId && c.label.toLowerCase() === newName.toLowerCase()
            )
          ) {
            hapticWarn();
            showToast('Another category already has that name!', 'warn');
            return false;
          }
          const chosen = TINT_OPTIONS[tintIdx] || TINT_OPTIONS[0];
          setCustomCategories((prev) =>
            prev.map((c) =>
              c.id === catId ? {...c, label: newName, tint: chosen.tint, bar: chosen.bar} : c
            )
          );
          // Also sync any legacy label-based entry references to the stable catId
          if (target.label !== catId) {
            setEntries((prev) =>
              prev.map((e) => (e.category === target.label ? {...e, category: catId} : e))
            );
            setTrashEntries((prev) =>
              prev.map((e) => (e.category === target.label ? {...e, category: catId} : e))
            );
          }
          recordDataMutation(1);
          hapticSave();
          showToast(`Renamed "${target.label}" to "${newName}"`, 'earn');
          return true;
        }}
        onDelete={(catId, reassignToId) => {
          const target = customCategories.find((c) => c.id === catId);
          if (!target) return;
          const labelReplacement = reassignToId || target.label;

          setCustomCategories((prev) => prev.filter((c) => c.id !== catId));
          setEntries((prev) =>
            prev.map((e) => (e.category === catId ? {...e, category: labelReplacement} : e))
          );
          setTrashEntries((prev) =>
            prev.map((e) => (e.category === catId ? {...e, category: labelReplacement} : e))
          );
          setQuickPresets((prev) =>
            prev.map((p) => (p.category === catId ? {...p, category: labelReplacement} : p))
          );
          const nextRec = recurringRulesRef.current.map((r) =>
            r.category === catId ? {...r, category: labelReplacement} : r
          );
          recurringRulesRef.current = nextRec;
          setRecurringRules(nextRec);
          setCategoryGoals((prev) => {
            if (prev[catId] === undefined) return prev;
            const next = {...prev};
            const oldGoal = next[catId];
            delete next[catId];
            // N3: Preserve monthly goal under target category OR plain label when keeping as label
            const goalTargetKey = labelReplacement;
            if (goalTargetKey && next[goalTargetKey] === undefined) {
              next[goalTargetKey] = oldGoal;
            }
            return next;
          });
          setTodDefaults((prev) => {
            let changed = false;
            const next: TodDefaults = {...prev};
            (['morning', 'afternoon', 'evening'] as TodSlot[]).forEach((slot) => {
              if (next[slot]?.category === catId) {
                next[slot] = {...next[slot]!, category: labelReplacement};
                changed = true;
              }
            });
            return changed ? next : prev;
          });
          if (selectedCategory === catId) {
            setSelectedCategory(labelReplacement);
          }
          if (historyFilter === catId) {
            setHistoryFilter('ALL');
          }
          recordDataMutation(1);
          hapticDelete();
          showToast(
            reassignToId
              ? `Deleted "${target.label}" and reassigned its records`
              : `Deleted "${target.label}" (entries, presets, recurring, defaults & goal kept under "${target.label}")`,
            'earn'
          );
        }}
      />

      <FixedBillModal
        bill={editingBill}
        onClose={() => setEditingBillKey(null)}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(billKey, amt) => {
          const bill = fixedBills.find((b) => b.key === billKey);
          hapticSave();
          setFixedBills((prev) =>
            prev.map((b) => (b.key === billKey ? {...b, amount: amt} : b))
          );
          recordDataMutation(1);
          setEditingBillKey(null);
          if (bill) {
            showToast(`Updated ${bill.label} to ${formatCurrency(amt, privacyHidden)}`);
          }
        }}
      />

      <DataBackupModal
        open={dataModalOpen}
        entriesCount={entries.length}
        trashCount={trashEntries.length}
        customCatsCount={customCategories.length}
        quickPresetsCount={quickPresets.length}
        fixedBills={fixedBills}
        monthlyBudget={monthlyBudget}
        loansCount={loanRecords.length}
        investmentsCount={investmentRecords.length}
        goalsCount={Object.keys(categoryGoals).length}
        recurringCount={recurringRules.filter((r) => r.active).length}
        quarantinedCount={quarantinedItems.length}
        privacyHidden={privacyHidden}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        swReady={pwa.swReady}
        isPwaSupported={pwa.isPwaSupported}
        onClose={() => setDataModalOpen(false)}
        onExportCSV={handleExportCSV}
        onExportJSON={handleExportJSON}
        onOpenEncryptedExport={() => setEncryptedExportOpen(true)}
        onOpenPdfReport={() => {
          hapticTap();
          setDataModalOpen(false);
          setPdfModalState({open: true, month: selectedSummaryMonth || getCurrentMonthKey()});
        }}
        onImportFile={handleImportFile}
        onOpenTrash={() => {
          hapticTap();
          setHistoryFilter('TRASH');
          setActiveTab('history');
        }}
        onOpenQuarantine={() => {
          hapticTap();
          setQuarantineModalOpen(true);
        }}
        onLockClearLocalData={handleLockAndClearLocalData}
        onOpenInstallGuide={() => setInstallModalOpen(true)}
        onTriggerNativeInstall={handleInstallAction}
        onDownloadFreshHtml={handleDownloadFreshHtml}
        onShareFreshHtml={handleShareFreshHtml}
        htmlActionBusy={htmlActionBusy}
      />

      <BudgetModal
        open={budgetModalOpen}
        monthlyBudget={monthlyBudget}
        onClose={() => setBudgetModalOpen(false)}
        onSave={(val) => {
          hapticSave();
          setMonthlyBudget(val);
          setStorageDirectSafe(BUDGET_KEY, String(val));
          recordDataMutation(1);
          setBudgetModalOpen(false);
          showToast(
            val > 0
              ? `Monthly budget set to ${formatCurrency(val, privacyHidden)}`
              : 'Monthly budget cleared'
          );
        }}
      />

      <CategoryGoalsModal
        open={goalsModalOpen}
        categoryGoals={categoryGoals}
        customCategories={customCategories}
        entries={entries}
        monthKey={summaryPeriod === 'month' ? selectedSummaryMonth : getCurrentMonthKey()}
        monthlyBudget={monthlyBudget}
        focusCategoryId={goalsFocusCategory}
        privacyHidden={privacyHidden}
        onClose={() => {
          setGoalsModalOpen(false);
          setGoalsFocusCategory(null);
        }}
        onSave={(nextGoals) => {
          hapticSave();
          setCategoryGoals(nextGoals);
          recordDataMutation(1);
          setGoalsModalOpen(false);
          setGoalsFocusCategory(null);
          const count = Object.keys(nextGoals).length;
          showToast(
            count > 0
              ? `Saved ${count} category monthly ${count === 1 ? 'goal' : 'goals'}!`
              : 'Category goals cleared',
            'earn'
          );
        }}
      />

      <SmartDefaultsModal
        open={smartDefaultsModalOpen}
        todDefaults={todDefaults}
        customCategories={customCategories}
        onClose={() => setSmartDefaultsModalOpen(false)}
        onSave={(next) => {
          hapticSave();
          setTodDefaults(next);
          recordDataMutation(1);
          if (entryType === 'expense') {
            const eff = resolveEffectiveTod(getTimeOfDaySlot(), next, customCategories);
            setSelectedCategory(eff.category);
            setSelectedPaymentMode(eff.paymentMode);
          }
          setSmartDefaultsModalOpen(false);
          showToast('Time-of-day smart defaults saved!', 'earn');
        }}
        onReset={() => {
          hapticTap();
          const reset: TodDefaults = {autoLearn: true};
          setTodDefaults(reset);
          recordDataMutation(1);
          if (entryType === 'expense') {
            const eff = resolveEffectiveTod(getTimeOfDaySlot(), reset, customCategories);
            setSelectedCategory(eff.category);
            setSelectedPaymentMode(eff.paymentMode);
          }
          showToast('Smart defaults reset to standard routine');
        }}
      />

      <TrackingStartModal
        open={trackingStartModalOpen}
        trackingStartDate={trackingStartDate}
        onClose={() => setTrackingStartModalOpen(false)}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(val) => {
          hapticSave();
          setTrackingStartDate(val);
          recordDataMutation(1);
          setTrackingStartModalOpen(false);
          showToast(
            val
              ? `Tracking start pinned to ${formatDisplayDate(val)}`
              : 'Tracking start set to Auto',
            'earn'
          );
        }}
        onReset={() => {
          hapticTap();
          setTrackingStartDate('');
          recordDataMutation(1);
          setTrackingStartModalOpen(false);
          showToast('Tracking start reset to Auto');
        }}
      />

      <LoanModal
        open={loanModalState.open}
        editingLoan={editingLoan}
        defaultDirection={loanModalState.defaultDir}
        onClose={() => setLoanModalState((prev) => ({...prev, open: false, editingId: null}))}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(data) => {
          hapticSave();
          if (data.id) {
            setLoanRecords((prev) =>
              prev.map((r) => (r.id === data.id ? {...r, ...data} : r))
            );
            showToast('Record updated!', 'earn');
          } else {
            setLoanRecords((prev) => [
              {
                id: generateRecordId('ln'),
                direction: data.direction,
                personName: data.personName,
                date: data.date,
                dueDate: data.dueDate,
                interestRate: data.interestRate,
                reason: data.reason,
                totalAmount: data.totalAmount,
                pendingAmount: data.pendingAmount,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]);
            showToast('Borrow / Lend record saved!', 'earn');
          }
          recordDataMutation(1);
          setLoanModalState({open: false, editingId: null, defaultDir: 'borrow'});
        }}
      />

      <InvestmentModal
        open={investModalState.open}
        editingInvest={editingInvest}
        onClose={() => setInvestModalState({open: false, editingId: null})}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(data) => {
          hapticSave();
          if (data.id) {
            setInvestmentRecords((prev) =>
              prev.map((r) => (r.id === data.id ? {...r, ...data} : r))
            );
            showToast('Investment updated!', 'earn');
          } else {
            setInvestmentRecords((prev) => [
              {
                id: generateRecordId('inv'),
                name: data.name,
                category: data.category,
                monthlyAmount: data.monthlyAmount,
                totalInvested: data.totalInvested,
                purchasePrice: data.purchasePrice,
                currentValue: data.currentValue,
                lastValuedAt: data.lastValuedAt,
                startDate: data.startDate,
                active: data.active,
                note: data.note,
                paidMonths: {},
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]);
            showToast('Investment saved!', 'earn');
          }
          recordDataMutation(1);
          setInvestModalState({open: false, editingId: null});
        }}
      />

      <RecurringRuleModal
        open={recurringModalState.open}
        editingRule={editingRecurring}
        customCategories={customCategories}
        onClose={() => setRecurringModalState({open: false, editingId: null})}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onSave={(data) => {
          // N4: Always pass recurring modal saves through normalizeRecurringRule for consistent validation
          let updatedList: RecurringRule[];
          if (data.id) {
            const existing = recurringRulesRef.current.find((r) => r.id === data.id);
            if (!existing) return;
            const normalized = normalizeRecurringRule({
              ...existing,
              type: data.type,
              category: data.category,
              amount: data.amount,
              paymentMode: data.paymentMode,
              frequency: data.frequency,
              nextDueDate: data.nextDueDate,
              endDate: data.endDate,
              note: data.note,
              active: data.active,
            });
            if (!normalized) {
              hapticWarn();
              showToast('Invalid recurring rule fields or dates.', 'warn');
              return;
            }
            updatedList = recurringRulesRef.current.map((r) =>
              r.id === data.id ? normalized : r
            );
            hapticSave();
            showToast('Recurring rule updated!', 'earn');
          } else {
            const normalized = normalizeRecurringRule({
              id: generateRecordId('rec'),
              type: data.type,
              category: data.category,
              amount: data.amount,
              paymentMode: data.paymentMode,
              frequency: data.frequency,
              startDate: data.nextDueDate,
              nextDueDate: data.nextDueDate,
              endDate: data.endDate,
              note: data.note,
              active: data.active,
              createdAt: new Date().toISOString(),
            });
            if (!normalized) {
              hapticWarn();
              showToast('Invalid recurring rule fields or dates.', 'warn');
              return;
            }
            updatedList = [normalized, ...recurringRulesRef.current];
            hapticSave();
            showToast('Recurring rule saved!', 'earn');
          }
          recurringRulesRef.current = updatedList;
          setRecurringRules(updatedList);
          recordDataMutation(1);
          setRecurringModalState({open: false, editingId: null});
          if (data.active && data.nextDueDate <= getTodayStr()) {
            syncDueRecurring(updatedList, getTodayStr());
          }
        }}
      />

      <MonthlyPdfModal
        open={pdfModalState.open}
        entries={entries}
        customCategories={customCategories}
        categoryGoals={categoryGoals}
        monthlyBudget={monthlyBudget}
        reportMonth={pdfModalState.month}
        availableMonths={availableReportMonths}
        privacyHidden={privacyHidden}
        onSelectMonth={(ym) => {
          hapticTap();
          setPdfModalState((prev) => ({...prev, month: ym}));
        }}
        onPrintPdf={() => handleGenerateMonthlyPdf(pdfModalState.month)}
        onShareText={handleShareMonthlyText}
        onClose={() => setPdfModalState((prev) => ({...prev, open: false}))}
      />

      <PWAInstallModal
        open={installModalOpen}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        isAndroid={pwa.isAndroid}
        swReady={pwa.swReady}
        isPwaSupported={pwa.isPwaSupported}
        onInstall={handleInstallAction}
        onClose={() => setInstallModalOpen(false)}
      />

      <ConfirmActionModal
        open={Boolean(confirmModalState)}
        title={confirmModalState?.title || ''}
        message={confirmModalState?.message || ''}
        detail={confirmModalState?.detail}
        confirmLabel={confirmModalState?.confirmLabel || 'Confirm'}
        danger={confirmModalState?.danger}
        requireTypedConfirm={confirmModalState?.requireTypedConfirm}
        autoBackupNotice={confirmModalState?.autoBackupNotice}
        hasSessionPassphrase={hasSessionPassphrase}
        secondaryLabel={confirmModalState?.secondaryLabel}
        onSecondary={confirmModalState?.onSecondary}
        onConfirm={(res) => confirmModalState?.onConfirm(res)}
        onClose={() => setConfirmModalState(null)}
      />

      <QuarantineModal
        open={quarantineModalOpen}
        items={quarantinedItems}
        onTryRepair={handleRestoreQuarantineKey}
        onDownloadRaw={handleDownloadQuarantineRaw}
        onDiscardKey={handleDiscardQuarantineKey}
        onClose={() => setQuarantineModalOpen(false)}
      />

      <ImportPreviewModal
        open={Boolean(pendingImport)}
        preview={pendingImport}
        corruptedCount={corruptedKeysRef.current.size}
        onConfirm={applyPendingImport}
        onClose={() => setPendingImport(null)}
      />

      <LoanPaymentModal
        loan={loanRecords.find((r) => r.id === loanPaymentTargetId) || null}
        privacyHidden={privacyHidden}
        onClose={() => setLoanPaymentTargetId(null)}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
        onRecord={({loanId, amount, date, mode, note}) => {
          const target = loanRecords.find((r) => r.id === loanId);
          if (!target) return;
          const payment: LoanPayment = {
            id: generateRecordId('lp'),
            amount,
            date,
            mode,
            note: note || undefined,
            createdAt: new Date().toISOString(),
          };
          const nextPending = Math.max(
            0,
            Math.round(((Number(target.pendingAmount) || 0) - amount) * 100) / 100
          );
          setLoanRecords((prev) =>
            prev.map((r) =>
              r.id === loanId
                ? {
                    ...r,
                    pendingAmount: nextPending,
                    payments: [payment, ...(r.payments || [])],
                  }
                : r
            )
          );
          recordDataMutation(1);
          setLoanPaymentTargetId(null);
          hapticSave();
          showToast(
            nextPending === 0
              ? `Final payment logged — settled with ${target.personName}!`
              : `Logged ${formatCurrency(amount, privacyHidden)} payment (${formatCurrency(nextPending, privacyHidden)} left)`,
            'earn'
          );
        }}
      />

      <EncryptedExportModal
        open={encryptedExportOpen}
        onClose={() => setEncryptedExportOpen(false)}
        onExport={handleExportEncryptedJSON}
        onWarn={(m) => {
          hapticWarn();
          showToast(m, 'warn');
        }}
      />

      <DecryptImportModal
        open={Boolean(pendingEncryptedImport)}
        fileName={pendingEncryptedImport?.fileName || ''}
        warningText={pendingEncryptedImport?.warning || null}
        blockedReason={pendingEncryptedImport?.blockedReason || null}
        errorText={pendingEncryptedImport?.error || null}
        busy={Boolean(pendingEncryptedImport?.busy)}
        onClose={() => setPendingEncryptedImport(null)}
        onDecrypt={handleDecryptPendingImport}
      />

      <ShareHtmlModal
        open={shareHtmlModalOpen}
        busy={htmlActionBusy}
        onClose={() => setShareHtmlModalOpen(false)}
        onDownloadFreshHtml={handleDownloadFreshHtml}
        onShareFreshHtml={handleShareFreshHtml}
        onCopyWebLink={handleCopyFreshHtmlLink}
        onDownloadGitHubPages={handleDownloadGitHubPages}
        onDownloadAndroidProject={handleDownloadAndroidProject}
      />
    </div>

    {/* PRINT-FRIENDLY MONTHLY PDF SHEET (rendered cleanly on window.print()) */}
    <MonthlyPrintSheet
      entries={entries}
      customCategories={customCategories}
      categoryGoals={categoryGoals}
      monthlyBudget={monthlyBudget}
      reportMonth={pdfModalState.month}
      privacyHidden={privacyHidden}
    />
    </>
  );
}
