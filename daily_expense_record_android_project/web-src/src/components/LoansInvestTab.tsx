import React, {useMemo, useState} from 'react';
import {
  CustomCategory,
  InvestFilter,
  InvestmentRecord,
  LoanDirection,
  LoanFilter,
  LoanRecord,
  PeopleInvestSubtab,
  RecurringFilter,
  RecurringRule,
} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  estimateMonthlyRecurringAmount,
  extractAnchorDay,
  getFrequencyLabel,
  previewRecurringSchedule,
} from '../utils/recurring';
import {
  daysBetweenYMD,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getCategoryMeta,
  getCurrentMonthKey,
  getTodayStr,
  isValidCalendarDate,
} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';

interface LoansInvestTabProps {
  subtab: PeopleInvestSubtab;
  loanRecords: LoanRecord[];
  investmentRecords: InvestmentRecord[];
  recurringRules: RecurringRule[];
  customCategories: CustomCategory[];
  privacyHidden: boolean;
  onSetSubtab: (sub: PeopleInvestSubtab) => void;
  onOpenNewLoan: (dir: LoanDirection) => void;
  onOpenEditLoan: (id: string) => void;
  onOpenLoanPayment: (id: string) => void;
  onDeleteLoanPayment: (loanId: string, paymentId: string) => void;
  onMarkLoanSettled: (id: string) => void;
  onDeleteLoan: (id: string) => void;
  onOpenNewInvest: () => void;
  onOpenEditInvest: (id: string) => void;
  onToggleMonthlyInvest: (id: string) => void;
  onDeleteInvest: (id: string) => void;
  onOpenNewRecurring: () => void;
  onOpenEditRecurring: (id: string) => void;
  onToggleRecurringActive: (id: string) => void;
  onRunRecurringNow: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
}

