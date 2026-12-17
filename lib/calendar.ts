import { addDays, startOfDay } from './format';

/** Week columns, Sunday first — matches the client booking calendar. */
export const WEEKDAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_LETTER_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/** The Sunday on or before `date`, at local midnight. */
export function weekStartFor(date: Date): Date {
  const day = startOfDay(date);
  return addDays(day, -day.getDay());
}

/** The seven days of the Sunday-first week containing `date`. */
export function weekDaysFor(date: Date): Date[] {
  const start = weekStartFor(date);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export interface MonthGridCell {
  date: Date;
  inMonth: boolean;
}

/**
 * Whole Sunday-first weeks covering the month of `date`. Leading/trailing
 * cells belong to the adjacent months and are flagged `inMonth: false`.
 */
export function monthGridFor(date: Date): MonthGridCell[] {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const leading = first.getDay();
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;
  const gridStart = addDays(first, -leading);
  return Array.from({ length: totalCells }, (_, index) => {
    const cellDate = addDays(gridStart, index);
    return { date: cellDate, inMonth: cellDate.getMonth() === first.getMonth() };
  });
}
