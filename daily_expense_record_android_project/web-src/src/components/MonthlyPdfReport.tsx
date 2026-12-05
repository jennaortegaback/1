import React, {useMemo} from 'react';
import {useModalA11y} from '../hooks/useModalA11y';
import {CategoryGoals, CustomCategory, ExpenseEntry} from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getCategoryMeta,
} from '../utils/storage';

interface MonthlyReportData {
  ym: string;
  entries: ExpenseEntry[];
  totalEarned: number;
  totalSpent: number;
  netFlow: number;
  cashIn: number;
  cashOut: number;
  digitalIn: number;
  digitalOut: number;
  expByCat: Array<{id: string; label: string; amount: number; pct: number; goal: number}>;
  earnByCat: Array<{id: string; label: string; amount: number; pct: number}>;
}

export function buildMonthlyReportData(
  entries: ExpenseEntry[],
  customCategories: CustomCategory[],
  categoryGoals: CategoryGoals,
  ym: string
): MonthlyReportData {
  const monthEntries = entries
    .filter((e) => e.date && e.date.startsWith(ym))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  let totalEarned = 0;
  let totalSpent = 0;
  let cashIn = 0;
  let cashOut = 0;
  let digitalIn = 0;
  let digitalOut = 0;
  const expMap: Record<string, number> = {};
  const earnMap: Record<string, number> = {};

  for (const e of monthEntries) {
    const amt = Math.abs(Number(e.amount) || 0);
    const mode = (e.paymentMode || 'UPI').toUpperCase();
    if (e.type === 'earning') {
      totalEarned += amt;
      earnMap[e.category] = (earnMap[e.category] || 0) + amt;
      if (mode === 'CASH') cashIn += amt;
      else digitalIn += amt;
    } else {
      totalSpent += amt;
      expMap[e.category] = (expMap[e.category] || 0) + amt;
      if (mode === 'CASH') cashOut += amt;
      else digitalOut += amt;
    }
  }

  const expByCat = Object.entries(expMap)
    .sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => {
      const meta = getCategoryMeta(id, customCategories, 'expense');
      return {
        id,
        label: meta.label,
        amount,
        pct: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
        goal: Number(categoryGoals[id]) || 0,
      };
    });

  const earnByCat = Object.entries(earnMap)
    .sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => {
      const meta = getCategoryMeta(id, customCategories, 'earning');
      return {
        id,
        label: meta.label,
        amount,
        pct: totalEarned > 0 ? Math.round((amount / totalEarned) * 100) : 0,
      };
    });

  return {
    ym,
    entries: monthEntries,
    totalEarned,
    totalSpent,
    netFlow: totalEarned - totalSpent,
    cashIn,
    cashOut,
    digitalIn,
    digitalOut,
    expByCat,
    earnByCat,
  };
}

/**
 * Generates a print-friendly PDF of the selected monthly expense report.
 * Updates document.title temporarily so browsers suggest a clean monthly PDF filename,
 * waits for React to flush the selected month into MonthlyPrintSheet, then triggers window.print().
 */
export function generateMonthlyPdf(
  reportMonth: string,
  onPrepareMonth?: (ym: string) => void
): void {
  if (onPrepareMonth) {
    onPrepareMonth(reportMonth);
  }

  const prevTitle = document.title;
  const safeMonth = (reportMonth || '').replace(/[^0-9-]/g, '') || 'monthly';
  document.title = `Daily_Expense_Report_${safeMonth}`;

  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = prevTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  window.addEventListener('afterprint', restoreTitle);

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
      window.setTimeout(restoreTitle, 5000);
    });
  });
}

/**
 * Hidden on screen, rendered cleanly during window.print() / Save as PDF.
 */
