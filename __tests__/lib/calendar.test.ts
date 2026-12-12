import { monthGridFor, weekDaysFor, weekStartFor } from '@/lib/calendar';
import { toDateKey } from '@/lib/format';

describe('Sunday-first calendar helpers', () => {
  it('starts the week on the Sunday on or before the date', () => {
    // Fri 1 Jan 2027 → Sun 27 Dec 2026
    expect(toDateKey(weekStartFor(new Date(2027, 0, 1, 15, 30)))).toBe('2026-12-27');
    // A Sunday is its own week start.
    expect(toDateKey(weekStartFor(new Date(2026, 11, 13)))).toBe('2026-12-13');
    // Saturday rolls back six days.
    expect(toDateKey(weekStartFor(new Date(2026, 11, 19)))).toBe('2026-12-13');
  });

  it('lists seven days Sunday to Saturday', () => {
    const days = weekDaysFor(new Date(2026, 11, 16));
    expect(days.map((d) => d.getDay())).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(toDateKey(days[0])).toBe('2026-12-13');
  });

  it('pads a month that begins on a Friday so the 1st sits in the Friday column', () => {
    const cells = monthGridFor(new Date(2027, 0, 15)); // January 2027 starts on a Friday
    expect(cells[0].date.getDay()).toBe(0);
    expect(cells.length % 7).toBe(0);
    const firstInMonth = cells.findIndex((cell) => cell.inMonth);
    expect(firstInMonth).toBe(5);
    expect(cells[firstInMonth].date.getDate()).toBe(1);
    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(31);
    expect(cells[cells.length - 1].date.getDay()).toBe(6);
  });

  it('needs no leading padding when the month starts on a Sunday', () => {
    const cells = monthGridFor(new Date(2026, 1, 10)); // February 2026 starts on a Sunday
    expect(cells[0].inMonth).toBe(true);
    expect(cells[0].date.getDate()).toBe(1);
    expect(cells).toHaveLength(28);
  });
});
