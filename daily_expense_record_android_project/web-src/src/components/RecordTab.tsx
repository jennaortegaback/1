import React, {RefObject, useMemo, useState} from 'react';
import {
  CustomCategory,
  EntryType,
  ExpenseEntry,
  FixedBill,
  PaymentMode,
  QuickPreset,
  RecurrenceFrequency,
} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  formatCurrency,
  formatMonthLabel,
  getCategoryMeta,
  getCurrentMonthKey,
  getEarningCategories,
  getExpenseCategories,
  getTodayStr,
  hasMathOperator,
  parseMathExpression,
} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';
import {PresetChip} from './PresetChip';

interface RecordTabProps {
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  quickPresets: QuickPreset[];
  fixedBills: FixedBill[];
  privacyHidden: boolean;
  entryType: EntryType;
  selectedCategory: string | null;
  selectedPaymentMode: PaymentMode;
  amountText: string;
  noteText: string;
  entryDate: string;
  smartPillLabel: string;
  amountInputRef: RefObject<HTMLInputElement | null>;
  amountCardRef: RefObject<HTMLElement | null>;
  onQuickLogPreset: (idx: number) => void;
  onOpenPresetModal: (idx: number) => void;
  onRepeatRecent: (entry: ExpenseEntry) => void;
  onSetEntryMode: (type: EntryType) => void;
  onSelectCategory: (catId: string) => void;
  onOpenCustomCatModal: () => void;
  onOpenSmartDefaultsModal: () => void;
  onAmountChange: (val: string) => void;
  onAmountBlur: () => void;
  onAmountFocus: () => void;
  onNoteChange: (val: string) => void;
  onDateChange: (val: string) => void;
  onResetDateToday: () => void;
  onSelectPaymentMode: (mode: PaymentMode) => void;
  recurringFrequency: RecurrenceFrequency | null;
  onSelectRecurringFrequency: (freq: RecurrenceFrequency | null) => void;
  onSaveEntry: () => void;
  onOpenBillModal: (billKey: string) => void;
  onToggleBillPaid: (billKey: string) => void;
}

