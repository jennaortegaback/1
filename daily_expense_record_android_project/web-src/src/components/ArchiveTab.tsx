import React, {useMemo, useState} from 'react';
import {CustomCategory, ExpenseEntry} from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  formatSignedCurrency,
  getCategoryMeta,
  MONTH_NAMES,
} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';

interface ArchiveTabProps {
  entries: ExpenseEntry[];
  customCategories: CustomCategory[];
  privacyHidden: boolean;
  onEditEntry: (id: string) => void;
}

export const ArchiveTab: React.FC<ArchiveTabProps> = ({
  entries,
  customCategories,
  privacyHidden,
  onEditEntry,
}) => {
  const [expandedYears, setExpandedYears] = useState<number[]>(() => [new Date().getFullYear()]);
  const [expandedMonths, setExpandedMonths] = useState<string[]>([]);

  const sortedYears = useMemo(() => {
    const curYear = new Date().getFullYear();
    const yearsSet = new Set<number>([curYear, 2026, 2025]);
    entries.forEach((e) => {
      if (e.date && /^\d{4}/.test(e.date)) {
        const y = parseInt(e.date.slice(0, 4), 10);
        if (!isNaN(y)) yearsSet.add(y);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [entries]);

  const toggleYear = (year: number) => {
    setExpandedYears((prev) =>
      prev.includes(year) ? prev.filter((y) => y !== year) : [...prev, year]
    );
  };

  const toggleMonth = (ym: string) => {
    setExpandedMonths((prev) =>
      prev.includes(ym) ? prev.filter((m) => m !== ym) : [...prev, ym]
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="card px-3.5 py-3">
        <div className="section-head mb-0.5">
          <h2 className="section-title">Yearly &amp; Monthly Explorer</h2>
          <span className="badge-pill">{sortedYears.join(' • ')}</span>
        </div>
        <p className="m-0 text-[12px] text-[var(--text-muted)]">
          Tap any year to browse all 12 months, then tap any month to inspect or edit its records.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {sortedYears.map((year) => {
          const yearStr = String(year);
          const yearEntries = entries.filter((e) => e.date && e.date.startsWith(yearStr + '-'));
          let yEarn = 0;
          let ySpent = 0;
          yearEntries.forEach((e) => {
            if (e.type === 'earning') yEarn += e.amount;
            else ySpent += e.amount;
          });
          const yNet = yEarn - ySpent;
          const isOpen = expandedYears.includes(year);

          return (
            <div key={year} className="year-card">
              <button
                type="button"
                className="year-header-btn"
                onClick={() => toggleYear(year)}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="year-badge">{year}</span>
                    <span className="badge-pill">{yearEntries.length} records</span>
                  </div>
                  <div className="mt-1 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                    <span className="text-[var(--earning)]">
                      +{formatCurrency(yEarn, privacyHidden)}
                    </span>{' '}
                    •{' '}
                    <span className="text-[var(--expense)]">
                      -{formatCurrency(ySpent, privacyHidden)}
                    </span>{' '}
                    •{' '}
                    <strong style={{color: yNet >= 0 ? 'var(--earning)' : 'var(--expense)'}}>
                      Net {formatSignedCurrency(yNet, privacyHidden)}
                    </strong>
                  </div>
                </div>
                <div className={`year-chevron ${isOpen ? 'open' : ''}`}>
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                  </svg>
                </div>
              </button>

              {isOpen && (
                <div className="year-months-list">
                  {MONTH_NAMES.map((mName, mIdx) => {
                    const ym = `${yearStr}-${String(mIdx + 1).padStart(2, '0')}`;
                    const mEntries = yearEntries.filter((e) => e.date.startsWith(ym));
                    let mEarn = 0;
                    let mSpent = 0;
                    const expCatTotals: Record<string, number> = {};
                    const earnCatTotals: Record<string, number> = {};

                    mEntries.forEach((e) => {
                      if (e.type === 'earning') {
                        mEarn += e.amount;
                        earnCatTotals[e.category] = (earnCatTotals[e.category] || 0) + e.amount;
                      } else {
                        mSpent += e.amount;
                        expCatTotals[e.category] = (expCatTotals[e.category] || 0) + e.amount;
                      }
                    });
                    const mNet = mEarn - mSpent;
                    const mOpen = expandedMonths.includes(ym);

                    const hasExp = Object.keys(expCatTotals).length > 0;
                    const pillSource = hasExp ? expCatTotals : earnCatTotals;
                    const pillType = hasExp ? 'expense' : 'earning';
                    const pillSign = hasExp ? '-' : '+';
                    const topCats = Object.entries(pillSource)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5);
                    const sortedM = [...mEntries].sort((a, b) => b.date.localeCompare(a.date));

                    return (
                      <div
                        key={ym}
                        className={`month-acc-item ${mEntries.length === 0 ? 'muted' : ''}`}
                      >
                        <button
                          type="button"
                          className="month-row-btn"
                          onClick={() => toggleMonth(ym)}
                        >
                          <div>
                            <div className="text-[13.5px] font-extrabold">{mName}</div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {mEntries.length} {mEntries.length === 1 ? 'record' : 'records'}
                            </div>
                          </div>
                          <div className="text-right">
                            <div
                              className="text-[12.5px] font-extrabold"
                              style={{color: mNet >= 0 ? 'var(--earning)' : 'var(--expense)'}}
                            >
                              Net: {formatSignedCurrency(mNet, privacyHidden)}
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                              <span className="text-[var(--earning)]">
                                +{formatCurrency(mEarn, privacyHidden)}
                              </span>{' '}
                              /{' '}
                              <span className="text-[var(--expense)]">
                                -{formatCurrency(mSpent, privacyHidden)}
                              </span>
                            </div>
                          </div>
                        </button>

                        {mOpen && (
                          <div className="month-detail-panel">
                            {mEntries.length === 0 ? (
                              <span className="text-[12px] text-[var(--text-muted)]">
                                No records in {mName} {year}.
                              </span>
                            ) : (
                              <>
                                {topCats.length > 0 && (
                                  <div className="mini-cat-pills">
                                    {topCats.map(([cId, amt]) => (
                                      <span
                                        key={cId}
                                        className="mini-cat-pill"
                                        style={{
                                          color: hasExp ? 'var(--expense)' : 'var(--earning)',
                                        }}
                                      >
                                        {getCategoryMeta(cId, customCategories, pillType).label}:{' '}
                                        {pillSign}
                                        {formatCurrency(amt, privacyHidden)}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {sortedM.map((item) => {
                                  const isEarn = item.type === 'earning';
                                  const meta = getCategoryMeta(
                                    item.category,
                                    customCategories,
                                    item.type
                                  );
                                  return (
                                    <div
                                      key={item.id}
                                      className="tx-item px-2.5 py-2"
                                      style={{borderLeftColor: meta.bar}}
                                      onClick={() => onEditEntry(item.id)}
                                    >
                                      <div className="tx-left">
                                        <div
                                          className={`cat-icon-wrap ${meta.tint} h-8 w-8 shrink-0`}
                                        >
                                          <CategoryIcon id={item.category} size={17} />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="tx-title-row">
                                            <span className="tx-title text-[12.5px]">
                                              {meta.label}
                                            </span>
                                            <span className="tx-mode-tag">
                                              {item.paymentMode || 'UPI'}
                                            </span>
                                          </div>
                                          <div className="tx-sub">
                                            {formatDisplayDate(item.date)}
                                            {item.note ? ` • ${item.note}` : ''}
                                          </div>
                                        </div>
                                      </div>
                                      <span
                                        className={`tx-amt-badge ${isEarn ? 'earn' : 'exp'} text-[12px]`}
                                      >
                                        {isEarn ? '+' : '-'}
                                        {formatCurrency(item.amount, privacyHidden)}
                                      </span>
                                    </div>
                                  );
                                })}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
