import React, {useEffect, useRef, useState} from 'react';
import {
  CategoryGoals,
  ConfirmActionResult,
  CustomCategory,
  EntryType,
  ExpenseEntry,
  FixedBill,
  ImportConflictMode,
  InvestmentRecord,
  LoanDirection,
  LoanRecord,
  PaymentMode,
  PendingImportPreview,
  PreDeleteBackupMode,
  QuarantineEntry,
  QuickPreset,
  RecurrenceFrequency,
  RecurringRule,
  TodDefaults,
  TodSlot,
} from '../types';
import {useModalA11y} from '../hooks/useModalA11y';
import {isWebCryptoAvailable, MIN_BACKUP_PASSPHRASE_LEN} from '../utils/cryptoBackup';
import {
  checkServerDownloadCapabilities,
  ServerDownloadCapabilities,
} from '../utils/freshHtml';
import {hapticTap} from '../utils/haptics';
import {extractAnchorDay, previewRecurringSchedule} from '../utils/recurring';
import {
  daysBetweenYMD,
  DEFAULT_TOD_DEFAULTS,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getCurrentMonthKey,
  getEarningCategories,
  getExpenseCategories,
  getTodayStr,
  hasMathOperator,
  INVESTMENT_CATEGORY_OPTIONS,
  isDroppedRowsQuarantineKey,
  isValidCalendarDate,
  MAX_NOTE_LENGTH,
  parseMathExpression,
  TINT_OPTIONS,
} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';