export const RecordTab: React.FC<RecordTabProps> = ({
  entries,
  customCategories,
  quickPresets,
  fixedBills,
  privacyHidden,
  entryType,
  selectedCategory,
  selectedPaymentMode,
  amountText,
  noteText,
  entryDate,
  smartPillLabel,
  amountInputRef,
  amountCardRef,
  onQuickLogPreset,
  onOpenPresetModal,
  onRepeatRecent,
  onSetEntryMode,
  onSelectCategory,
  onOpenCustomCatModal,
  onOpenSmartDefaultsModal,
  onAmountChange,
  onAmountBlur,
  onAmountFocus,
  onNoteChange,
  onDateChange,
  onResetDateToday,
  onSelectPaymentMode,
  recurringFrequency,
  onSelectRecurringFrequency,
  onSaveEntry,
  onOpenBillModal,
  onToggleBillPaid,
}) => {
  const [fixedBillsCollapsed, setFixedBillsCollapsed] = useState(false);

  const isEarning = entryType === 'earning';
  const categories = useMemo(
    () =>
      isEarning
        ? getEarningCategories(customCategories)
        : getExpenseCategories(customCategories),
    [isEarning, customCategories]
  );

  const recentRepeats = useMemo(() => {
    const seen = new Set<string>();
    const unique: ExpenseEntry[] = [];
    for (const e of entries) {
      const sig = `${e.type}|${e.category}|${e.amount}|${e.paymentMode}|${e.note || ''}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        unique.push(e);
        if (unique.length >= 5) break;
      }
    }
    return unique;
  }, [entries]);

  const calcPreview = useMemo(() => {
    const trimmed = amountText.trim();
    if (!hasMathOperator(trimmed)) return null;
    const calc = parseMathExpression(trimmed);
    if (calc !== null && calc >= 0) return calc;
    return null;
  }, [amountText]);

  const evaluateMathInField = () => {
    const trimmed = amountText.trim();
    if (hasMathOperator(trimmed)) {
      const calc = parseMathExpression(trimmed);
      if (calc !== null && calc > 0) {
        onAmountChange(String(calc));
      }
    }
  };

  const insertCalcOp = (op: string) => {
    if (!amountText && op !== '-') {
      amountInputRef.current?.focus();
      return;
    }
    if (/[+\-*/]$/.test(amountText)) {
      onAmountChange(amountText.slice(0, -1) + op);
    } else {
      onAmountChange(amountText + op);
    }
    amountInputRef.current?.focus();
  };

  const addQuickAmount = (delta: number) => {
    let base = 0;
    const trimmed = amountText.trim();
    if (hasMathOperator(trimmed)) {
      const calc = parseMathExpression(trimmed);
      base = calc !== null && calc > 0 ? calc : 0;
    } else {
      base = parseFloat(trimmed) || 0;
    }
    onAmountChange(String(Math.round((base + delta) * 100) / 100));
    amountInputRef.current?.focus();
  };

  const isBackdated = Boolean(entryDate && entryDate !== getTodayStr());
  const selectedMeta = selectedCategory
    ? getCategoryMeta(selectedCategory, customCategories, entryType)
    : null;
  const currentYM = getCurrentMonthKey();

  return (
    <div className="flex flex-col gap-[13px]">
      {/* Quick-Add Preset Chips */}
      <section className="card">
        <div className="section-head">
          <h2 className="section-title">1-Tap Quick Add</h2>
          <span className="hint-text">Tap to add • Hold to edit</span>
        </div>
        <div className="preset-row">
          {quickPresets.map((p, idx) => (
            <PresetChip
              key={p.id || idx}
              preset={p}
              privacyHidden={privacyHidden}
              onQuickLog={() => onQuickLogPreset(idx)}
              onLongPressEdit={() => onOpenPresetModal(idx)}
            />
          ))}
        </div>
      </section>

      {/* Recent Repeats ("Again?") */}
      {recentRepeats.length > 0 && (
        <section className="card">
          <div className="section-head">
            <h2 className="section-title">Again? (Tap to repeat)</h2>
            <span className="hint-text">Last 5 unique</span>
          </div>
          <div className="repeat-scroll">
            {recentRepeats.map((e) => {
              const meta = getCategoryMeta(e.category, customCategories, e.type);
              const sign = e.type === 'earning' ? '+' : '-';
              return (
                <button
                  key={e.id}
                  type="button"
                  className="repeat-card"
                  onClick={() => onRepeatRecent(e)}
                >
                  <span className="repeat-dot" style={{backgroundColor: meta.bar}} />
                  <div>
                    <div className="text-[12px] font-extrabold text-[var(--text-primary)]">
                      {meta.label}
                    </div>
                    <div
                      className="text-[11px] font-bold"
                      style={{
                        color: e.type === 'earning' ? 'var(--earning)' : 'var(--expense)',
                      }}
                    >
                      {sign}
                      {formatCurrency(e.amount, privacyHidden)} •{' '}
                      <span className="font-semibold text-[var(--text-muted)]">
                        {e.paymentMode || 'UPI'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Mode Switcher */}
      <div className="mode-switcher">
        <button
          type="button"
          className={`mode-btn ${!isEarning ? 'active-expense' : ''}`}
          onClick={() => onSetEntryMode('expense')}
        >
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
          </svg>
          <span>Expense (-₹)</span>
        </button>
        <button
          type="button"
          className={`mode-btn ${isEarning ? 'active-earning' : ''}`}
          onClick={() => onSetEntryMode('earning')}
        >
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18" />
          </svg>
          <span>Earning (+₹)</span>
        </button>
      </div>

      {/* Step 1: Category Grid */}
      <section className="card">
        <div className="section-head">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="section-title">{isEarning ? '1. Earning Source' : '1. Category'}</h2>
            {!isEarning && (
              <button
                type="button"
                className="badge-pill smart"
                onClick={onOpenSmartDefaultsModal}
                aria-label="Configure Time-of-Day Smart Defaults"
                title="Tap to edit Morning, Afternoon & Evening defaults"
              >
                {smartPillLabel}
              </button>
            )}
          </div>
          <span
            className={`badge-pill ${
              selectedMeta ? (isEarning ? 'earn' : 'exp') : ''
            }`}
          >
            {selectedMeta ? selectedMeta.label : 'None selected'}
          </span>
        </div>

        <div className={isEarning ? 'cat-grid-earning' : 'cat-grid-expense'}>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const selClass = isSelected
              ? isEarning
                ? 'selected-earning'
                : 'selected-expense'
              : '';
            return (
              <button
                key={cat.id}
                type="button"
                className={`cat-btn ${selClass}`}
                onClick={() => {
                  onSelectCategory(cat.id);
                  amountInputRef.current?.focus();
                }}
              >
                <div className={`cat-icon-wrap ${cat.tint}`}>
                  <CategoryIcon id={cat.id} />
                </div>
                <span className="cat-label">{cat.label}</span>
              </button>
            );
          })}
          {selectedCategory &&
            selectedMeta &&
            !categories.some((c) => c.id === selectedCategory) && (
              <button
                key={`plain-${selectedCategory}`}
                type="button"
                className={`cat-btn ${isEarning ? 'selected-earning' : 'selected-expense'}`}
                onClick={() => {
                  onSelectCategory(selectedCategory);
                  amountInputRef.current?.focus();
                }}
                title={`${selectedMeta.label} (Plain label)`}
              >
                <div className={`cat-icon-wrap ${selectedMeta.tint}`}>
                  <CategoryIcon id={selectedCategory} />
                </div>
                <span className="cat-label">{selectedMeta.label}</span>
                <span className="text-[9px] font-bold leading-none text-[var(--text-muted)]">
                  Plain label
                </span>
              </button>
            )}
          <button
            type="button"
            className="cat-btn add-cat-btn"
            onClick={onOpenCustomCatModal}
          >
            <div className="cat-icon-wrap bg-[var(--accent-soft)] text-[var(--accent)]">
              <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </div>
            <span className="cat-label text-[var(--accent)]">+ Add</span>
          </button>
        </div>
      </section>

      {/* Step 2: Amount with Built-in Safe Calculator */}
      <section ref={amountCardRef} className="card">
        <div className="section-head">
          <h2 className="section-title">2. Amount (Math Supported)</h2>
          <div className="date-controls-wrap">
            <label className={`date-chip ${isBackdated ? 'backdated' : ''}`}>
              <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
                />
              </svg>
              <input
                type="date"
                value={entryDate}
                aria-label="Entry Date"
                onChange={(e) => onDateChange(e.target.value)}
              />
            </label>
            {isBackdated && (
              <button
                type="button"
                className="date-today-btn"
                onClick={onResetDateToday}
                title="Reset date back to Today"
              >
                Today
              </button>
            )}
          </div>
        </div>

        <div className={`amount-box ${isEarning ? 'earn-mode' : 'exp-mode'}`}>
          <span className={`amount-prefix ${isEarning ? 'earn' : 'exp'}`}>
            {isEarning ? '+₹' : '-₹'}
          </span>
          <input
            ref={amountInputRef}
            type="text"
            className="amount-field"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0 or 120+80"
            value={amountText}
            onChange={(e) => onAmountChange(e.target.value)}
            onFocus={onAmountFocus}
            onBlur={() => {
              evaluateMathInField();
              onAmountBlur();
            }}
            onKeyDown={(e) => {
              if (e.key === '=') {
                e.preventDefault();
                evaluateMathInField();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                evaluateMathInField();
                onSaveEntry();
              }
            }}
          />
          {calcPreview !== null && (
            <span className="calc-preview-badge">
              = ₹{calcPreview.toLocaleString('en-IN', {maximumFractionDigits: 2})}
            </span>
          )}
          <button
            type="button"
            className="clear-amt-btn"
            aria-label="Clear Amount"
            onClick={() => {
              onAmountChange('');
              amountInputRef.current?.focus();
            }}
          >
            &times;
          </button>
        </div>

        {/* Compact Calculator Operator Helpers */}
        <div className="calc-ops-grid">
          <button type="button" className="calc-op-btn" onClick={() => insertCalcOp('+')}>
            +
          </button>
          <button type="button" className="calc-op-btn" onClick={() => insertCalcOp('-')}>
            −
          </button>
          <button type="button" className="calc-op-btn" onClick={() => insertCalcOp('*')}>
            ×
          </button>
          <button type="button" className="calc-op-btn" onClick={() => insertCalcOp('/')}>
            ÷
          </button>
          <button type="button" className="calc-op-btn eq" onClick={evaluateMathInField}>
            =
          </button>
        </div>

        {/* Quick-Add Chips */}
        <div className="quick-chips-grid">
          {[50, 100, 500, 1000].map((amt) => (
            <button
              key={amt}
              type="button"
              className="quick-chip"
              onClick={() => addQuickAmount(amt)}
            >
              +₹{amt}
            </button>
          ))}
        </div>

        {/* Payment Mode Pills */}
        <div className="paymode-row">
          <span className="paymode-label">Mode:</span>
          {(['UPI', 'Cash', 'Bank'] as PaymentMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`paymode-pill ${selectedPaymentMode === mode ? 'active' : ''}`}
              onClick={() => {
                hapticTap();
                onSelectPaymentMode(mode);
              }}
            >
              {mode}
            </button>
          ))}
        </div>

        {/* Auto-Repeat / Recurring Schedule Selector */}
        <div className="paymode-row flex-wrap">
          <span className="paymode-label">Repeat:</span>
          {(
            [
              [null, 'Once'],
              ['daily', 'Daily'],
              ['weekly', 'Weekly'],
              ['monthly', 'Monthly'],
            ] as Array<[RecurrenceFrequency | null, string]>
          ).map(([freq, lbl]) => (
            <button
              key={lbl}
              type="button"
              className={`paymode-pill ${recurringFrequency === freq ? 'active' : ''}`}
              onClick={() => {
                hapticTap();
                onSelectRecurringFrequency(freq);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Optional Note */}
        <input
          type="text"
          className="note-input"
          maxLength={80}
          placeholder="Optional note (e.g., Chai, Groceries, Trip)..."
          value={noteText}
          onChange={(e) => onNoteChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSaveEntry();
            }
          }}
        />

        {/* Primary Save Button */}
        <button
          type="button"
          className={`primary-save-btn ${isEarning ? 'earn' : 'exp'}`}
          onClick={onSaveEntry}
        >
          <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
          <span>
            {recurringFrequency
              ? `Save & Auto-Repeat (${recurringFrequency.charAt(0).toUpperCase() + recurringFrequency.slice(1)})`
              : isEarning
                ? 'Save Earning'
                : 'Save Expense'}
          </span>
        </button>
      </section>

      {/* Monthly Fixed Bills Checklist */}
      <section className="card">
        <div className="section-head mb-1.5">
          <h2 className="section-title">Fixed Bills ({formatMonthLabel(currentYM)})</h2>
          <button
            type="button"
            className="hint-text font-bold text-[var(--accent)]"
            onClick={() => setFixedBillsCollapsed((v) => !v)}
          >
            {fixedBillsCollapsed ? 'Show' : 'Hide'}
          </button>
        </div>

        {!fixedBillsCollapsed && (
          <div>
            {fixedBills.map((bill) => {
              const isPaid = Boolean(bill.paidMonths && bill.paidMonths[currentYM]);
              const meta = getCategoryMeta(bill.key, customCategories, 'expense');
              return (
                <div key={bill.key} className="bill-row">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className={`cat-icon-wrap ${meta.tint} h-8 w-8 shrink-0 rounded-[9px]`}>
                      <CategoryIcon id={bill.key} size={17} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-extrabold">{bill.label}</div>
                      <button
                        type="button"
                        className="bill-amt-btn"
                        onClick={() => onOpenBillModal(bill.key)}
                      >
                        {formatCurrency(bill.amount, privacyHidden)} ✎
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`bill-paid-btn ${isPaid ? 'is-paid' : ''}`}
                    onClick={() => onToggleBillPaid(bill.key)}
                  >
                    {isPaid ? 'Paid ✓' : 'Mark Paid'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
