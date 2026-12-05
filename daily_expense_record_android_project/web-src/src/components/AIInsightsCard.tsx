import React, {useMemo, useState} from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  AIInsightsResult,
  CategoryGoals,
  CustomCategory,
  ExpenseEntry,
  SummaryPeriod,
} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  formatDateYMD,
  formatMonthLabel,
  getCategoryMeta,
  getStartOfWeekStr,
  getTodayStr,
  isOfflineStandaloneRuntime,
} from '../utils/storage';

interface AIInsightsCardProps {
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  monthlyBudget: number;
  categoryGoals: CategoryGoals;
  summaryPeriod: SummaryPeriod;
  selectedSummaryMonth: string;
  privacyHidden: boolean;
}

export const AIInsightsCard: React.FC<AIInsightsCardProps> = ({
  entries,
  customCategories,
  monthlyBudget,
  categoryGoals,
  summaryPeriod,
  selectedSummaryMonth,
  privacyHidden,
}) => {
  const isOnline = useOnlineStatus();
  const [loading, setLoading] = useState(false);
  const [excludeNotesFromAI, setExcludeNotesFromAI] = useState(true);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AIInsightsResult | null>(null);

  const analyticsPayload = useMemo(() => {
    const today = getTodayStr();
    const weekStart = getStartOfWeekStr();

    // Previous week range (7 days before weekStart through day before weekStart)
    const [wy, wm, wd] = weekStart.split('-').map(Number);
    const prevWeekStart = formatDateYMD(new Date(wy, wm - 1, wd - 7));
    const prevWeekEnd = formatDateYMD(new Date(wy, wm - 1, wd - 1));
    const curMonth = selectedSummaryMonth || today.slice(0, 7);

    let thisWeekTotal = 0;
    let lastWeekTotal = 0;
    let thisMonthTotal = 0;
    let thisMonthEarned = 0;
    let cashSpent = 0;
    let digitalSpent = 0;

    const periodCatMap: Record<string, number> = {};
    const thisWeekCat: Record<string, number> = {};
    const lastWeekCat: Record<string, number> = {};
    const monthCatSpent: Record<string, number> = {};

    let periodTotalSpent = 0;

    for (const item of entries) {
      const amt = Math.abs(Number(item.amount) || 0);
      if (amt <= 0) continue;

      const inPeriod =
        summaryPeriod === 'today'
          ? item.date === today
          : summaryPeriod === 'week'
            ? item.date >= weekStart && item.date <= today
            : summaryPeriod === 'month'
              ? Boolean(item.date && item.date.startsWith(curMonth))
              : true;

      if (item.date && item.date.startsWith(curMonth)) {
        if (item.type === 'earning') {
          thisMonthEarned += amt;
        } else {
          thisMonthTotal += amt;
          monthCatSpent[item.category] = (monthCatSpent[item.category] || 0) + amt;
        }
      }

      if (item.type !== 'expense') continue;

      if (inPeriod) {
        periodTotalSpent += amt;
        periodCatMap[item.category] = (periodCatMap[item.category] || 0) + amt;
        if ((item.paymentMode || 'UPI').toUpperCase() === 'CASH') {
          cashSpent += amt;
        } else {
          digitalSpent += amt;
        }
      }

      if (item.date >= weekStart && item.date <= today) {
        thisWeekTotal += amt;
        thisWeekCat[item.category] = (thisWeekCat[item.category] || 0) + amt;
      } else if (item.date >= prevWeekStart && item.date <= prevWeekEnd) {
        lastWeekTotal += amt;
        lastWeekCat[item.category] = (lastWeekCat[item.category] || 0) + amt;
      }
    }

    const categoryBreakdown = Object.entries(periodCatMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([catId, amount]) => ({
        category: getCategoryMeta(catId, customCategories, 'expense').label,
        amount: Math.round(amount * 100) / 100,
        sharePct: periodTotalSpent > 0 ? Math.round((amount / periodTotalSpent) * 100) : 0,
      }));

    const deltaCatIds = new Set([...Object.keys(thisWeekCat), ...Object.keys(lastWeekCat)]);
    const weeklyCategoryDelta = Array.from(deltaCatIds)
      .map((catId) => ({
        category: getCategoryMeta(catId, customCategories, 'expense').label,
        thisWeek: Math.round((thisWeekCat[catId] || 0) * 100) / 100,
        lastWeek: Math.round((lastWeekCat[catId] || 0) * 100) / 100,
      }))
      .sort((a, b) => Math.max(b.thisWeek, b.lastWeek) - Math.max(a.thisWeek, a.lastWeek))
      .slice(0, 10);

    const goalsSummary = Object.entries(categoryGoals)
      .filter(([, limit]) => Number(limit) > 0)
      .map(([catId, limit]) => ({
        category: getCategoryMeta(catId, customCategories, 'expense').label,
        spent: Math.round((monthCatSpent[catId] || 0) * 100) / 100,
        limit: Number(limit),
      }));

    // Privacy-first: exclude transaction notes by default unless user unchecks the privacy toggle
    const recentSample = entries.slice(0, 20).map((e) => ({
      date: e.date,
      type: e.type,
      category: getCategoryMeta(e.category, customCategories, e.type).label,
      amount: e.amount,
      mode: e.paymentMode,
      ...(!excludeNotesFromAI && e.note ? {note: e.note} : {}),
    }));

    const periodLabel =
      summaryPeriod === 'today'
        ? 'Today'
        : summaryPeriod === 'week'
          ? 'This Week'
          : summaryPeriod === 'month'
            ? formatMonthLabel(curMonth)
            : 'All Time';

    return {
      periodLabel,
      todayStr: today,
      monthlyBudget,
      thisWeekTotal: Math.round(thisWeekTotal * 100) / 100,
      lastWeekTotal: Math.round(lastWeekTotal * 100) / 100,
      thisMonthTotal: Math.round(thisMonthTotal * 100) / 100,
      thisMonthEarned: Math.round(thisMonthEarned * 100) / 100,
      categoryBreakdown,
      weeklyCategoryDelta,
      categoryGoals: goalsSummary,
      paymentSplit: {
        cashSpent: Math.round(cashSpent * 100) / 100,
        digitalSpent: Math.round(digitalSpent * 100) / 100,
      },
      recentSample,
    };
  }, [
    entries,
    customCategories,
    monthlyBudget,
    categoryGoals,
    summaryPeriod,
    selectedSummaryMonth,
    excludeNotesFromAI,
  ]);

  const hasEnoughData = entries.some((e) => e.type === 'expense' && e.amount > 0);
  const isOfflineStandalone = isOfflineStandaloneRuntime();

  const buildLocalStandaloneInsights = (): AIInsightsResult => {
    const {
      thisWeekTotal,
      lastWeekTotal,
      thisMonthTotal,
      monthlyBudget: budget,
      categoryBreakdown,
      weeklyCategoryDelta,
      categoryGoals: goalsList,
      paymentSplit,
    } = analyticsPayload;

    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    let headline = `Total tracked spending is ${fmt(thisMonthTotal)} this month.`;

    if (lastWeekTotal > 0 && thisWeekTotal > 0) {
      const diffPct = Math.round(((thisWeekTotal - lastWeekTotal) / lastWeekTotal) * 100);
      if (diffPct > 0) {
        headline = `You spent ${diffPct}% more this week (${fmt(thisWeekTotal)}) compared to last week (${fmt(lastWeekTotal)}).`;
      } else if (diffPct < 0) {
        headline = `You spent ${Math.abs(diffPct)}% less this week (${fmt(thisWeekTotal)}) compared to last week (${fmt(lastWeekTotal)}).`;
      } else {
        headline = `Your weekly spending held steady at ${fmt(thisWeekTotal)} compared to last week.`;
      }
    } else if (categoryBreakdown.length > 0) {
      const top = categoryBreakdown[0];
      headline = `${top.category} leads your ${analyticsPayload.periodLabel.toLowerCase()} expenses at ${fmt(top.amount)} (${top.sharePct}% share).`;
    }

    const highlights: string[] = [];

    const biggestShift = weeklyCategoryDelta
      .filter((d) => d.lastWeek > 0 && d.thisWeek > 0)
      .sort(
        (a, b) =>
          Math.abs((b.thisWeek - b.lastWeek) / b.lastWeek) -
          Math.abs((a.thisWeek - a.lastWeek) / a.lastWeek)
      )[0];
    if (biggestShift) {
      const pct = Math.round(
        ((biggestShift.thisWeek - biggestShift.lastWeek) / biggestShift.lastWeek) * 100
      );
      if (pct !== 0) {
        highlights.push(
          `You spent ${Math.abs(pct)}% ${pct > 0 ? 'more' : 'less'} on ${biggestShift.category} this week (${fmt(biggestShift.thisWeek)} vs ${fmt(biggestShift.lastWeek)} last week).`
        );
      }
    }

    if (categoryBreakdown.length > 0) {
      const top = categoryBreakdown[0];
      highlights.push(
        `Top expense category is ${top.category} at ${fmt(top.amount)} (${top.sharePct}% of period spend).`
      );
    }

    const overGoal = goalsList.find((g) => g.limit > 0 && g.spent >= g.limit);
    const nearGoal = goalsList.find(
      (g) => g.limit > 0 && g.spent < g.limit && g.spent / g.limit >= 0.75
    );
    if (overGoal) {
      highlights.push(
        `${overGoal.category} exceeded its monthly limit of ${fmt(overGoal.limit)} (spent ${fmt(overGoal.spent)}).`
      );
    } else if (nearGoal) {
      const pct = Math.round((nearGoal.spent / nearGoal.limit) * 100);
      highlights.push(
        `${nearGoal.category} is at ${pct}% of its ${fmt(nearGoal.limit)} monthly goal (${fmt(nearGoal.spent)} spent).`
      );
    }

    const splitTotal = paymentSplit.cashSpent + paymentSplit.digitalSpent;
    if (splitTotal > 0) {
      const digPct = Math.round((paymentSplit.digitalSpent / splitTotal) * 100);
      highlights.push(
        `Payment split: ${digPct}% digital (${fmt(paymentSplit.digitalSpent)}) vs ${100 - digPct}% cash (${fmt(paymentSplit.cashSpent)}).`
      );
    }

    let tip =
      'Set monthly category goals for your top 2 spending categories to keep weekly outflows predictable.';
    if (overGoal) {
      tip = `Pause discretionary ${overGoal.category} spending for the rest of the month to recover ${fmt(overGoal.spent - overGoal.limit)}.`;
    } else if (budget > 0 && thisMonthTotal > budget) {
      tip = `Monthly spend is ${fmt(thisMonthTotal - budget)} above your ${fmt(budget)} budget—trim your top category next week.`;
    } else if (categoryBreakdown.length > 0) {
      tip = `Cutting ${categoryBreakdown[0].category} by 15% would save about ${fmt(categoryBreakdown[0].amount * 0.15)} in this period.`;
    }

    return {
      headline,
      highlights: highlights.slice(0, 4),
      tip,
      generatedAt: new Date().toISOString(),
    };
  };

  const handleAnalyze = async () => {
    hapticTap();
    if (!hasEnoughData) {
      setErrorMsg('Log at least one expense entry first to generate spending insights.');
      return;
    }

    if (isOfflineStandalone) {
      setErrorMsg(null);
      setFallbackNotice('Showing on-device local insights (100% offline mode).');
      setResult(buildLocalStandaloneInsights());
      return;
    }

    if (!isOnline) {
      setErrorMsg(null);
      setFallbackNotice('Offline — showing on-device local insights.');
      setResult(buildLocalStandaloneInsights());
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setFallbackNotice(null);

    try {
      const resp = await fetch('/api/insights', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(analyticsPayload),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        throw new Error(data?.error || `AI service returned status ${resp.status}`);
      }
      setResult({
        headline: String(data.headline || ''),
        highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
        tip: String(data.tip || ''),
        generatedAt: String(data.generatedAt || new Date().toISOString()),
      });
      setFallbackNotice(null);
    } catch {
      // Automatic fallback to local on-device insights whenever AI fetch fails
      setErrorMsg(null);
      setFallbackNotice('AI service unavailable — showing local on-device insights instead.');
      setResult(buildLocalStandaloneInsights());
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <div className="section-head">
        <div className="flex items-center gap-1.5">
          <h3 className="section-title">Spending Insights</h3>
          <span className="text-[12px] font-semibold text-[var(--text-muted)]">
            · {analyticsPayload.periodLabel}
          </span>
        </div>
        <button
          type="button"
          className="story-action-pill"
          disabled={loading}
          onClick={handleAnalyze}
        >
          {loading ? 'Analyzing…' : result ? 'Refresh Analysis' : 'Analyze Patterns'}
        </button>
      </div>

      {/* Privacy toggle for excluding transaction notes from /api/insights (ON by default) */}
      {!isOfflineStandalone && (
        <label className="mb-2.5 flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            checked={excludeNotesFromAI}
            onChange={(e) => {
              hapticTap();
              setExcludeNotesFromAI(e.target.checked);
            }}
          />
          <span className="leading-snug">
            <strong className="text-[var(--text-primary)]">
              Exclude notes from AI analysis
            </strong>
            <span className="block text-[11.5px] text-[var(--text-muted)]">
              On by default — personal notes are stripped before sending totals to /api/insights.
            </span>
          </span>
        </label>
      )}

      {privacyHidden && result ? (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-[13px] text-[var(--text-muted)]">
          Privacy mode is active — unhide balances in the header to view detailed spending figures.
        </div>
      ) : loading ? (
        <div className="space-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3">
          <div className="h-3.5 w-3/4 animate-pulse rounded bg-[var(--border-color)]" />
          <div className="h-3 w-full animate-pulse rounded bg-[var(--border-color)]" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--border-color)]" />
        </div>
      ) : errorMsg ? (
        <div className="rounded-xl border border-[var(--expense-border)] bg-[var(--expense-soft)] p-3 text-[13px] text-[var(--text-primary)]">
          <div className="font-bold text-[var(--expense)]">Insights notice</div>
          <div className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {errorMsg}
          </div>
        </div>
      ) : result ? (
        <div className="space-y-2.5">
          {fallbackNotice && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[12px] text-[var(--text-secondary)]">
              <span>{fallbackNotice}</span>
              {isOnline && !isOfflineStandalone && (
                <button
                  type="button"
                  className="shrink-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                  onClick={handleAnalyze}
                >
                  Retry AI
                </button>
              )}
            </div>
          )}
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3">
            <div className="text-[14px] font-extrabold leading-snug text-[var(--text-primary)]">
              {result.headline}
            </div>
            {result.highlights.length > 0 && (
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {result.highlights.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </div>
          {result.tip && (
            <div className="rounded-xl border border-[var(--earning-border)] bg-[var(--earning-soft)] px-3 py-2 text-[13px] leading-snug text-[var(--text-primary)]">
              <strong className="text-[var(--earning)]">Tip:</strong> {result.tip}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          {hasEnoughData
            ? 'Get a summary of week-over-week shifts, top spending categories, and budget pace from your logged transactions (falls back to local analysis if offline or AI is unavailable).'
            : 'Add a few expenses first, then tap Analyze Patterns to uncover weekly shifts and savings tips.'}
        </div>
      )}
    </div>
  );
};
