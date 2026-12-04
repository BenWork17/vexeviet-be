import { BookingStatus, Prisma } from '@vexeviet/database';
import { BookingRepository } from '../repositories/booking.repository';
import { formatBookingResponse } from './booking-formatters';
import { PriceBreakdown, RouteSnapshot } from '../types';

export interface BookingLookupQuery {
  code?: string;
  phone?: string;
  email?: string;
}

export interface SanitizedLookupBooking {
  id: string;
  bookingId: string;
  bookingCode: string;
  routeId?: string;
  departureDate?: string;
  status: BookingStatus;
  route: RouteSnapshot;
  passengers: Array<{
    firstName: string;
    lastName: string;
    seatNumber: string;
  }>;
  seats: string[];
  seatCount: number;
  pickupPointId: string;
  dropoffPointId: string;
  totalPrice: {
    amount: number;
    currency: 'VND';
    breakdown: PriceBreakdown;
  };
  maskedContact: {
    email: string;
    phone: string;
  };
  paymentDeadline: string;
  confirmedAt?: string;
  createdAt: string;
}

export interface BookingLookupResponse {
  bookings: SanitizedLookupBooking[];
  total: number;
}

export function normalizeDigits(value: string): string {
  return value.replace(/\D+/g, '');
}

/**
 * Generate Vietnamese phone number variants (`0xxxxxxxxx`, `+84xxxxxxxxx`, `84xxxxxxxxx`)
 * so lookups match regardless of how the customer formatted the number.
 */
export function buildPhoneLookupVariants(rawPhone: string): string[] {
  const trimmed = rawPhone.trim();
  const digits = normalizeDigits(trimmed);
  const variants = new Set<string>();

  if (trimmed) variants.add(trimmed);
  if (digits) variants.add(digits);

  if (digits.startsWith('0') && digits.length >= 9) {
    const core = digits.slice(1);
    variants.add(`84${core}`);
    variants.add(`+84${core}`);
  } else if (digits.startsWith('84') && digits.length >= 10) {
    const core = digits.slice(2);
    variants.add(`0${core}`);
    variants.add(`+84${core}`);
  } else if (digits.length === 9) {
    variants.add(`0${digits}`);
    variants.add(`84${digits}`);
    variants.add(`+84${digits}`);
  }

  return Array.from(variants);
}

export function phonesMatch(candidate: string | null | undefined, queryPhone: string): boolean {
  if (!candidate) return false;
  const candDigits = normalizeDigits(candidate);
  const queryDigits = normalizeDigits(queryPhone);
  if (!candDigits || !queryDigits) return false;

  const normalizeLocal = (d: string): string =>
    d.startsWith('84') && d.length >= 10 ? `0${d.slice(2)}` : d;

  const normCand = normalizeLocal(candDigits);
  const normQuery = normalizeLocal(queryDigits);

  if (normCand === normQuery) return true;
  if (queryDigits.length >= 4 && candDigits.endsWith(queryDigits)) return true;
  return false;
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '***';

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  if (local.length <= 2) {
    return `${local[0]}***${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = normalizeDigits(phone);
  if (digits.length <= 4) return '****';
  if (digits.length <= 6) {
    return `${digits.slice(0, 2)}**${digits.slice(-2)}`;
  }
  return `${digits.slice(0, 3)}${'*'.repeat(Math.max(2, digits.length - 6))}${digits.slice(-3)}`;
}

export interface LookupBookingSource {
  id: string;
  bookingCode: string;
  routeId?: string;
  departureDate?: Date | string | null;
  status: BookingStatus;
  totalPrice: number | Prisma.Decimal;
  serviceFee: number | Prisma.Decimal;
  discount?: number | Prisma.Decimal | null;
  pickupPointId?: string | null;
  dropoffPointId?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  promoCode?: string | null;
  paymentDeadline: Date;
  confirmedAt?: Date | null;
  createdAt: Date;
  user?: { email?: string | null; phone?: string | null } | null;
  route?: unknown;
  passengers?: Array<{ firstName: string; lastName: string; seatNumber: string; idNumber?: string | null }>;
  seats?: Array<{ seatNumber: string }>;
}

export function formatLookupBookingItem(booking: LookupBookingSource): SanitizedLookupBooking {
  const base = formatBookingResponse(booking);
  return {
    id: base.id,
    bookingId: base.bookingId,
    bookingCode: base.bookingCode,
    routeId: base.routeId,
    departureDate: base.departureDate,
    status: base.status,
    route: base.route,
    passengers: base.passengers.map((p) => ({
      firstName: p.firstName,
      lastName: p.lastName,
      seatNumber: p.seatNumber,
    })),
    seats: base.seats,
    seatCount: base.seats.length,
    pickupPointId: booking.pickupPointId || '',
    dropoffPointId: booking.dropoffPointId || '',
    totalPrice: base.totalPrice,
    maskedContact: {
      email: maskEmail(booking.contactEmail || booking.user?.email),
      phone: maskPhone(booking.contactPhone || booking.user?.phone),
    },
    paymentDeadline: base.paymentDeadline,
    confirmedAt: booking.confirmedAt?.toISOString(),
    createdAt: base.createdAt,
  };
}

export class BookingLookupService {
  private bookingRepo: BookingRepository;

  constructor(bookingRepo = new BookingRepository()) {
    this.bookingRepo = bookingRepo;
  }

  async lookup(query: BookingLookupQuery): Promise<BookingLookupResponse> {
    const code = query.code?.trim().toUpperCase();
    const phone = query.phone?.trim();
    const email = query.email?.trim().toLowerCase();

    if (code) {
      const booking = await this.bookingRepo.findByCode(code);
      if (!booking) {
        return { bookings: [], total: 0 };
      }

      if (phone) {
        const matchedPhone =
          phonesMatch(booking.contactPhone, phone) || phonesMatch(booking.user?.phone, phone);
        if (!matchedPhone) {
          return { bookings: [], total: 0 };
        }
      }

      if (email) {
        const matchedEmail =
          booking.contactEmail?.toLowerCase() === email ||
          booking.user?.email?.toLowerCase() === email;
        if (!matchedEmail) {
          return { bookings: [], total: 0 };
        }
      }

      return {
        bookings: [formatLookupBookingItem(booking)],
        total: 1,
      };
    }

    const andConditions: Prisma.BookingWhereInput[] = [];

    if (phone) {
      const variants = buildPhoneLookupVariants(phone);
      const digitsOnly = normalizeDigits(phone);
      const phoneOr: Prisma.BookingWhereInput[] = [
        { contactPhone: { in: variants } },
        { user: { is: { phone: { in: variants } } } },
      ];
      if (digitsOnly.length >= 4) {
        phoneOr.push({ contactPhone: { endsWith: digitsOnly } });
        phoneOr.push({ user: { is: { phone: { endsWith: digitsOnly } } } });
      }
      andConditions.push({ OR: phoneOr });
    }

    if (email) {
      andConditions.push({
        OR: [{ contactEmail: email }, { user: { is: { email } } }],
      });
    }

    if (andConditions.length === 0) {
      return { bookings: [], total: 0 };
    }

    const where: Prisma.BookingWhereInput =
      andConditions.length === 1 ? andConditions[0] : { AND: andConditions };

    const rows = await this.bookingRepo.findLookupMatches(where, 20);

    return {
      bookings: rows.map((row) => formatLookupBookingItem(row)),
      total: rows.length,
    };
  }
}