function computeLoanAccruedInterest(
  loan: LoanRecord,
  todayStr: string
): {accrued: number; isPendingEstimate: boolean} {
  const rate =
    typeof loan.interestRate === 'number' && Number.isFinite(loan.interestRate) && loan.interestRate > 0
      ? loan.interestRate
      : 0;
  const tot = Math.max(0, Number(loan.totalAmount) || 0);
  const pend = Math.max(0, Number(loan.pendingAmount) || 0);
  if (rate <= 0 || pend <= 0) return {accrued: 0, isPendingEstimate: false};

  const loanDate = isValidCalendarDate(loan.date) ? loan.date : todayStr;
  const totalElapsed = Math.max(0, daysBetweenYMD(loanDate, todayStr));
  if (totalElapsed <= 0) return {accrued: 0, isPendingEstimate: false};

  const paidSoFar = Math.max(0, Math.round((tot - pend) * 100) / 100);
  const dailyRate = rate / 100 / 365;

  // No partial repayments yet: exact simple interest on full principal
  if (paidSoFar <= 0.01) {
    return {
      accrued: Math.round(pend * dailyRate * totalElapsed * 100) / 100,
      isPendingEstimate: false,
    };
  }

  // Check if dated payment history accounts for the paid amount
  const validPayments = (Array.isArray(loan.payments) ? loan.payments : [])
    .filter((p) => Number.isFinite(Number(p.amount)) && Number(p.amount) > 0 && isValidCalendarDate(p.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const paymentsSum = validPayments.reduce((sum, p) => sum + Number(p.amount), 0);

  if (validPayments.length > 0 && Math.abs(paymentsSum - paidSoFar) <= 1) {
    let balance = tot;
    let cursorDate = loanDate;
    let accruedTotal = 0;

    for (const p of validPayments) {
      const clampedDate = p.date < cursorDate ? cursorDate : p.date > todayStr ? todayStr : p.date;
      const segDays = Math.max(0, daysBetweenYMD(cursorDate, clampedDate));
      if (segDays > 0 && balance > 0) {
        accruedTotal += balance * dailyRate * segDays;
      }
      balance = Math.max(0, balance - Number(p.amount));
      cursorDate = clampedDate;
    }

    const tailDays = Math.max(0, daysBetweenYMD(cursorDate, todayStr));
    if (tailDays > 0 && balance > 0) {
      accruedTotal += balance * dailyRate * tailDays;
    }

    return {
      accrued: Math.round(accruedTotal * 100) / 100,
      isPendingEstimate: false,
    };
  }

  // Partial balance reduction without full dated payment history: explicitly label as current-pending estimate
  return {
    accrued: Math.round(pend * dailyRate * totalElapsed * 100) / 100,
    isPendingEstimate: true,
  };
}

export const LoansInvestTab: React.FC<LoansInvestTabProps> = ({
  subtab,
  loanRecords,
  investmentRecords,
  recurringRules,
  customCategories,
  privacyHidden,
  onSetSubtab,
  onOpenNewLoan,
  onOpenEditLoan,
  onOpenLoanPayment,
  onDeleteLoanPayment,
  onMarkLoanSettled,
  onDeleteLoan,
  onOpenNewInvest,
  onOpenEditInvest,
  onToggleMonthlyInvest,
  onDeleteInvest,
  onOpenNewRecurring,
  onOpenEditRecurring,
  onToggleRecurringActive,
  onRunRecurringNow,
  onDeleteRecurring,
}) => {
  const [loanFilter, setLoanFilter] = useState<LoanFilter>('ALL');
  const [loanSearch, setLoanSearch] = useState('');
  const [expandedLoanHistory, setExpandedLoanHistory] = useState<Record<string, boolean>>({});
  const [investFilter, setInvestFilter] = useState<InvestFilter>('ALL');
  const [investSearch, setInvestSearch] = useState('');
  const [recurringFilter, setRecurringFilter] = useState<RecurringFilter>('ALL');
  const [recurringSearch, setRecurringSearch] = useState('');

  const loanStats = useMemo(() => {
    let pendingBorrow = 0;
    let totalBorrow = 0;
    let pendingLend = 0;
    let totalLend = 0;
    loanRecords.forEach((r) => {
      const tot = Number(r.totalAmount) || 0;
      const pend = Number(r.pendingAmount) || 0;
      if (r.direction === 'lend') {
        totalLend += tot;
        pendingLend += pend;
      } else {
        totalBorrow += tot;
        pendingBorrow += pend;
      }
    });
    return {pendingBorrow, totalBorrow, pendingLend, totalLend};
  }, [loanRecords]);

  const filteredLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    return loanRecords
      .filter((r) => {
        const pend = Number(r.pendingAmount) || 0;
        if (loanFilter === 'BORROW' && r.direction !== 'borrow') return false;
        if (loanFilter === 'LEND' && r.direction !== 'lend') return false;
        if (loanFilter === 'PENDING' && pend <= 0) return false;
        if (loanFilter === 'SETTLED' && pend > 0) return false;
        if (q) {
          const dirWord =
            r.direction === 'lend' ? 'lend lent owed to' : 'borrow borrowed owe';
          const hay = `${r.personName} ${r.reason || ''} ${r.date || ''} ${r.totalAmount} ${r.pendingAmount} ${dirWord}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pA = (Number(a.pendingAmount) || 0) > 0 ? 0 : 1;
        const pB = (Number(b.pendingAmount) || 0) > 0 ? 0 : 1;
        if (pA !== pB) return pA - pB;
        return (b.date || '').localeCompare(a.date || '');
      });
  }, [loanRecords, loanFilter, loanSearch]);

  const currentYM = getCurrentMonthKey();

  const investStats = useMemo(() => {
    const totalPlaces = investmentRecords.length;
    const activeCount = investmentRecords.filter((r) => r.active !== false).length;
    let monthlyTarget = 0;
    let monthlyInvestedThisMonth = 0;
    let cumulativeTotal = 0;
    let totalCurrentValue = 0;
    let hasAnyValuation = false;

    investmentRecords.forEach((r) => {
      const mAmt = Number(r.monthlyAmount) || 0;
      const tAmt = Number(r.totalInvested) || 0;
      const curVal =
        typeof r.currentValue === 'number' && Number.isFinite(r.currentValue)
          ? r.currentValue
          : tAmt;
      if (typeof r.currentValue === 'number' && Number.isFinite(r.currentValue)) {
        hasAnyValuation = true;
      }
      cumulativeTotal += tAmt;
      totalCurrentValue += curVal;
      if (r.active !== false) monthlyTarget += mAmt;
      if (r.paidMonths && r.paidMonths[currentYM]) {
        monthlyInvestedThisMonth += Number(r.paidMonths[currentYM].amount) || mAmt;
      }
    });

    const totalGain = Math.round((totalCurrentValue - cumulativeTotal) * 100) / 100;
    const totalReturnPct =
      cumulativeTotal > 0 ? Math.round((totalGain / cumulativeTotal) * 1000) / 10 : 0;

    const remThisMonth = Math.max(0, monthlyTarget - monthlyInvestedThisMonth);
    const pct =
      monthlyTarget > 0 ? Math.min(100, Math.round((monthlyInvestedThisMonth / monthlyTarget) * 100)) : 0;

    return {
      totalPlaces,
      activeCount,
      monthlyTarget,
      monthlyInvestedThisMonth,
      cumulativeTotal: Math.round(cumulativeTotal * 100) / 100,
      totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
      totalGain,
      totalReturnPct,
      hasAnyValuation,
      remThisMonth,
      pct,
    };
  }, [investmentRecords, currentYM]);

  const filteredInvestments = useMemo(() => {
    const q = investSearch.trim().toLowerCase();
    return investmentRecords.filter((r) => {
      const isPaidThisMonth = Boolean(r.paidMonths && r.paidMonths[currentYM]);
      if (investFilter === 'ACTIVE' && r.active === false) return false;
      if (investFilter === 'PAUSED' && r.active !== false) return false;
      if (
        investFilter === 'DUE_THIS_MONTH' &&
        (r.active === false || isPaidThisMonth || (Number(r.monthlyAmount) || 0) <= 0)
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.name} ${r.category || ''} ${r.note || ''} ${r.monthlyAmount} ${r.totalInvested}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [investmentRecords, investFilter, investSearch, currentYM]);

  // Recurring rules stats & filtering
  const recurringStats = useMemo(() => {
    let activeCount = 0;
    let monthlyExpenseEst = 0;
    let monthlyEarningEst = 0;

    recurringRules.forEach((r) => {
      if (!r.active) return;
      activeCount++;
      const est = estimateMonthlyRecurringAmount(r);
      if (r.type === 'earning') monthlyEarningEst += est;
      else monthlyExpenseEst += est;
    });

    return {
      total: recurringRules.length,
      activeCount,
      monthlyExpenseEst: Math.round(monthlyExpenseEst * 100) / 100,
      monthlyEarningEst: Math.round(monthlyEarningEst * 100) / 100,
    };
  }, [recurringRules]);

  const filteredRecurring = useMemo(() => {
    const q = recurringSearch.trim().toLowerCase();
    return recurringRules
      .filter((r) => {
        if (recurringFilter === 'ACTIVE' && !r.active) return false;
        if (recurringFilter === 'PAUSED' && r.active) return false;
        if (recurringFilter === 'DAILY' && r.frequency !== 'daily') return false;
        if (recurringFilter === 'WEEKLY' && r.frequency !== 'weekly') return false;
        if (recurringFilter === 'MONTHLY' && r.frequency !== 'monthly') return false;
        if (q) {
          const meta = getCategoryMeta(r.category, customCategories, r.type);
          const hay = `${meta.label} ${r.category} ${r.note} ${r.frequency} ${r.paymentMode} ${r.amount}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return (a.nextDueDate || '').localeCompare(b.nextDueDate || '');
      });
  }, [recurringRules, recurringFilter, recurringSearch, customCategories]);

  const todayStr = getTodayStr();

  return (
    <div className="flex flex-col gap-3">
      <div
        className="subtab-switcher subtab-switcher-3"
        role="tablist"
        aria-label="Loans, Investments, and Recurring Switcher"
      >
        <button
          type="button"
          className={`subtab-btn ${subtab === 'loans' ? 'active' : ''}`}
          onClick={() => {
            hapticTap();
            onSetSubtab('loans');
          }}
        >
          <span>Borrow/Lend</span>
        </button>
        <button
          type="button"
          className={`subtab-btn ${subtab === 'invest' ? 'active' : ''}`}
          onClick={() => {
            hapticTap();
            onSetSubtab('invest');
          }}
        >
          <span>Investments</span>
        </button>
        <button
          type="button"
          className={`subtab-btn ${subtab === 'recurring' ? 'active' : ''}`}
          onClick={() => {
            hapticTap();
            onSetSubtab('recurring');
          }}
        >
          <span>Recurring</span>
          {recurringStats.activeCount > 0 && (
            <span className="subtab-count">{recurringStats.activeCount}</span>
          )}
        </button>
      </div>

      {subtab === 'loans' ? (
        <div className="flex flex-col gap-3">
          {/* Top Search Bar for Filtering Loans by Person Name or Reason */}
          <div className="search-wrap">
            <svg
              className="search-icon"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              type="text"
              className="search-input pr-9"
              aria-label="Search loan records by person name or reason"
              value={loanSearch}
              onChange={(e) => setLoanSearch(e.target.value)}
              placeholder="Search by person's name or reason..."
            />
            {loanSearch && (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Clear loan search"
                onClick={() => {
                  hapticTap();
                  setLoanSearch('');
                }}
              >
                &times;
              </button>
            )}
          </div>

          <section className="card">
            <div className="section-head">
              <h2 className="section-title">Borrow &amp; Lend Ledger</h2>
              <button
                type="button"
                className="story-action-pill"
                onClick={() => {
                  hapticTap();
                  onOpenNewLoan('borrow');
                }}
              >
                + New Record
              </button>
            </div>
            <div className="loan-summary-grid tabular-nums">
              <div className="loan-stat-card borrowed">
                <div className="text-[10.5px] font-extrabold uppercase text-[var(--expense)]">
                  Pending Borrowed (You Owe)
                </div>
                <div className="mt-1 text-[16px] font-black text-[var(--expense)]">
                  {formatCurrency(loanStats.pendingBorrow, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                  Total: {formatCurrency(loanStats.totalBorrow, privacyHidden)}
                </div>
              </div>
              <div className="loan-stat-card lent">
                <div className="text-[10.5px] font-extrabold uppercase text-[var(--earning)]">
                  Pending Lent (Owed to You)
                </div>
                <div className="mt-1 text-[16px] font-black text-[var(--earning)]">
                  {formatCurrency(loanStats.pendingLend, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                  Total: {formatCurrency(loanStats.totalLend, privacyHidden)}
                </div>
              </div>
            </div>
          </section>

          <div className="filter-scroll">
            {(
              [
                ['ALL', 'All'],
                ['BORROW', 'Borrowed (From)'],
                ['LEND', 'Lent (To)'],
                ['PENDING', 'Pending Only'],
                ['SETTLED', 'Settled'],
              ] as Array<[LoanFilter, string]>
            ).map(([f, lbl]) => (
              <button
                key={f}
                type="button"
                className={`filter-pill ${loanFilter === f ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  setLoanFilter(f);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loanSearch.trim() !== '' && (
            <div className="flex items-center justify-between px-1 text-[11.5px] font-bold text-[var(--text-muted)]">
              <span>
                Showing {filteredLoans.length} of {loanRecords.length}{' '}
                {loanRecords.length === 1 ? 'record' : 'records'}
              </span>
              <button
                type="button"
                className="font-extrabold text-[var(--accent)]"
                onClick={() => {
                  hapticTap();
                  setLoanSearch('');
                }}
              >
                Clear search
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            {filteredLoans.length === 0 ? (
              <div className="empty-state">
                <strong>
                  {loanSearch.trim()
                    ? `No loan records matching "${loanSearch.trim()}"`
                    : 'No borrow or lend records'}
                </strong>
                <span>
                  {loanSearch.trim()
                    ? 'Try a different person name or reason, or clear the search filter.'
                    : 'Track money borrowed from or lent to people, along with reasons and pending balance.'}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {loanSearch.trim() && (
                    <button
                      type="button"
                      className="action-btn-full btn-subtle w-auto px-4 py-2.5"
                      onClick={() => {
                        hapticTap();
                        setLoanSearch('');
                      }}
                    >
                      Clear Search
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-btn-full btn-indigo w-auto px-4 py-2.5"
                    onClick={() => onOpenNewLoan('borrow')}
                  >
                    + Add Borrow / Lend
                  </button>
                </div>
              </div>
            ) : (
              filteredLoans.map((r) => {
                const isLend = r.direction === 'lend';
                const pend = Math.max(0, Number(r.pendingAmount) || 0);
                const tot = Math.max(0, Number(r.totalAmount) || 0);
                const paidSoFar = Math.max(0, Math.round((tot - pend) * 100) / 100);
                const paidPct = tot > 0 ? Math.min(100, Math.round((paidSoFar / tot) * 100)) : 0;
                const isSettled = pend <= 0;
                const payments = Array.isArray(r.payments) ? r.payments : [];
                const isHistoryOpen = Boolean(expandedLoanHistory[r.id]);
                const borderCol = isLend ? 'var(--earning)' : 'var(--expense)';
                const pendColor = isSettled
                  ? 'var(--earning)'
                  : isLend
                    ? 'var(--earning)'
                    : 'var(--expense)';

                const hasDueDate = isValidCalendarDate(r.dueDate);
                const dueDelta = hasDueDate ? daysBetweenYMD(todayStr, r.dueDate!) : null;
                const isOverdue = !isSettled && dueDelta !== null && dueDelta < 0;
                const isDueSoon = !isSettled && dueDelta !== null && dueDelta >= 0 && dueDelta <= 7;

                const hasInterest =
                  typeof r.interestRate === 'number' &&
                  Number.isFinite(r.interestRate) &&
                  r.interestRate > 0;
                const daysElapsed = Math.max(0, daysBetweenYMD(r.date || todayStr, todayStr));
                const remainingDays = hasDueDate ? Math.max(0, dueDelta!) : 365;
                const projectedRemainingInterest =
                  hasInterest && !isSettled && pend > 0
                    ? Math.round(pend * (r.interestRate! / 100) * (remainingDays / 365) * 100) / 100
                    : 0;
                const totalProjectedRepayment =
                  Math.round((pend + projectedRemainingInterest) * 100) / 100;
                const termLabel = hasDueDate
                  ? dueDelta! === 0
                    ? 'due today'
                    : dueDelta! < 0
                      ? 'past due'
                      : `${remainingDays}d left`
                  : '1-yr est., no due date';
                const accruedCalc =
                  hasInterest && !isSettled && pend > 0
                    ? computeLoanAccruedInterest(r, todayStr)
                    : {accrued: 0, isPendingEstimate: false};
                const accruedInterestToDate = accruedCalc.accrued;

                return (
                  <div
                    key={r.id}
                    className={`loan-record-card ${isSettled ? 'settled' : ''}`}
                    style={{borderLeftColor: borderCol}}
                  >
                    <div className="loan-card-top">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="loan-person-name">{r.personName}</h3>
                          <span className={`loan-dir-pill ${isLend ? 'lend' : 'borrow'}`}>
                            {isLend ? 'Lent to' : 'Borrowed from'}
                          </span>
                          <span className={`loan-status-pill ${isSettled ? 'paid' : ''}`}>
                            {isSettled ? 'Settled ✓' : paidSoFar > 0 ? `${paidPct}% Paid` : 'Pending'}
                          </span>
                          {hasInterest && (
                            <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--text-secondary)]">
                              {r.interestRate}% p.a.
                            </span>
                          )}
                          {isOverdue && (
                            <span className="rounded-md bg-[var(--expense-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--expense)]">
                              Overdue {Math.abs(dueDelta!)}d
                            </span>
                          )}
                          {isDueSoon && (
                            <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                              {dueDelta === 0 ? 'Due Today' : `Due in ${dueDelta}d`}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                          <span>
                            Date: <strong>{formatDisplayDate(r.date)}</strong> ({r.date})
                          </span>
                          {r.dueDate && (
                            <span
                              className={
                                isOverdue
                                  ? 'font-bold text-[var(--expense)]'
                                  : isDueSoon
                                    ? 'font-bold text-amber-600 dark:text-amber-400'
                                    : ''
                              }
                            >
                              · Due: <strong>{formatDisplayDate(r.dueDate)}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="loan-reason-text">
                      <strong>Reason:</strong>{' '}
                      {r.reason ? (
                        r.reason
                      ) : (
                        <span className="text-[var(--text-muted)]">No reason noted</span>
                      )}
                    </div>

                    <div className="loan-amounts-row tabular-nums">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Total Amount
                        </div>
                        <div className="mt-0.5 text-[14px] font-extrabold text-[var(--text-primary)]">
                          {formatCurrency(tot, privacyHidden)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Pending Amount
                        </div>
                        <div className="mt-0.5 text-[14px] font-black" style={{color: pendColor}}>
                          {formatCurrency(pend, privacyHidden)}
                        </div>
                      </div>
                    </div>

                    {hasInterest && !isSettled && (
                      <div className="mt-1.5 flex flex-col gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[11px] tabular-nums text-[var(--text-secondary)]">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span>
                            Projected Repayment on Pending ({termLabel} @ {r.interestRate}%):
                          </span>
                          <strong className="text-[12px]" style={{color: pendColor}}>
                            {formatCurrency(totalProjectedRepayment, privacyHidden)}{' '}
                            <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                              (+{formatCurrency(projectedRemainingInterest, privacyHidden)} int.)
                            </span>
                          </strong>
                        </div>
                        {!isSettled && pend > 0 && daysElapsed > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[var(--border-color)] pt-1 text-[10.5px] text-[var(--text-muted)]">
                            <span>
                              {accruedCalc.isPendingEstimate
                                ? `Accrued est. on current pending (${daysElapsed}d): `
                                : `Accrued to date (${daysElapsed}d): `}
                              <strong className="text-[var(--text-primary)]">
                                {formatCurrency(accruedInterestToDate, privacyHidden)}
                              </strong>
                            </span>
                            <span>
                              Payoff Today:{' '}
                              <strong className="text-[var(--text-primary)]">
                                {formatCurrency(
                                  Math.round((pend + accruedInterestToDate) * 100) / 100,
                                  privacyHidden
                                )}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {(paidSoFar > 0 || payments.length > 0) && (
                      <div className="mt-1 tabular-nums">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                          <span>
                            Paid: <strong>{formatCurrency(paidSoFar, privacyHidden)}</strong> ({paidPct}%)
                          </span>
                          {payments.length > 0 && (
                            <button
                              type="button"
                              className="font-extrabold text-[var(--accent)]"
                              onClick={() => {
                                hapticTap();
                                setExpandedLoanHistory((prev) => ({
                                  ...prev,
                                  [r.id]: !prev[r.id],
                                }));
                              }}
                            >
                              {isHistoryOpen
                                ? `Hide History (${payments.length}) ▲`
                                : `Payment History (${payments.length}) ▼`}
                            </button>
                          )}
                        </div>
                        <div className="bar-bg mt-1 h-1.5">
                          <div
                            className="bar-fill"
                            style={{
                              width: `${paidPct}%`,
                              backgroundColor: isSettled ? 'var(--earning)' : 'var(--accent)',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {isHistoryOpen && payments.length > 0 && (
                      <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-2.5 text-[11.5px] tabular-nums">
                        <div className="text-[10.5px] font-extrabold uppercase text-[var(--text-muted)]">
                          Payment History
                        </div>
                        {payments.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 border-t border-[var(--border-color)] pt-1.5 first:border-t-0 first:pt-0"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--text-primary)]">
                                {formatCurrency(p.amount, privacyHidden)}{' '}
                                {p.mode && (
                                  <span className="ml-1 rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                                    {p.mode}
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                                {formatDisplayDate(p.date)}
                                {p.note ? ` · ${p.note}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="loan-mini-btn del loan-mini-btn-xs shrink-0"
                              title="Remove this payment entry"
                              onClick={() => onDeleteLoanPayment(r.id, p.id)}
                            >
                              Undo
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="loan-actions-row">
                      <div className="flex flex-wrap gap-1.5">
                        {!isSettled && (
                          <>
                            <button
                              type="button"
                              className="loan-mini-btn settle"
                              onClick={() => onOpenLoanPayment(r.id)}
                            >
                              + Payment
                            </button>
                            <button
                              type="button"
                              className="loan-mini-btn"
                              onClick={() => onMarkLoanSettled(r.id)}
                            >
                              Settle Full
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="loan-mini-btn"
                          onClick={() => onOpenEditLoan(r.id)}
                        >
                          Edit
                        </button>
                      </div>
                      <button
                        type="button"
                        className="loan-mini-btn del"
                        onClick={() => onDeleteLoan(r.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : subtab === 'invest' ? (
        <div className="flex flex-col gap-3">
          <section className="card">
            <div className="section-head">
              <h2 className="section-title">Investment Portfolio &amp; Monthly SIP</h2>
              <button
                type="button"
                className="story-action-pill"
                onClick={() => {
                  hapticTap();
                  onOpenNewInvest();
                }}
              >
                + Add Place/Thing
              </button>
            </div>

            <div className="invest-hero-grid tabular-nums">
              <div className="invest-stat-box">
                <div className="text-[10px] font-extrabold uppercase text-[var(--text-muted)]">
                  Total Invested
                </div>
                <div className="mt-1 text-[15px] font-black text-[var(--text-primary)]">
                  {formatCurrency(investStats.cumulativeTotal, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  {investStats.totalPlaces} {investStats.totalPlaces === 1 ? 'asset' : 'assets'} ·{' '}
                  {investStats.activeCount} active
                </div>
              </div>

              <div className="invest-stat-box accent">
                <div className="text-[10px] font-extrabold uppercase text-[var(--accent)]">
                  Current Value
                </div>
                <div className="mt-1 text-[15px] font-black text-[var(--accent)]">
                  {formatCurrency(investStats.totalCurrentValue, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  SIP: {formatCurrency(investStats.monthlyTarget, privacyHidden)}/mo
                </div>
              </div>

              <div className="invest-stat-box earn">
                <div
                  className="text-[10px] font-extrabold uppercase"
                  style={{
                    color: investStats.totalGain >= 0 ? 'var(--earning)' : 'var(--expense)',
                  }}
                >
                  Total Gain/Loss
                </div>
                <div
                  className="mt-1 text-[14.5px] font-black"
                  style={{
                    color: investStats.totalGain >= 0 ? 'var(--earning)' : 'var(--expense)',
                  }}
                >
                  {formatSignedCurrency(investStats.totalGain, privacyHidden)}
                </div>
                <div
                  className="mt-0.5 text-[10.5px] font-extrabold"
                  style={{
                    color: investStats.totalGain >= 0 ? 'var(--earning)' : 'var(--expense)',
                  }}
                >
                  {privacyHidden
                    ? '••%'
                    : `${investStats.totalReturnPct > 0 ? '+' : ''}${investStats.totalReturnPct}%`}
                </div>
              </div>
            </div>

            <div className="mt-2.5 border-t border-[var(--border-color)] pt-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                <span>
                  {formatMonthLabel(currentYM)} SIP ({formatCurrency(investStats.monthlyInvestedThisMonth, privacyHidden)}{' '}
                  done)
                </span>
                <span className="text-[var(--accent)] tabular-nums">
                  {investStats.remThisMonth === 0 && investStats.monthlyTarget > 0
                    ? 'All done for this month ✓'
                    : `To invest: ${formatCurrency(investStats.remThisMonth, privacyHidden)}`}
                </span>
              </div>
              <div className="bar-bg mt-1.5">
                <div
                  className="bar-fill"
                  style={{
                    width: `${investStats.pct}%`,
                    backgroundColor: investStats.pct >= 100 ? 'var(--earning)' : 'var(--accent)',
                  }}
                />
              </div>
            </div>
          </section>

          <div className="search-wrap">
            <svg className="search-icon" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              type="text"
              className="search-input"
              value={investSearch}
              onChange={(e) => setInvestSearch(e.target.value)}
              placeholder="Search investment place, fund, stock, gold, or note..."
            />
          </div>

          <div className="filter-scroll">
            {(
              [
                ['ALL', 'All'],
                ['ACTIVE', 'Active Monthly'],
                ['DUE_THIS_MONTH', 'Pending This Month'],
                ['PAUSED', 'Paused / One-Time'],
              ] as Array<[InvestFilter, string]>
            ).map(([f, lbl]) => (
              <button
                key={f}
                type="button"
                className={`filter-pill ${investFilter === f ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  setInvestFilter(f);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            {filteredInvestments.length === 0 ? (
              <div className="empty-state">
                <strong>No investments recorded yet</strong>
                <span>
                  Add every place or asset you invest in (SIP, Stocks, Gold, PPF, FD) and set how
                  much to invest each month.
                </span>
                <button
                  type="button"
                  className="action-btn-full btn-indigo w-auto px-4 py-2.5"
                  onClick={onOpenNewInvest}
                >
                  + Add Investment Place
                </button>
              </div>
            ) : (
              filteredInvestments.map((r) => {
                const mAmt = Number(r.monthlyAmount) || 0;
                const tAmt = Number(r.totalInvested) || 0;
                const hasVal =
                  typeof r.currentValue === 'number' && Number.isFinite(r.currentValue);
                const curVal = hasVal ? r.currentValue! : tAmt;
                const gain = Math.round((curVal - tAmt) * 100) / 100;
                const roiPct = tAmt > 0 ? Math.round((gain / tAmt) * 1000) / 10 : 0;
                const isPaidThisMonth = Boolean(r.paidMonths && r.paidMonths[currentYM]);
                const isActive = r.active !== false;

                return (
                  <div key={r.id} className={`invest-card ${!isActive ? 'paused' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="loan-person-name">{r.name}</h3>
                          <span className="invest-type-pill">{r.category}</span>
                          {!isActive ? (
                            <span className="invest-paid-pill">Paused / One-Time</span>
                          ) : mAmt > 0 ? (
                            isPaidThisMonth ? (
                              <span className="invest-paid-pill done">
                                Invested ({formatMonthLabel(currentYM)}) ✓
                              </span>
                            ) : (
                              <span className="invest-paid-pill">Pending this month</span>
                            )
                          ) : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                          <span>
                            Since: <strong>{formatDisplayDate(r.startDate)}</strong>
                          </span>
                          {typeof r.purchasePrice === 'number' && Number.isFinite(r.purchasePrice) && (
                            <span className="tabular-nums">
                              · Purchase Price:{' '}
                              <strong className="text-[var(--text-secondary)]">
                                {formatCurrency(r.purchasePrice, privacyHidden)}
                              </strong>
                            </span>
                          )}
                          {r.lastValuedAt && (
                            <span>· Valued {formatDisplayDate(r.lastValuedAt)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {r.note && (
                      <div className="loan-reason-text">
                        <strong>Note:</strong> {r.note}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-2.5 tabular-nums">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Invested
                        </div>
                        <div className="mt-0.5 text-[13.5px] font-extrabold text-[var(--text-primary)]">
                          {formatCurrency(tAmt, privacyHidden)}
                        </div>
                        {mAmt > 0 && (
                          <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                            {formatCurrency(mAmt, privacyHidden)}/mo
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Current Value
                        </div>
                        <div className="mt-0.5 text-[13.5px] font-black text-[var(--accent)]">
                          {formatCurrency(curVal, privacyHidden)}
                        </div>
                        {!hasVal && (
                          <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                            Not updated
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Gain/Loss
                        </div>
                        <div
                          className="mt-0.5 text-[13.5px] font-black"
                          style={{
                            color:
                              gain > 0
                                ? 'var(--earning)'
                                : gain < 0
                                  ? 'var(--expense)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          {formatSignedCurrency(gain, privacyHidden)}
                        </div>
                        <div
                          className="text-[10.5px] font-extrabold"
                          style={{
                            color:
                              gain > 0
                                ? 'var(--earning)'
                                : gain < 0
                                  ? 'var(--expense)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          {privacyHidden ? '••%' : `${roiPct > 0 ? '+' : ''}${roiPct}%`}
                        </div>
                      </div>
                    </div>

                    <div className="loan-actions-row">
                      <div className="flex flex-wrap gap-1.5">
                        {isActive && mAmt > 0 && (
                          <button
                            type="button"
                            className={`loan-mini-btn ${isPaidThisMonth ? '' : 'settle'}`}
                            onClick={() => onToggleMonthlyInvest(r.id)}
                          >
                            {isPaidThisMonth
                              ? 'Undo This Month'
                              : `+ Invest ${formatCurrency(mAmt, privacyHidden)}`}
                          </button>
                        )}
                        <button
                          type="button"
                          className="loan-mini-btn"
                          onClick={() => onOpenEditInvest(r.id)}
                        >
                          Update Value / Edit
                        </button>
                      </div>
                      <button
                        type="button"
                        className="loan-mini-btn del"
                        onClick={() => onDeleteInvest(r.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* RECURRING TRANSACTIONS SUB-TAB */
        <div className="flex flex-col gap-3">
          <section className="card">
            <div className="section-head">
              <h2 className="section-title">Auto-Recurring Rules</h2>
              <button
                type="button"
                className="story-action-pill"
                onClick={() => {
                  hapticTap();
                  onOpenNewRecurring();
                }}
              >
                + New Rule
              </button>
            </div>

            <div className="invest-hero-grid tabular-nums">
              <div className="invest-stat-box">
                <div className="text-[10px] font-extrabold uppercase text-[var(--text-muted)]">
                  Active Rules
                </div>
                <div className="mt-1 text-[16px] font-black text-[var(--text-primary)]">
                  {recurringStats.activeCount}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  of {recurringStats.total} total
                </div>
              </div>

              <div className="invest-stat-box accent">
                <div className="text-[10px] font-extrabold uppercase text-[var(--expense)]">
                  Est. Out / Mo
                </div>
                <div className="mt-1 text-[14px] font-black text-[var(--expense)]">
                  -{formatCurrency(recurringStats.monthlyExpenseEst, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Expenses</div>
              </div>

              <div className="invest-stat-box earn">
                <div className="text-[10px] font-extrabold uppercase text-[var(--earning)]">
                  Est. In / Mo
                </div>
                <div className="mt-1 text-[14px] font-black text-[var(--earning)]">
                  +{formatCurrency(recurringStats.monthlyEarningEst, privacyHidden)}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Earnings</div>
              </div>
            </div>
          </section>

          <div className="search-wrap">
            <svg className="search-icon" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              type="text"
              className="search-input"
              value={recurringSearch}
              onChange={(e) => setRecurringSearch(e.target.value)}
              placeholder="Search recurring category, note, or frequency..."
            />
          </div>

          <div className="filter-scroll">
            {(
              [
                ['ALL', 'All'],
                ['ACTIVE', 'Active'],
                ['PAUSED', 'Paused'],
                ['DAILY', 'Daily'],
                ['WEEKLY', 'Weekly'],
                ['MONTHLY', 'Monthly'],
              ] as Array<[RecurringFilter, string]>
            ).map(([f, lbl]) => (
              <button
                key={f}
                type="button"
                className={`filter-pill ${recurringFilter === f ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  setRecurringFilter(f);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            {filteredRecurring.length === 0 ? (
              <div className="empty-state">
                <strong>No recurring rules yet</strong>
                <span>
                  Automate rent, subscriptions, or regular earnings by creating a daily, weekly, or
                  monthly rule—or enable Repeat on the Record tab.
                </span>
                <button
                  type="button"
                  className="action-btn-full btn-indigo w-auto px-4 py-2.5"
                  onClick={onOpenNewRecurring}
                >
                  + Add Recurring Rule
                </button>
              </div>
            ) : (
              filteredRecurring.map((rule) => {
                const isEarn = rule.type === 'earning';
                const meta = getCategoryMeta(rule.category, customCategories, rule.type);
                const isEnded = Boolean(rule.endDate && rule.nextDueDate > rule.endDate);
                const isDueNow = rule.active && !isEnded && rule.nextDueDate <= todayStr;
                const anchorDay = extractAnchorDay(rule.startDate, rule.nextDueDate);
                const preview = previewRecurringSchedule(
                  rule.nextDueDate,
                  rule.frequency,
                  anchorDay,
                  rule.endDate,
                  4
                );

                return (
                  <div
                    key={rule.id}
                    className={`invest-card ${!rule.active || isEnded ? 'paused' : ''}`}
                    style={{
                      borderLeftColor: rule.active && !isEnded ? meta.bar : 'var(--text-muted)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className={`cat-icon-wrap ${meta.tint} h-9 w-9 shrink-0`}>
                          <CategoryIcon id={rule.category} size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="loan-person-name truncate">{meta.label}</h3>
                            <span className="invest-type-pill">
                              {getFrequencyLabel(rule.frequency)}
                            </span>
                            <span className={`invest-paid-pill ${rule.active && !isEnded ? 'done' : ''}`}>
                              {isEnded
                                ? 'Completed ✓'
                                : rule.active
                                  ? isDueNow
                                    ? 'Due Today'
                                    : 'Active'
                                  : 'Paused'}
                            </span>
                            {rule.endDate && !isEnded && (
                              <span className="invest-paid-pill">
                                Ends {formatDisplayDate(rule.endDate)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {rule.paymentMode} ·{' '}
                            {isEnded ? (
                              <span>Ended on {formatDisplayDate(rule.endDate)}</span>
                            ) : (
                              <>
                                Next due: <strong>{formatDisplayDate(rule.nextDueDate)}</strong>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`tx-amt-badge shrink-0 tabular-nums ${isEarn ? 'earn' : 'exp'}`}
                      >
                        {isEarn ? '+' : '-'}
                        {formatCurrency(rule.amount, privacyHidden)}
                      </span>
                    </div>

                    {rule.note && (
                      <div className="loan-reason-text">
                        <strong>Note:</strong> {rule.note}
                      </div>
                    )}

                    {!isEnded && preview.dates.length > 0 && (
                      <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="font-bold text-[var(--text-muted)]">Upcoming: </span>
                        {preview.dates.map((d, i) => (
                          <span key={d}>
                            {i > 0 ? ' · ' : ''}
                            <strong>{formatDisplayDate(d)}</strong>
                          </span>
                        ))}
                        {preview.totalRemainingUntilEnd !== null &&
                          preview.totalRemainingUntilEnd > preview.dates.length && (
                            <span className="text-[var(--text-muted)]">
                              {' '}
                              (+{preview.totalRemainingUntilEnd - preview.dates.length} more until{' '}
                              {formatDisplayDate(rule.endDate)})
                            </span>
                          )}
                      </div>
                    )}

                    {rule.lastGeneratedDate && (
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Last auto-logged: <strong>{formatDisplayDate(rule.lastGeneratedDate)}</strong>
                      </div>
                    )}

                    <div className="loan-actions-row">
                      <div className="flex flex-wrap gap-1.5">
                        {!isEnded && (
                          <button
                            type="button"
                            className="loan-mini-btn settle"
                            onClick={() => onRunRecurringNow(rule.id)}
                          >
                            Log Now
                          </button>
                        )}
                        {!isEnded && (
                          <button
                            type="button"
                            className="loan-mini-btn"
                            onClick={() => onToggleRecurringActive(rule.id)}
                          >
                            {rule.active ? 'Pause' : 'Resume'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="loan-mini-btn"
                          onClick={() => onOpenEditRecurring(rule.id)}
                        >
                          Edit
                        </button>
                      </div>
                      <button
                        type="button"
                        className="loan-mini-btn del"
                        onClick={() => onDeleteRecurring(rule.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
