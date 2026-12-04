import { Prisma } from '@vexeviet/database';
import { MinPriceDay } from '../types';

const MIN_WINDOW_DAYS = 1;
const MAX_WINDOW_DAYS = 15;
const DEFAULT_WINDOW_DAYS = 7;

export function formatUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface MinPriceWindow {
  centerDate: string;
  dates: string[];
  startUtc: Date;
  endExclusiveUtc: Date;
}

/**
 * Compute a centered UTC calendar-day window around `centerDateStr` (default today UTC).
 * Example: `centerDateStr = '2026-05-10'`, `days = 7` -> `2026-05-07` .. `2026-05-13`.
 */
export function buildMinPriceWindow(
  centerDateStr?: string,
  daysInput?: number,
  now: Date = new Date()
): MinPriceWindow {
  const parsedDays = Number.isFinite(daysInput) ? Math.trunc(daysInput as number) : DEFAULT_WINDOW_DAYS;
  const days = Math.min(Math.max(parsedDays, MIN_WINDOW_DAYS), MAX_WINDOW_DAYS);

  const centerDate =
    centerDateStr && /^\d{4}-\d{2}-\d{2}/.test(centerDateStr.trim())
      ? centerDateStr.trim().slice(0, 10)
      : formatUtcDateKey(now);

  const centerUtc = new Date(`${centerDate}T00:00:00.000Z`);
  const halfBefore = Math.floor((days - 1) / 2);

  const startUtc = new Date(centerUtc);
  startUtc.setUTCDate(startUtc.getUTCDate() - halfBefore);

  const dates: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const cursor = new Date(startUtc);
    cursor.setUTCDate(startUtc.getUTCDate() + i);
    dates.push(formatUtcDateKey(cursor));
  }

  const endExclusiveUtc = new Date(startUtc);
  endExclusiveUtc.setUTCDate(startUtc.getUTCDate() + days);

  return {
    centerDate,
    dates,
    startUtc,
    endExclusiveUtc,
  };
}

export interface RoutePriceSample {
  departureTime: Date;
  price: number | { toNumber(): number };
}

/**
 * Aggregate route price samples into one entry per date in `dates` (preserving order).
 */
export function aggregateMinPricesByDate(
  dates: string[],
  rows: RoutePriceSample[]
): MinPriceDay[] {
  const stats = new Map<string, { minPrice: number; routeCount: number }>();

  for (const row of rows) {
    const dateKey = formatUtcDateKey(
      row.departureTime instanceof Date ? row.departureTime : new Date(row.departureTime)
    );
    const numericPrice =
      typeof row.price === 'number' ? row.price : Number(row.price.toNumber());

    if (!Number.isFinite(numericPrice)) {
      continue;
    }

    const existing = stats.get(dateKey);
    if (!existing) {
      stats.set(dateKey, { minPrice: numericPrice, routeCount: 1 });
    } else {
      existing.minPrice = Math.min(existing.minPrice, numericPrice);
      existing.routeCount += 1;
    }
  }

  return dates.map((date) => {
    const entry = stats.get(date);
    return {
      date,
      minPrice: entry ? entry.minPrice : null,
      routeCount: entry ? entry.routeCount : 0,
    };
  });
}

/**
 * Preserve DB `Route.policies` cleanly whether stored as JSON array, JSON object,
 * double-encoded JSON string, or null.
 */
export function normalizeRoutePolicies(raw: unknown): Prisma.JsonValue | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed === null || typeof parsed === 'object') {
        return parsed as Prisma.JsonValue;
      }
      return raw;
    } catch {
      return raw;
    }
  }

  if (Array.isArray(raw) || typeof raw === 'object') {
    return raw as Prisma.JsonValue;
  }

  return null;
}
