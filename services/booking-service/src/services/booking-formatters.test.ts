import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPrice,
  formatBookingDetailResponse,
  formatBookingResponse,
} from './booking-formatters';

test('formatBookingResponse keeps bookingId and adds id, routeId, departureDate, pickupPoints, dropoffPoints', () => {
  const row = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    bookingCode: 'VXV892041',
    routeId: 'route-uuid-1',
    departureDate: new Date('2026-05-10T00:00:00.000Z'),
    status: 'CONFIRMED',
    totalPrice: 336000,
    serviceFee: 16000,
    discount: 0,
    pickupPointId: 'p1',
    dropoffPointId: 'd1',
    contactEmail: 'khach@vexeviet.vn',
    contactPhone: '0901234567',
    paymentDeadline: new Date('2026-05-01T10:15:00.000Z'),
    createdAt: new Date('2026-05-01T10:00:00.000Z'),
    route: {
      id: 'route-uuid-1',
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
      pickupPoints: [{ id: 'p1', time: '21:30', location: 'Bến xe Miền Đông', address: 'Bình Thạnh' }],
      dropoffPoints: [{ id: 'd1', time: '04:30', location: 'Bến xe Đà Lạt', address: '01 Tô Hiến Thành' }],
      operatorId: 'op-1',
      operator: {
        id: 'op-1',
        firstName: 'Phương',
        lastName: 'Trang',
        operatorAvatarUrl: null,
      },
    },
    passengers: [
      { firstName: 'Văn A', lastName: 'Nguyễn', seatNumber: '1A-L' },
    ],
    seats: [],
  };

  const formatted = formatBookingDetailResponse(row);

  assert.equal(formatted.id, row.id);
  assert.equal(formatted.bookingId, row.id);
  assert.equal(formatted.routeId, 'route-uuid-1');
  assert.equal(formatted.departureDate, '2026-05-10');
  assert.deepEqual(formatted.seats, ['1A-L']);
  assert.equal(formatted.route.origin, 'TP. Hồ Chí Minh');
  assert.equal(formatted.route.destination, 'Đà Lạt');
  assert.equal(formatted.route.departureLocation, 'Bến xe Miền Đông');
  assert.deepEqual(formatted.route.pickupPoints, row.route.pickupPoints);
  assert.deepEqual(formatted.route.dropoffPoints, row.route.dropoffPoints);
  assert.equal(formatted.contactInfo.email, 'khach@vexeviet.vn');

  const base = formatBookingResponse({ ...row, seats: [{ seatNumber: '1A-L' }] });
  assert.equal(base.id, row.id);
  assert.equal(base.bookingId, row.id);
  assert.deepEqual(base.seats, ['1A-L']);
});

test('calculateBookingPrice sums per-seat prices with modifiers and applies discount accurately', () => {
  // Seat 1: base 300k + 50k VIP modifier = 350k; Seat 2: base 300k - 20k upper deck = 280k
  const breakdown = calculateBookingPrice([350000, 280000], 2, undefined, 50000);
  assert.equal(breakdown.tickets, 630000);
  assert.equal(breakdown.serviceFee, Math.round(630000 * 0.05)); // 31500
  assert.equal(breakdown.discount, 50000);
  assert.equal(breakdown.total, 630000 + 31500 - 50000);

  // Backward-compatible scalar ticketPrice call
  const scalar = calculateBookingPrice(250000, 2);
  assert.equal(scalar.tickets, 500000);
  assert.equal(scalar.serviceFee, 25000);
  assert.equal(scalar.discount, undefined);
  assert.equal(scalar.total, 525000);
});
