import {ExpenseEntry, RecurrenceFrequency, RecurringRule} from '../types';
import {formatDateYMD, generateRecordId, isValidCalendarDate} from './storage';

export const MAX_CATCHUP_PER_RULE = 60;
const MAX_COUNT_SCAN = 10000;

/**
 * Extracts the original anchor day-of-month (1..31) from startDate (or fallback ymd)
 * so monthly recurrences like the 31st clamp on short months (Feb 28) and return to 31st on Mar 31.
 */
export function extractAnchorDay(
  startDate?: string,
  fallbackYmd?: string,
  defaultDay = 1
): number {
  const src = isValidCalendarDate(startDate)
    ? startDate
    : isValidCalendarDate(fallbackYmd)
      ? fallbackYmd
      : '';
  const parts = src.split('-').map(Number);
  if (parts.length === 3 && Number.isFinite(parts[2]) && parts[2] >= 1 && parts[2] <= 31) {
    return parts[2];
  }
  return Number.isFinite(defaultDay) && defaultDay >= 1 && defaultDay <= 31
    ? Math.floor(defaultDay)
    : 1;
}

/**
 * Advances a YYYY-MM-DD date string by one recurrence interval (daily, weekly, or monthly).
 * Preserves `anchorDay` for monthly rules so Jan 31 -> Feb 28/29 -> Mar 31 (no permanent drift).
 */
export function computeNextOccurrenceDate(
  ymd: string,
  frequency: RecurrenceFrequency,
  anchorDay?: number
): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return formatDateYMD(new Date());
  }
  const [y, m, d] = parts;

  if (frequency === 'daily') {
    const dt = new Date(y, m - 1, d + 1);
    return formatDateYMD(dt);
  }
  if (frequency === 'weekly') {
    const dt = new Date(y, m - 1, d + 7);
    return formatDateYMD(dt);
  }

  // Monthly: move to next calendar month, then clamp original anchor day to last day of target month
  const desiredDay =
    anchorDay !== undefined && Number.isFinite(anchorDay) && anchorDay >= 1 && anchorDay <= 31
      ? Math.floor(anchorDay)
      : d;
  const targetYear = m === 12 ? y + 1 : y;
  const targetMonthIndex = m === 12 ? 0 : m; // 0-based month index for next month
  const daysInTargetMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  const clampedDay = Math.min(desiredDay, daysInTargetMonth);
  return formatDateYMD(new Date(targetYear, targetMonthIndex, clampedDay));
}

/**
 * Counts how many occurrences fall between startYmd and endYmd inclusive (capped at MAX_COUNT_SCAN).
 */
export function countDueOccurrences(
  startYmd: string,
  endYmd: string,
  frequency: RecurrenceFrequency,
  anchorDay?: number
): number {
  if (!startYmd || !endYmd || startYmd > endYmd) return 0;
  let cursor = startYmd;
  let count = 0;
  while (cursor <= endYmd && count < MAX_COUNT_SCAN) {
    count++;
    const next = computeNextOccurrenceDate(cursor, frequency, anchorDay);
    if (next <= cursor) break;
    cursor = next;
  }
  return count;
}

export function getFrequencyLabel(freq: RecurrenceFrequency): string {
  if (freq === 'daily') return 'Daily';
  if (freq === 'weekly') return 'Weekly';
  return 'Monthly';
}

export function estimateMonthlyRecurringAmount(rule: RecurringRule): number {
  const amt = Math.abs(Number(rule.amount) || 0);
  if (rule.frequency === 'daily') return Math.round(amt * 30 * 100) / 100;
  if (rule.frequency === 'weekly') return Math.round(amt * (52 / 12) * 100) / 100;
  return amt;
}

export interface RecurringSchedulePreview {
  dates: string[];
  truncatedByEndDate: boolean;
  totalRemainingUntilEnd: number | null;
  isEnded: boolean;
}

/**
 * Computes the next `limit` upcoming occurrence dates (drift-free via anchorDay),
 * respecting an optional `endDate` (YYYY-MM-DD).
 */
