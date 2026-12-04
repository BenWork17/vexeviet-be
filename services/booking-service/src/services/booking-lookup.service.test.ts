import test from 'node:test';
import assert from 'node:assert/strict';
import { BookingStatus } from '@vexeviet/database';
import {
  buildPhoneLookupVariants,
  formatLookupBookingItem,
  maskEmail,
  maskPhone,
  phonesMatch,
} from './booking-lookup.service';

test('phone normalization and matching handles 0xx, +84xx, 84xx and last digits', () => {
  const variants = buildPhoneLookupVariants('0901 234 567');
  assert.ok(variants.includes('0901234567'));
  assert.ok(variants.includes('+84901234567'));
  assert.ok(variants.includes('84901234567'));

  assert.equal(phonesMatch('+84901234567', '0901234567'), true);
  assert.equal(phonesMatch('0901234567', '84901234567'), true);
  assert.equal(phonesMatch('0901234567', '4567'), true);
  assert.equal(phonesMatch('0901234567', '9999'), false);
});

test('maskEmail and maskPhone obscure private contact details', () => {
  assert.equal(maskEmail('khachhang@vexeviet.vn'), 'k***g@vexeviet.vn');
  assert.equal(maskPhone('0901234567'), '090****567');
});

test('formatLookupBookingItem omits passenger idNumber and exposes maskedContact', () => {
  const row = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    bookingCode: 'VXV892041',
    routeId: 'route-1',
    departureDate: new Date('2026-05-10T00:00:00.000Z'),
    status: BookingStatus.CONFIRMED,
    totalPrice: 300000,
    serviceFee: 15000,
    discount: 30000,
    pickupPointId: 'p1',
    dropoffPointId: 'd1',
    contactEmail: 'khach@vexeviet.vn',
    contactPhone: '0901234567',
    paymentDeadline: new Date('2026-05-01T10:15:00.000Z'),
    createdAt: new Date('2026-05-01T10:00:00.000Z'),
    route: {
      id: 'route-1',
      name: 'SG - DL',
      origin: 'TP.HCM',
      destination: 'Đà Lạt',
      departureLocation: 'BX Miền Đông',
      arrivalLocation: 'BX Đà Lạt',
      departureTime: new Date('2026-05-10T22:00:00.000Z'),
      arrivalTime: new Date('2026-05-11T04:30:00.000Z'),
      duration: 390,
      busType: 'SLEEPER',
      licensePlate: '51B-123.45',
      operatorId: 'op-1',
      operator: { id: 'op-1', firstName: 'Phương', lastName: 'Trang', operatorAvatarUrl: null },
    },
    passengers: [
      { firstName: 'An', lastName: 'Nguyễn', seatNumber: '1A-L', idNumber: '079099001234' },
    ],
    seats: [{ seatNumber: '1A-L' }],
  };

  const item = formatLookupBookingItem(row);
  assert.equal(item.seatCount, 1);
  assert.equal(item.maskedContact.email, 'k***h@vexeviet.vn');
  assert.equal(item.maskedContact.phone, '090****567');
  assert.equal(JSON.stringify(item).includes('079099001234'), false);
  assert.equal(JSON.stringify(item).includes('khach@vexeviet.vn'), false);
  assert.equal(JSON.stringify(item).includes('0901234567'), false);
});
