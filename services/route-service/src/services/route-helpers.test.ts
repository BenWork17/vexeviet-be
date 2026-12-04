import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateMinPricesByDate,
  buildMinPriceWindow,
  normalizeRoutePolicies,
} from './route-helpers';

test('buildMinPriceWindow centers 7-day window across month boundary', () => {
  const window = buildMinPriceWindow('2026-05-01', 7);
  assert.equal(window.centerDate, '2026-05-01');
  assert.deepEqual(window.dates, [
    '2026-04-28',
    '2026-04-29',
    '2026-04-30',
    '2026-05-01',
    '2026-05-02',
    '2026-05-03',
    '2026-05-04',
  ]);
  assert.equal(window.startUtc.toISOString(), '2026-04-28T00:00:00.000Z');
  assert.equal(window.endExclusiveUtc.toISOString(), '2026-05-05T00:00:00.000Z');
});

test('buildMinPriceWindow clamps days to 1..15', () => {
  const clampedHigh = buildMinPriceWindow('2026-05-10', 30);
  assert.equal(clampedHigh.dates.length, 15);
  assert.equal(clampedHigh.dates[7], '2026-05-10');

  const clampedLow = buildMinPriceWindow('2026-05-10', 0);
  assert.deepEqual(clampedLow.dates, ['2026-05-10']);
});

test('aggregateMinPricesByDate computes minPrice and routeCount per day with null fallback', () => {
  const dates = ['2026-05-09', '2026-05-10', '2026-05-11'];
  const rows = [
    { departureTime: new Date('2026-05-09T08:00:00.000Z'), price: { toNumber: () => 350000 } },
    { departureTime: new Date('2026-05-09T22:00:00.000Z'), price: { toNumber: () => 280000 } },
    { departureTime: new Date('2026-05-11T14:00:00.000Z'), price: 320000 },
  ];

  const result = aggregateMinPricesByDate(dates, rows);
  assert.deepEqual(result, [
    { date: '2026-05-09', minPrice: 280000, routeCount: 2 },
    { date: '2026-05-10', minPrice: null, routeCount: 0 },
    { date: '2026-05-11', minPrice: 320000, routeCount: 1 },
  ]);
});

test('normalizeRoutePolicies preserves arrays, objects, parsed JSON strings, and nulls', () => {
  const arrayPolicy = [{ type: 'CANCELLATION', title: 'Hủy vé', description: 'Miễn phí trước 24h' }];
  assert.deepEqual(normalizeRoutePolicies(arrayPolicy), arrayPolicy);

  const objectPolicy = { cancellation: 'Miễn phí trước 24h', luggage: '20kg' };
  assert.deepEqual(normalizeRoutePolicies(objectPolicy), objectPolicy);

  assert.deepEqual(normalizeRoutePolicies(JSON.stringify(arrayPolicy)), arrayPolicy);
  assert.deepEqual(normalizeRoutePolicies(JSON.stringify(objectPolicy)), objectPolicy);
  assert.equal(normalizeRoutePolicies(null), null);
  assert.equal(normalizeRoutePolicies(undefined), null);
  assert.equal(normalizeRoutePolicies('   '), null);
});