export function previewRecurringSchedule(
  nextDueDate: string,
  frequency: RecurrenceFrequency,
  anchorDay: number,
  endDate?: string,
  limit = 6
): RecurringSchedulePreview {
  const validNext = isValidCalendarDate(nextDueDate);
  const validEnd = isValidCalendarDate(endDate);
  if (!validNext) {
    return {dates: [], truncatedByEndDate: false, totalRemainingUntilEnd: null, isEnded: false};
  }
  if (validEnd && nextDueDate > endDate!) {
    return {dates: [], truncatedByEndDate: true, totalRemainingUntilEnd: 0, isEnded: true};
  }

  const dates: string[] = [];
  let cursor = nextDueDate;
  let truncatedByEndDate = false;

  for (let i = 0; i < limit; i++) {
    if (validEnd && cursor > endDate!) {
      truncatedByEndDate = true;
      break;
    }
    dates.push(cursor);
    const next = computeNextOccurrenceDate(cursor, frequency, anchorDay);
    if (next <= cursor) break;
    cursor = next;
  }

  let totalRemainingUntilEnd: number | null = null;
  if (validEnd) {
    totalRemainingUntilEnd = countDueOccurrences(nextDueDate, endDate!, frequency, anchorDay);
    if (totalRemainingUntilEnd <= dates.length) {
      truncatedByEndDate = true;
    }
  }

  return {
    dates,
    truncatedByEndDate,
    totalRemainingUntilEnd,
    isEnded: false,
  };
}

export interface RecurringCapNotice {
  ruleId: string;
  generated: number;
  totalDue: number;
  remaining: number;
}

/**
 * Evaluates all active recurring rules against `todayStr` (YYYY-MM-DD).
 * Respects optional `rule.endDate` (stops & completes rule once past endDate),
 * returns drift-free `nextDueDate`, and exact cap notices (`60 of N generated, M remaining`).
 */
export function processDueRecurringRules(
  rules: RecurringRule[],
  todayStr: string
): {
  generatedEntries: ExpenseEntry[];
  updatedRules: RecurringRule[];
  didChange: boolean;
  cappedNotices: RecurringCapNotice[];
} {
  if (!Array.isArray(rules) || rules.length === 0) {
    return {generatedEntries: [], updatedRules: rules, didChange: false, cappedNotices: []};
  }

  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit'});
  const generatedEntries: ExpenseEntry[] = [];
  const cappedNotices: RecurringCapNotice[] = [];
  let didChange = false;

  const updatedRules = rules.map((rule) => {
    if (!rule.active || !isValidCalendarDate(rule.nextDueDate)) {
      return rule;
    }

    const hasEndDate = isValidCalendarDate(rule.endDate);
    // If rule already passed its end date, auto-deactivate it cleanly
    if (hasEndDate && rule.nextDueDate > rule.endDate!) {
      didChange = true;
      return {...rule, active: false};
    }

    const effectiveCutoff =
      hasEndDate && rule.endDate! < todayStr ? rule.endDate! : todayStr;

    if (rule.nextDueDate > effectiveCutoff) {
      return rule;
    }

    const anchorDay = extractAnchorDay(rule.startDate, rule.nextDueDate);
    let cursor = rule.nextDueDate;
    let lastGen = rule.lastGeneratedDate;
    let count = 0;

    while (cursor <= effectiveCutoff && count < MAX_CATCHUP_PER_RULE) {
      const freqTag = getFrequencyLabel(rule.frequency);
      const entry: ExpenseEntry = {
        id: generateRecordId('rec'),
        type: rule.type === 'earning' ? 'earning' : 'expense',
        category: rule.category,
        amount: Math.round(Math.abs(Number(rule.amount) || 0) * 100) / 100,
        paymentMode: rule.paymentMode || 'UPI',
        note: rule.note ? `${rule.note} (Auto ${freqTag})` : `Auto Recurring (${freqTag})`,
        date: cursor,
        time: timeStr,
        createdAt: new Date(now.getTime() + count).toISOString(),
        recurringRuleId: rule.id,
      };
      generatedEntries.push(entry);
      lastGen = cursor;
      cursor = computeNextOccurrenceDate(cursor, rule.frequency, anchorDay);
      count++;
      didChange = true;
    }

    if (count === MAX_CATCHUP_PER_RULE && cursor <= effectiveCutoff) {
      const remaining = countDueOccurrences(cursor, effectiveCutoff, rule.frequency, anchorDay);
      if (remaining > 0) {
        cappedNotices.push({
          ruleId: rule.id,
          generated: count,
          totalDue: count + remaining,
          remaining,
        });
      }
    }

    const reachedEnd = hasEndDate && cursor > rule.endDate!;

    return {
      ...rule,
      nextDueDate: cursor,
      lastGeneratedDate: lastGen,
      active: reachedEnd ? false : rule.active,
    };
  });

  return {generatedEntries, updatedRules, didChange, cappedNotices};
}