export const MonthlyPrintSheet: React.FC<{
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  categoryGoals: CategoryGoals;
  monthlyBudget: number;
  reportMonth: string;
  privacyHidden: boolean;
}> = ({entries, customCategories, categoryGoals, monthlyBudget, reportMonth, privacyHidden}) => {
  const report = useMemo(
    () => buildMonthlyReportData(entries, customCategories, categoryGoals, reportMonth),
    [entries, customCategories, categoryGoals, reportMonth]
  );

  const generatedLabel = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="print-only-report" aria-hidden="true">
      <div className="print-report-header">
        <div>
          <h1 className="print-report-title">Monthly Expense Report</h1>
          <p className="print-report-sub">
            Daily Expense Record · {formatMonthLabel(reportMonth)}
            {privacyHidden ? ' · Privacy Mode (Amounts Hidden)' : ''}
          </p>
        </div>
        <div className="print-report-meta">
          <div>Generated: {generatedLabel}</div>
          <div>{report.entries.length} transactions</div>
        </div>
      </div>

      <div className="print-kpi-grid">
        <div className="print-kpi-box">
          <div className="print-kpi-label">Total Earnings</div>
          <div className="print-kpi-val earn">+{formatCurrency(report.totalEarned, privacyHidden)}</div>
        </div>
        <div className="print-kpi-box">
          <div className="print-kpi-label">Total Expenses</div>
          <div className="print-kpi-val exp">-{formatCurrency(report.totalSpent, privacyHidden)}</div>
        </div>
        <div className="print-kpi-box">
          <div className="print-kpi-label">Net Cash Flow</div>
          <div className={`print-kpi-val ${report.netFlow >= 0 ? 'earn' : 'exp'}`}>
            {formatSignedCurrency(report.netFlow, privacyHidden)}
          </div>
        </div>
        <div className="print-kpi-box">
          <div className="print-kpi-label">Monthly Budget</div>
          <div className="print-kpi-val">
            {monthlyBudget > 0 ? formatCurrency(monthlyBudget, privacyHidden) : 'Not Set'}
          </div>
        </div>
      </div>

      <div className="print-section">
        <h2 className="print-section-title">Payment Mode Summary</h2>
        <div className="print-two-col">
          <div>
            <strong>Cash:</strong> +{formatCurrency(report.cashIn, privacyHidden)} in / -
            {formatCurrency(report.cashOut, privacyHidden)} out (Net:{' '}
            {formatSignedCurrency(report.cashIn - report.cashOut, privacyHidden)})
          </div>
          <div>
            <strong>Digital (UPI + Bank):</strong> +{formatCurrency(report.digitalIn, privacyHidden)} in / -
            {formatCurrency(report.digitalOut, privacyHidden)} out (Net:{' '}
            {formatSignedCurrency(report.digitalIn - report.digitalOut, privacyHidden)})
          </div>
        </div>
      </div>

      <div className="print-section">
        <h2 className="print-section-title">Expenses by Category</h2>
        {report.expByCat.length === 0 ? (
          <p className="print-empty">No expenses recorded in {formatMonthLabel(reportMonth)}.</p>
        ) : (
          <table className="print-table">
            <thead>
              <tr>
                <th>Category</th>
                <th className="num">Spent</th>
                <th className="num">Share</th>
                <th className="num">Monthly Goal</th>
                <th className="num">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.expByCat.map((row) => {
                const over = row.goal > 0 && row.amount > row.goal;
                return (
                  <tr key={row.id}>
                    <td>{row.label}</td>
                    <td className="num">{formatCurrency(row.amount, privacyHidden)}</td>
                    <td className="num">{row.pct}%</td>
                    <td className="num">
                      {row.goal > 0 ? formatCurrency(row.goal, privacyHidden) : '—'}
                    </td>
                    <td className="num">
                      {row.goal > 0 ? (over ? 'Over Limit' : 'On Track') : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {report.earnByCat.length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Earnings by Source</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Source</th>
                <th className="num">Amount</th>
                <th className="num">Share</th>
              </tr>
            </thead>
            <tbody>
              {report.earnByCat.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td className="num">+{formatCurrency(row.amount, privacyHidden)}</td>
                  <td className="num">{row.pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="print-section">
        <h2 className="print-section-title">
          Transaction Ledger ({report.entries.length} entries)
        </h2>
        {report.entries.length === 0 ? (
          <p className="print-empty">No entries recorded for this month.</p>
        ) : (
          <table className="print-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Category</th>
                <th>Mode</th>
                <th>Note</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {report.entries.map((item) => {
                const meta = getCategoryMeta(item.category, customCategories, item.type);
                const isEarn = item.type === 'earning';
                return (
                  <tr key={item.id}>
                    <td>{item.date}</td>
                    <td>{isEarn ? 'Earning' : 'Expense'}</td>
                    <td>{meta.label}</td>
                    <td>{item.paymentMode || 'UPI'}</td>
                    <td>{item.note || '—'}</td>
                    <td className="num">
                      {isEarn ? '+' : '-'}
                      {formatCurrency(item.amount, privacyHidden)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/**
 * Interactive Preview Modal allowing users to pick the month, inspect the summary,
 * trigger Print / Save as PDF, or share/copy a plain-text monthly digest.
 */
export const MonthlyPdfModal: React.FC<{
  open: boolean;
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  categoryGoals: CategoryGoals;
  monthlyBudget: number;
  reportMonth: string;
  availableMonths: string[];
  privacyHidden: boolean;
  onSelectMonth: (ym: string) => void;
  onPrintPdf: () => void;
  onShareText: (summaryText: string) => void;
  onClose: () => void;
}> = ({
  open,
  entries,
  customCategories,
  categoryGoals,
  monthlyBudget,
  reportMonth,
  availableMonths,
  privacyHidden,
  onSelectMonth,
  onPrintPdf,
  onShareText,
  onClose,
}) => {
  const report = useMemo(
    () => buildMonthlyReportData(entries, customCategories, categoryGoals, reportMonth),
    [entries, customCategories, categoryGoals, reportMonth]
  );

  const sheetRef = useModalA11y(open, onClose);
  if (!open) return null;

  const buildPlainTextSummary = () => {
    const lines = [
      `Daily Expense Record — ${formatMonthLabel(reportMonth)} Report${privacyHidden ? ' (Privacy Mode)' : ''}`,
      `Earnings: +${formatCurrency(report.totalEarned, privacyHidden)}`,
      `Expenses: -${formatCurrency(report.totalSpent, privacyHidden)}`,
      `Net Flow: ${formatSignedCurrency(report.netFlow, privacyHidden)}`,
      monthlyBudget > 0 ? `Monthly Budget: ${formatCurrency(monthlyBudget, privacyHidden)}` : '',
      '',
      'Top Expense Categories:',
      ...report.expByCat
        .slice(0, 8)
        .map((c) => `- ${c.label}: ${formatCurrency(c.amount, privacyHidden)} (${c.pct}%)`),
      '',
      `Total Transactions: ${report.entries.length}`,
    ].filter((l) => l !== '');
    return lines.join('\n');
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
      >
        <div className="modal-head">
          <h3 className="modal-title">Monthly PDF Report</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2">
          <span className="text-[12px] font-bold text-[var(--text-secondary)]">Report Month</span>
          <select
            className="month-select"
            value={reportMonth}
            onChange={(e) => onSelectMonth(e.target.value)}
            aria-label="Select report month"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>

        {/* Report Preview Card */}
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3.5 text-[12px]">
          <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
            <strong className="text-[13.5px] text-[var(--text-primary)]">
              {formatMonthLabel(reportMonth)}
            </strong>
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">
              {report.entries.length} entries
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="rounded-xl bg-[var(--bg-card)] p-2">
              <div className="text-[10px] font-bold text-[var(--text-muted)]">Earned</div>
              <div className="mt-0.5 text-[12.5px] font-extrabold text-[var(--earning)]">
                +{formatCurrency(report.totalEarned, privacyHidden)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-card)] p-2">
              <div className="text-[10px] font-bold text-[var(--text-muted)]">Spent</div>
              <div className="mt-0.5 text-[12.5px] font-extrabold text-[var(--expense)]">
                -{formatCurrency(report.totalSpent, privacyHidden)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-card)] p-2">
              <div className="text-[10px] font-bold text-[var(--text-muted)]">Net</div>
              <div
                className="mt-0.5 text-[12.5px] font-extrabold"
                style={{color: report.netFlow >= 0 ? 'var(--earning)' : 'var(--expense)'}}
              >
                {formatSignedCurrency(report.netFlow, privacyHidden)}
              </div>
            </div>
          </div>

          {report.expByCat.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-[var(--border-color)] pt-2.5">
              <div className="text-[10.5px] font-extrabold uppercase text-[var(--text-muted)]">
                Top Categories Included in PDF
              </div>
              {report.expByCat.slice(0, 5).map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between text-[12px] tabular-nums"
                >
                  <span className="font-semibold text-[var(--text-primary)]">{cat.label}</span>
                  <span className="font-bold text-[var(--expense)]">
                    {formatCurrency(cat.amount, privacyHidden)} ({cat.pct}%)
                  </span>
                </div>
              ))}
              {report.expByCat.length > 5 && (
                <div className="text-[11px] text-[var(--text-muted)]">
                  + {report.expByCat.length - 5} more categories &amp; full{' '}
                  {formatDisplayDate(report.entries[report.entries.length - 1]?.date)} ledger
                </div>
              )}
            </div>
          )}
        </div>

        {privacyHidden && (
          <div className="rounded-xl border border-[var(--warn-border)] bg-[var(--warn-soft)] px-3 py-2 text-[11.5px] font-semibold text-[var(--warn-text)]">
            Privacy Mode is active — all amounts in the printed PDF and shared digest will stay
            masked as •••••. Unhide balances in the header if you want exact figures printed.
          </div>
        )}

        <p className="m-0 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          Tap <strong>Print / Save as PDF</strong> and choose <strong>Save as PDF</strong> in your
          Android, iOS, or desktop print sheet to export a clean, paper-ready statement.
        </p>

        <div className="grid grid-cols-1 gap-2">
          <button type="button" className="action-btn-full btn-indigo" onClick={onPrintPdf}>
            <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z"
              />
            </svg>
            <span>Print / Save as PDF</span>
          </button>

          <button
            type="button"
            className="action-btn-full btn-subtle"
            onClick={() => onShareText(buildPlainTextSummary())}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
            <span>Share / Copy Monthly Digest</span>
          </button>
        </div>
      </div>
    </div>
  );
};
