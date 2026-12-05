import React, {useMemo, useState} from 'react';
import {CustomCategory, ExpenseEntry} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getCategoryMeta,
  getCurrentMonthKey,
  getTodayStr,
} from '../utils/storage';

interface CalendarTabProps {
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  privacyHidden: boolean;
  activeHistoryDateFilter: string | null;
  onSelectDateForHistory: (ymd: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export const CalendarTab: React.FC<CalendarTabProps> = ({
  entries,
  customCategories,
  privacyHidden,
  activeHistoryDateFilter,
  onSelectDateForHistory,
}) => {
  const [calendarMonth, setCalendarMonth] = useState<string>(() =>
    activeHistoryDateFilter && /^\d{4}-\d{2}/.test(activeHistoryDateFilter)
      ? activeHistoryDateFilter.slice(0, 7)
      : getCurrentMonthKey()
  );

  const todayStr = getTodayStr();
  const currentYM = getCurrentMonthKey();

  const monthData = useMemo(() => {
    const [year, month] = calendarMonth.split('-').map(Number);
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();

    const byDate: Record<
      string,
      {
        entries: ExpenseEntry[];
        expenseTotal: number;
        earningTotal: number;
      }
    > = {};

    let monthExpense = 0;
    let monthEarning = 0;
    let totalCount = 0;

    for (const item of entries) {
      if (!item.date || !item.date.startsWith(calendarMonth)) continue;
      if (!byDate[item.date]) {
        byDate[item.date] = {entries: [], expenseTotal: 0, earningTotal: 0};
      }
      byDate[item.date].entries.push(item);
      totalCount++;
      const amt = Math.abs(Number(item.amount) || 0);
      if (item.type === 'earning') {
        byDate[item.date].earningTotal += amt;
        monthEarning += amt;
      } else {
        byDate[item.date].expenseTotal += amt;
        monthExpense += amt;
      }
    }

    const cells: Array<{
      ymd: string | null;
      dayNum: number | null;
      expenseTotal: number;
      earningTotal: number;
      count: number;
    }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ymd: null, dayNum: null, expenseTotal: 0, earningTotal: 0, count: 0});
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = `${calendarMonth}-${String(d).padStart(2, '0')}`;
      const bucket = byDate[ymd];
      cells.push({
        ymd,
        dayNum: d,
        expenseTotal: bucket?.expenseTotal || 0,
        earningTotal: bucket?.earningTotal || 0,
        count: bucket?.entries.length || 0,
      });
    }

    const activeDays = Object.entries(byDate)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ymd, bucket]) => ({
        ymd,
        ...bucket,
        net: bucket.earningTotal - bucket.expenseTotal,
      }));

    return {
      cells,
      activeDays,
      monthExpense: Math.round(monthExpense * 100) / 100,
      monthEarning: Math.round(monthEarning * 100) / 100,
      monthNet: Math.round((monthEarning - monthExpense) * 100) / 100,
      totalCount,
    };
  }, [entries, calendarMonth]);

  return (
    <div className="flex flex-col gap-[12px]">
      {/* Month-by-Month Calendar Card */}
      <section className="card">
        <div className="calendar-nav-head">
          <button
            type="button"
            className="cal-nav-btn"
            aria-label="Previous Month"
            onClick={() => {
              hapticTap();
              setCalendarMonth((prev) => shiftYearMonth(prev, -1));
            }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>

          <div className="text-center">
            <h2 className="m-0 text-[15px] font-extrabold text-[var(--text-primary)]">
              {formatMonthLabel(calendarMonth)}
            </h2>
            <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              {monthData.activeDays.length} active{' '}
              {monthData.activeDays.length === 1 ? 'day' : 'days'} · {monthData.totalCount}{' '}
              {monthData.totalCount === 1 ? 'entry' : 'entries'}
            </div>
          </div>

          <div className="flex items-center gap-1">
            {calendarMonth !== currentYM && (
              <button
                type="button"
                className="date-today-btn"
                onClick={() => {
                  hapticTap();
                  setCalendarMonth(currentYM);
                }}
              >
                Today
              </button>
            )}
            <button
              type="button"
              className="cal-nav-btn"
              aria-label="Next Month"
              onClick={() => {
                hapticTap();
                setCalendarMonth((prev) => shiftYearMonth(prev, 1));
              }}
            >
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Monthly Totals Strip */}
        <div className="sum-cards-3 mb-3 tabular-nums">
          <div className="sum-mini-card earn">
            <div className="text-[10.5px] font-bold text-[var(--earning)]">Earned</div>
            <div className="mt-0.5 text-[13px] font-extrabold text-[var(--earning)]">
              +{formatCurrency(monthData.monthEarning, privacyHidden)}
            </div>
          </div>
          <div className="sum-mini-card exp">
            <div className="text-[10.5px] font-bold text-[var(--expense)]">Spent</div>
            <div className="mt-0.5 text-[13px] font-extrabold text-[var(--expense)]">
              -{formatCurrency(monthData.monthExpense, privacyHidden)}
            </div>
          </div>
          <div className="sum-mini-card net">
            <div className="text-[10.5px] font-bold text-[var(--accent)]">Net</div>
            <div
              className="mt-0.5 text-[13px] font-extrabold"
              style={{
                color: monthData.monthNet >= 0 ? 'var(--earning)' : 'var(--expense)',
              }}
            >
              {formatSignedCurrency(monthData.monthNet, privacyHidden)}
            </div>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="calendar-weekdays">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="calendar-weekday-lbl">
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="calendar-grid">
          {monthData.cells.map((cell, idx) => {
            if (!cell.ymd || cell.dayNum === null) {
              return <div key={`empty-${idx}`} className="cal-day-empty" />;
            }
            const isToday = cell.ymd === todayStr;
            const isFiltered = activeHistoryDateFilter === cell.ymd;
            const hasExp = cell.expenseTotal > 0;
            const hasEarn = cell.earningTotal > 0;

            return (
              <button
                key={cell.ymd}
                type="button"
                className={`cal-day-cell ${isFiltered ? 'selected' : ''} ${isToday ? 'today' : ''} ${cell.count > 0 ? 'has-activity' : ''}`}
                onClick={() => {
                  hapticTap();
                  onSelectDateForHistory(cell.ymd!);
                }}
                aria-label={`${formatDisplayDate(cell.ymd)}, ${cell.count} transactions. Tap to view in History.`}
              >
                <span className="cal-day-num">{cell.dayNum}</span>
                <div className="cal-dots-row" aria-hidden="true">
                  {hasExp && <span className="cal-dot exp" title="Expense" />}
                  {hasEarn && <span className="cal-dot earn" title="Earning" />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[var(--border-color)] pt-2.5 text-[11px] font-semibold text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="cal-dot exp" /> Expense
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="cal-dot earn" /> Earning
            </span>
          </div>
          <span>Tap a date to filter History</span>
        </div>
      </section>

      {/* Active Days Quick List for Current Viewed Month */}
      <section className="card">
        <div className="section-head">
          <h3 className="section-title">Active Days in {formatMonthLabel(calendarMonth)}</h3>
          <span className="badge-pill">{monthData.activeDays.length} days</span>
        </div>

        {monthData.activeDays.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 text-center text-[12px] text-[var(--text-muted)]">
            No transactions recorded in {formatMonthLabel(calendarMonth)} yet. Tap any date above to
            open History for that day.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {monthData.activeDays.map((day) => {
              const topCat = day.entries[0]
                ? getCategoryMeta(day.entries[0].category, customCategories, day.entries[0].type)
                    .label
                : '';
              return (
                <button
                  key={day.ymd}
                  type="button"
                  className="cal-active-day-row"
                  onClick={() => {
                    hapticTap();
                    onSelectDateForHistory(day.ymd);
                  }}
                >
                  <div className="min-w-0 text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-extrabold text-[var(--text-primary)]">
                        {formatDisplayDate(day.ymd)}
                      </span>
                      <span className="flex items-center gap-1">
                        {day.expenseTotal > 0 && <span className="cal-dot exp" />}
                        {day.earningTotal > 0 && <span className="cal-dot earn" />}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-semibold text-[var(--text-muted)]">
                      {day.entries.length} {day.entries.length === 1 ? 'entry' : 'entries'}
                      {topCat ? ` · ${topCat}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <div className="text-right">
                      <div
                        className="text-[12.5px] font-extrabold"
                        style={{
                          color: day.net >= 0 ? 'var(--earning)' : 'var(--expense)',
                        }}
                      >
                        {formatSignedCurrency(day.net, privacyHidden)}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                        {day.earningTotal > 0 ? `+${formatCurrency(day.earningTotal, privacyHidden)} ` : ''}
                        {day.expenseTotal > 0 ? `-${formatCurrency(day.expenseTotal, privacyHidden)}` : ''}
                      </div>
                    </div>
                    <svg
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      viewBox="0 0 24 24"
                      className="text-[var(--text-muted)]"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                    </svg>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
