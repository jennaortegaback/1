import React, {useMemo, useState} from 'react';
import {CategoryGoals, CustomCategory, ExpenseEntry, SummaryPeriod} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  calculateNoSpendStats,
  formatCurrency,
  formatDateYMD,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getCategoryMeta,
  getCurrentMonthKey,
  getStartOfWeekStr,
  getTodayStr,
  getYesterdayStr,
} from '../utils/storage';
import {AIInsightsCard} from './AIInsightsCard';
import {CategoryIcon} from './CategoryIcon';
import {CategoryDonutChart, WeeklyTrendBarChart} from './LightweightCharts';

interface SummaryTabProps {
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  monthlyBudget: number;
  categoryGoals: CategoryGoals;
  privacyHidden: boolean;
  trackingStartDate: string;
  summaryPeriod: SummaryPeriod;
  selectedSummaryMonth: string;
  onSetSummaryPeriod: (p: SummaryPeriod) => void;
  onSelectSummaryMonth: (ym: string) => void;
  onOpenTrackingStartModal: () => void;
  onOpenGoalsModal: (categoryId?: string) => void;
  onOpenPdfModal: (ym: string) => void;
  onGenerateMonthlyPdf: (ym: string) => void;
}

const WEEK_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const SummaryTab: React.FC<SummaryTabProps> = ({
  entries,
  customCategories,
  monthlyBudget,
  categoryGoals,
  privacyHidden,
  trackingStartDate,
  summaryPeriod,
  selectedSummaryMonth,
  onSetSummaryPeriod,
  onSelectSummaryMonth,
  onOpenTrackingStartModal,
  onOpenGoalsModal,
  onOpenPdfModal,
  onGenerateMonthlyPdf,
}) => {
  const today = getTodayStr();
  const weekStart = getStartOfWeekStr();
  const targetMonth = selectedSummaryMonth || getCurrentMonthKey();
  const [pieScope, setPieScope] = useState<'month' | 'period'>('month');
  const [activePieCatId, setActivePieCatId] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    entries.forEach((e) => {
      if (e.date && e.date.length >= 7) monthsSet.add(e.date.slice(0, 7));
    });
    return Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const summaryStats = useMemo(() => {
    const filtered = entries.filter((item) => {
      if (summaryPeriod === 'today') return item.date === today;
      if (summaryPeriod === 'week') return item.date >= weekStart && item.date <= today;
      if (summaryPeriod === 'month') return Boolean(item.date && item.date.startsWith(targetMonth));
      return true;
    });

    let totalEarned = 0;
    let totalSpent = 0;
    const earnByCat: Record<string, number> = {};
    const expByCat: Record<string, number> = {};
    let cashIn = 0;
    let cashOut = 0;
    let upiIn = 0;
    let upiOut = 0;
    let bankIn = 0;
    let bankOut = 0;

    filtered.forEach((item) => {
      const amt = Math.abs(Number(item.amount) || 0);
      const mode = (item.paymentMode || 'UPI').toUpperCase();
      if (item.type === 'earning') {
        totalEarned += amt;
        earnByCat[item.category] = (earnByCat[item.category] || 0) + amt;
        if (mode === 'CASH') cashIn += amt;
        else if (mode === 'BANK') bankIn += amt;
        else upiIn += amt;
      } else {
        totalSpent += amt;
        expByCat[item.category] = (expByCat[item.category] || 0) + amt;
        if (mode === 'CASH') cashOut += amt;
        else if (mode === 'BANK') bankOut += amt;
        else upiOut += amt;
      }
    });

    return {
      count: filtered.length,
      totalEarned,
      totalSpent,
      netFlow: totalEarned - totalSpent,
      earnPairs: Object.entries(earnByCat).sort((a, b) => b[1] - a[1]),
      expPairs: Object.entries(expByCat).sort((a, b) => b[1] - a[1]),
      cashIn,
      cashOut,
      cashNet: cashIn - cashOut,
      upiNet: upiIn - upiOut,
      bankNet: bankIn - bankOut,
      digIn: upiIn + bankIn,
      digOut: upiOut + bankOut,
      digNet: upiIn + bankIn - (upiOut + bankOut),
    };
  }, [entries, summaryPeriod, today, weekStart, targetMonth]);

  // Recharts Pie Chart data: Monthly spending by category (or selected period when toggled)
  const goalsMonthKey = summaryPeriod === 'month' ? targetMonth : getCurrentMonthKey();
  const effectivePieScope = summaryPeriod === 'month' ? 'month' : pieScope;

  const {pieChartData, pieTotalSpent} = useMemo(() => {
    const pairs: Array<[string, number]> =
      effectivePieScope === 'period'
        ? summaryStats.expPairs
        : (() => {
            const mMap: Record<string, number> = {};
            for (const item of entries) {
              if (item.type !== 'expense') continue;
              if (item.date && item.date.startsWith(goalsMonthKey)) {
                mMap[item.category] =
                  (mMap[item.category] || 0) + Math.abs(Number(item.amount) || 0);
              }
            }
            return Object.entries(mMap).sort((a, b) => b[1] - a[1]);
          })();

    const total = pairs.reduce((acc, [, v]) => acc + v, 0);
    const data = pairs.map(([catId, amt]) => {
      const meta = getCategoryMeta(catId, customCategories, 'expense');
      const pct = total > 0 ? Math.round((amt / total) * 100) : 0;
      return {
        id: catId,
        name: meta.label,
        value: Math.round(amt * 100) / 100,
        color: meta.bar,
        pct,
      };
    });

    return {
      pieChartData: data,
      pieTotalSpent: Math.round(total * 100) / 100,
    };
  }, [entries, goalsMonthKey, effectivePieScope, summaryStats.expPairs, customCategories]);

  // Weekly Expense Trend data (Mon..Sun of current week)
  const weeklyTrend = useMemo(() => {
    const [wy, wm, wd] = weekStart.split('-').map(Number);
    const dayTotals: Record<string, number> = {};
    const days: Array<{day: string; date: string; spent: number; isToday: boolean}> = [];

    for (let i = 0; i < 7; i++) {
      const dt = new Date(wy, wm - 1, wd + i);
      const ymd = formatDateYMD(dt);
      dayTotals[ymd] = 0;
      days.push({
        day: WEEK_DAY_LABELS[i],
        date: ymd,
        spent: 0,
        isToday: ymd === today,
      });
    }

    for (const e of entries) {
      if (e.type !== 'expense') continue;
      if (e.date in dayTotals) {
        dayTotals[e.date] += Math.abs(Number(e.amount) || 0);
      }
    }

    let weekTotal = 0;
    let peakDay = '';
    let peakAmount = 0;
    const series = days.map((d) => {
      const spent = Math.round((dayTotals[d.date] || 0) * 100) / 100;
      weekTotal += spent;
      if (spent > peakAmount) {
        peakAmount = spent;
        peakDay = d.day;
      }
      return {...d, spent};
    });

    const elapsedDays = Math.max(
      1,
      days.findIndex((d) => d.date === today) + 1 || 7
    );

    return {
      series,
      weekTotal: Math.round(weekTotal * 100) / 100,
      avgPerDay: Math.round((weekTotal / elapsedDays) * 100) / 100,
      peakDay,
      peakAmount,
    };
  }, [entries, weekStart, today]);

  // Monthly Category Goals adherence for targetMonth (or current month if not in month view)
  const {monthSpentByCat, categoryGoalRows, goalsOverview} = useMemo(() => {
    const spentMap: Record<string, number> = {};
    for (const e of entries) {
      if (e.type !== 'expense') continue;
      if (e.date && e.date.startsWith(goalsMonthKey)) {
        spentMap[e.category] =
          (spentMap[e.category] || 0) + Math.abs(Number(e.amount) || 0);
      }
    }

    let totalLimit = 0;
    let totalTrackedSpent = 0;
    let overCount = 0;
    let warnCount = 0;

    const rows = Object.entries(categoryGoals)
      .filter(([, limit]) => Number(limit) > 0)
      .map(([catId, limit]) => {
        const meta = getCategoryMeta(catId, customCategories, 'expense');
        const spent = Math.round((spentMap[catId] || 0) * 100) / 100;
        const pct = Math.round((spent / limit) * 100);
        const remaining = Math.round((limit - spent) * 100) / 100;
        const status: 'ok' | 'warn' | 'over' =
          pct >= 100 ? 'over' : pct >= 75 ? 'warn' : 'ok';
        totalLimit += limit;
        totalTrackedSpent += spent;
        if (status === 'over') overCount++;
        else if (status === 'warn') warnCount++;
        return {
          catId,
          label: meta.label,
          tint: meta.tint,
          barColor:
            status === 'over' ? '#e11d48' : status === 'warn' ? '#d97706' : '#059669',
          badgeBg:
            status === 'over'
              ? 'var(--expense-soft)'
              : status === 'warn'
                ? 'var(--warn-soft)'
                : 'var(--earning-soft)',
          spent,
          limit,
          pct,
          barPct: Math.min(100, pct),
          remaining,
          status,
        };
      })
      .sort((a, b) => b.pct - a.pct);

    const overallPct = totalLimit > 0 ? Math.round((totalTrackedSpent / totalLimit) * 100) : 0;

    return {
      monthSpentByCat: spentMap,
      categoryGoalRows: rows,
      goalsOverview: {
        totalLimit: Math.round(totalLimit * 100) / 100,
        totalTrackedSpent: Math.round(totalTrackedSpent * 100) / 100,
        overallPct,
        overCount,
        warnCount,
        okCount: Math.max(0, rows.length - overCount - warnCount),
      },
    };
  }, [entries, categoryGoals, customCategories, goalsMonthKey]);

  const moneyStory = useMemo(() => {
    const now = new Date();
    const todayStr = formatDateYMD(now);
    const yesterday = getYesterdayStr();
    const curMonth = todayStr.slice(0, 7);
    const noSpend = calculateNoSpendStats(entries, now, trackingStartDate);

    let todaySpent = 0;
    let yestSpent = 0;
    let weekSpent = 0;
    let monthSpent = 0;
    let trackedMonthSpent = 0;
    const weekCatMap: Record<string, number> = {};

    entries.forEach((e) => {
      if (e.type !== 'expense') return;
      const amt = Math.abs(Number(e.amount) || 0);
      if (e.date === todayStr) todaySpent += amt;
      if (e.date === yesterday) yestSpent += amt;
      if (e.date >= weekStart && e.date <= todayStr) {
        weekSpent += amt;
        weekCatMap[e.category] = (weekCatMap[e.category] || 0) + amt;
      }
      if (e.date && e.date.startsWith(curMonth) && e.date <= todayStr) {
        monthSpent += amt;
        if (!noSpend.monthWindowStart || e.date >= noSpend.monthWindowStart) {
          trackedMonthSpent += amt;
        }
      }
    });

    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDaysInMonth = Math.max(0, daysInMonth - dayOfMonth);

    const top3 = Object.entries(weekCatMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    return {
      noSpend,
      todaySpent,
      yestSpent,
      weekSpent,
      monthSpent,
      trackedMonthSpent,
      remainingDaysInMonth,
      top3,
    };
  }, [entries, trackingStartDate, weekStart]);

  const titles: Record<SummaryPeriod, string> = {
    today: "Today's Overview",
    week: "This Week's Overview",
    month: `${formatMonthLabel(targetMonth)} Overview`,
    all: 'All-Time Overview',
  };
  const badges: Record<SummaryPeriod, string> = {
    today: 'Today',
    week: 'This Week',
    month: formatMonthLabel(targetMonth),
    all: 'All Time',
  };

  // Today vs Yesterday delta
  const {
    todaySpent,
    yestSpent,
    weekSpent,
    monthSpent,
    trackedMonthSpent,
    remainingDaysInMonth,
    noSpend,
    top3,
  } = moneyStory;

  let tvYText = '0% (No spend!)';
  let tvYColor = 'var(--earning)';
  if (yestSpent === 0 && todaySpent > 0) {
    tvYText = '+100%';
    tvYColor = 'var(--expense)';
  } else if (yestSpent > 0) {
    const pct = Math.round(((todaySpent - yestSpent) / yestSpent) * 100);
    tvYText = `${pct > 0 ? '+' : ''}${pct}%`;
    tvYColor = pct > 0 ? 'var(--expense)' : 'var(--earning)';
  }

  // Daily Average & Monthly Pace
  const avgBaseDays = noSpend.trackedDaysThisMonth;
  const dailyAvg = avgBaseDays > 0 ? trackedMonthSpent / avgBaseDays : 0;
  const projected = Math.round(monthSpent + dailyAvg * remainingDaysInMonth);
  const budgetDiff = monthlyBudget - projected;

  const startPillText =
    noSpend.isManualStart && noSpend.activeStartDate
      ? `Start: ${formatDisplayDate(noSpend.activeStartDate)} ✎`
      : 'Start: Auto ✎';

  const noSpendNotes: string[] = [];
  if (noSpend.startedThisMonth && noSpend.activeStartDate) {
    noSpendNotes.push(`since ${formatDisplayDate(noSpend.activeStartDate)}`);
  }
  if (noSpend.ignoredSparseOlder) {
    noSpendNotes.push('older sparse gap ignored');
  }

  return (
    <div className="flex flex-col gap-[13px]">
      <div className="period-tabs">
        {(
          [
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
            ['all', 'All Time'],
          ] as Array<[SummaryPeriod, string]>
        ).map(([p, label]) => (
          <button
            key={p}
            type="button"
            className={`period-tab ${summaryPeriod === p ? 'active' : ''}`}
            onClick={() => {
              hapticTap();
              onSetSummaryPeriod(p);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {summaryPeriod === 'month' && (
        <div className="month-select-wrap">
          <span className="section-title">Select Month</span>
          <select
            className="month-select"
            value={targetMonth}
            onChange={(e) => {
              hapticTap();
              onSelectSummaryMonth(e.target.value);
            }}
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 3-Card Overview + Quick Actions (Goals & PDF Report) */}
      <div className="card">
        <div className="section-head">
          <h2 className="section-title">{titles[summaryPeriod]}</h2>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              className="story-action-pill"
              onClick={() => {
                hapticTap();
                onOpenGoalsModal();
              }}
              title="Set monthly spending limits per category"
            >
              Goals
            </button>
            <button
              type="button"
              className="story-action-pill"
              onClick={() => {
                hapticTap();
                onOpenPdfModal(goalsMonthKey);
              }}
              title="Generate print-friendly PDF monthly report"
            >
              PDF Report
            </button>
            <span className="badge-pill">{summaryStats.count} records</span>
          </div>
        </div>
        <div className="sum-cards-3 tabular-nums">
          <div className="sum-mini-card earn">
            <div className="text-[11px] font-bold text-[var(--earning)]">Earnings</div>
            <div className="mt-1 text-[14.5px] font-extrabold text-[var(--earning)]">
              +{formatCurrency(summaryStats.totalEarned, privacyHidden)}
            </div>
          </div>
          <div className="sum-mini-card exp">
            <div className="text-[11px] font-bold text-[var(--expense)]">Expenses</div>
            <div className="mt-1 text-[14.5px] font-extrabold text-[var(--expense)]">
              -{formatCurrency(summaryStats.totalSpent, privacyHidden)}
            </div>
          </div>
          <div className="sum-mini-card net">
            <div className="text-[11px] font-bold text-[var(--accent)]">Net Flow</div>
            <div
              className="mt-1 text-[14.5px] font-extrabold"
              style={{
                color: summaryStats.netFlow >= 0 ? 'var(--earning)' : 'var(--expense)',
              }}
            >
              {formatSignedCurrency(summaryStats.netFlow, privacyHidden)}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-[1.4fr_1fr] gap-2">
          <button
            type="button"
            className="action-btn-full btn-indigo py-2.5 text-[12.5px]"
            onClick={() => {
              hapticTap();
              onGenerateMonthlyPdf(goalsMonthKey);
            }}
            title={`Export ${formatMonthLabel(goalsMonthKey)} expense report as PDF`}
          >
            <svg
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
                d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z"
              />
            </svg>
            <span>Export {formatMonthLabel(goalsMonthKey)} PDF</span>
          </button>
          <button
            type="button"
            className="action-btn-full btn-subtle py-2.5 text-[12.5px]"
            onClick={() => {
              hapticTap();
              onOpenPdfModal(goalsMonthKey);
            }}
            title="Preview report or share monthly digest"
          >
            <svg
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
            <span>Preview &amp; Share</span>
          </button>
        </div>
      </div>

      {/* Feature #8: AI Insights Section */}
      <AIInsightsCard
        entries={entries}
        customCategories={customCategories}
        monthlyBudget={monthlyBudget}
        categoryGoals={categoryGoals}
        summaryPeriod={summaryPeriod}
        selectedSummaryMonth={targetMonth}
        privacyHidden={privacyHidden}
      />

      {/* Feature #2: Category Spending Goals Progress Bars */}
      <div className="card">
        <div className="section-head">
          <div>
            <h3 className="section-title">Category Goals</h3>
            <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              {formatMonthLabel(goalsMonthKey)} monthly spending limits
            </div>
          </div>
          <button
            type="button"
            className="story-action-pill"
            onClick={() => {
              hapticTap();
              onOpenGoalsModal();
            }}
          >
            {categoryGoalRows.length > 0 ? 'Edit Goals' : '+ Set Goals'}
          </button>
        </div>

        {categoryGoalRows.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-center">
            <p className="m-0 text-[12px] text-[var(--text-secondary)]">
              Set monthly spending limits for individual categories like Foods, Market, or Uber to
              track budget adherence.
            </p>
            <button
              type="button"
              className="action-btn-full btn-indigo mx-auto mt-2.5 w-auto px-4 py-2 text-[12px]"
              onClick={() => {
                hapticTap();
                onOpenGoalsModal();
              }}
            >
              Set Category Goals
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 tabular-nums">
            {/* Overall Goals Consumption Strip with Color-Coded Progress Bar */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2.5 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[var(--text-secondary)]">
                  Tracked:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatCurrency(goalsOverview.totalTrackedSpent, privacyHidden)}
                  </strong>{' '}
                  / {formatCurrency(goalsOverview.totalLimit, privacyHidden)} (
                  {goalsOverview.overallPct}%)
                </span>
                <div className="flex items-center gap-2 font-extrabold">
                  {goalsOverview.overCount > 0 && (
                    <span className="text-[#e11d48]">{goalsOverview.overCount} over</span>
                  )}
                  {goalsOverview.warnCount > 0 && (
                    <span className="text-[#d97706]">{goalsOverview.warnCount} near</span>
                  )}
                  {goalsOverview.okCount > 0 && (
                    <span className="text-[#059669]">{goalsOverview.okCount} on track</span>
                  )}
                </div>
              </div>
              <div
                className="bar-bg mt-2 h-2"
                role="progressbar"
                aria-label="Overall category goals consumption"
                aria-valuenow={goalsOverview.overallPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="bar-fill"
                  style={{
                    width: `${Math.min(100, goalsOverview.overallPct)}%`,
                    backgroundColor:
                      goalsOverview.overallPct >= 100
                        ? '#e11d48'
                        : goalsOverview.overallPct >= 75
                          ? '#d97706'
                          : '#059669',
                  }}
                />
              </div>
            </div>

            {categoryGoalRows.map((row) => (
              <button
                key={row.catId}
                type="button"
                className="goal-progress-item w-full text-left transition-transform active:scale-[0.99]"
                onClick={() => {
                  hapticTap();
                  onOpenGoalsModal(row.catId);
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className={`cat-icon-wrap ${row.tint} h-7 w-7 shrink-0 rounded-[8px]`}>
                      <CategoryIcon id={row.catId} size={14} />
                    </div>
                    <span className="truncate text-[12.5px] font-extrabold text-[var(--text-primary)]">
                      {row.label}
                    </span>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-extrabold"
                    style={{color: row.barColor, backgroundColor: row.badgeBg}}
                  >
                    {row.status === 'over'
                      ? `Over · ${row.pct}%`
                      : row.status === 'warn'
                        ? `Near Limit · ${row.pct}%`
                        : `On Track · ${row.pct}%`}
                  </span>
                </div>

                <div
                  className="bar-bg mt-2 h-2.5"
                  role="progressbar"
                  aria-label={`${row.label} budget consumption`}
                  aria-valuenow={row.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="bar-fill"
                    style={{width: `${row.barPct}%`, backgroundColor: row.barColor}}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      {formatCurrency(row.spent, privacyHidden)}
                    </strong>{' '}
                    / {formatCurrency(row.limit, privacyHidden)}
                  </span>
                  <span className="font-bold" style={{color: row.barColor}}>
                    {row.status === 'over'
                      ? `${formatCurrency(Math.abs(row.remaining), privacyHidden)} over`
                      : `${formatCurrency(row.remaining, privacyHidden)} left`}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Feature #4: Monthly Spending by Category Pie Chart (Recharts) */}
      <div className="card">
        <div className="section-head">
          <div>
            <h3 className="section-title">Monthly Spending by Category</h3>
            <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              {effectivePieScope === 'month'
                ? `${formatMonthLabel(goalsMonthKey)} · Top expense areas`
                : `${badges[summaryPeriod]} · Top expense areas`}
            </div>
          </div>
          {summaryPeriod !== 'month' ? (
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] p-0.5 text-[10.5px] font-extrabold">
              <button
                type="button"
                className={`rounded-md px-2 py-1 transition-colors ${
                  effectivePieScope === 'month'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-muted)]'
                }`}
                onClick={() => {
                  hapticTap();
                  setPieScope('month');
                  setActivePieCatId(null);
                }}
              >
                Month
              </button>
              <button
                type="button"
                className={`rounded-md px-2 py-1 transition-colors ${
                  effectivePieScope === 'period'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-muted)]'
                }`}
                onClick={() => {
                  hapticTap();
                  setPieScope('period');
                  setActivePieCatId(null);
                }}
              >
                {badges[summaryPeriod]}
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-bold text-[var(--text-muted)]">
              {formatMonthLabel(goalsMonthKey)}
            </span>
          )}
        </div>

        {pieChartData.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 text-center text-[12px] text-[var(--text-muted)]">
            No expenses recorded for{' '}
            {effectivePieScope === 'month'
              ? formatMonthLabel(goalsMonthKey)
              : badges[summaryPeriod].toLowerCase()}{' '}
            yet.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Top Expense Area Callout */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] tabular-nums">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: pieChartData[0].color}}
                />
                <span className="truncate font-bold text-[var(--text-secondary)]">
                  Top Expense:{' '}
                  <strong className="text-[var(--text-primary)]">{pieChartData[0].name}</strong>
                </span>
              </div>
              <span className="shrink-0 font-extrabold text-[var(--expense)]">
                {formatCurrency(pieChartData[0].value, privacyHidden)} ({pieChartData[0].pct}%)
              </span>
            </div>

            {/* Lightweight Interactive SVG Donut Chart with Live Center Readout */}
            <CategoryDonutChart
              data={pieChartData}
              total={pieTotalSpent}
              activeId={activePieCatId}
              privacyHidden={privacyHidden}
              onSelectId={setActivePieCatId}
            />

            {/* Interactive Category Share Legend (Tap to Highlight Slice) */}
            <div className="grid grid-cols-1 gap-1.5 border-t border-[var(--border-color)] pt-2.5 text-[11.5px] tabular-nums sm:grid-cols-2">
              {pieChartData.map((item) => {
                const isSelected = activePieCatId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      hapticTap();
                      setActivePieCatId((prev) => (prev === item.id ? null : item.id));
                    }}
                    className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-transparent bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{backgroundColor: item.color}}
                      />
                      <span className="truncate font-bold text-[var(--text-primary)]">
                        {item.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-bold text-[var(--text-muted)]">
                      <strong className="text-[var(--text-primary)]">
                        {formatCurrency(item.value, privacyHidden)}
                      </strong>{' '}
                      · {item.pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Feature #5: Weekly Expense Trend Bar Chart (Recharts) */}
      <div className="card">
        <div className="section-head">
          <div>
            <h3 className="section-title">Weekly Expense Trend</h3>
            <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              Week total: {formatCurrency(weeklyTrend.weekTotal, privacyHidden)} · Avg:{' '}
              {formatCurrency(weeklyTrend.avgPerDay, privacyHidden)}/day
            </div>
          </div>
          {weeklyTrend.peakAmount > 0 && (
            <span className="text-[11px] font-bold text-[var(--expense)] tabular-nums">
              Peak: {weeklyTrend.peakDay}
            </span>
          )}
        </div>

        <WeeklyTrendBarChart series={weeklyTrend.series} privacyHidden={privacyHidden} />
        <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-semibold text-[var(--text-muted)]">
          <span>Monday – Sunday (Current Week)</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e11d48]" /> Today
          </span>
        </div>
      </div>

      {/* Money Story Card */}
      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Where is your money going?</h3>
          <span className="badge-pill smart">Money Story</span>
        </div>

        <div className="story-item">
          <div className="story-label">Today vs Yesterday</div>
          <div className="tabular-nums">
            Today: <strong>{formatCurrency(todaySpent, privacyHidden)}</strong> • Yesterday:{' '}
            <strong>{formatCurrency(yestSpent, privacyHidden)}</strong> •{' '}
            <span className="font-extrabold" style={{color: tvYColor}}>
              {tvYText}
            </span>
          </div>
        </div>

        <div className="story-item">
          <div className="story-label">Daily Average &amp; Pace</div>
          <div className="tabular-nums">
            {noSpend.hasHistory && avgBaseDays > 0 ? (
              monthlyBudget > 0 ? (
                <>
                  You&apos;re spending{' '}
                  <strong>{formatCurrency(Math.round(dailyAvg), privacyHidden)}/day</strong>
                  {noSpend.startedThisMonth && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {' '}
                      (over {avgBaseDays} tracked {avgBaseDays === 1 ? 'day' : 'days'})
                    </span>
                  )}
                  . At this pace you&apos;ll hit{' '}
                  <strong>{formatCurrency(projected, privacyHidden)}</strong> —{' '}
                  <span
                    className="font-extrabold"
                    style={{color: budgetDiff >= 0 ? 'var(--earning)' : 'var(--expense)'}}
                  >
                    {formatCurrency(Math.abs(budgetDiff), privacyHidden)}{' '}
                    {budgetDiff >= 0 ? 'under budget' : 'over budget!'}
                  </span>
                </>
              ) : (
                <>
                  You&apos;re averaging{' '}
                  <strong>{formatCurrency(Math.round(dailyAvg), privacyHidden)}/day</strong>
                  {noSpend.startedThisMonth && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {' '}
                      (over {avgBaseDays} tracked {avgBaseDays === 1 ? 'day' : 'days'})
                    </span>
                  )}
                  . At this pace you&apos;ll spend{' '}
                  <strong>{formatCurrency(projected, privacyHidden)}</strong> this month.
                </>
              )
            ) : noSpend.isStaleHistory ? (
              <span className="text-[var(--text-muted)]">
                No expenses logged recently — add a record this month to calculate your pace.
              </span>
            ) : (
              <span className="text-[var(--text-muted)]">
                Log your first expense to see your daily average and monthly pace.
              </span>
            )}
          </div>
        </div>

        <div className="story-item">
          <div className="story-label">Top 3 Leaks This Week</div>
          <div>
            {top3.length > 0 && weekSpent > 0 ? (
              <>
                <div className="mb-1 font-extrabold text-[var(--text-primary)]">
                  &ldquo;{getCategoryMeta(top3[0][0], customCategories, 'expense').label} is{' '}
                  {Math.round((top3[0][1] / weekSpent) * 100)}% of your spend this week&rdquo;
                </div>
                {top3.map(([cId, amt], i) => {
                  const m = getCategoryMeta(cId, customCategories, 'expense');
                  const p = Math.round((amt / weekSpent) * 100);
                  return (
                    <div key={cId} className="leak-row tabular-nums">
                      <span>
                        {i + 1}. {m.label}
                      </span>
                      <span className="text-[var(--expense)]">
                        {formatCurrency(amt, privacyHidden)} ({p}%)
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              <span className="text-[var(--text-muted)]">No expenses logged yet this week.</span>
            )}
          </div>
        </div>

        <div className="story-item">
          <div className="story-head-row">
            <div className="story-label">No-Spend Days</div>
            <button
              type="button"
              className="story-action-pill"
              onClick={() => {
                hapticTap();
                onOpenTrackingStartModal();
              }}
              title="Pin or reset your tracking start date"
            >
              {startPillText}
            </button>
          </div>
          <div>
            {noSpend.isStaleHistory ? (
              <span className="text-[var(--text-muted)]">
                No entries in the last 30 days — log an entry or set a custom start date to resume
                streak tracking.
              </span>
            ) : noSpend.hasHistory ? (
              <>
                Current streak:{' '}
                <strong
                  style={{color: noSpend.streak > 0 ? 'var(--earning)' : 'var(--text-primary)'}}
                >
                  {noSpend.streak} {noSpend.streak === 1 ? 'day' : 'days'}
                </strong>{' '}
                • This month:{' '}
                <strong>
                  {noSpend.noSpendThisMonth} of {noSpend.trackedDaysThisMonth}{' '}
                  {noSpend.trackedDaysThisMonth === 1 ? 'day' : 'days'}
                </strong>
                {noSpendNotes.length > 0 && (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {' '}
                    ({noSpendNotes.join(' • ')})
                  </span>
                )}
              </>
            ) : (
              <span className="text-[var(--text-muted)]">
                No records yet — log your first entry to start tracking no-spend days.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Cash vs Digital Reconciliation */}
      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Cash vs. Digital Reconciliation</h3>
          <span className="badge-pill">{badges[summaryPeriod]}</span>
        </div>
        <div className="split-grid tabular-nums">
          <div className="split-box">
            <div className="text-[11px] font-extrabold uppercase text-[var(--text-muted)]">
              Cash in Hand
            </div>
            <div
              className="mt-1 text-[17px] font-black"
              style={{color: summaryStats.cashNet >= 0 ? 'var(--earning)' : 'var(--expense)'}}
            >
              {formatSignedCurrency(summaryStats.cashNet, privacyHidden)}
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
              <span className="text-[var(--earning)]">
                +{formatCurrency(summaryStats.cashIn, privacyHidden)}
              </span>{' '}
              /{' '}
              <span className="text-[var(--expense)]">
                -{formatCurrency(summaryStats.cashOut, privacyHidden)}
              </span>
            </div>
          </div>

          <div className="split-box">
            <div className="text-[11px] font-extrabold uppercase text-[var(--text-muted)]">
              Digital (UPI+Bank)
            </div>
            <div
              className="mt-1 text-[17px] font-black"
              style={{color: summaryStats.digNet >= 0 ? 'var(--earning)' : 'var(--expense)'}}
            >
              {formatSignedCurrency(summaryStats.digNet, privacyHidden)}
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
              <span className="text-[var(--earning)]">
                +{formatCurrency(summaryStats.digIn, privacyHidden)}
              </span>{' '}
              /{' '}
              <span className="text-[var(--expense)]">
                -{formatCurrency(summaryStats.digOut, privacyHidden)}
              </span>
            </div>
          </div>
        </div>

        <div className="split-sub tabular-nums">
          <span>
            UPI Net: <strong>{formatSignedCurrency(summaryStats.upiNet, privacyHidden)}</strong>
          </span>
          <span>
            Bank Net: <strong>{formatSignedCurrency(summaryStats.bankNet, privacyHidden)}</strong>
          </span>
        </div>
      </div>

      {/* Earnings Breakdown */}
      <div className="card">
        <div className="section-head mb-1">
          <h3 className="section-title text-[var(--earning)]">Earnings Breakdown</h3>
          <span className="text-[12px] font-extrabold text-[var(--earning)] tabular-nums">
            +{formatCurrency(summaryStats.totalEarned, privacyHidden)}
          </span>
        </div>
        {summaryStats.earnPairs.length === 0 ? (
          <p className="mt-2 mb-0 text-[12px] text-[var(--text-muted)]">
            No earnings recorded for this period.
          </p>
        ) : (
          summaryStats.earnPairs.map(([catId, amt]) => {
            const meta = getCategoryMeta(catId, customCategories, 'earning');
            const pct =
              summaryStats.totalEarned > 0
                ? Math.round((amt / summaryStats.totalEarned) * 100)
                : 0;
            return (
              <div key={catId} className="breakdown-row tabular-nums">
                <div className="breakdown-labels">
                  <span>{meta.label}</span>
                  <span className="text-[var(--earning)]">
                    +{formatCurrency(amt, privacyHidden)} ({pct}%)
                  </span>
                </div>
                <div className="bar-bg">
                  <div
                    className="bar-fill"
                    style={{width: `${pct}%`, backgroundColor: meta.bar}}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Expenses Breakdown (with inline color-coded Category Goal progress bars) */}
      <div className="card">
        <div className="section-head mb-1">
          <h3 className="section-title text-[var(--expense)]">Expenses Breakdown</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="story-action-pill"
              onClick={() => {
                hapticTap();
                onOpenGoalsModal();
              }}
            >
              Goals ✎
            </button>
            <span className="text-[12px] font-extrabold text-[var(--expense)] tabular-nums">
              -{formatCurrency(summaryStats.totalSpent, privacyHidden)}
            </span>
          </div>
        </div>
        {summaryStats.expPairs.length === 0 ? (
          <p className="mt-2 mb-0 text-[12px] text-[var(--text-muted)]">
            No expenses recorded for this period.
          </p>
        ) : (
          summaryStats.expPairs.map(([catId, amt]) => {
            const meta = getCategoryMeta(catId, customCategories, 'expense');
            const pct =
              summaryStats.totalSpent > 0
                ? Math.round((amt / summaryStats.totalSpent) * 100)
                : 0;
            const goalLimit = Number(categoryGoals[catId]) || 0;
            const monthCatSpent = Math.round((monthSpentByCat[catId] || 0) * 100) / 100;
            const goalPct = goalLimit > 0 ? Math.round((monthCatSpent / goalLimit) * 100) : 0;
            const goalColor =
              goalPct >= 100 ? '#e11d48' : goalPct >= 75 ? '#d97706' : '#059669';
            const goalStatusLabel =
              goalPct >= 100 ? 'Over limit' : goalPct >= 75 ? 'Near limit' : 'On track';

            return (
              <div key={catId} className="breakdown-row tabular-nums">
                <div className="breakdown-labels">
                  <span className="flex items-center gap-1.5">
                    <span>{meta.label}</span>
                    {goalLimit > 0 ? (
                      <button
                        type="button"
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold"
                        style={{
                          color: goalColor,
                          backgroundColor:
                            goalPct >= 100
                              ? 'var(--expense-soft)'
                              : goalPct >= 75
                                ? 'var(--warn-soft)'
                                : 'var(--earning-soft)',
                        }}
                        onClick={() => {
                          hapticTap();
                          onOpenGoalsModal(catId);
                        }}
                      >
                        {goalPct}% of goal
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--text-muted)]"
                        onClick={() => {
                          hapticTap();
                          onOpenGoalsModal(catId);
                        }}
                      >
                        + Goal
                      </button>
                    )}
                  </span>
                  <span className="text-[var(--expense)]">
                    -{formatCurrency(amt, privacyHidden)} ({pct}%)
                  </span>
                </div>
                <div className="bar-bg">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${goalLimit > 0 ? Math.min(100, goalPct) : pct}%`,
                      backgroundColor: goalLimit > 0 ? goalColor : meta.bar,
                    }}
                  />
                </div>
                {goalLimit > 0 && (
                  <div className="mt-1 flex items-center justify-between text-[10.5px] font-semibold text-[var(--text-muted)]">
                    <span>
                      {formatMonthLabel(goalsMonthKey)} goal:{' '}
                      {formatCurrency(monthCatSpent, privacyHidden)} /{' '}
                      {formatCurrency(goalLimit, privacyHidden)}
                    </span>
                    <span className="font-extrabold" style={{color: goalColor}}>
                      {goalStatusLabel}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
