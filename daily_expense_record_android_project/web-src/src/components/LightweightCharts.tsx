import React, {useState} from 'react';
import {hapticTap} from '../utils/haptics';
import {formatCurrency, formatDisplayDate} from '../utils/storage';

export interface DonutSlice {
  id: string;
  name: string;
  value: number;
  color: string;
  pct: number;
}

interface CategoryDonutChartProps {
  data: DonutSlice[];
  total: number;
  activeId: string | null;
  privacyHidden: boolean;
  onSelectId: (id: string | null) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, endAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle);
  const innerStart = polarToCartesian(cx, cy, innerR, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return [
    'M',
    outerStart.x.toFixed(2),
    outerStart.y.toFixed(2),
    'A',
    outerR,
    outerR,
    0,
    largeArcFlag,
    0,
    outerEnd.x.toFixed(2),
    outerEnd.y.toFixed(2),
    'L',
    innerEnd.x.toFixed(2),
    innerEnd.y.toFixed(2),
    'A',
    innerR,
    innerR,
    0,
    largeArcFlag,
    1,
    innerStart.x.toFixed(2),
    innerStart.y.toFixed(2),
    'Z',
  ].join(' ');
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  data,
  total,
  activeId,
  privacyHidden,
  onSelectId,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const focusId = hoveredId ?? activeId;
  const focusedSlice = data.find((d) => d.id === focusId) || null;

  const cx = 110;
  const cy = 110;
  const innerR = 58;
  const outerR = 88;
  const activeOuterR = 93;

  // Build angular geometry
  const gapDeg = data.length > 1 ? 1.8 : 0;
  let cursorAngle = 0;
  const segments = data.map((slice) => {
    const rawSweep = total > 0 ? (slice.value / total) * 360 : 0;
    const startAngle = cursorAngle;
    const endAngle = startAngle + rawSweep;
    cursorAngle = endAngle;

    const paddedStart = rawSweep > gapDeg * 1.5 ? startAngle + gapDeg / 2 : startAngle;
    const paddedEnd = rawSweep > gapDeg * 1.5 ? endAngle - gapDeg / 2 : endAngle;

    return {
      ...slice,
      rawSweep,
      paddedStart,
      paddedEnd,
    };
  });

  return (
    <div className="relative flex h-[220px] w-full items-center justify-center">
      <svg
        viewBox="0 0 220 220"
        className="h-[220px] w-[220px] max-w-full overflow-visible"
        role="img"
        aria-label={`Monthly spending breakdown donut chart across ${data.length} categories`}
      >
        {segments.length === 1 && segments[0].rawSweep >= 359.5 ? (
          <circle
            cx={cx}
            cy={cy}
            r={(innerR + (focusId === segments[0].id ? activeOuterR : outerR)) / 2}
            fill="none"
            stroke={segments[0].color}
            strokeWidth={(focusId === segments[0].id ? activeOuterR : outerR) - innerR}
            className="cursor-pointer transition-all duration-150"
            onMouseEnter={() => setHoveredId(segments[0].id)}
            onMouseLeave={() => setHoveredId(null)}
            onClick={() => {
              hapticTap();
              onSelectId(activeId === segments[0].id ? null : segments[0].id);
            }}
          >
            <title>
              {segments[0].name}: {formatCurrency(segments[0].value, privacyHidden)} (
              {segments[0].pct}%)
            </title>
          </circle>
        ) : (
          segments.map((seg) => {
            if (seg.paddedEnd - seg.paddedStart <= 0.1) return null;
            const isHighlighted = focusId === seg.id;
            const isDimmed = focusId !== null && focusId !== seg.id;
            const path = describeDonutArc(
              cx,
              cy,
              innerR,
              isHighlighted ? activeOuterR : outerR,
              seg.paddedStart,
              seg.paddedEnd
            );
            return (
              <path
                key={seg.id}
                d={path}
                fill={seg.color}
                fillOpacity={isDimmed ? 0.3 : 1}
                className="cursor-pointer transition-opacity duration-150"
                tabIndex={0}
                role="button"
                aria-label={`${seg.name}: ${formatCurrency(seg.value, privacyHidden)}, ${seg.pct}%`}
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(seg.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => {
                  hapticTap();
                  onSelectId(activeId === seg.id ? null : seg.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    hapticTap();
                    onSelectId(activeId === seg.id ? null : seg.id);
                  }
                }}
              >
                <title>
                  {seg.name}: {formatCurrency(seg.value, privacyHidden)} ({seg.pct}%)
                </title>
              </path>
            );
          })
        )}
      </svg>

      {/* Center Live Readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center tabular-nums">
        <span className="max-w-[104px] truncate text-[10px] font-extrabold uppercase text-[var(--text-muted)]">
          {focusedSlice ? focusedSlice.name : 'Total Spent'}
        </span>
        <span className="mt-0.5 text-[14px] font-black text-[var(--text-primary)]">
          {formatCurrency(focusedSlice ? focusedSlice.value : total, privacyHidden)}
        </span>
        <span
          className="text-[10.5px] font-extrabold"
          style={{color: focusedSlice ? focusedSlice.color : 'var(--expense)'}}
        >
          {focusedSlice
            ? `${focusedSlice.pct}% share`
            : `${data.length} ${data.length === 1 ? 'category' : 'categories'}`}
        </span>
      </div>
    </div>
  );
};

export interface WeeklyBarPoint {
  day: string;
  date: string;
  spent: number;
  isToday: boolean;
}

interface WeeklyTrendBarChartProps {
  series: WeeklyBarPoint[];
  privacyHidden: boolean;
}

function formatAxisTick(v: number, privacyHidden: boolean): string {
  if (privacyHidden) return '•';
  if (v === 0) return '0';
  if (v >= 100000) return `${Math.round(v / 10000) / 10}L`;
  if (v >= 1000) return `${Math.round(v / 100) / 10}k`;
  return String(Math.round(v));
}

function computeNiceMax(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const exp = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const frac = maxVal / exp;
  let niceFrac = 1;
  if (frac <= 1.2) niceFrac = 1.2;
  else if (frac <= 1.5) niceFrac = 1.5;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 4) niceFrac = 4;
  else if (frac <= 5) niceFrac = 5;
  else if (frac <= 8) niceFrac = 8;
  else niceFrac = 10;
  return niceFrac * exp;
}

export const WeeklyTrendBarChart: React.FC<WeeklyTrendBarChartProps> = ({
  series,
  privacyHidden,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const width = 340;
  const height = 195;
  const padTop = 18;
  const padRight = 10;
  const padBottom = 26;
  const padLeft = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(0, ...series.map((d) => d.spent));
  const yMax = computeNiceMax(rawMax);
  const ticks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

  const slotW = series.length > 0 ? plotW / series.length : plotW;
  const barW = Math.min(28, Math.max(12, slotW * 0.56));
  const activePoint = selectedIdx !== null ? series[selectedIdx] : null;

  return (
    <div className="relative w-full">
      {activePoint && (
        <div className="mb-1.5 flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-bold tabular-nums">
          <span className="text-[var(--text-secondary)]">
            {activePoint.day} · {formatDisplayDate(activePoint.date)}
          </span>
          <span
            className="font-extrabold"
            style={{color: activePoint.isToday ? '#e11d48' : 'var(--accent)'}}
          >
            {formatCurrency(activePoint.spent, privacyHidden)}
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[195px] w-full select-none overflow-visible"
        role="img"
        aria-label="Weekly expense trend bar chart from Monday to Sunday"
      >
        {/* Horizontal dashed gridlines & Y ticks */}
        {ticks.map((tVal, i) => {
          const y = padTop + plotH - (yMax > 0 ? (tVal / yMax) * plotH : 0);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border-color)"
                strokeWidth="1"
                strokeDasharray={i === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="10"
                fontWeight="600"
              >
                {formatAxisTick(tVal, privacyHidden)}
              </text>
            </g>
          );
        })}

        {/* Bars & X Labels */}
        {series.map((pt, idx) => {
          const xCenter = padLeft + slotW * idx + slotW / 2;
          const barX = xCenter - barW / 2;
          const ratio = yMax > 0 ? Math.min(1, pt.spent / yMax) : 0;
          const barH = pt.spent > 0 ? Math.max(3, ratio * plotH) : 0;
          const barY = padTop + plotH - barH;
          const radius = Math.min(6, barW / 2, barH);
          const isFocused = selectedIdx === idx;
          const fill = pt.isToday ? '#e11d48' : '#6366f1';

          // Rounded-top rectangle path
          const barPath =
            barH > 0
              ? [
                  `M ${barX} ${padTop + plotH}`,
                  `L ${barX} ${barY + radius}`,
                  `Q ${barX} ${barY} ${barX + radius} ${barY}`,
                  `L ${barX + barW - radius} ${barY}`,
                  `Q ${barX + barW} ${barY} ${barX + barW} ${barY + radius}`,
                  `L ${barX + barW} ${padTop + plotH}`,
                  'Z',
                ].join(' ')
              : '';

          return (
            <g
              key={pt.date}
              className="cursor-pointer"
              tabIndex={0}
              role="button"
              aria-label={`${pt.day} ${formatDisplayDate(pt.date)}: ${formatCurrency(pt.spent, privacyHidden)}`}
              onMouseEnter={() => setSelectedIdx(idx)}
              onMouseLeave={() => setSelectedIdx(null)}
              onFocus={() => setSelectedIdx(idx)}
              onBlur={() => setSelectedIdx(null)}
              onClick={() => {
                hapticTap();
                setSelectedIdx((prev) => (prev === idx ? null : idx));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  hapticTap();
                  setSelectedIdx((prev) => (prev === idx ? null : idx));
                }
              }}
            >
              {/* Invisible hit column */}
              <rect
                x={padLeft + slotW * idx + 2}
                y={padTop}
                width={Math.max(4, slotW - 4)}
                height={plotH + padBottom}
                rx="6"
                fill={isFocused ? 'var(--bg-subtle)' : 'transparent'}
                fillOpacity={isFocused ? 0.75 : 0}
              />

              {barH > 0 ? (
                <path
                  d={barPath}
                  fill={fill}
                  fillOpacity={selectedIdx !== null && !isFocused ? 0.45 : 1}
                />
              ) : (
                <line
                  x1={barX + 3}
                  x2={barX + barW - 3}
                  y1={padTop + plotH - 1}
                  y2={padTop + plotH - 1}
                  stroke="var(--border-color)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}

              {/* Value label above bar on hover/focus */}
              {isFocused && pt.spent > 0 && (
                <text
                  x={xCenter}
                  y={Math.max(10, barY - 5)}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="9.5"
                  fontWeight="800"
                >
                  {formatAxisTick(pt.spent, privacyHidden)}
                </text>
              )}

              <text
                x={xCenter}
                y={height - 7}
                textAnchor="middle"
                fill={pt.isToday ? '#e11d48' : 'var(--text-muted)'}
                fontSize="11"
                fontWeight={pt.isToday || isFocused ? '800' : '700'}
              >
                {pt.day}
              </text>
              <title>
                {pt.day} ({formatDisplayDate(pt.date)}): {formatCurrency(pt.spent, privacyHidden)}
              </title>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