// Reusable modal wrapper with Escape key, Tab focus trap, and ghost-click protection
const ModalFrame: React.FC<{
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}> = ({open, onClose, children}) => {
  const openedAtRef = useRef(0);
  const pointerStartedOnBackdropRef = useRef(false);
  const sheetRef = useModalA11y(open, onClose);

  useEffect(() => {
    if (open) {
      openedAtRef.current = Date.now();
      pointerStartedOnBackdropRef.current = false;
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        pointerStartedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const started = pointerStartedOnBackdropRef.current;
        pointerStartedOnBackdropRef.current = false;
        if (!started) return;
        if (Date.now() - openedAtRef.current < 350) return;
        onClose();
      }}
    >
      <div
        ref={sheetRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
};

// =========================================================
// MODAL 1: EDIT ENTRY
// =========================================================
export const EditEntryModal: React.FC<{
  entry: ExpenseEntry | null;
  customCategories: CustomCategory[];
  onClose: () => void;
  onSave: (updated: {
    id: string;
    type: EntryType;
    amount: number;
    category: string;
    date: string;
    paymentMode: PaymentMode;
    note: string;
  }) => void;
  onTrash: (id: string) => void;
  onMakeRecurring?: (entry: ExpenseEntry, freq: RecurrenceFrequency) => void;
  onWarn: (msg: string) => void;
}> = ({entry, customCategories, onClose, onSave, onTrash, onMakeRecurring, onWarn}) => {
  const [type, setType] = useState<EntryType>('expense');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [note, setNote] = useState('');
  const [recFreq, setRecFreq] = useState<RecurrenceFrequency>('monthly');

  useEffect(() => {
    if (entry) {
      setType(entry.type === 'earning' ? 'earning' : 'expense');
      setAmountText(String(entry.amount));
      setCategory(entry.category);
      setDate(entry.date || getTodayStr());
      setPaymentMode(entry.paymentMode || 'UPI');
      setNote(entry.note || '');
    }
  }, [entry]);

  if (!entry) return null;

  const isEarn = type === 'earning';
  const cats = isEarn
    ? getEarningCategories(customCategories)
    : getExpenseCategories(customCategories);
  const hasCurrentInCats = cats.some((c) => c.id === category);

  const calcPreview = hasMathOperator(amountText.trim())
    ? parseMathExpression(amountText.trim())
    : null;

  const evaluateMath = () => {
    const trimmed = amountText.trim();
    if (hasMathOperator(trimmed)) {
      const calc = parseMathExpression(trimmed);
      if (calc !== null && calc > 0) setAmountText(String(calc));
    }
  };

  const handleSave = () => {
    const calc = parseMathExpression(amountText.trim());
    if (calc === null || calc <= 0) {
      onWarn('Enter a valid amount greater than ₹0');
      return;
    }
    const cleanDate = date.trim() || getTodayStr();
    if (!isValidCalendarDate(cleanDate)) {
      onWarn('Enter a valid calendar date (YYYY-MM-DD)');
      return;
    }
    onSave({
      id: entry.id,
      type,
      amount: calc,
      category: category || (cats[0]?.id ?? 'Market'),
      date: cleanDate,
      paymentMode,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
    });
  };

  return (
    <ModalFrame open={Boolean(entry)} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Edit Entry</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div className="mode-switcher">
        <button
          type="button"
          className={`mode-btn ${!isEarn ? 'active-expense' : ''}`}
          onClick={() => {
            setType('expense');
            const expCats = getExpenseCategories(customCategories);
            if (!expCats.some((c) => c.id === category)) setCategory(expCats[0]?.id || 'Market');
          }}
        >
          Expense (-₹)
        </button>
        <button
          type="button"
          className={`mode-btn ${isEarn ? 'active-earning' : ''}`}
          onClick={() => {
            setType('earning');
            const earnCats = getEarningCategories(customCategories);
            if (!earnCats.some((c) => c.id === category))
              setCategory(earnCats[0]?.id || 'Customer');
          }}
        >
          Earning (+₹)
        </button>
      </div>

      <div>
        <label className="form-label" htmlFor="edit-amount">
          Amount (supports math like 120+80)
        </label>
        <div className={`amount-box px-3 py-2 ${isEarn ? 'earn-mode' : 'exp-mode'}`}>
          <span className={`amount-prefix text-[20px] ${isEarn ? 'earn' : 'exp'}`}>
            {isEarn ? '+₹' : '-₹'}
          </span>
          <input
            type="text"
            id="edit-amount"
            className="amount-field text-[22px]"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            onBlur={evaluateMath}
            onKeyDown={(e) => {
              if (e.key === '=') {
                e.preventDefault();
                evaluateMath();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                evaluateMath();
                handleSave();
              }
            }}
          />
          {calcPreview !== null && calcPreview >= 0 && (
            <span className="calc-preview-badge">
              = ₹{calcPreview.toLocaleString('en-IN', {maximumFractionDigits: 2})}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="edit-category">
            Category
          </label>
          <select
            id="edit-category"
            className="form-control"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {!hasCurrentInCats && category && (
              <option value={category}>{category} (Plain label)</option>
            )}
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="edit-date">
            Date
          </label>
          <input
            type="date"
            id="edit-date"
            className="form-control"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label className="form-label">Payment Mode</label>
        <div className="paymode-row mt-0">
          {(['UPI', 'Cash', 'Bank'] as PaymentMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`paymode-pill ${paymentMode === m ? 'active' : ''}`}
              onClick={() => setPaymentMode(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="form-label" htmlFor="edit-note">
          Note
        </label>
        <input
          type="text"
          id="edit-note"
          className="form-control"
          maxLength={80}
          placeholder="Optional note..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {onMakeRecurring && (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-2.5">
          <div className="mb-1.5 text-[10.5px] font-extrabold uppercase text-[var(--text-muted)]">
            Repeat Automatically?
          </div>
          <div className="flex items-center gap-2">
            <select
              className="form-control py-2 text-[12.5px]"
              value={recFreq}
              onChange={(e) => setRecFreq(e.target.value as RecurrenceFrequency)}
              aria-label="Recurring frequency"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <button
              type="button"
              className="shrink-0 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-[12px] font-extrabold text-[var(--accent)] border border-[rgba(99,102,241,0.3)]"
              onClick={() => {
                const calc = parseMathExpression(amountText.trim());
                if (calc === null || calc <= 0) {
                  onWarn('Enter a valid amount greater than ₹0');
                  return;
                }
                const cleanDate = date.trim() || getTodayStr();
                if (!isValidCalendarDate(cleanDate)) {
                  onWarn('Enter a valid calendar date (YYYY-MM-DD)');
                  return;
                }
                hapticTap();
                onMakeRecurring(
                  {
                    ...entry,
                    type,
                    amount: calc,
                    category: category || (cats[0]?.id ?? 'Market'),
                    date: cleanDate,
                    paymentMode,
                    note: note.trim().slice(0, MAX_NOTE_LENGTH),
                  },
                  recFreq
                );
              }}
            >
              Make Recurring
            </button>
          </div>
        </div>
      )}

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          className="action-btn-full btn-danger-soft"
          onClick={() => onTrash(entry.id)}
        >
          Move to Trash
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Changes
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 2: QUICK-ADD PRESET CUSTOMIZER
// =========================================================
export const PresetModal: React.FC<{
  preset: QuickPreset | null;
  customCategories: CustomCategory[];
  onClose: () => void;
  onSave: (updated: {
    label: string;
    amount: number;
    category: string;
    paymentMode: PaymentMode;
  }) => void;
  onWarn: (msg: string) => void;
}> = ({preset, customCategories, onClose, onSave, onWarn}) => {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('UPI');
  const [category, setCategory] = useState('Foods');

  useEffect(() => {
    if (preset) {
      setLabel(preset.label);
      setAmount(String(preset.amount));
      setMode(preset.paymentMode);
      setCategory(preset.category);
    }
  }, [preset]);

  if (!preset) return null;

  const expCats = getExpenseCategories(customCategories);

  const handleSave = () => {
    const amt = parseFloat(amount);
    if (!label.trim() || isNaN(amt) || amt <= 0) {
      onWarn('Enter a valid label and amount');
      return;
    }
    onSave({
      label: label.trim(),
      amount: Math.round(amt * 100) / 100,
      category,
      paymentMode: mode,
    });
  };

  return (
    <ModalFrame open={Boolean(preset)} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Edit Quick-Add Chip</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <div>
        <label className="form-label" htmlFor="preset-label-input">
          Chip Label
        </label>
        <input
          type="text"
          id="preset-label-input"
          className="form-control"
          maxLength={20}
          placeholder="e.g., Chai, Petrol, Lunch"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="preset-amount-input">
            Amount (₹)
          </label>
          <input
            type="number"
            id="preset-amount-input"
            className="form-control"
            inputMode="decimal"
            min="1"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="preset-mode-input">
            Payment Mode
          </label>
          <select
            id="preset-mode-input"
            className="form-control"
            value={mode}
            onChange={(e) => setMode(e.target.value as PaymentMode)}
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
      </div>
      <div>
        <label className="form-label" htmlFor="preset-cat-input">
          Expense Category
        </label>
        <select
          id="preset-cat-input"
          className="form-control"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {category && !expCats.some((c) => c.id === category) && (
            <option value={category}>{category} (Plain label)</option>
          )}
          {expCats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Chip
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 3: ADD CUSTOM CATEGORY
// =========================================================
export const CustomCategoryModal: React.FC<{
  open: boolean;
  entryType: EntryType;
  customCategories: CustomCategory[];
  entryUsageCounts: Record<string, number>;
  categoryGoals?: CategoryGoals;
  privacyHidden?: boolean;
  onClose: () => void;
  onAdd: (name: string, tintIdx: number) => void;
  onRename: (catId: string, newName: string, tintIdx: number) => boolean;
  onDelete: (catId: string, reassignToId: string | null) => void;
}> = ({
  open,
  entryType,
  customCategories,
  entryUsageCounts,
  categoryGoals = {},
  privacyHidden = false,
  onClose,
  onAdd,
  onRename,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [tintIdx, setTintIdx] = useState(0);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [deletingCatId, setDeletingCatId] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>('__KEEP_LABEL__');

  const typeCustomCats = customCategories.filter((c) => c.type === entryType);
  const allTypeCats =
    entryType === 'earning'
      ? getEarningCategories(customCategories)
      : getExpenseCategories(customCategories);

  useEffect(() => {
    if (open) {
      setName('');
      setTintIdx(0);
      setEditingCatId(null);
      setDeletingCatId(null);
      setReassignTarget('__KEEP_LABEL__');
    }
  }, [open, entryType]);

  const startEdit = (cat: CustomCategory) => {
    hapticTap();
    setDeletingCatId(null);
    setEditingCatId(cat.id);
    setName(cat.label);
    const foundIdx = TINT_OPTIONS.findIndex((t) => t.tint === cat.tint);
    setTintIdx(foundIdx >= 0 ? foundIdx : 0);
  };

  const startDelete = (cat: CustomCategory) => {
    hapticTap();
    setEditingCatId(null);
    setDeletingCatId(cat.id);
    // N2: Default to non-destructive "Keep as plain label" so entries are never silently reassigned
    setReassignTarget('__KEEP_LABEL__');
  };

  const handleSubmit = () => {
    if (editingCatId) {
      if (onRename(editingCatId, name, tintIdx)) {
        setEditingCatId(null);
        setName('');
        setTintIdx(0);
      }
    } else {
      onAdd(name, tintIdx);
    }
  };

  const deletingCat = deletingCatId
    ? typeCustomCats.find((c) => c.id === deletingCatId) || null
    : null;
  const deletingUsageCount = deletingCat ? entryUsageCounts[deletingCat.id] || 0 : 0;
  const deletingGoalAmount =
    deletingCat && Number(categoryGoals[deletingCat.id]) > 0
      ? Number(categoryGoals[deletingCat.id])
      : 0;
  const reassignTargetCat =
    reassignTarget && reassignTarget !== '__KEEP_LABEL__'
      ? allTypeCats.find((c) => c.id === reassignTarget) || null
      : null;

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">
          {editingCatId
            ? 'Rename Custom Category'
            : entryType === 'earning'
              ? 'Custom Earning Categories'
              : 'Custom Expense Categories'}
        </h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <div>
        <label className="form-label" htmlFor="custom-cat-name">
          {editingCatId ? 'New Category Name' : 'Category Name'}
        </label>
        <input
          type="text"
          id="custom-cat-name"
          className="form-control"
          maxLength={22}
          autoFocus
          placeholder="e.g., Medical, Petrol, Bonus"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />
      </div>
      <div>
        <label className="form-label">Pick Color</label>
        <div className="tint-picker-grid">
          {TINT_OPTIONS.map((t, i) => (
            <button
              key={t.tint}
              type="button"
              className={`tint-swatch ${t.tint} ${i === tintIdx ? 'selected' : ''}`}
              onClick={() => setTintIdx(i)}
            >
              <span className="h-3.5 w-3.5 rounded-full" style={{backgroundColor: t.bar}} />
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          className="action-btn-full btn-subtle"
          onClick={() => {
            if (editingCatId) {
              setEditingCatId(null);
              setName('');
              setTintIdx(0);
            } else {
              onClose();
            }
          }}
        >
          {editingCatId ? 'Cancel Edit' : 'Close'}
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSubmit}>
          {editingCatId ? 'Save Changes' : 'Add Category'}
        </button>
      </div>

      {typeCustomCats.length > 0 && (
        <div className="mt-1 border-t border-[var(--border-color)] pt-3">
          <div className="form-label mb-1.5">
            Manage Your {entryType === 'earning' ? 'Earning' : 'Expense'} Categories (
            {typeCustomCats.length})
          </div>
          <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
            {typeCustomCats.map((cat) => {
              const count = entryUsageCounts[cat.id] || 0;
              const isEditingThis = editingCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[12px] ${
                    isEditingThis
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-color)] bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{backgroundColor: cat.bar}}
                    />
                    <span className="truncate font-bold text-[var(--text-primary)]">
                      {cat.label}
                    </span>
                    <span className="shrink-0 text-[10.5px] font-semibold text-[var(--text-muted)]">
                      ({count})
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      className="loan-mini-btn loan-mini-btn-sm"
                      onClick={() => startEdit(cat)}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className="loan-mini-btn del loan-mini-btn-sm"
                      onClick={() => startDelete(cat)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {deletingCat && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-[12px]">
          <div className="font-extrabold text-[var(--expense)]">
            Delete &ldquo;{deletingCat.label}&rdquo;?
          </div>
          {deletingUsageCount > 0 ? (
            <div className="mt-1.5 space-y-2">
              <p className="m-0 text-[11.5px] text-[var(--text-secondary)]">
                Used by <strong>{deletingUsageCount}</strong>{' '}
                {deletingUsageCount === 1 ? 'entry' : 'entries'}. Choose what to do with them:
              </p>
              <select
                className="form-control form-control-xs"
                value={reassignTarget}
                onChange={(e) => setReassignTarget(e.target.value)}
              >
                <option value="__KEEP_LABEL__">
                  Keep as plain label (&ldquo;{deletingCat.label}&rdquo;) — safe default
                </option>
                {allTypeCats
                  .filter((c) => c.id !== deletingCat.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Reassign to {c.label}
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <p className="mt-1 mb-0 text-[11.5px] text-[var(--text-secondary)]">
              No existing entries use this category.
            </p>
          )}
          {deletingGoalAmount > 0 && (
            <p className="mt-1.5 mb-0 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
              <strong className="text-amber-700 dark:text-amber-300">Monthly goal:</strong>{' '}
              {reassignTargetCat
                ? categoryGoals[reassignTargetCat.id] !== undefined
                  ? `${reassignTargetCat.label} already has a goal, so "${deletingCat.label}"'s ${formatCurrency(deletingGoalAmount, privacyHidden)}/mo goal will be removed.`
                  : `Its ${formatCurrency(deletingGoalAmount, privacyHidden)}/mo goal will move to "${reassignTargetCat.label}".`
                : categoryGoals[deletingCat.label] !== undefined
                  ? `A goal already exists for "${deletingCat.label}", so the duplicate goal will be removed.`
                  : `Its ${formatCurrency(deletingGoalAmount, privacyHidden)}/mo goal will be kept under the plain label "${deletingCat.label}".`}
            </p>
          )}
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="action-btn-full action-btn-sm btn-subtle"
              onClick={() => setDeletingCatId(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="action-btn-full action-btn-sm btn-danger"
              onClick={() => {
                onDelete(
                  deletingCat.id,
                  reassignTarget === '__KEEP_LABEL__' ? null : reassignTarget || null
                );
                setDeletingCatId(null);
              }}
            >
              Delete Category
            </button>
          </div>
        </div>
      )}
    </ModalFrame>
  );
};

// =========================================================
// MODAL 4: EDIT FIXED BILL AMOUNT
// =========================================================
export const FixedBillModal: React.FC<{
  bill: FixedBill | null;
  onClose: () => void;
  onSave: (billKey: string, amount: number) => void;
  onWarn: (msg: string) => void;
}> = ({bill, onClose, onSave, onWarn}) => {
  const [amount, setAmount] = useState('');

  useEffect(() => {
    if (bill) setAmount(bill.amount ? String(bill.amount) : '');
  }, [bill]);

  if (!bill) return null;

  const handleSave = () => {
    const val = parseFloat(amount);
    if (isNaN(val) || val < 0) {
      onWarn('Enter a valid amount');
      return;
    }
    onSave(bill.key, Math.round(val * 100) / 100);
  };

  return (
    <ModalFrame open={Boolean(bill)} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Set {bill.label} Amount</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <div>
        <label className="form-label" htmlFor="bill-amount-input">
          Monthly Amount (₹)
        </label>
        <input
          type="number"
          id="bill-amount-input"
          className="form-control"
          inputMode="decimal"
          min="0"
          step="any"
          autoFocus
          placeholder="e.g., 8500"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Amount
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 5: DATA BACKUP, IMPORT / EXPORT & APP INSTALL STATUS
// =========================================================
export const DataBackupModal: React.FC<{
  open: boolean;
  entriesCount: number;
  trashCount: number;
  customCatsCount: number;
  quickPresetsCount: number;
  fixedBills: FixedBill[];
  monthlyBudget: number;
  loansCount: number;
  investmentsCount: number;
  goalsCount: number;
  recurringCount: number;
  quarantinedCount: number;
  privacyHidden: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  swReady: boolean;
  isPwaSupported: boolean;
  onClose: () => void;
  onExportCSV: () => void;
  onExportJSON: () => void;
  onOpenEncryptedExport: () => void;
  onDownloadFreshHtml: () => void;
  onShareFreshHtml: () => void;
  htmlActionBusy?: boolean;
  onOpenPdfReport: () => void;
  onImportFile: (file: File) => void;
  onOpenTrash: () => void;
  onOpenQuarantine: () => void;
  onLockClearLocalData: () => void;
  onOpenInstallGuide: () => void;
  onTriggerNativeInstall: () => void;
}> = ({
  open,
  entriesCount,
  trashCount,
  customCatsCount,
  quickPresetsCount,
  fixedBills,
  monthlyBudget,
  loansCount,
  investmentsCount,
  goalsCount,
  recurringCount,
  quarantinedCount,
  privacyHidden,
  isInstallable,
  isInstalled,
  isIOS,
  swReady,
  isPwaSupported,
  onClose,
  onExportCSV,
  onExportJSON,
  onOpenEncryptedExport,
  onDownloadFreshHtml,
  onShareFreshHtml,
  htmlActionBusy = false,
  onOpenPdfReport,
  onImportFile,
  onOpenTrash,
  onOpenQuarantine,
  onLockClearLocalData,
  onOpenInstallGuide,
  onTriggerNativeInstall,
}) => {
  const paidThisMonth = fixedBills.filter(
    (b) => b.paidMonths && b.paidMonths[getCurrentMonthKey()]
  ).length;

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Import &amp; Export Data</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-muted)]">
        Export to CSV spreadsheet or full JSON backup (including entries, trash, budget, theme,
        custom categories, quick-add chips, fixed bills, borrow/lend, investments &amp; smart
        defaults), or import a previous backup.
      </p>

      {quarantinedCount > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11.5px] leading-snug text-[var(--text-primary)]">
          <div className="font-extrabold text-amber-600 dark:text-amber-400">
            ⚠ {quarantinedCount} Quarantined Storage {quarantinedCount === 1 ? 'Collection' : 'Collections'}
          </div>
          <p className="mt-1 mb-2 text-[var(--text-secondary)]">
            Corrupted storage data was isolated so it will not be overwritten. JSON exports include
            the raw quarantined data for safety.
          </p>
          <button
            type="button"
            className="action-btn-full action-btn-sm btn-danger-soft"
            onClick={() => {
              hapticTap();
              onClose();
              onOpenQuarantine();
            }}
          >
            Inspect / Recover Quarantined Data ({quarantinedCount})
          </button>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
        <strong>Stored in Local Storage (v2):</strong>
        <br />
        {entriesCount} active • {trashCount} trash • {customCatsCount} custom categories •{' '}
        {quickPresetsCount} quick chips • {paidThisMonth}/{fixedBills.length} bills paid this month
        • Budget: {monthlyBudget > 0 ? formatCurrency(monthlyBudget, privacyHidden) : 'Not set'} •{' '}
        {loansCount} borrow/lend • {investmentsCount} investments • {goalsCount} category goals •{' '}
        {recurringCount} recurring rules
      </div>

      <button
        type="button"
        className="action-btn-full btn-subtle"
        onClick={() => {
          onClose();
          onOpenPdfReport();
        }}
      >
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
          />
        </svg>
        <span>Monthly PDF Summary Report</span>
      </button>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[12px] font-extrabold text-[var(--text-primary)]">
            Fresh Standalone Offline HTML App
          </div>
          <span className="rounded-md bg-[var(--earning-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--earning)]">
            No personal data
          </span>
        </div>
        <p className="mt-1 mb-2.5 text-[11px] leading-snug text-[var(--text-muted)]">
          Download a clean single-file HTML copy of this app or share it directly with friends &amp;
          family. Your own entries stay private on this device.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="action-btn-full action-btn-sm btn-indigo"
            disabled={htmlActionBusy}
            onClick={() => {
              hapticTap();
              onDownloadFreshHtml();
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
              />
            </svg>
            <span>{htmlActionBusy ? 'Preparing…' : 'Download HTML'}</span>
          </button>
          <button
            type="button"
            className="action-btn-full action-btn-sm btn-green"
            disabled={htmlActionBusy}
            onClick={() => {
              hapticTap();
              onShareFreshHtml();
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
            <span>{htmlActionBusy ? 'Preparing…' : 'Share to Others'}</span>
          </button>
        </div>
      </div>

      <button type="button" className="action-btn-full btn-green" onClick={onExportCSV}>
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
          />
        </svg>
        <span>Export CSV Spreadsheet</span>
      </button>

      <button type="button" className="action-btn-full btn-indigo" onClick={onExportJSON}>
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5"
          />
        </svg>
        <span>Export Full JSON Backup</span>
      </button>

      <button
        type="button"
        className="action-btn-full btn-subtle"
        onClick={() => {
          hapticTap();
          onClose();
          onOpenEncryptedExport();
        }}
      >
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
          />
        </svg>
        <span>Export Encrypted Backup (AES-GCM)</span>
      </button>

      <label className="action-btn-full btn-subtle cursor-pointer">
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
          />
        </svg>
        <span>Import JSON, Encrypted, or CSV File</span>
        <input
          type="file"
          accept=".json,.csv,application/json,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportFile(f);
            e.target.value = '';
          }}
        />
      </label>

      <button
        type="button"
        className="action-btn-full btn-subtle"
        onClick={() => {
          onClose();
          onOpenTrash();
        }}
      >
        <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
          />
        </svg>
        <span>Open Deleted Records / Trash ({trashCount})</span>
      </button>

      <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3">
        <div className="text-[11.5px] font-extrabold text-[var(--expense)]">
          Lock / Clear Local Browser Data
        </div>
        <p className="mt-0.5 mb-2 text-[11px] leading-snug text-[var(--text-muted)]">
          Wipe all records and keys from localStorage (ideal on shared devices after downloading an
          encrypted backup).
        </p>
        <button
          type="button"
          className="action-btn-full action-btn-sm btn-danger-soft"
          onClick={() => {
            hapticTap();
            onClose();
            onLockClearLocalData();
          }}
        >
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
          <span>Lock &amp; Clear Local Data</span>
        </button>
      </div>

      <div className="pwa-status-card">
        {isInstalled ? (
          <div>
            <strong className="text-[var(--earning)]">App Mode Active ✓</strong>
            <br />
            Running in standalone app mode on your device.
          </div>
        ) : !isPwaSupported ? (
          <>
            <div>
              <strong>Standalone Offline HTML</strong>
              <br />
              Running from a local file — works offline directly in your browser without PWA
              installation.
            </div>
            <button
              type="button"
              className="action-btn-full btn-subtle py-2"
              onClick={() => {
                onClose();
                onOpenInstallGuide();
              }}
            >
              View Offline Mode Details
            </button>
          </>
        ) : isInstallable ? (
          <>
            <div>
              <strong>Install App on This Device</strong>
              <br />
              {swReady
                ? 'Manifest and offline service worker are active. Add to your home screen for 1-tap launch.'
                : 'Add Daily Expense Record to your home screen for quick launch.'}
            </div>
            <button
              type="button"
              className="action-btn-full btn-indigo py-2.5"
              onClick={onTriggerNativeInstall}
            >
              Install App on This Device
            </button>
          </>
        ) : (
          <>
            <div>
              <strong>Install steps (manual)</strong>
              <br />
              {isIOS
                ? 'Open in Safari, tap Share, and choose Add to Home Screen.'
                : swReady
                  ? 'Offline service worker is registered. Use your browser menu to add to Home Screen.'
                  : 'Use your browser menu to add to Home Screen.'}
            </div>
            <button
              type="button"
              className="action-btn-full btn-subtle py-2"
              onClick={() => {
                onClose();
                onOpenInstallGuide();
              }}
            >
              View Install Steps (Manual)
            </button>
          </>
        )}
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 6: MONTHLY BUDGET
// =========================================================
export const BudgetModal: React.FC<{
  open: boolean;
  monthlyBudget: number;
  onClose: () => void;
  onSave: (val: number) => void;
}> = ({open, monthlyBudget, onClose, onSave}) => {
  const [val, setVal] = useState('');

  useEffect(() => {
    if (open) setVal(monthlyBudget > 0 ? String(monthlyBudget) : '');
  }, [open, monthlyBudget]);

  const handleSave = () => {
    const parsed = parseFloat(val);
    onSave(!isNaN(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0);
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">This Month&apos;s Starting Budget</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-muted)]">
        Enter your starting monthly budget (₹). Available balance updates automatically with
        earnings &amp; expenses. Set 0 to clear.
      </p>
      <div className="amount-box earn-mode">
        <span className="amount-prefix text-[var(--accent)]">₹</span>
        <input
          type="number"
          className="amount-field"
          inputMode="decimal"
          min="0"
          autoFocus
          placeholder="e.g., 25000"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Budget
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 7: SMART TIME-OF-DAY DEFAULTS
// =========================================================
export const SmartDefaultsModal: React.FC<{
  open: boolean;
  todDefaults: TodDefaults;
  customCategories: CustomCategory[];
  onClose: () => void;
  onSave: (next: TodDefaults) => void;
  onReset: () => void;
}> = ({open, todDefaults, customCategories, onClose, onSave, onReset}) => {
  const expCats = getExpenseCategories(customCategories);

  const resolveSlot = (slot: TodSlot) => {
    const base = DEFAULT_TOD_DEFAULTS[slot];
    const saved = todDefaults[slot];
    const chosen = saved && saved.category && saved.category.trim() ? saved : base;
    return {
      category: chosen.category.trim() || base.category,
      paymentMode: chosen.paymentMode || base.paymentMode,
    };
  };

  const [morningCat, setMorningCat] = useState('Foods');
  const [morningMode, setMorningMode] = useState<PaymentMode>('UPI');
  const [afternoonCat, setAfternoonCat] = useState('Market');
  const [afternoonMode, setAfternoonMode] = useState<PaymentMode>('Cash');
  const [eveningCat, setEveningCat] = useState('Uber');
  const [eveningMode, setEveningMode] = useState<PaymentMode>('UPI');
  const [autoLearn, setAutoLearn] = useState(true);

  useEffect(() => {
    if (open) {
      const m = resolveSlot('morning');
      const a = resolveSlot('afternoon');
      const ev = resolveSlot('evening');
      setMorningCat(m.category);
      setMorningMode(m.paymentMode);
      setAfternoonCat(a.category);
      setAfternoonMode(a.paymentMode);
      setEveningCat(ev.category);
      setEveningMode(ev.paymentMode);
      setAutoLearn(todDefaults.autoLearn !== false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, todDefaults]);

  const eveningPresets: Array<[string, PaymentMode, string]> = [
    ['Market', 'Cash', 'Market / Cash'],
    ['Uber', 'UPI', 'Uber / UPI'],
    ['Recharge', 'UPI', 'Recharge / UPI'],
  ];

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Time-of-Day Smart Defaults</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-muted)]">
        Pick the default expense category &amp; payment mode for each part of the day so logging
        takes 3 seconds.
      </p>

      <div className="tod-slot-box">
        <div className="tod-slot-head">
          <span>Morning</span>
          <span className="tod-slot-time">5:00 AM – 11:59 AM</span>
        </div>
        <div className="grid grid-cols-[1.4fr_1fr] gap-2">
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={morningCat}
            onChange={(e) => setMorningCat(e.target.value)}
            aria-label="Morning Default Category"
          >
            {morningCat && !expCats.some((c) => c.id === morningCat) && (
              <option value={morningCat}>{morningCat} (Plain label)</option>
            )}
            {expCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={morningMode}
            onChange={(e) => setMorningMode(e.target.value as PaymentMode)}
            aria-label="Morning Default Mode"
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
      </div>

      <div className="tod-slot-box">
        <div className="tod-slot-head">
          <span>Afternoon</span>
          <span className="tod-slot-time">12:00 PM – 4:59 PM</span>
        </div>
        <div className="grid grid-cols-[1.4fr_1fr] gap-2">
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={afternoonCat}
            onChange={(e) => setAfternoonCat(e.target.value)}
            aria-label="Afternoon Default Category"
          >
            {afternoonCat && !expCats.some((c) => c.id === afternoonCat) && (
              <option value={afternoonCat}>{afternoonCat} (Plain label)</option>
            )}
            {expCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={afternoonMode}
            onChange={(e) => setAfternoonMode(e.target.value as PaymentMode)}
            aria-label="Afternoon Default Mode"
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
      </div>

      <div className="tod-slot-box">
        <div className="tod-slot-head">
          <span>Evening</span>
          <span className="tod-slot-time">5:00 PM – 4:59 AM</span>
        </div>
        <div className="grid grid-cols-[1.4fr_1fr] gap-2">
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={eveningCat}
            onChange={(e) => setEveningCat(e.target.value)}
            aria-label="Evening Default Category"
          >
            {eveningCat && !expCats.some((c) => c.id === eveningCat) && (
              <option value={eveningCat}>{eveningCat} (Plain label)</option>
            )}
            {expCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="form-control px-2.5 py-2 text-[13px]"
            value={eveningMode}
            onChange={(e) => setEveningMode(e.target.value as PaymentMode)}
            aria-label="Evening Default Mode"
          >
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
        <div className="tod-quick-row">
          <span className="mr-0.5 self-center text-[10px] font-bold text-[var(--text-muted)]">
            Quick pick:
          </span>
          {eveningPresets.map(([cat, mode, lbl]) => (
            <button
              key={lbl}
              type="button"
              className={`tod-quick-btn ${
                eveningCat === cat && eveningMode === mode ? 'active' : ''
              }`}
              onClick={() => {
                setEveningCat(cat);
                setEveningMode(mode);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <label className="tod-toggle-row">
        <span>Auto-learn from last saved expense</span>
        <input
          type="checkbox"
          checked={autoLearn}
          onChange={(e) => setAutoLearn(e.target.checked)}
        />
      </label>

      <div className="grid grid-cols-[1fr_1.3fr] gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onReset}>
          Reset
        </button>
        <button
          type="button"
          className="action-btn-full btn-indigo"
          onClick={() =>
            onSave({
              autoLearn,
              morning: {category: morningCat, paymentMode: morningMode},
              afternoon: {category: afternoonCat, paymentMode: afternoonMode},
              evening: {category: eveningCat, paymentMode: eveningMode},
            })
          }
        >
          Save Defaults
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 8: TRACKING START DATE
// =========================================================
export const TrackingStartModal: React.FC<{
  open: boolean;
  trackingStartDate: string;
  onClose: () => void;
  onSave: (val: string) => void;
  onReset: () => void;
  onWarn: (msg: string) => void;
}> = ({open, trackingStartDate, onClose, onSave, onReset, onWarn}) => {
  const [dateVal, setDateVal] = useState('');

  useEffect(() => {
    if (open) setDateVal(trackingStartDate || '');
  }, [open, trackingStartDate]);

  const handleSave = () => {
    const trimmed = dateVal.trim();
    const todayStr = getTodayStr();
    if (trimmed && !isValidCalendarDate(trimmed)) {
      onWarn('Enter a valid calendar date (YYYY-MM-DD)');
      return;
    }
    if (trimmed && trimmed > todayStr) {
      onWarn('Start date cannot be in the future');
      return;
    }
    onSave(trimmed);
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Tracking Start Date</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-muted)]">
        By default (<strong>Auto</strong>), Money Story detects your active tracking start date and
        ignores isolated old receipts separated by &gt;30-day inactive gaps. Pick a custom date
        below if you want to pin an exact start date.
      </p>
      <div>
        <label className="form-label" htmlFor="tracking-start-input">
          Custom Start Date (optional)
        </label>
        <input
          type="date"
          id="tracking-start-input"
          className="form-control"
          max={getTodayStr()}
          value={dateVal}
          onChange={(e) => setDateVal(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-[1fr_1.3fr] gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onReset}>
          Use Auto
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Start Date
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 9: ADD / EDIT BORROW OR LEND
// =========================================================
export const LoanModal: React.FC<{
  open: boolean;
  editingLoan: LoanRecord | null;
  defaultDirection: LoanDirection;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    direction: LoanDirection;
    personName: string;
    date: string;
    dueDate?: string;
    interestRate?: number;
    totalAmount: number;
    pendingAmount: number;
    reason: string;
  }) => void;
  onWarn: (msg: string) => void;
}> = ({open, editingLoan, defaultDirection, onClose, onSave, onWarn}) => {
  const [direction, setDirection] = useState<LoanDirection>('borrow');
  const [personName, setPersonName] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [dueDate, setDueDate] = useState('');
  const [interestRateText, setInterestRateText] = useState('');
  const [totalText, setTotalText] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [pendingManual, setPendingManual] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      if (editingLoan) {
        setDirection(editingLoan.direction);
        setPersonName(editingLoan.personName);
        setDate(editingLoan.date || getTodayStr());
        setDueDate(editingLoan.dueDate || '');
        setInterestRateText(
          typeof editingLoan.interestRate === 'number' && editingLoan.interestRate > 0
            ? String(editingLoan.interestRate)
            : ''
        );
        setTotalText(String(editingLoan.totalAmount));
        setPendingText(String(editingLoan.pendingAmount));
        setPendingManual(true);
        setReason(editingLoan.reason || '');
      } else {
        setDirection(defaultDirection);
        setPersonName('');
        setDate(getTodayStr());
        setDueDate('');
        setInterestRateText('');
        setTotalText('');
        setPendingText('');
        setPendingManual(false);
        setReason('');
      }
    }
  }, [open, editingLoan, defaultDirection]);

  const handleSave = () => {
    if (!personName.trim()) {
      onWarn("Please enter the person's name");
      return;
    }
    const totalVal = parseFloat(totalText);
    if (isNaN(totalVal) || !isFinite(totalVal) || totalVal <= 0) {
      onWarn('Enter a valid total amount greater than ₹0');
      return;
    }
    const totalAmount = Math.round(totalVal * 100) / 100;
    let pendingAmount = totalAmount;
    if (pendingText.trim() !== '') {
      const pVal = parseFloat(pendingText.trim());
      if (isNaN(pVal) || !isFinite(pVal) || pVal < 0) {
        onWarn('Pending amount cannot be negative');
        return;
      }
      if (pVal > totalAmount) {
        onWarn('Pending amount cannot exceed total amount');
        return;
      }
      pendingAmount = Math.round(pVal * 100) / 100;
    }

    let interestRate: number | undefined = undefined;
    if (interestRateText.trim() !== '') {
      const rVal = parseFloat(interestRateText.trim());
      if (isNaN(rVal) || !isFinite(rVal) || rVal < 0 || rVal > 1000) {
        onWarn('Enter a valid annual interest rate between 0% and 1000%');
        return;
      }
      if (rVal > 0) {
        interestRate = Math.round(rVal * 100) / 100;
      }
    }

    const cleanDate = date.trim() || getTodayStr();
    if (!isValidCalendarDate(cleanDate)) {
      onWarn('Enter a valid loan date');
      return;
    }
    let cleanDueDate: string | undefined = undefined;
    if (dueDate.trim()) {
      if (!isValidCalendarDate(dueDate.trim())) {
        onWarn('Enter a valid due date');
        return;
      }
      cleanDueDate = dueDate.trim();
    }

    onSave({
      id: editingLoan?.id,
      direction,
      personName: personName.trim(),
      date: cleanDate,
      dueDate: cleanDueDate,
      interestRate,
      totalAmount,
      pendingAmount,
      reason: reason.trim(),
    });
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">
          {editingLoan ? 'Edit Borrow / Lend Record' : 'New Borrow / Lend Record'}
        </h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div className="mode-switcher">
        <button
          type="button"
          className={`mode-btn ${direction === 'borrow' ? 'active-expense' : ''}`}
          onClick={() => setDirection('borrow')}
        >
          Borrowed (From)
        </button>
        <button
          type="button"
          className={`mode-btn ${direction === 'lend' ? 'active-earning' : ''}`}
          onClick={() => setDirection('lend')}
        >
          Lent (To)
        </button>
      </div>

      <div>
        <label className="form-label" htmlFor="loan-person-input">
          Person Name
        </label>
        <input
          type="text"
          id="loan-person-input"
          className="form-control"
          maxLength={50}
          placeholder="e.g., Rahul, Priya, Amit..."
          value={personName}
          onChange={(e) => setPersonName(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="loan-date-input">
            Date (When)
          </label>
          <input
            type="date"
            id="loan-date-input"
            className="form-control"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="loan-total-input">
            Total Amount (₹)
          </label>
          <input
            type="number"
            id="loan-total-input"
            className="form-control"
            inputMode="decimal"
            min="0.01"
            step="any"
            placeholder="e.g., 5000"
            value={totalText}
            onChange={(e) => {
              setTotalText(e.target.value);
              if (!editingLoan && !pendingManual) {
                setPendingText(e.target.value);
              }
            }}
          />
        </div>
      </div>

      <div>
        <label className="form-label" htmlFor="loan-pending-input">
          Pending Amount (₹)
        </label>
        <input
          type="number"
          id="loan-pending-input"
          className="form-control"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="e.g., 5000"
          value={pendingText}
          onChange={(e) => {
            setPendingManual(true);
            setPendingText(e.target.value);
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="loan-due-date-input">
            Due Date (Optional)
          </label>
          <input
            type="date"
            id="loan-due-date-input"
            className="form-control"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="loan-interest-input">
            Interest % p.a. (Optional)
          </label>
          <input
            type="number"
            id="loan-interest-input"
            className="form-control"
            inputMode="decimal"
            min="0"
            max="1000"
            step="0.1"
            placeholder="e.g., 12"
            value={interestRateText}
            onChange={(e) => setInterestRateText(e.target.value)}
          />
        </div>
      </div>

      {(() => {
        const rawPending = pendingText.trim() !== '' ? parseFloat(pendingText) : parseFloat(totalText);
        const principal = Number.isFinite(rawPending) ? Math.max(0, rawPending) : 0;
        const rate = parseFloat(interestRateText) || 0;
        if (principal <= 0 || rate <= 0) return null;
        const todayStr = getTodayStr();
        const hasValidDue = isValidCalendarDate(dueDate.trim());
        const rawDays = hasValidDue ? daysBetweenYMD(todayStr, dueDate.trim()) : 365;
        const termDays = hasValidDue ? Math.max(0, rawDays) : 365;
        const projInterest =
          Math.round(principal * (rate / 100) * (termDays / 365) * 100) / 100;
        const projTotal = Math.round((principal + projInterest) * 100) / 100;
        const label = hasValidDue
          ? rawDays === 0
            ? 'Due today (0d future int.)'
            : rawDays < 0
              ? 'Past due date (0d future int.)'
              : `${termDays}d to due date, on pending`
          : '1-year estimate on pending (no due date)';
        return (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] tabular-nums">
            <span className="text-[var(--text-secondary)]">Projected ({label})</span>
            <strong className="shrink-0 text-[var(--text-primary)]">
              {formatCurrency(projTotal, false)}{' '}
              <span className="font-semibold text-[var(--text-muted)]">
                (+{formatCurrency(projInterest, false)})
              </span>
            </strong>
          </div>
        );
      })()}

      <div>
        <label className="form-label" htmlFor="loan-reason-input">
          Reason
        </label>
        <input
          type="text"
          id="loan-reason-input"
          className="form-control"
          maxLength={100}
          placeholder="Why did you borrow or lend?"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Record
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 10: ADD / EDIT INVESTMENT PLACE OR THING
// =========================================================
export const InvestmentModal: React.FC<{
  open: boolean;
  editingInvest: InvestmentRecord | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    category: string;
    startDate: string;
    monthlyAmount: number;
    totalInvested: number;
    purchasePrice?: number;
    currentValue?: number;
    lastValuedAt?: string;
    active: boolean;
    note: string;
  }) => void;
  onWarn: (msg: string) => void;
}> = ({open, editingInvest, onClose, onSave, onWarn}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(INVESTMENT_CATEGORY_OPTIONS[0]);
  const [startDate, setStartDate] = useState(getTodayStr());
  const [monthlyText, setMonthlyText] = useState('');
  const [totalText, setTotalText] = useState('');
  const [purchasePriceText, setPurchasePriceText] = useState('');
  const [currentValueText, setCurrentValueText] = useState('');
  const [active, setActive] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      if (editingInvest) {
        setName(editingInvest.name);
        setCategory(editingInvest.category || INVESTMENT_CATEGORY_OPTIONS[0]);
        setStartDate(editingInvest.startDate || getTodayStr());
        setMonthlyText(String(editingInvest.monthlyAmount || 0));
        setTotalText(String(editingInvest.totalInvested || 0));
        setPurchasePriceText(
          typeof editingInvest.purchasePrice === 'number' &&
            Number.isFinite(editingInvest.purchasePrice)
            ? String(editingInvest.purchasePrice)
            : ''
        );
        setCurrentValueText(
          typeof editingInvest.currentValue === 'number' &&
            Number.isFinite(editingInvest.currentValue)
            ? String(editingInvest.currentValue)
            : ''
        );
        setActive(editingInvest.active !== false);
        setNote(editingInvest.note || '');
      } else {
        setName('');
        setCategory(INVESTMENT_CATEGORY_OPTIONS[0]);
        setStartDate(getTodayStr());
        setMonthlyText('');
        setTotalText('');
        setPurchasePriceText('');
        setCurrentValueText('');
        setActive(true);
        setNote('');
      }
    }
  }, [open, editingInvest]);

  const categoryOptions = INVESTMENT_CATEGORY_OPTIONS.includes(category)
    ? INVESTMENT_CATEGORY_OPTIONS
    : [...INVESTMENT_CATEGORY_OPTIONS, category];

  const previewInvested = parseFloat(totalText) || 0;
  const hasPreviewCurrent = currentValueText.trim() !== '' && Number.isFinite(parseFloat(currentValueText));
  const previewCurrent = hasPreviewCurrent ? Math.max(0, parseFloat(currentValueText)) : previewInvested;
  const previewGain = Math.round((previewCurrent - previewInvested) * 100) / 100;
  const previewRoi =
    previewInvested > 0 ? Math.round((previewGain / previewInvested) * 1000) / 10 : 0;

  const handleSave = () => {
    if (!name.trim()) {
      onWarn('Enter the place or thing you invested in');
      return;
    }
    const mVal = monthlyText.trim() === '' ? 0 : parseFloat(monthlyText);
    const tVal = totalText.trim() === '' ? 0 : parseFloat(totalText);
    if (isNaN(mVal) || !isFinite(mVal) || mVal < 0) {
      onWarn('Monthly amount cannot be negative');
      return;
    }
    if (isNaN(tVal) || !isFinite(tVal) || tVal < 0) {
      onWarn('Total invested cannot be negative');
      return;
    }
    let purchasePrice: number | undefined;
    if (purchasePriceText.trim() !== '') {
      const pVal = parseFloat(purchasePriceText.trim());
      if (isNaN(pVal) || !isFinite(pVal) || pVal < 0) {
        onWarn('Purchase price cannot be negative');
        return;
      }
      purchasePrice = Math.round(pVal * 100) / 100;
    }
    let currentValue: number | undefined;
    let lastValuedAt: string | undefined = editingInvest?.lastValuedAt;
    if (currentValueText.trim() !== '') {
      const cVal = parseFloat(currentValueText.trim());
      if (isNaN(cVal) || !isFinite(cVal) || cVal < 0) {
        onWarn('Current value cannot be negative');
        return;
      }
      currentValue = Math.round(cVal * 100) / 100;
      if (!editingInvest || editingInvest.currentValue !== currentValue) {
        lastValuedAt = getTodayStr();
      }
    } else {
      currentValue = undefined;
      lastValuedAt = undefined;
    }

    const monthlyAmount = Math.round(mVal * 100) / 100;
    const totalInvested = Math.round(tVal * 100) / 100;
    if (monthlyAmount <= 0 && totalInvested <= 0) {
      onWarn('Enter a monthly amount or total invested greater than ₹0');
      return;
    }
    const cleanStartDate = startDate.trim() || getTodayStr();
    if (!isValidCalendarDate(cleanStartDate)) {
      onWarn('Enter a valid start date (YYYY-MM-DD)');
      return;
    }
    onSave({
      id: editingInvest?.id,
      name: name.trim(),
      category,
      startDate: cleanStartDate,
      monthlyAmount,
      totalInvested,
      purchasePrice,
      currentValue,
      lastValuedAt,
      active,
      note: note.trim(),
    });
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">
          {editingInvest ? 'Edit Investment / Value' : 'Add Investment Place / Thing'}
        </h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div>
        <label className="form-label" htmlFor="invest-name-input">
          Place / Thing Invested In
        </label>
        <input
          type="text"
          id="invest-name-input"
          className="form-control"
          maxLength={60}
          placeholder="e.g., Nifty 50 SIP, PPF, Digital Gold, Stocks..."
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="invest-type-input">
            Category / Type
          </label>
          <select
            id="invest-type-input"
            className="form-control"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categoryOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="invest-date-input">
            Start / Invest Date
          </label>
          <input
            type="date"
            id="invest-date-input"
            className="form-control"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="invest-monthly-input">
            Monthly SIP (₹)
          </label>
          <input
            type="number"
            id="invest-monthly-input"
            className="form-control"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g., 3000"
            value={monthlyText}
            onChange={(e) => setMonthlyText(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="invest-total-input">
            Total Invested (₹)
          </label>
          <input
            type="number"
            id="invest-total-input"
            className="form-control"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g., 15000"
            value={totalText}
            onChange={(e) => setTotalText(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="invest-purchase-input">
            Purchase Price (₹, optional)
          </label>
          <input
            type="number"
            id="invest-purchase-input"
            className="form-control"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g., 1250"
            value={purchasePriceText}
            onChange={(e) => setPurchasePriceText(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="invest-current-input">
            Current Market Value (₹)
          </label>
          <input
            type="number"
            id="invest-current-input"
            className="form-control"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="Blank = Total Invested"
            value={currentValueText}
            onChange={(e) => setCurrentValueText(e.target.value)}
          />
        </div>
      </div>

      {hasPreviewCurrent && previewInvested > 0 && (
        <div
          className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px] font-bold tabular-nums"
        >
          <span className="text-[var(--text-secondary)]">Current Gain/Loss</span>
          <span
            style={{
              color:
                previewGain > 0
                  ? 'var(--earning)'
                  : previewGain < 0
                    ? 'var(--expense)'
                    : 'var(--text-muted)',
            }}
          >
            {formatSignedCurrency(previewGain, false)} ({previewRoi > 0 ? '+' : ''}
            {previewRoi}%)
          </span>
        </div>
      )}

      <label className="tod-toggle-row">
        <span>Active monthly investment plan</span>
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
      </label>

      <div>
        <label className="form-label" htmlFor="invest-note-input">
          Reason / Goal / Platform Note
        </label>
        <input
          type="text"
          id="invest-note-input"
          className="form-control"
          maxLength={100}
          placeholder="e.g., Zerodha Coin, Emergency fund, Retirement..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Investment
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 11: CATEGORY SPENDING GOALS
// =========================================================
export const CategoryGoalsModal: React.FC<{
  open: boolean;
  categoryGoals: CategoryGoals;
  customCategories: CustomCategory[];
  entries?: ExpenseEntry[];
  monthKey?: string;
  monthlyBudget?: number;
  focusCategoryId?: string | null;
  privacyHidden?: boolean;
  onClose: () => void;
  onSave: (nextGoals: CategoryGoals) => void;
}> = ({
  open,
  categoryGoals,
  customCategories,
  entries = [],
  monthKey,
  monthlyBudget = 0,
  focusCategoryId = null,
  privacyHidden = false,
  onClose,
  onSave,
}) => {
  const baseExpCats = getExpenseCategories(customCategories);
  const baseExpCatIds = new Set(baseExpCats.map((c) => c.id));
  const extraLabelGoalCats = Object.entries(categoryGoals)
    .filter(([k, val]) => !baseExpCatIds.has(k) && Number(val) > 0)
    .map(([k]) => ({
      id: k,
      label: `${k} (Plain label)`,
      tint: 'tint-slate',
      bar: '#64748b',
    }));
  const expCats = [...baseExpCats, ...extraLabelGoalCats];
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const activeMonth = monthKey || getCurrentMonthKey();

  const monthSpentByCat: Record<string, number> = {};
  for (const e of entries) {
    if (e.type !== 'expense') continue;
    if (e.date && e.date.startsWith(activeMonth)) {
      monthSpentByCat[e.category] =
        (monthSpentByCat[e.category] || 0) + Math.abs(Number(e.amount) || 0);
    }
  }

  useEffect(() => {
    if (open) {
      const next: Record<string, string> = {};
      expCats.forEach((c) => {
        const val = categoryGoals[c.id];
        next[c.id] = val && val > 0 ? String(val) : '';
      });
      setDrafts(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, categoryGoals, customCategories]);

  useEffect(() => {
    if (open && focusCategoryId) {
      const timer = window.setTimeout(() => {
        const el = inputRefs.current[focusCategoryId];
        if (el) {
          el.scrollIntoView({behavior: 'smooth', block: 'center'});
          el.focus();
          el.select();
        }
      }, 90);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, focusCategoryId]);

  let activeGoalsCount = 0;
  let totalGoalsLimit = 0;
  Object.values(drafts).forEach((raw) => {
    const parsed = parseFloat(raw.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      activeGoalsCount++;
      totalGoalsLimit += parsed;
    }
  });

  const roundedTotalLimit = Math.round(totalGoalsLimit * 100) / 100;
  const exceedsMonthlyBudget = monthlyBudget > 0 && roundedTotalLimit > monthlyBudget;

  const handleSave = () => {
    const clean: CategoryGoals = {};
    Object.entries(drafts).forEach(([catId, raw]) => {
      const parsed = parseFloat(raw.trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        clean[catId] = Math.round(parsed * 100) / 100;
      }
    });
    onSave(clean);
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 className="modal-title">Monthly Category Goals</h3>
          <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
            Showing {formatMonthLabel(activeMonth)} spend per category
          </div>
        </div>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>
      <p className="m-0 text-[12px] text-[var(--text-muted)]">
        Assign a monthly spending limit (₹) per category. Progress bars turn green under 75%, amber
        at 75%–99%, and red at 100%+.
      </p>

      {/* Live Total Goals Allocation Summary */}
      <div className="flex flex-col gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[var(--text-secondary)]">
            {activeGoalsCount} {activeGoalsCount === 1 ? 'category' : 'categories'} tracked
          </span>
          <span
            className="font-extrabold"
            style={{color: exceedsMonthlyBudget ? '#d97706' : 'var(--accent)'}}
          >
            Total: {formatCurrency(roundedTotalLimit, privacyHidden)}/mo
          </span>
        </div>
        {monthlyBudget > 0 && (
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--text-muted)]">
            <span>Monthly budget: {formatCurrency(monthlyBudget, privacyHidden)}</span>
            <span style={{color: exceedsMonthlyBudget ? '#d97706' : '#059669'}}>
              {exceedsMonthlyBudget
                ? `${formatCurrency(roundedTotalLimit - monthlyBudget, privacyHidden)} above budget`
                : `${formatCurrency(monthlyBudget - roundedTotalLimit, privacyHidden)} unallocated`}
            </span>
          </div>
        )}
      </div>

      <div className="flex max-h-[46vh] flex-col gap-2 overflow-y-auto pr-0.5">
        {expCats.map((cat) => {
          const spent = Math.round((monthSpentByCat[cat.id] || 0) * 100) / 100;
          const draftRaw = drafts[cat.id] ?? '';
          const draftNum = parseFloat(draftRaw.trim());
          const hasLimit = Number.isFinite(draftNum) && draftNum > 0;
          const previewPct = hasLimit ? Math.round((spent / draftNum) * 100) : 0;
          const previewColor =
            previewPct >= 100 ? '#e11d48' : previewPct >= 75 ? '#d97706' : '#059669';
          const isFocused = focusCategoryId === cat.id;

          return (
            <div
              key={cat.id}
              className="goal-input-row flex-col items-stretch gap-2"
              style={
                isFocused
                  ? {
                      borderColor: 'var(--accent)',
                      backgroundColor: 'var(--accent-soft)',
                    }
                  : undefined
              }
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <div className={`cat-icon-wrap ${cat.tint} h-8 w-8 shrink-0 rounded-[9px]`}>
                    <CategoryIcon id={cat.id} size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-[var(--text-primary)]">
                      {cat.label}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-muted)] tabular-nums">
                      <span>Spent: {formatCurrency(spent, privacyHidden)}</span>
                      {hasLimit && (
                        <span className="font-extrabold" style={{color: previewColor}}>
                          · {previewPct}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="relative w-[132px] shrink-0">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] font-bold text-[var(--text-muted)]">
                    ₹
                  </span>
                  <input
                    ref={(el) => {
                      inputRefs.current[cat.id] = el;
                    }}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="No limit"
                    aria-label={`${cat.label} monthly limit`}
                    className="form-control py-2 pl-6 pr-7 text-[13px] tabular-nums"
                    value={draftRaw}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [cat.id]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSave();
                      }
                    }}
                  />
                  {draftRaw !== '' && (
                    <button
                      type="button"
                      aria-label={`Clear ${cat.label} limit`}
                      className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--border-color)] text-[12px] font-bold text-[var(--text-secondary)]"
                      onClick={() => {
                        hapticTap();
                        setDrafts((prev) => ({...prev, [cat.id]: ''}));
                      }}
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>

              {hasLimit && (
                <div className="bar-bg h-1.5">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.min(100, previewPct)}%`,
                      backgroundColor: previewColor,
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-1 grid grid-cols-[1fr_1.4fr] gap-2.5">
        <button
          type="button"
          className="action-btn-full btn-subtle"
          onClick={() => {
            hapticTap();
            const cleared: Record<string, string> = {};
            expCats.forEach((c) => {
              cleared[c.id] = '';
            });
            setDrafts(cleared);
          }}
        >
          Clear All
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Goals
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// MODAL 12: ADD / EDIT RECURRING TRANSACTION RULE
// =========================================================
export const RecurringRuleModal: React.FC<{
  open: boolean;
  editingRule: RecurringRule | null;
  customCategories: CustomCategory[];
  onClose: () => void;
  onSave: (data: {
    id?: string;
    type: EntryType;
    category: string;
    amount: number;
    paymentMode: PaymentMode;
    frequency: RecurrenceFrequency;
    nextDueDate: string;
    endDate?: string;
    note: string;
    active: boolean;
  }) => void;
  onWarn: (msg: string) => void;
}> = ({open, editingRule, customCategories, onClose, onSave, onWarn}) => {
  const [type, setType] = useState<EntryType>('expense');
  const [category, setCategory] = useState('Rent');
  const [amountText, setAmountText] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (open) {
      if (editingRule) {
        setType(editingRule.type);
        setCategory(editingRule.category);
        setAmountText(String(editingRule.amount));
        setPaymentMode(editingRule.paymentMode);
        setFrequency(editingRule.frequency);
        setNextDueDate(editingRule.nextDueDate || getTodayStr());
        setEndDate(editingRule.endDate || '');
        setNote(editingRule.note || '');
        setActive(editingRule.active !== false);
      } else {
        setType('expense');
        setCategory('Rent');
        setAmountText('');
        setPaymentMode('UPI');
        setFrequency('monthly');
        setNextDueDate(getTodayStr());
        setEndDate('');
        setNote('');
        setActive(true);
      }
    }
  }, [open, editingRule]);

  const isEarn = type === 'earning';
  const cats = isEarn
    ? getEarningCategories(customCategories)
    : getExpenseCategories(customCategories);
  const hasCurrentCat = cats.some((c) => c.id === category);

  const anchorDay = extractAnchorDay(editingRule?.startDate || nextDueDate, nextDueDate);
  const schedulePreview = previewRecurringSchedule(
    nextDueDate,
    frequency,
    anchorDay,
    endDate.trim() || undefined,
    6
  );

  const handleSave = () => {
    const parsed = parseMathExpression(amountText.trim());
    if (parsed === null || parsed <= 0) {
      onWarn('Enter a valid recurring amount greater than ₹0');
      return;
    }
    if (!nextDueDate || !isValidCalendarDate(nextDueDate)) {
      onWarn('Select a valid calendar next due date');
      return;
    }
    const cleanEnd = endDate.trim();
    if (cleanEnd) {
      if (!isValidCalendarDate(cleanEnd)) {
        onWarn('Select a valid calendar end date');
        return;
      }
      if (cleanEnd < nextDueDate) {
        onWarn('End date cannot be earlier than the next due date');
        return;
      }
    }
    onSave({
      id: editingRule?.id,
      type,
      category: category || cats[0]?.id || 'Rent',
      amount: parsed,
      paymentMode,
      frequency,
      nextDueDate,
      endDate: cleanEnd || undefined,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
      active,
    });
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">
          {editingRule ? 'Edit Recurring Rule' : 'New Recurring Transaction'}
        </h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div className="mode-switcher">
        <button
          type="button"
          className={`mode-btn ${!isEarn ? 'active-expense' : ''}`}
          onClick={() => {
            hapticTap();
            setType('expense');
            const expCats = getExpenseCategories(customCategories);
            if (!expCats.some((c) => c.id === category)) setCategory(expCats[0]?.id || 'Rent');
          }}
        >
          Expense (-₹)
        </button>
        <button
          type="button"
          className={`mode-btn ${isEarn ? 'active-earning' : ''}`}
          onClick={() => {
            hapticTap();
            setType('earning');
            const earnCats = getEarningCategories(customCategories);
            if (!earnCats.some((c) => c.id === category))
              setCategory(earnCats[0]?.id || 'Customer');
          }}
        >
          Earning (+₹)
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="rec-amount-input">
            Amount (₹)
          </label>
          <input
            type="text"
            id="rec-amount-input"
            className="form-control"
            inputMode="decimal"
            placeholder="e.g., 8500"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="rec-freq-input">
            Frequency
          </label>
          <select
            id="rec-freq-input"
            className="form-control"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="form-label" htmlFor="rec-cat-input">
            Category
          </label>
          <select
            id="rec-cat-input"
            className="form-control"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {!hasCurrentCat && category && (
              <option value={category}>{category} (Plain label)</option>
            )}
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="rec-date-input">
            Next Auto-Log Date
          </label>
          <input
            type="date"
            id="rec-date-input"
            className="form-control"
            value={nextDueDate}
            onChange={(e) => setNextDueDate(e.target.value)}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="form-label mb-1" htmlFor="rec-end-date-input">
            End Date (Optional — blank repeats forever)
          </label>
          {endDate && (
            <button
              type="button"
              className="text-[11px] font-bold text-[var(--accent)]"
              onClick={() => {
                hapticTap();
                setEndDate('');
              }}
            >
              Clear
            </button>
          )}
        </div>
        <input
          type="date"
          id="rec-end-date-input"
          className="form-control"
          min={nextDueDate}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </div>

      {/* Live Upcoming Schedule Preview */}
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-2.5 text-[11.5px]">
        <div className="flex items-center justify-between font-extrabold text-[var(--text-secondary)]">
          <span>Upcoming Schedule Preview</span>
          {schedulePreview.totalRemainingUntilEnd !== null && (
            <span className="text-[var(--accent)]">
              {schedulePreview.totalRemainingUntilEnd}{' '}
              {schedulePreview.totalRemainingUntilEnd === 1 ? 'run' : 'runs'} total
            </span>
          )}
        </div>
        {schedulePreview.isEnded ? (
          <div className="mt-1 text-[var(--expense)]">
            End date is before next due date — adjust dates to schedule runs.
          </div>
        ) : schedulePreview.dates.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {schedulePreview.dates.map((d) => (
              <span
                key={d}
                className="rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]"
              >
                {formatDisplayDate(d)}
              </span>
            ))}
            {!schedulePreview.truncatedByEndDate && (
              <span className="self-center text-[11px] font-semibold text-[var(--text-muted)]">
                …
              </span>
            )}
          </div>
        ) : (
          <div className="mt-1 text-[var(--text-muted)]">Choose a valid next due date to preview.</div>
        )}
      </div>

      <div>
        <label className="form-label">Payment Mode</label>
        <div className="paymode-row mt-0">
          {(['UPI', 'Cash', 'Bank'] as PaymentMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`paymode-pill ${paymentMode === m ? 'active' : ''}`}
              onClick={() => {
                hapticTap();
                setPaymentMode(m);
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="form-label" htmlFor="rec-note-input">
          Label / Note
        </label>
        <input
          type="text"
          id="rec-note-input"
          className="form-control"
          maxLength={80}
          placeholder="e.g., House Rent, Broadband, Netflix..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <label className="tod-toggle-row">
        <span>Active (auto-add entries when due)</span>
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
      </label>

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="action-btn-full btn-indigo" onClick={handleSave}>
          Save Rule
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// 13. REUSABLE DESTRUCTIVE CONFIRMATION MODAL (C1)
// =========================================================
export const ConfirmActionModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  detail?: string;
  confirmLabel: string;
  danger?: boolean;
  requireTypedConfirm?: string;
  autoBackupNotice?: boolean;
  hasSessionPassphrase?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  onConfirm: (result: ConfirmActionResult) => void | Promise<void>;
  onClose: () => void;
}> = ({
  open,
  title,
  message,
  detail,
  confirmLabel,
  danger = true,
  requireTypedConfirm,
  autoBackupNotice = false,
  hasSessionPassphrase = false,
  secondaryLabel,
  onSecondary,
  onConfirm,
  onClose,
}) => {
  const [typedText, setTypedText] = useState('');
  const [downloadBackup, setDownloadBackup] = useState(true);
  const [backupChoice, setBackupChoice] = useState<'encrypted' | 'plaintext'>('plaintext');
  const [inlinePassphrase, setInlinePassphrase] = useState('');
  const [busy, setBusy] = useState(false);

  const cryptoSupported = isWebCryptoAvailable();

  useEffect(() => {
    if (open) {
      setTypedText('');
      setDownloadBackup(true);
      setBackupChoice(hasSessionPassphrase && cryptoSupported ? 'encrypted' : 'plaintext');
      setInlinePassphrase('');
      setBusy(false);
    }
  }, [open, title, message, hasSessionPassphrase, cryptoSupported]);

  const normalizedRequired = (requireTypedConfirm || '').trim().toUpperCase();
  const typedValid =
    !normalizedRequired || typedText.trim().toUpperCase() === normalizedRequired;

  const effectiveBackupMode: PreDeleteBackupMode = !autoBackupNotice || !downloadBackup
    ? 'none'
    : backupChoice;

  const needsInlinePassphrase =
    effectiveBackupMode === 'encrypted' && !hasSessionPassphrase;
  const inlinePassValid =
    !needsInlinePassphrase || inlinePassphrase.length >= MIN_BACKUP_PASSPHRASE_LEN;

  const isConfirmAllowed = typedValid && inlinePassValid && !busy;

  const dynamicConfirmLabel = !autoBackupNotice
    ? confirmLabel
    : effectiveBackupMode === 'none'
      ? confirmLabel.replace(/^Backup\s*&\s*/i, '')
      : effectiveBackupMode === 'encrypted'
        ? confirmLabel.replace(/^Backup/i, 'Encrypt Backup')
        : confirmLabel;

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">{title}</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <p className="m-0 text-[13px] leading-relaxed text-[var(--text-primary)]">{message}</p>

      {detail && (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
          {detail}
        </div>
      )}

      {autoBackupNotice && (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-[11.5px] leading-snug text-[var(--text-secondary)]">
          <label className="flex cursor-pointer items-center gap-2 font-extrabold text-[var(--text-primary)]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--accent)]"
              checked={downloadBackup}
              onChange={(e) => {
                hapticTap();
                setDownloadBackup(e.target.checked);
              }}
            />
            <span>Download safety backup before deleting (optional)</span>
          </label>

          {downloadBackup ? (
            <div className="mt-2.5 flex flex-col gap-2">
              {cryptoSupported && (
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 py-2">
                  <input
                    type="radio"
                    name="confirm-backup-mode"
                    className="mt-0.5 accent-[var(--accent)]"
                    checked={backupChoice === 'encrypted'}
                    onChange={() => {
                      hapticTap();
                      setBackupChoice('encrypted');
                    }}
                  />
                  <span>
                    <strong className="text-[var(--earning)]">
                      Use encrypted auto-backup (AES-GCM)
                    </strong>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {hasSessionPassphrase
                        ? 'Uses your active in-memory session passphrase (never saved to storage).'
                        : `Enter a passphrase (min ${MIN_BACKUP_PASSPHRASE_LEN} chars) below to encrypt the backup.`}
                    </span>
                  </span>
                </label>
              )}

              {backupChoice === 'encrypted' && !hasSessionPassphrase && (
                <input
                  type="password"
                  className="form-control form-control-sm"
                  autoComplete="new-password"
                  placeholder={`Passphrase (min ${MIN_BACKUP_PASSPHRASE_LEN} characters)`}
                  value={inlinePassphrase}
                  onChange={(e) => setInlinePassphrase(e.target.value)}
                />
              )}

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2">
                <input
                  type="radio"
                  name="confirm-backup-mode"
                  className="mt-0.5 accent-[var(--accent)]"
                  checked={backupChoice === 'plaintext'}
                  onChange={() => {
                    hapticTap();
                    setBackupChoice('plaintext');
                  }}
                />
                <span>
                  <strong className="text-amber-700 dark:text-amber-300">
                    Plaintext JSON backup (unencrypted)
                  </strong>
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    Downloads a readable, unencrypted .json file to your device before deleting.
                  </span>
                </span>
              </label>
            </div>
          ) : (
            <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              No backup file will be downloaded before this delete runs.
            </div>
          )}
        </div>
      )}

      {normalizedRequired && (
        <div>
          <label className="form-label" htmlFor="confirm-typed-input">
            Type <strong className="text-[var(--expense)]">{normalizedRequired}</strong> to confirm
          </label>
          <input
            id="confirm-typed-input"
            type="text"
            className="form-control"
            autoComplete="off"
            spellCheck={false}
            placeholder={`Type ${normalizedRequired} here`}
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
          />
        </div>
      )}

      {secondaryLabel && onSecondary && (
        <button
          type="button"
          className="action-btn-full btn-subtle"
          onClick={() => {
            hapticTap();
            onSecondary();
          }}
        >
          {secondaryLabel}
        </button>
      )}

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          disabled={!isConfirmAllowed}
          className={`action-btn-full ${
            danger ? 'bg-[var(--expense)] text-white' : 'btn-indigo'
          } ${!isConfirmAllowed ? 'cursor-not-allowed opacity-45' : ''}`}
          onClick={async () => {
            if (!isConfirmAllowed) return;
            hapticTap();
            setBusy(true);
            try {
              await onConfirm({
                backupMode: effectiveBackupMode,
                passphrase: needsInlinePassphrase ? inlinePassphrase : undefined,
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Working…' : dynamicConfirmLabel}
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// 14. QUARANTINED CORRUPT STORAGE INSPECTOR & RECOVERY (C2)
// =========================================================
function formatByteSize(raw: string): string {
  const bytes = new Blob([raw || '']).size;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB (${bytes.toLocaleString('en-IN')} B)`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export const QuarantineModal: React.FC<{
  open: boolean;
  items: QuarantineEntry[];
  onTryRepair: (item: QuarantineEntry) => void;
  onDownloadRaw: (item: QuarantineEntry) => void;
  onDiscardKey: (item: QuarantineEntry) => void;
  onClose: () => void;
}> = ({open, items, onTryRepair, onDownloadRaw, onDiscardKey, onClose}) => {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Quarantined Storage Data</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <p className="m-0 text-[12px] leading-relaxed text-[var(--text-muted)]">
        Corrupted storage keys are isolated and locked here so normal saves or JSON exports never
        overwrite them. Restore a key directly, download the raw payload, or discard &amp; unlock
        after verifying.
      </p>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 text-center text-[12.5px] text-[var(--text-secondary)]">
          No quarantined or corrupted storage keys found.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const isExpanded = Boolean(expandedKeys[item.key]);
            const sizeLabel = formatByteSize(item.raw);
            const dateLabel = item.quarantinedAt
              ? new Date(item.quarantinedAt).toLocaleString('en-IN')
              : 'Unknown date';
            const rawPreview =
              !isExpanded && item.raw.length > 360
                ? `${item.raw.slice(0, 360)}…`
                : item.raw || '(empty raw payload)';
            return (
              <div
                key={item.key}
                className="rounded-2xl border border-amber-500/35 bg-[var(--bg-subtle)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-extrabold text-[var(--text-primary)]">
                      {item.label}
                    </div>
                    <div className="mt-0.5 break-all font-mono text-[10.5px] text-[var(--text-muted)]">
                      {item.key}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                      item.isActiveCorrupt
                        ? 'bg-[var(--expense-soft)] text-[var(--expense)]'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {isDroppedRowsQuarantineKey(item.key)
                      ? item.isActiveCorrupt
                        ? 'Dropped · Save Paused'
                        : 'Dropped Rows'
                      : item.isActiveCorrupt
                        ? 'Locked'
                        : 'Quarantined'}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 py-2 text-[11px]">
                  <div>
                    <span className="text-[var(--text-muted)]">Raw size: </span>
                    <strong className="text-[var(--text-primary)]">{sizeLabel}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Date: </span>
                    <strong className="text-[var(--text-primary)]">{dateLabel}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[var(--text-muted)]">Reason: </span>
                    <strong className="text-[var(--text-primary)]">{item.reason}</strong>
                  </div>
                </div>

                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-2 font-mono text-[10.5px] text-[var(--text-secondary)]">
                  {rawPreview}
                </pre>

                {item.raw.length > 360 && (
                  <button
                    type="button"
                    className="mt-1 text-[11px] font-bold text-[var(--accent)]"
                    onClick={() =>
                      setExpandedKeys((prev) => ({...prev, [item.key]: !prev[item.key]}))
                    }
                  >
                    {isExpanded ? 'Show less' : 'Show full raw payload'}
                  </button>
                )}

                {isDroppedRowsQuarantineKey(item.key) ? (
                  <>
                    <p className="mt-2 mb-0 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                      These rows failed validation and cannot be restored as-is. Download Raw to
                      inspect or fix invalid fields (e.g. dates or amounts), then re-import.
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <button
                        type="button"
                        className="action-btn-full action-btn-xs btn-indigo"
                        onClick={() => {
                          hapticTap();
                          onDownloadRaw(item);
                        }}
                      >
                        Download Raw
                      </button>
                      <button
                        type="button"
                        className="action-btn-full action-btn-xs btn-danger-soft"
                        onClick={() => {
                          hapticTap();
                          onDiscardKey(item);
                        }}
                      >
                        Discard &amp; Unlock
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    <button
                      type="button"
                      className="action-btn-full action-btn-xs btn-indigo"
                      onClick={() => {
                        hapticTap();
                        onTryRepair(item);
                      }}
                    >
                      Restore this key
                    </button>
                    <button
                      type="button"
                      className="action-btn-full action-btn-xs btn-subtle"
                      onClick={() => {
                        hapticTap();
                        onDownloadRaw(item);
                      }}
                    >
                      Download Raw
                    </button>
                    <button
                      type="button"
                      className="action-btn-full action-btn-xs btn-danger-soft"
                      onClick={() => {
                        hapticTap();
                        onDiscardKey(item);
                      }}
                    >
                      Discard &amp; Unlock
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
        Close
      </button>
    </ModalFrame>
  );
};

// =========================================================
// 15. IMPORT PREVIEW & CONFLICT STRATEGY MODAL (C3)
// =========================================================
export const ImportPreviewModal: React.FC<{
  open: boolean;
  preview: PendingImportPreview | null;
  corruptedCount: number;
  onConfirm: (mode: ImportConflictMode) => void;
  onClose: () => void;
}> = ({open, preview, corruptedCount, onConfirm, onClose}) => {
  const [mode, setMode] = useState<ImportConflictMode>('merge-update');

  useEffect(() => {
    if (open && preview) {
      setMode('merge-update');
    }
  }, [open, preview]);

  if (!open || !preview) return null;

  const canReplace = preview.format === 'json' && !preview.isBareArray;
  const totalNew =
    preview.newEntries +
    preview.newTrash +
    preview.newLoans +
    preview.newInvestments +
    preview.newRecurring +
    preview.newCats +
    preview.newGoals;
  const totalConflicts =
    preview.updatedEntries +
    preview.updatedTrash +
    preview.updatedLoans +
    preview.updatedInvestments +
    preview.updatedRecurring;

  const fingerprintDeduped = preview.fingerprintDeduped || 0;
  // Rows that will be dropped under the selected mode
  const effectiveDroppedCount =
    mode === 'merge-keep'
      ? preview.droppedRows + preview.skippedDuplicates + fingerprintDeduped + totalConflicts
      : mode === 'merge-update'
        ? preview.droppedRows + preview.skippedDuplicates + fingerprintDeduped
        : preview.droppedRows;

  const formatLabel =
    preview.format === 'csv'
      ? 'CSV Spreadsheet'
      : preview.isBareArray
        ? 'JSON Entries Array'
        : 'Full JSON Backup';

  const collectionRows: Array<{label: string; incoming: number; detail: string}> = [];
  if (preview.incomingEntries > 0) {
    collectionRows.push({
      label: 'Active Transactions',
      incoming: preview.incomingEntries,
      detail: `${preview.newEntries} new${preview.updatedEntries > 0 ? ` • ${preview.updatedEntries} conflicts` : ''}`,
    });
  }
  if (preview.incomingTrash > 0) {
    collectionRows.push({
      label: 'Trash Bin',
      incoming: preview.incomingTrash,
      detail: `${preview.newTrash} new${preview.updatedTrash > 0 ? ` • ${preview.updatedTrash} conflicts` : ''}`,
    });
  }
  if (preview.incomingLoans > 0) {
    collectionRows.push({
      label: 'Borrow / Lend',
      incoming: preview.incomingLoans,
      detail: `${preview.newLoans} new${preview.updatedLoans > 0 ? ` • ${preview.updatedLoans} conflicts` : ''}`,
    });
  }
  if (preview.incomingInvestments > 0) {
    collectionRows.push({
      label: 'Investments',
      incoming: preview.incomingInvestments,
      detail: `${preview.newInvestments} new${preview.updatedInvestments > 0 ? ` • ${preview.updatedInvestments} conflicts` : ''}`,
    });
  }
  if (preview.incomingRecurring > 0) {
    collectionRows.push({
      label: 'Recurring Rules',
      incoming: preview.incomingRecurring,
      detail: `${preview.newRecurring} new${preview.updatedRecurring > 0 ? ` • ${preview.updatedRecurring} conflicts` : ''}`,
    });
  }
  if (preview.incomingCats > 0) {
    collectionRows.push({
      label: 'Custom Categories',
      incoming: preview.incomingCats,
      detail: `${preview.newCats} new`,
    });
  }
  if (preview.incomingGoals > 0) {
    collectionRows.push({
      label: 'Category Goals',
      incoming: preview.incomingGoals,
      detail: `${preview.newGoals} changed`,
    });
  }
  if (preview.incomingBills > 0) {
    collectionRows.push({
      label: 'Fixed Bills',
      incoming: preview.incomingBills,
      detail: `${preview.incomingBills} in file`,
    });
  }
  if (preview.incomingPresets > 0) {
    collectionRows.push({
      label: 'Quick-Add Chips',
      incoming: preview.incomingPresets,
      detail: `${preview.incomingPresets} in file`,
    });
  }

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Import Preview</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <strong className="truncate text-[var(--text-primary)]">{preview.fileName}</strong>
          <span className="shrink-0 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-extrabold text-[var(--accent)]">
            {formatLabel}
          </span>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-[var(--bg-card)] p-2">
            <div className="text-[15px] font-black text-[var(--earning)]">{totalNew}</div>
            <div className="text-[10.5px] text-[var(--text-muted)]">New Items</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-card)] p-2">
            <div className="text-[15px] font-black text-[var(--accent)]">{totalConflicts}</div>
            <div className="text-[10.5px] text-[var(--text-muted)]">ID Conflicts</div>
          </div>
          <div className="rounded-lg bg-[var(--bg-card)] p-2">
            <div
              className={`text-[15px] font-black ${
                effectiveDroppedCount > 0 ? 'text-[var(--expense)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {effectiveDroppedCount}
            </div>
            <div className="text-[10.5px] text-[var(--text-muted)]">Will Drop / Skip</div>
          </div>
        </div>

        {collectionRows.length > 0 && (
          <div className="mt-2.5 space-y-1 border-t border-[var(--border-color)] pt-2 text-[11.5px]">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Counts by Collection
            </div>
            {collectionRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">
                  {row.label} ({row.incoming})
                </span>
                <strong className="text-[var(--text-primary)]">{row.detail}</strong>
              </div>
            ))}
          </div>
        )}

        {(preview.droppedRows > 0 || preview.skippedDuplicates > 0 || fingerprintDeduped > 0) && (
          <div className="mt-2 border-t border-[var(--border-color)] pt-2 text-[11px] text-[var(--text-secondary)]">
            <strong className="text-[var(--expense)]">Rows that will be dropped / skipped:</strong>{' '}
            {[
              preview.droppedRows > 0 ? `${preview.droppedRows} invalid/malformed` : '',
              preview.skippedDuplicates > 0
                ? `${preview.skippedDuplicates} identical ID duplicate(s)`
                : '',
              fingerprintDeduped > 0
                ? `${fingerprintDeduped} no-ID row(s) fingerprint-deduped`
                : '',
              mode === 'merge-keep' && totalConflicts > 0
                ? `${totalConflicts} same-ID edit(s) ignored under Merge & Keep`
                : '',
            ]
              .filter(Boolean)
              .join(' • ')}
            {preview.droppedReasons.length > 0 && (
              <ul className="mt-1 mb-0 list-disc pl-4 text-[10.5px] text-[var(--text-muted)]">
                {preview.droppedReasons.slice(0, 6).map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {(preview.truncatedNotesCount || 0) > 0 && (
          <div className="mt-2 border-t border-[var(--border-color)] pt-2 text-[11px] text-amber-700 dark:text-amber-300">
            <strong>Long notes truncated:</strong> {preview.truncatedNotesCount}{' '}
            {preview.truncatedNotesCount === 1 ? 'note' : 'notes'} exceed {MAX_NOTE_LENGTH}{' '}
            characters and will be shortened to {MAX_NOTE_LENGTH} characters on import.
          </div>
        )}

        {(preview.goalRemapCollisions || 0) > 0 && (
          <div className="mt-2 border-t border-[var(--border-color)] pt-2 text-[11px] text-amber-700 dark:text-amber-300">
            <strong>Goal remap collision:</strong> {preview.goalRemapCollisions}{' '}
            plain-label {preview.goalRemapCollisions === 1 ? 'goal matches' : 'goals match'} a
            re-created category that already has a goal. The larger goal will be kept and the
            superseded goal will be archived in Quarantine.
          </div>
        )}

        {preview.includesSettings.length > 0 && (
          <div className="mt-2 border-t border-[var(--border-color)] pt-2 text-[11px] text-[var(--text-secondary)]">
            <strong>Settings included:</strong> {preview.includesSettings.join(', ')}
          </div>
        )}
      </div>

      {(corruptedCount > 0 || preview.quarantinedKeysInBackup > 0) && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
          {corruptedCount > 0 && (
            <div>
              <strong>Quarantine protection active:</strong> Importing only unlocks quarantined keys
              actually covered by this file ({preview.coveredStorageKeys.length} covered). Uncovered
              corrupted keys remain safely quarantined.
            </div>
          )}
          {preview.quarantinedKeysInBackup > 0 && (
            <div className="mt-1">
              This backup file also carries{' '}
              <strong>{preview.quarantinedKeysInBackup}</strong> archived quarantined raw{' '}
              {preview.quarantinedKeysInBackup === 1 ? 'payload' : 'payloads'}.
            </div>
          )}
        </div>
      )}

      <div>
        <label className="form-label">Import Mode (Merge vs Replace All)</label>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className={`rounded-xl border p-2.5 text-left transition ${
              mode === 'merge-update'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-color)] bg-[var(--bg-subtle)]'
            }`}
            onClick={() => {
              hapticTap();
              setMode('merge-update');
            }}
          >
            <div className="flex items-center justify-between text-[12.5px] font-extrabold text-[var(--text-primary)]">
              <span>Merge &amp; Update Conflicts (Recommended)</span>
              {mode === 'merge-update' && <span className="text-[var(--accent)]">✓</span>}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Adds all new items and updates existing same-ID records with edits from the backup.
            </div>
          </button>

          <button
            type="button"
            className={`rounded-xl border p-2.5 text-left transition ${
              mode === 'merge-keep'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-color)] bg-[var(--bg-subtle)]'
            }`}
            onClick={() => {
              hapticTap();
              setMode('merge-keep');
            }}
          >
            <div className="flex items-center justify-between text-[12.5px] font-extrabold text-[var(--text-primary)]">
              <span>Merge &amp; Keep Local</span>
              {mode === 'merge-keep' && <span className="text-[var(--accent)]">✓</span>}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Adds only new IDs; keeps your existing local records on any ID conflict.
            </div>
          </button>

          {canReplace && (
            <button
              type="button"
              className={`rounded-xl border p-2.5 text-left transition ${
                mode === 'replace'
                  ? 'border-[var(--expense)] bg-[var(--expense-soft)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-subtle)]'
              }`}
              onClick={() => {
                hapticTap();
                setMode('replace');
              }}
            >
              <div className="flex items-center justify-between text-[12.5px] font-extrabold text-[var(--text-primary)]">
                <span>Replace All</span>
                {mode === 'replace' && <span className="text-[var(--expense)]">✓</span>}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Replaces your current collections with the exact data in this JSON backup.
              </div>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
        <strong className="text-[var(--earning)]">Pre-import auto-backup:</strong> Your current data
        will automatically download as a JSON backup first, and you can also tap{' '}
        <strong>UNDO</strong> within 25 seconds.
      </div>

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`action-btn-full ${
            mode === 'replace' ? 'bg-[var(--expense)] text-white' : 'btn-indigo'
          }`}
          onClick={() => {
            hapticTap();
            onConfirm(mode);
          }}
        >
          {mode === 'replace' ? 'Backup & Replace All' : 'Backup & Merge'}
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// 16. RECORD PARTIAL / FULL LOAN PAYMENT MODAL
// =========================================================
export const LoanPaymentModal: React.FC<{
  loan: LoanRecord | null;
  privacyHidden: boolean;
  onClose: () => void;
  onRecord: (data: {
    loanId: string;
    amount: number;
    date: string;
    mode: PaymentMode;
    note: string;
  }) => void;
  onWarn: (msg: string) => void;
}> = ({loan, privacyHidden, onClose, onRecord, onWarn}) => {
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [mode, setMode] = useState<PaymentMode>('UPI');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (loan) {
      setAmountText(String(loan.pendingAmount));
      setDate(getTodayStr());
      setMode('UPI');
      setNote('');
    }
  }, [loan]);

  const pending = Math.max(0, Number(loan?.pendingAmount) || 0);
  const entered = parseFloat(amountText) || 0;
  const afterPayment = Math.max(0, Math.round((pending - entered) * 100) / 100);

  const handleSave = () => {
    if (!loan) return;
    const val = parseFloat(amountText.trim());
    if (!Number.isFinite(val) || val <= 0) {
      onWarn('Enter a valid payment amount greater than ₹0');
      return;
    }
    if (val > pending + 0.005) {
      onWarn(`Payment cannot exceed remaining pending amount (${formatCurrency(pending, false)})`);
      return;
    }
    onRecord({
      loanId: loan.id,
      amount: Math.min(pending, Math.round(val * 100) / 100),
      date: date || getTodayStr(),
      mode,
      note: note.trim(),
    });
  };

  return (
    <ModalFrame open={Boolean(loan)} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Record Loan Payment</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      {loan && (
        <>
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] tabular-nums">
            <div className="font-extrabold text-[var(--text-primary)]">
              {loan.personName}{' '}
              <span className="font-semibold text-[var(--text-muted)]">
                ({loan.direction === 'lend' ? 'Repaying you' : 'You are repaying'})
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11.5px] text-[var(--text-secondary)]">
              <span>Pending: {formatCurrency(pending, privacyHidden)}</span>
              <span>
                After payment: <strong>{formatCurrency(afterPayment, privacyHidden)}</strong>
              </span>
            </div>
          </div>

          <div>
            <label className="form-label" htmlFor="loan-pay-amount">
              Payment Amount (₹)
            </label>
            <input
              type="number"
              id="loan-pay-amount"
              className="form-control"
              inputMode="decimal"
              min="0.01"
              max={pending}
              step="any"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {[
                {label: '25%', frac: 0.25},
                {label: '50%', frac: 0.5},
                {label: 'Full Remaining', frac: 1},
              ].map((chip) => {
                const v = Math.round(pending * chip.frac * 100) / 100;
                if (v <= 0) return null;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    className="loan-mini-btn"
                    onClick={() => {
                      hapticTap();
                      setAmountText(String(v));
                    }}
                  >
                    {chip.label} ({formatCurrency(v, privacyHidden)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="form-label" htmlFor="loan-pay-date">
                Payment Date
              </label>
              <input
                type="date"
                id="loan-pay-date"
                className="form-control"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Mode</label>
              <div className="paymode-row mt-0">
                {(['UPI', 'Cash', 'Bank'] as PaymentMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`paymode-pill !px-2 ${mode === m ? 'active' : ''}`}
                    onClick={() => {
                      hapticTap();
                      setMode(m);
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="form-label" htmlFor="loan-pay-note">
              Note (Optional)
            </label>
            <input
              type="text"
              id="loan-pay-note"
              className="form-control"
              maxLength={80}
              placeholder="e.g., First installment via GPay"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="mt-1 grid grid-cols-2 gap-2.5">
            <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="action-btn-full btn-green" onClick={handleSave}>
              Save Payment
            </button>
          </div>
        </>
      )}
    </ModalFrame>
  );
};

// =========================================================
// 17. ENCRYPTED BACKUP EXPORT MODAL (AES-256-GCM)
// =========================================================
export const EncryptedExportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onExport: (passphrase: string) => Promise<void>;
  onWarn: (msg: string) => void;
}> = ({open, onClose, onExport, onWarn}) => {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPassphrase('');
      setConfirmPass('');
      setShowPass(false);
      setBusy(false);
    }
  }, [open]);

  const cryptoSupported = isWebCryptoAvailable();

  const handleSubmit = async () => {
    if (!cryptoSupported) {
      onWarn('Web Crypto (AES-GCM) is unavailable in this insecure context.');
      return;
    }
    if (passphrase.length < MIN_BACKUP_PASSPHRASE_LEN) {
      onWarn(`Use a passphrase with at least ${MIN_BACKUP_PASSPHRASE_LEN} characters.`);
      return;
    }
    if (passphrase !== confirmPass) {
      onWarn('Passphrases do not match.');
      return;
    }
    setBusy(true);
    try {
      await onExport(passphrase);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Encrypted Backup (AES-GCM)</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <p className="m-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">
        Encrypts your entire backup on-device using <strong>AES-256-GCM</strong> with a key derived
        from your passphrase via <strong>PBKDF2-SHA256</strong> (250,000 iterations).
      </p>

      {!cryptoSupported && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
          Browser Web Crypto is unavailable on insecure HTTP origins. Open over HTTPS or localhost.
        </div>
      )}

      <div>
        <label className="form-label" htmlFor="enc-pass-input">
          Passphrase (min {MIN_BACKUP_PASSPHRASE_LEN} characters)
        </label>
        <input
          type={showPass ? 'text' : 'password'}
          id="enc-pass-input"
          className="form-control"
          autoComplete="new-password"
          placeholder={`Enter at least ${MIN_BACKUP_PASSPHRASE_LEN} characters...`}
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
        />
      </div>

      <div>
        <label className="form-label" htmlFor="enc-pass-confirm">
          Confirm Passphrase
        </label>
        <input
          type={showPass ? 'text' : 'password'}
          id="enc-pass-confirm"
          className="form-control"
          autoComplete="new-password"
          placeholder="Re-enter passphrase..."
          value={confirmPass}
          onChange={(e) => setConfirmPass(e.target.value)}
        />
      </div>

      <label className="tod-toggle-row">
        <span>Show passphrase</span>
        <input
          type="checkbox"
          checked={showPass}
          onChange={(e) => setShowPass(e.target.checked)}
        />
      </label>

      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
        <strong className="text-[var(--expense)]">Important:</strong> If you forget this passphrase,
        the backup cannot be recovered. Your passphrase is never saved to localStorage.
      </div>

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="action-btn-full btn-indigo"
          disabled={busy || !cryptoSupported}
          onClick={handleSubmit}
        >
          {busy ? 'Encrypting…' : 'Encrypt & Download'}
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// 18. DECRYPT ENCRYPTED BACKUP MODAL
// =========================================================
export const DecryptImportModal: React.FC<{
  open: boolean;
  fileName: string;
  warningText?: string | null;
  blockedReason?: string | null;
  errorText: string | null;
  busy: boolean;
  onClose: () => void;
  onDecrypt: (passphrase: string) => void;
}> = ({open, fileName, warningText, blockedReason, errorText, busy, onClose, onDecrypt}) => {
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    if (open) {
      setPassphrase('');
      setShowPass(false);
    }
  }, [open, fileName]);

  const isBlocked = Boolean(blockedReason);

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Decrypt Backup File</h3>
        <button type="button" className="modal-close" onClick={onClose}>
          &times;
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">{fileName}</strong> is encrypted with
        AES-256-GCM. Enter your passphrase to unlock and preview before importing.
      </div>

      {blockedReason && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12px] font-bold text-[var(--expense)]">
          {blockedReason}
        </div>
      )}

      {!blockedReason && warningText && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
          ⚠ {warningText}
        </div>
      )}

      {!isBlocked && (
        <>
          <div>
            <label className="form-label" htmlFor="dec-pass-input">
              Backup Passphrase
            </label>
            <input
              type={showPass ? 'text' : 'password'}
              id="dec-pass-input"
              className="form-control"
              autoComplete="current-password"
              placeholder="Enter passphrase..."
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && passphrase && !busy) {
                  onDecrypt(passphrase);
                }
              }}
            />
          </div>

          <label className="tod-toggle-row">
            <span>Show passphrase</span>
            <input
              type="checkbox"
              checked={showPass}
              onChange={(e) => setShowPass(e.target.checked)}
            />
          </label>
        </>
      )}

      {errorText && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12px] font-bold text-[var(--expense)]">
          {errorText}
        </div>
      )}

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button type="button" className="action-btn-full btn-subtle" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="action-btn-full btn-indigo"
          disabled={busy || !passphrase || isBlocked}
          onClick={() => onDecrypt(passphrase)}
        >
          {busy ? 'Decrypting…' : 'Unlock & Preview'}
        </button>
      </div>
    </ModalFrame>
  );
};

// =========================================================
// 19. DOWNLOAD & SHARE FRESH STANDALONE HTML APP MODAL
// =========================================================
export const ShareHtmlModal: React.FC<{
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onDownloadFreshHtml: () => void;
  onShareFreshHtml: () => void;
  onCopyWebLink: () => void;
  onDownloadGitHubPages?: () => void;
  onDownloadAndroidProject?: () => void;
}> = ({
  open,
  busy,
  onClose,
  onDownloadFreshHtml,
  onShareFreshHtml,
  onCopyWebLink,
  onDownloadGitHubPages,
  onDownloadAndroidProject,
}) => {
  const isAndroidWebView =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as {AndroidExport?: unknown}).AndroidExport);
  const [serverCaps, setServerCaps] = useState<ServerDownloadCapabilities>({
    standaloneHtml: false,
    androidProjectZip: false,
    githubPagesZip: false,
  });

  useEffect(() => {
    if (!open || isAndroidWebView) {
      setServerCaps({standaloneHtml: false, androidProjectZip: false, githubPagesZip: false});
      return;
    }
    let cancelled = false;
    checkServerDownloadCapabilities().then((caps) => {
      if (!cancelled) setServerCaps(caps);
    });
    return () => {
      cancelled = true;
    };
  }, [open, isAndroidWebView]);

  return (
    <ModalFrame open={open} onClose={onClose}>
      <div className="modal-head">
        <h3 className="modal-title">Download &amp; Share App</h3>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
          &times;
        </button>
      </div>

      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
        <strong className="text-[var(--earning)]">100% Clean &amp; Private Copy:</strong> The
        downloaded <code>daily_expense_record.html</code> file is a completely fresh offline app
        with <strong>zero personal transactions, balances, or loans</strong> inside. Anyone you
        share it with can open it directly in any browser without internet.
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          className="action-btn-full btn-indigo"
          disabled={busy}
          onClick={() => {
            hapticTap();
            onDownloadFreshHtml();
          }}
        >
          <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
            />
          </svg>
          <span>{busy ? 'Preparing Fresh HTML…' : 'Download Fresh HTML File'}</span>
        </button>

        <button
          type="button"
          className="action-btn-full btn-green"
          disabled={busy}
          onClick={() => {
            hapticTap();
            onShareFreshHtml();
          }}
        >
          <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
            />
          </svg>
          <span>{busy ? 'Preparing Share…' : 'Share Fresh HTML to Others'}</span>
        </button>

        {!isAndroidWebView && serverCaps.githubPagesZip && onDownloadGitHubPages && (
          <button
            type="button"
            className="action-btn-full btn-subtle"
            disabled={busy}
            onClick={() => {
              hapticTap();
              onDownloadGitHubPages();
            }}
          >
            <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span>Download GitHub Pages Site (.zip)</span>
          </button>
        )}

        {!isAndroidWebView && serverCaps.androidProjectZip && onDownloadAndroidProject && (
          <button
            type="button"
            className="action-btn-full btn-subtle"
            disabled={busy}
            onClick={() => {
              hapticTap();
              onDownloadAndroidProject();
            }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
              />
            </svg>
            <span>Download Android APK Project (.zip)</span>
          </button>
        )}

        {!isAndroidWebView && serverCaps.standaloneHtml && (
          <button
            type="button"
            className="action-btn-full btn-subtle"
            disabled={busy}
            onClick={() => {
              hapticTap();
              onCopyWebLink();
            }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"
              />
            </svg>
            <span>Copy Direct HTML Download Link</span>
          </button>
        )}
      </div>

      <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
        Close
      </button>
    </ModalFrame>
  );
};




