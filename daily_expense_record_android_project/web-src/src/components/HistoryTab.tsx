import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CustomCategory, ExpenseEntry, HistoryViewMode} from '../types';
import {hapticTap} from '../utils/haptics';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  formatSignedCurrency,
  getAllCategories,
  getCategoryMeta,
  getCurrentMonthKey,
  getTodayStr,
} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';
import {SwipeableTxCard} from './SwipeableTxCard';

interface HistoryTabProps {
  entries: ExpenseEntry[];
  trashEntries: ExpenseEntry[];
  customCategories: CustomCategory[];
  privacyHidden: boolean;
  historyFilter: string;
  selectedDateFilter: string | null;
  onSetHistoryFilter: (filterId: string) => void;
  onClearDateFilter: () => void;
  onOpenCalendarTab: () => void;
  onEditEntry: (id: string) => void;
  onMoveToTrash: (id: string) => void;
  onRestoreFromTrash: (id: string) => void;
  onDeleteForever: (id: string) => void;
  onEmptyTrash: () => void;
  onGoToRecord: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

type FlatHistoryRow =
  | {kind: 'header'; key: string; dateStr: string; dayNet: number; estHeight: number}
  | {kind: 'entry'; key: string; entry: ExpenseEntry; estHeight: number};

const VIRTUALIZE_THRESHOLD = 40;
const HEADER_ROW_HEIGHT = 38;
const ENTRY_ROW_BASE_HEIGHT = 80;
const OVERSCAN_PX = 480;

function estimateEntryRowHeight(entry: ExpenseEntry): number {
  const noteLen = (entry.note || '').length;
  const extraLines = noteLen > 32 ? Math.min(4, Math.ceil((noteLen - 32) / 36)) : 0;
  return ENTRY_ROW_BASE_HEIGHT + extraLines * 17;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  entries,
  trashEntries,
  customCategories,
  privacyHidden,
  historyFilter,
  selectedDateFilter,
  onSetHistoryFilter,
  onClearDateFilter,
  onOpenCalendarTab,
  onEditEntry,
  onMoveToTrash,
  onRestoreFromTrash,
  onDeleteForever,
  onEmptyTrash,
  onGoToRecord,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<HistoryViewMode>('list');
  const [calendarMonth, setCalendarMonth] = useState<string>(getCurrentMonthKey);
  const [selectedCalDate, setSelectedCalDate] = useState<string>(getTodayStr);

  const isTrashView = historyFilter === 'TRASH';
  const effectiveViewMode: HistoryViewMode =
    isTrashView || Boolean(selectedDateFilter) ? 'list' : viewMode;

  const filterPills = useMemo(
    () => [
      {id: 'ALL', label: 'All', isTrash: false, count: 0},
      {id: 'EXPENSE', label: 'Expenses (-₹)', isTrash: false, count: 0},
      {id: 'EARNING', label: 'Earnings (+₹)', isTrash: false, count: 0},
      {id: 'TRASH', label: 'Trash', isTrash: true, count: trashEntries.length},
      ...getAllCategories(customCategories).map((c) => ({
        id: c.id,
        label: c.label,
        isTrash: false,
        count: 0,
      })),
    ],
    [customCategories, trashEntries.length]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sourceList = isTrashView ? trashEntries : entries;

    return sourceList.filter((item) => {
      const isEarn = item.type === 'earning';
      if (!isTrashView) {
        if (selectedDateFilter && item.date !== selectedDateFilter) return false;
        if (historyFilter === 'EXPENSE' && isEarn) return false;
        if (historyFilter === 'EARNING' && !isEarn) return false;
        if (historyFilter !== 'ALL' && historyFilter !== 'EXPENSE' && historyFilter !== 'EARNING') {
          if (item.category !== historyFilter) return false;
        }
      }
      if (q) {
        const meta = getCategoryMeta(item.category, customCategories, item.type);
        const hay = `${meta.label} ${item.category} ${item.note || ''} ${item.paymentMode || ''} ${item.amount} ${isEarn ? 'earning' : 'expense'}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [isTrashView, trashEntries, entries, historyFilter, selectedDateFilter, searchQuery, customCategories]);

  // Calendar grid computation for the active calendarMonth
  const calendarData = useMemo(() => {
    const [year, month] = calendarMonth.split('-').map(Number);
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();

    const byDate: Record<
      string,
      {entries: ExpenseEntry[]; expenseTotal: number; earningTotal: number}
    > = {};

    let monthExpense = 0;
    let monthEarning = 0;

    for (const item of filtered) {
      if (!item.date || !item.date.startsWith(calendarMonth)) continue;
      if (!byDate[item.date]) {
        byDate[item.date] = {entries: [], expenseTotal: 0, earningTotal: 0};
      }
      byDate[item.date].entries.push(item);
      if (item.type === 'earning') {
        byDate[item.date].earningTotal += item.amount;
        monthEarning += item.amount;
      } else {
        byDate[item.date].expenseTotal += item.amount;
        monthExpense += item.amount;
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

    return {
      cells,
      byDate,
      monthExpense,
      monthEarning,
      monthNet: monthEarning - monthExpense,
    };
  }, [calendarMonth, filtered]);

  const selectedDayItems = useMemo(() => {
    if (!selectedCalDate) return [];
    return calendarData.byDate[selectedCalDate]?.entries || [];
  }, [calendarData.byDate, selectedCalDate]);

  const selectedDayNet = useMemo(() => {
    let sum = 0;
    selectedDayItems.forEach((i) => {
      sum += i.type === 'earning' ? i.amount : -i.amount;
    });
    return sum;
  }, [selectedDayItems]);

  const netSum = useMemo(() => {
    let sum = 0;
    filtered.forEach((i) => {
      sum += i.type === 'earning' ? i.amount : -i.amount;
    });
    return sum;
  }, [filtered]);

  const groupedByDate = useMemo(() => {
    const groups: Record<string, ExpenseEntry[]> = {};
    filtered.forEach((item) => {
      const d = item.date || getTodayStr();
      if (!groups[d]) groups[d] = [];
      groups[d].push(item);
    });
    const dates = Object.keys(groups).sort((a, b) => b.localeCompare(a));
    return dates.map((dateStr) => {
      const dayItems = groups[dateStr];
      let dayNet = 0;
      dayItems.forEach((i) => {
        dayNet += i.type === 'earning' ? i.amount : -i.amount;
      });
      return {dateStr, dayItems, dayNet};
    });
  }, [filtered]);

  const flatRows = useMemo<FlatHistoryRow[]>(() => {
    const out: FlatHistoryRow[] = [];
    groupedByDate.forEach(({dateStr, dayItems, dayNet}) => {
      out.push({
        kind: 'header',
        key: `hdr_${dateStr}`,
        dateStr,
        dayNet,
        estHeight: HEADER_ROW_HEIGHT,
      });
      dayItems.forEach((entry) => {
        out.push({
          kind: 'entry',
          key: entry.id,
          entry,
          estHeight: estimateEntryRowHeight(entry),
        });
      });
    });
    return out;
  }, [groupedByDate]);

  // Measured row heights (M2 fix: dynamically measure actual rendered row heights so wrapped notes never drift)
  const measuredHeightsRef = useRef<Map<string, number>>(new Map());
  const rowNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const [measureVersion, setMeasureVersion] = useState(0);
  const measureRafRef = useRef<number | null>(null);
  const lastViewportWidthRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerWidth : 0
  );

  const scheduleMeasureBump = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      setMeasureVersion((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entriesList) => {
      let changed = false;
      for (const roEntry of entriesList) {
        const el = roEntry.target as HTMLDivElement;
        const key = el.dataset.vkey;
        if (!key) continue;
        const h = Math.round(el.getBoundingClientRect().height * 10) / 10;
        if (h <= 0) continue;
        const prev = measuredHeightsRef.current.get(key);
        if (prev === undefined || Math.abs(prev - h) > 0.5) {
          measuredHeightsRef.current.set(key, h);
          changed = true;
        }
      }
      if (changed) scheduleMeasureBump();
    });
    resizeObserverRef.current = ro;

    // Observe any nodes already attached
    rowNodesRef.current.forEach((node) => ro.observe(node));

    return () => {
      ro.disconnect();
      resizeObserverRef.current = null;
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
    };
  }, [scheduleMeasureBump]);

  const registerRowNode = useCallback(
    (key: string, node: HTMLDivElement | null) => {
      const prevNode = rowNodesRef.current.get(key);
      if (prevNode && prevNode !== node) {
        resizeObserverRef.current?.unobserve(prevNode);
        rowNodesRef.current.delete(key);
      }
      if (node) {
        node.dataset.vkey = key;
        rowNodesRef.current.set(key, node);
        resizeObserverRef.current?.observe(node);
        const h = Math.round(node.getBoundingClientRect().height * 10) / 10;
        if (h > 0) {
          const prev = measuredHeightsRef.current.get(key);
          if (prev === undefined || Math.abs(prev - h) > 0.5) {
            measuredHeightsRef.current.set(key, h);
            scheduleMeasureBump();
          }
        }
      }
    },
    [scheduleMeasureBump]
  );

  // Prefix offsets for O(log N) binary-search windowing using real measured heights
  const {offsets, totalVirtualHeight} = useMemo(() => {
    const arr = new Float64Array(flatRows.length + 1);
    const measured = measuredHeightsRef.current;
    let y = 0;
    for (let i = 0; i < flatRows.length; i++) {
      arr[i] = y;
      const row = flatRows[i];
      y += measured.get(row.key) ?? row.estHeight;
    }
    arr[flatRows.length] = y;
    return {offsets: arr, totalVirtualHeight: y};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flatRows, measureVersion]);

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const [visibleRange, setVisibleRange] = useState<{start: number; end: number}>({
    start: 0,
    end: 50,
  });

  const shouldVirtualize =
    effectiveViewMode === 'list' && flatRows.length > VIRTUALIZE_THRESHOLD;

  const recalcVisibleWindow = useCallback(() => {
    if (!shouldVirtualize) return;
    const container = listContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const viewTop = Math.max(0, -rect.top - OVERSCAN_PX);
    const viewBottom = Math.max(0, window.innerHeight - rect.top + OVERSCAN_PX);

    // Binary search first index with offsets[i + 1] >= viewTop
    let lo = 0;
    let hi = flatRows.length - 1;
    let startIdx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid + 1] < viewTop) {
        lo = mid + 1;
      } else {
        startIdx = mid;
        hi = mid - 1;
      }
    }

    // Binary search last index with offsets[i] <= viewBottom
    lo = startIdx;
    hi = flatRows.length - 1;
    let endIdx = flatRows.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] <= viewBottom) {
        endIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    setVisibleRange((prev) =>
      prev.start === startIdx && prev.end === endIdx
        ? prev
        : {start: startIdx, end: endIdx}
    );
  }, [shouldVirtualize, flatRows.length, offsets]);

  useEffect(() => {
    if (!shouldVirtualize) return;
    let rafId: number | null = null;
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        recalcVisibleWindow();
      });
    };

    const handleResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth !== lastViewportWidthRef.current) {
        lastViewportWidthRef.current = window.innerWidth;
        measuredHeightsRef.current.clear();
        // Immediately re-measure currently mounted nodes
        rowNodesRef.current.forEach((node, key) => {
          const h = Math.round(node.getBoundingClientRect().height * 10) / 10;
          if (h > 0) measuredHeightsRef.current.set(key, h);
        });
        scheduleMeasureBump();
      }
      schedule();
    };

    recalcVisibleWindow();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', handleResize, {passive: true});

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', handleResize);
    };
  }, [shouldVirtualize, recalcVisibleWindow, scheduleMeasureBump]);

  const todayStr = getTodayStr();

  return (
    <div className="flex flex-col gap-[11px]">
      {/* Active Date Filter Banner (from Calendar Tab) */}
      {!isTrashView && selectedDateFilter && (
        <div className="date-filter-banner">
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold uppercase text-[var(--accent)]">
              Calendar Date Filter
            </div>
            <div className="truncate text-[13px] font-extrabold text-[var(--text-primary)]">
              {formatDisplayDate(selectedDateFilter)} ({selectedDateFilter})
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              className="loan-mini-btn"
              onClick={() => {
                hapticTap();
                onOpenCalendarTab();
              }}
            >
              Calendar
            </button>
            <button
              type="button"
              className="story-action-pill"
              onClick={() => {
                hapticTap();
                onClearDateFilter();
              }}
            >
              Show All &times;
            </button>
          </div>
        </div>
      )}

      {/* List / Calendar View Switcher */}
      {!isTrashView && !selectedDateFilter && (
        <div className="subtab-switcher" role="tablist" aria-label="History View Mode">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveViewMode === 'list'}
            className={`subtab-btn ${effectiveViewMode === 'list' ? 'active' : ''}`}
            onClick={() => {
              hapticTap();
              setViewMode('list');
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm0 5.25h.007v.008H3.75V12zm0 5.25h.007v.008H3.75v-.008z" />
            </svg>
            <span>List View</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveViewMode === 'calendar'}
            className={`subtab-btn ${effectiveViewMode === 'calendar' ? 'active' : ''}`}
            onClick={() => {
              hapticTap();
              setViewMode('calendar');
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
              />
            </svg>
            <span>Calendar</span>
          </button>
        </div>
      )}

      {/* Search input filtering by note, category, payment mode, or amount */}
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
          className="search-input pr-9"
          aria-label="Filter transactions by note or category"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by note, category, mode, or amount..."
        />
        {searchQuery && (
          <button
            type="button"
            className="search-clear-btn"
            aria-label="Clear search"
            onClick={() => {
              hapticTap();
              setSearchQuery('');
            }}
          >
            &times;
          </button>
        )}
      </div>

      {/* Category & Type Filter Pills */}
      <div className="filter-scroll">
        {filterPills.map((p) => {
          const active = historyFilter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              className={`filter-pill ${p.isTrash ? 'trash-pill' : ''} ${active ? 'active' : ''}`}
                onClick={() => {
                  hapticTap();
                  onSetHistoryFilter(p.id);
                }}
              >
                <span>{p.label}</span>
                {p.isTrash && <span className="trash-count-badge">{p.count}</span>}
              </button>
            );
          })}
        </div>

        {isTrashView && trashEntries.length > 0 && (
          <div className="trash-banner">
            <span>Deleted items stay here safely until restored or cleared.</span>
            <button
              type="button"
              className="perm-del-btn shrink-0"
              onClick={() => {
                hapticTap();
                onEmptyTrash();
              }}
            >
              Empty Trash
            </button>
          </div>
        )}

      {/* CALENDAR VIEW */}
      {effectiveViewMode === 'calendar' ? (
        <div className="flex flex-col gap-[12px]">
          <section className="card">
            <div className="calendar-nav-head">
              <button
                type="button"
                className="cal-nav-btn"
                aria-label="Previous Month"
                onClick={() => {
                  hapticTap();
                  const nextYm = shiftYearMonth(calendarMonth, -1);
                  setCalendarMonth(nextYm);
                  setSelectedCalDate(`${nextYm}-01`);
                }}
              >
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
              </button>

              <div className="text-center">
                <div className="text-[14px] font-extrabold text-[var(--text-primary)]">
                  {formatMonthLabel(calendarMonth)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  <span className="text-[var(--earning)]">
                    +{formatCurrency(calendarData.monthEarning, privacyHidden)}
                  </span>{' '}
                  ·{' '}
                  <span className="text-[var(--expense)]">
                    -{formatCurrency(calendarData.monthExpense, privacyHidden)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {calendarMonth !== getCurrentMonthKey() && (
                  <button
                    type="button"
                    className="date-today-btn"
                    onClick={() => {
                      hapticTap();
                      setCalendarMonth(getCurrentMonthKey());
                      setSelectedCalDate(todayStr);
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
                    const nextYm = shiftYearMonth(calendarMonth, 1);
                    setCalendarMonth(nextYm);
                    setSelectedCalDate(`${nextYm}-01`);
                  }}
                >
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="calendar-weekdays">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="calendar-weekday-lbl">
                  {wd}
                </div>
              ))}
            </div>

            <div className="calendar-grid">
              {calendarData.cells.map((cell, idx) => {
                if (!cell.ymd || cell.dayNum === null) {
                  return <div key={`empty-${idx}`} className="cal-day-empty" />;
                }
                const isSelected = selectedCalDate === cell.ymd;
                const isToday = cell.ymd === todayStr;
                const hasExp = cell.expenseTotal > 0;
                const hasEarn = cell.earningTotal > 0;

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    className={`cal-day-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${cell.count > 0 ? 'has-activity' : ''}`}
                    onClick={() => {
                      hapticTap();
                      setSelectedCalDate(cell.ymd!);
                    }}
                    aria-label={`${formatDisplayDate(cell.ymd)}, ${cell.count} entries`}
                    aria-pressed={isSelected}
                  >
                    <span className="cal-day-num">{cell.dayNum}</span>
                    <div className="cal-dots-row" aria-hidden="true">
                      {hasExp && <span className="cal-dot exp" />}
                      {hasEarn && <span className="cal-dot earn" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-color)] pt-2 text-[10.5px] font-semibold text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="cal-dot exp" /> Expense
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="cal-dot earn" /> Earning
                </span>
              </div>
              <span>Tap any date to inspect</span>
            </div>
          </section>

          {/* Selected Date Entries */}
          <div className="history-strip">
            <span className="font-extrabold text-[var(--text-primary)]">
              {formatDisplayDate(selectedCalDate)} ({selectedDayItems.length})
            </span>
            <span
              className="tabular-nums"
              style={{
                color:
                  selectedDayNet > 0
                    ? 'var(--earning)'
                    : selectedDayNet < 0
                      ? 'var(--expense)'
                      : 'var(--text-muted)',
              }}
            >
              Net: {formatSignedCurrency(selectedDayNet, privacyHidden)}
            </span>
          </div>

          {selectedDayItems.length === 0 ? (
            <div className="empty-state">
              <strong>No entries on {formatDisplayDate(selectedCalDate)}</strong>
              <span>Tap another highlighted date on the calendar or record a new entry.</span>
              <button
                type="button"
                className="action-btn-full btn-indigo w-auto px-4 py-2.5"
                onClick={onGoToRecord}
              >
                + Add Entry
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {selectedDayItems.map((item) => (
                <SwipeableTxCard
                  key={item.id}
                  item={item}
                  customCategories={customCategories}
                  privacyHidden={privacyHidden}
                  onEdit={onEditEntry}
                  onTrash={onMoveToTrash}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* LIST VIEW & TRASH VIEW */
        <>
          <div className="history-strip">
            <span className="text-[var(--text-muted)]">
              {isTrashView
                ? `${filtered.length} deleted ${filtered.length === 1 ? 'record' : 'records'}`
                : `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'}`}
            </span>
            <span
              className="tabular-nums"
              style={{
                color:
                  netSum > 0
                    ? 'var(--earning)'
                    : netSum < 0
                      ? 'var(--expense)'
                      : 'var(--text-primary)',
              }}
            >
              Net: {formatSignedCurrency(netSum, privacyHidden)}
            </span>
          </div>

          {!isTrashView && (
            <div className="hint-text -mt-1 text-center">
              Tap item to edit • Swipe right to edit • Swipe left to delete
            </div>
          )}

          <div className="flex flex-col gap-[13px]">
            {filtered.length === 0 ? (
              isTrashView ? (
                <div className="empty-state">
                  <strong>Trash is empty</strong>
                  <span>Deleted records stay here safely so you can restore them anytime.</span>
                </div>
              ) : (
                <div className="empty-state">
                  <strong>
                    {selectedDateFilter
                      ? `No entries on ${formatDisplayDate(selectedDateFilter)}`
                      : 'No records found'}
                  </strong>
                  <span>
                    {selectedDateFilter
                      ? 'Pick another date in Calendar or view all dates.'
                      : 'Start tracking your cash flow in 3 seconds.'}
                  </span>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {selectedDateFilter && (
                      <button
                        type="button"
                        className="action-btn-full btn-subtle w-auto px-4 py-2.5"
                        onClick={() => {
                          hapticTap();
                          onClearDateFilter();
                        }}
                      >
                        Show All Dates
                      </button>
                    )}
                    <button
                      type="button"
                      className="action-btn-full btn-indigo w-auto px-4 py-2.5"
                      onClick={onGoToRecord}
                    >
                      + Add Expense
                    </button>
                  </div>
                </div>
              )
            ) : shouldVirtualize ? (
              (() => {
                const safeStart = Math.max(0, Math.min(visibleRange.start, flatRows.length - 1));
                const safeEnd = Math.max(safeStart, Math.min(visibleRange.end, flatRows.length - 1));
                const topSpacer = offsets[safeStart] || 0;
                const bottomSpacer = Math.max(
                  0,
                  totalVirtualHeight - (offsets[safeEnd + 1] || totalVirtualHeight)
                );
                const slice = flatRows.slice(safeStart, safeEnd + 1);

                return (
                  <div ref={listContainerRef} className="flex flex-col">
                    {topSpacer > 0 && <div style={{height: `${topSpacer}px`}} aria-hidden="true" />}
                    <div className="flex flex-col">
                      {slice.map((row) => {
                        if (row.kind === 'header') {
                          return (
                            <div
                              key={row.key}
                              ref={(el) => registerRowNode(row.key, el)}
                              className="pb-2"
                            >
                              <div className="day-group-head pt-1.5">
                                <span>{formatDisplayDate(row.dateStr)}</span>
                                <span
                                  className="tabular-nums"
                                  style={{
                                    color: row.dayNet >= 0 ? 'var(--earning)' : 'var(--expense)',
                                  }}
                                >
                                  {formatSignedCurrency(row.dayNet, privacyHidden)}
                                </span>
                              </div>
                            </div>
                          );
                        }
                        const item = row.entry;
                        if (isTrashView) {
                          const isEarn = item.type === 'earning';
                          const meta = getCategoryMeta(item.category, customCategories, item.type);
                          return (
                            <div
                              key={row.key}
                              ref={(el) => registerRowNode(row.key, el)}
                              className="pb-2"
                            >
                              <div
                                className="tx-item cursor-default"
                                style={{borderLeftColor: meta.bar}}
                              >
                                <div className="tx-left">
                                  <div className={`cat-icon-wrap ${meta.tint} shrink-0`}>
                                    <CategoryIcon id={item.category} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="tx-title-row">
                                      <span className="tx-title">{meta.label}</span>
                                      <span className="tx-mode-tag">{item.paymentMode || 'UPI'}</span>
                                    </div>
                                    <div className="tx-sub">
                                      {item.note ? `${item.note} • ` : ''}
                                      {item.time || ''}
                                    </div>
                                  </div>
                                </div>
                                <div className="tx-right">
                                  <span
                                    className={`tx-amt-badge ${isEarn ? 'earn' : 'exp'} tabular-nums`}
                                  >
                                    {isEarn ? '+' : '-'}
                                    {formatCurrency(item.amount, privacyHidden)}
                                  </span>
                                  <button
                                    type="button"
                                    className="restore-btn"
                                    onClick={() => onRestoreFromTrash(item.id)}
                                  >
                                    Restore
                                  </button>
                                  <button
                                    type="button"
                                    className="perm-del-btn"
                                    aria-label="Delete Forever"
                                    onClick={() => onDeleteForever(item.id)}
                                  >
                                    &times;
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={row.key}
                            ref={(el) => registerRowNode(row.key, el)}
                            className="pb-2"
                          >
                            <SwipeableTxCard
                              item={item}
                              customCategories={customCategories}
                              privacyHidden={privacyHidden}
                              onEdit={onEditEntry}
                              onTrash={onMoveToTrash}
                            />
                          </div>
                        );
                      })}
                    </div>
                    {bottomSpacer > 0 && (
                      <div style={{height: `${bottomSpacer}px`}} aria-hidden="true" />
                    )}
                  </div>
                );
              })()
            ) : (
              groupedByDate.map(({dateStr, dayItems, dayNet}) => (
                <div key={dateStr} className="day-group">
                  <div className="day-group-head">
                    <span>{formatDisplayDate(dateStr)}</span>
                    <span
                      className="tabular-nums"
                      style={{color: dayNet >= 0 ? 'var(--earning)' : 'var(--expense)'}}
                    >
                      {formatSignedCurrency(dayNet, privacyHidden)}
                    </span>
                  </div>
                  {dayItems.map((item) => {
                    if (isTrashView) {
                      const isEarn = item.type === 'earning';
                      const meta = getCategoryMeta(item.category, customCategories, item.type);
                      return (
                        <div
                          key={item.id}
                          className="tx-item cursor-default"
                          style={{borderLeftColor: meta.bar}}
                        >
                          <div className="tx-left">
                            <div className={`cat-icon-wrap ${meta.tint} shrink-0`}>
                              <CategoryIcon id={item.category} />
                            </div>
                            <div className="min-w-0">
                              <div className="tx-title-row">
                                <span className="tx-title">{meta.label}</span>
                                <span className="tx-mode-tag">{item.paymentMode || 'UPI'}</span>
                              </div>
                              <div className="tx-sub">
                                {item.note ? `${item.note} • ` : ''}
                                {item.time || ''}
                              </div>
                            </div>
                          </div>
                          <div className="tx-right">
                            <span className={`tx-amt-badge ${isEarn ? 'earn' : 'exp'} tabular-nums`}>
                              {isEarn ? '+' : '-'}
                              {formatCurrency(item.amount, privacyHidden)}
                            </span>
                            <button
                              type="button"
                              className="restore-btn"
                              onClick={() => onRestoreFromTrash(item.id)}
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              className="perm-del-btn"
                              aria-label="Delete Forever"
                              onClick={() => onDeleteForever(item.id)}
                            >
                              &times;
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <SwipeableTxCard
                        key={item.id}
                        item={item}
                        customCategories={customCategories}
                        privacyHidden={privacyHidden}
                        onEdit={onEditEntry}
                        onTrash={onMoveToTrash}
                      />
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
