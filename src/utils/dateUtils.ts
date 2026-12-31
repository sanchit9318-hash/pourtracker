/**
 * Local-timezone date range and bucket utilities for Day / Week / Month / Year analytics.
 * Uses local calendar constructors new Date(y, m, d, h, 0, 0, 0) so midnight and DST
 * boundaries stay aligned with the user's wall clock.
 */

export type Timeframe = 'day' | 'week' | 'month' | 'year';

export interface TimeBucket {
  key: string;
  label: string;       // Short label for charts (fits 360dp width cleanly)
  tableLabel: string;  // Clear label for sticky table first column
  startMs: number;
  endMs: number;       // Exclusive upper bound [startMs, endMs)
}

export interface TimeRange {
  timeframe: Timeframe;
  startMs: number;
  endMs: number;
  title: string;
  subtitle?: string;
  buckets: TimeBucket[];
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/**
 * Returns local Monday 00:00:00.000 of the Mon–Sun week containing `date`.
 */
export function startOfLocalWeekMonday(date: Date): Date {
  const d = startOfLocalDay(date);
  const diffFromMonday = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diffFromMonday, 0, 0, 0, 0);
}

export function startOfLocalMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

export function startOfLocalYear(date: Date): Date {
  return new Date(date.getFullYear(), 0, 1, 0, 0, 0, 0);
}

