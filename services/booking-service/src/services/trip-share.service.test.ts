import test from 'node:test';
import assert from 'node:assert/strict';
import { BookingStatus } from '@vexeviet/database';
import {
  formatSharedTripResponse,
  signTripShareToken,
  verifyTripShareToken,
} from './trip-share.service';

const TEST_SECRET = 'unit-test-trip-share-secret-0123456789';

test('signTripShareToken and verifyTripShareToken validate signature and expiry', () => {
  const nowMs = Date.parse('2026-05-10T10:00:00.000Z');
  const expiresAt = new Date(nowMs + 3600 * 1000);
  const bookingId = '550e8400-e29b-41d4-a716-446655440000';

  const token = signTripShareToken(bookingId, expiresAt, TEST_SECRET);
  const valid = verifyTripShareToken(token, nowMs, TEST_SECRET);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.bookingId, bookingId);
    assert.equal(valid.expiresAt.toISOString(), expiresAt.toISOString());
  }

  // Tampered signature must fail
  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  const badSig = verifyTripShareToken(tampered, nowMs, TEST_SECRET);
  assert.equal(badSig.ok, false);
  if (!badSig.ok) {
    assert.equal(badSig.code, 'INVALID_SHARE_TOKEN');
  }

  // Expired token must report SHARE_TOKEN_EXPIRED
  const expired = verifyTripShareToken(token, nowMs + 3601 * 1000, TEST_SECRET);
  assert.equal(expired.ok, false);
  if (!expired.ok) {
    assert.equal(expired.code, 'SHARE_TOKEN_EXPIRED');
  }
});

test('formatSharedTripResponse strips all private PII and pricing fields', () => {
  const expiresAt = new Date('2026-05-15T10:00:00.000Z');
  const booking = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    bookingCode: 'VXV892041',
    userId: 'user-secret-id',
    status: BookingStatus.CONFIRMED,
    departureDate: new Date('2026-05-10T00:00:00.000Z'),
    pickupPointId: 'p1',
    dropoffPointId: 'd2',
    contactEmail: 'private@example.com',
    contactPhone: '0901234567',
    totalPrice: 640000,
    discount: 50000,
    promoCode: 'VEXEVUI',
    notes: 'Private customer note',
    passengers: [
      { firstName: 'An', lastName: 'Nguyen', seatNumber: '1A-L', idNumber: '079099001234' },
      { firstName: 'Binh', lastName: 'Tran', seatNumber: '1B-L', idNumber: '079099005678' },
    ],
    seats: [{ seatNumber: '1A-L' }, { seatNumber: '1B-L' }],
    route: {
      id: 'route-1',
      name: 'TP.HCM - Đà Lạt',
      origin: 'TP. Hồ Chí Minh',
      destination: 'Đà Lạt',
      departureLocation: 'Bến xe Miền Đông',
      arrivalLocation: 'Bến xe Đà Lạt',
      departureTime: new Date('2026-05-10T22:00:00.000Z'),
      arrivalTime: new Date('2026-05-11T04:30:00.000Z'),
      duration: 390,
      busType: 'SLEEPER',
      licensePlate: '51B-123.45',
      pickupPoints: [{ id: 'p1', time: '21:30', location: 'BX Miền Đông', address: 'Bình Thạnh' }],
      dropoffPoints: [{ id: 'd2', time: '04:30', location: 'BX Đà Lạt', address: '01 Tô Hiến Thành' }],
      operator: {
        id: 'op-1',
        firstName: 'Phương',
        lastName: 'Trang',
        operatorAvatarUrl: null,
      },
    },
  };

  const shared = formatSharedTripResponse(booking, expiresAt);
  const serialized = JSON.stringify(shared);

  assert.equal(shared.bookingCode, 'VXV892041');
  assert.equal(shared.seatCount, 2);
  assert.deepEqual(shared.seats, ['1A-L', '1B-L']);
  assert.equal(shared.route.pickupPoint?.id, 'p1');
  assert.equal(shared.route.dropoffPoint?.id, 'd2');
  assert.equal(shared.route.operator?.name, 'Phương Trang');
  assert.equal(serialized.includes('private@example.com'), false);
  assert.equal(serialized.includes('0901234567'), false);
  assert.equal(serialized.includes('079099001234'), false);
  assert.equal(serialized.includes('640000'), false);
  assert.equal(serialized.includes('user-secret-id'), false);
  assert.equal(serialized.includes('Private customer note'), false);
});