export function shiftAnchorDate(anchor: Date, timeframe: Timeframe, delta: number): Date {
  switch (timeframe) {
    case 'day':
      return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + delta, 12, 0, 0, 0);
    case 'week':
      return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + delta * 7, 12, 0, 0, 0);
    case 'month':
      return new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1, 12, 0, 0, 0);
    case 'year':
      return new Date(anchor.getFullYear() + delta, 0, 1, 12, 0, 0, 0);
  }
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function buildTimeRange(anchor: Date, timeframe: Timeframe, now: Date = new Date()): TimeRange {
  if (timeframe === 'day') {
    const dayStart = startOfLocalDay(anchor);
    const y = dayStart.getFullYear();
    const m = dayStart.getMonth();
    const d = dayStart.getDate();
    const dayEnd = new Date(y, m, d + 1, 0, 0, 0, 0);

    const blocks = [
      { startH: 0, endH: 4, short: '0–4h', table: '00–04' },
      { startH: 4, endH: 8, short: '4–8h', table: '04–08' },
      { startH: 8, endH: 12, short: '8–12', table: '08–12' },
      { startH: 12, endH: 16, short: '12–16', table: '12–16' },
      { startH: 16, endH: 20, short: '16–20', table: '16–20' },
      { startH: 20, endH: 24, short: '20–24', table: '20–24' },
    ];

    const buckets: TimeBucket[] = blocks.map((b) => ({
      key: `${toLocalDateKey(dayStart)}-${String(b.startH).padStart(2, '0')}`,
      label: b.short,
      tableLabel: b.table,
      startMs: new Date(y, m, d, b.startH, 0, 0, 0).getTime(),
      endMs: new Date(y, m, d, b.endH, 0, 0, 0).getTime(),
    }));

    const isToday = isSameLocalDay(dayStart, now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const isYesterday = isSameLocalDay(dayStart, yesterday);
    const dateLabel = `${DAY_SHORT[dayStart.getDay()]}, ${MONTH_SHORT[m]} ${d}`;

    return {
      timeframe,
      startMs: dayStart.getTime(),
      endMs: dayEnd.getTime(),
      title: isToday ? 'Today' : isYesterday ? 'Yesterday' : dateLabel,
      subtitle: isToday || isYesterday ? `${dateLabel}, ${y}` : `${y}`,
      buckets,
    };
  }

  if (timeframe === 'week') {
    const weekStart = startOfLocalWeekMonday(anchor);
    const y = weekStart.getFullYear();
    const m = weekStart.getMonth();
    const d = weekStart.getDate();
    const weekEnd = new Date(y, m, d + 7, 0, 0, 0, 0);
    const lastDay = new Date(y, m, d + 6, 0, 0, 0, 0);

    const buckets: TimeBucket[] = Array.from({ length: 7 }, (_, i) => {
      const s = new Date(y, m, d + i, 0, 0, 0, 0);
      const e = new Date(y, m, d + i + 1, 0, 0, 0, 0);
      return {
        key: toLocalDateKey(s),
        label: DAY_MON_FIRST[i],
        tableLabel: `${DAY_MON_FIRST[i]} ${s.getDate()}`,
        startMs: s.getTime(),
        endMs: e.getTime(),
      };
    });

    const sameMonth = weekStart.getMonth() === lastDay.getMonth();
    const title = sameMonth
      ? `${MONTH_SHORT[weekStart.getMonth()]} ${weekStart.getDate()}–${lastDay.getDate()}`
      : `${MONTH_SHORT[weekStart.getMonth()]} ${weekStart.getDate()} – ${MONTH_SHORT[lastDay.getMonth()]} ${lastDay.getDate()}`;

    return {
      timeframe,
      startMs: weekStart.getTime(),
      endMs: weekEnd.getTime(),
      title,
      subtitle:
        weekStart.getFullYear() === lastDay.getFullYear()
          ? `Mon–Sun · ${lastDay.getFullYear()}`
          : `${weekStart.getFullYear()}–${lastDay.getFullYear()}`,
      buckets,
    };
  }

  if (timeframe === 'month') {
    const monthStart = startOfLocalMonth(anchor);
    const y = monthStart.getFullYear();
    const m = monthStart.getMonth();
    const monthEnd = new Date(y, m + 1, 1, 0, 0, 0, 0);
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    const buckets: TimeBucket[] = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const s = new Date(y, m, dayNum, 0, 0, 0, 0);
      const e = new Date(y, m, dayNum + 1, 0, 0, 0, 0);
      return {
        key: toLocalDateKey(s),
        label: dayNum === 1 || dayNum % 5 === 0 || dayNum === daysInMonth ? String(dayNum) : '',
        tableLabel: `${MONTH_SHORT[m]} ${dayNum}`,
        startMs: s.getTime(),
        endMs: e.getTime(),
      };
    });

    return {
      timeframe,
      startMs: monthStart.getTime(),
      endMs: monthEnd.getTime(),
      title: `${MONTH_FULL[m]} ${y}`,
      subtitle: `${daysInMonth} days`,
      buckets,
    };
  }

  // year
  const yearStart = startOfLocalYear(anchor);
  const y = yearStart.getFullYear();
  const yearEnd = new Date(y + 1, 0, 1, 0, 0, 0, 0);

  const buckets: TimeBucket[] = MONTH_SHORT.map((mon, i) => {
    const s = new Date(y, i, 1, 0, 0, 0, 0);
    const e = new Date(y, i + 1, 1, 0, 0, 0, 0);
    return {
      key: `${y}-${String(i + 1).padStart(2, '0')}`,
      label: mon.slice(0, 1), // J F M A M J J A S O N D — never clips on 360dp
      tableLabel: `${mon} ${y}`,
      startMs: s.getTime(),
      endMs: e.getTime(),
    };
  });

  return {
    timeframe,
    startMs: yearStart.getTime(),
    endMs: yearEnd.getTime(),
    title: `${y}`,
    subtitle: 'Jan – Dec',
    buckets,
  };
}

/**
 * Find the bucket index for an entry timestamp within a TimeRange.
 * Returns -1 if outside [startMs, endMs).
 */
export function findBucketIndex(range: TimeRange, timestampMs: number): number {
  if (timestampMs < range.startMs || timestampMs >= range.endMs) return -1;
  for (let i = 0; i < range.buckets.length; i++) {
    const b = range.buckets[i];
    if (timestampMs >= b.startMs && timestampMs < b.endMs) {
      return i;
    }
  }
  return -1;
}

export function formatShortTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  const h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${period}`;
}

export function formatShortDate(timestampMs: number, now: Date = new Date()): string {
  const d = new Date(timestampMs);
  if (isSameLocalDay(d, now)) return 'Today';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameLocalDay(d, yesterday)) return 'Yesterday';
  return `${DAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function formatFullDateTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  return `${DAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} · ${formatShortTime(timestampMs)}`;
}
