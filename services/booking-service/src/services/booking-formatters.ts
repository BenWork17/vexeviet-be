import { Route } from '@vexeviet/database';
import { config } from '../config';
import type { AdminBookingRow } from '../repositories/booking-admin.repository';
import {
  AdminBooking,
  BookingDetailResponse,
  CreateBookingRequest,
  CreateBookingResponse,
  PriceBreakdown,
} from '../types';

export function formatUtcDateOnly(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatLocalDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateStart(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

export function parseDateEnd(value: string): Date {
  return new Date(`${value.slice(0, 10)}T23:59:59.999Z`);
}

export function calculateBookingPrice(
  ticketPriceOrSeatPrices: number | number[],
  seatCount: number,
  addons?: CreateBookingRequest['addons'],
  discountAmount = 0
): PriceBreakdown {
  const effectiveSeatCount = Array.isArray(ticketPriceOrSeatPrices)
    ? ticketPriceOrSeatPrices.length
    : seatCount;
  const tickets = Array.isArray(ticketPriceOrSeatPrices)
    ? ticketPriceOrSeatPrices.reduce((sum, price) => sum + Math.max(0, price), 0)
    : ticketPriceOrSeatPrices * seatCount;
  const insurance = addons?.insurance ? 50000 * effectiveSeatCount : 0;
  const meal = addons?.meal ? 30000 * effectiveSeatCount : 0;
  const extraLuggage = addons?.extraLuggage ? 100000 : 0;

  const subtotal = tickets + insurance + meal + extraLuggage;
  const serviceFee = Math.round(subtotal * (config.booking.serviceFeePercent / 100));
  const discount = Math.min(Math.max(0, Math.round(discountAmount)), subtotal + serviceFee);

  return {
    tickets,
    insurance: insurance || undefined,
    meal: meal || undefined,
    extraLuggage: extraLuggage || undefined,
    serviceFee,
    discount: discount || undefined,
    total: Math.max(0, subtotal + serviceFee - discount),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function formatBookingResponse(booking: any): CreateBookingResponse {
  const operatorName = booking.route?.operator
    ? `${booking.route.operator.firstName} ${booking.route.operator.lastName}`.trim()
    : '';

  const routeId = booking.route?.id || booking.routeId || '';
  const departureDate = booking.departureDate
    ? formatUtcDateOnly(
        booking.departureDate instanceof Date
          ? booking.departureDate
          : new Date(booking.departureDate)
      )
    : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seatNumbers = booking.seats?.map((s: any) => s.seatNumber).filter(Boolean) || [];
  const passengerSeats =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    booking.passengers?.map((p: any) => p.seatNumber).filter(Boolean) || [];

  return {
    id: booking.id,
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    routeId,
    departureDate,
    status: booking.status,
    route: {
      id: routeId,
      name: booking.route?.name || '',
      origin: booking.route?.origin || '',
      destination: booking.route?.destination || '',
      departureLocation: booking.route?.departureLocation ?? null,
      arrivalLocation: booking.route?.arrivalLocation ?? null,
      departureTime: booking.route?.departureTime?.toISOString() || '',
      arrivalTime: booking.route?.arrivalTime?.toISOString() || '',
      duration: booking.route?.duration || 0,
      busType: booking.route?.busType || 'STANDARD',
      licensePlate: booking.route?.licensePlate ?? null,
      pickupPoints: booking.route?.pickupPoints ?? null,
      dropoffPoints: booking.route?.dropoffPoints ?? null,
      operatorId: booking.route?.operatorId || booking.route?.operator?.id,
      operatorName,
      operator: booking.route?.operator
        ? {
            id: booking.route.operator.id,
            name: operatorName,
            firstName: booking.route.operator.firstName,
            lastName: booking.route.operator.lastName,
            operatorAvatarUrl: booking.route.operator.operatorAvatarUrl ?? null,
          }
        : undefined,
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    passengers: booking.passengers?.map((p: any) => ({
      firstName: p.firstName,
      lastName: p.lastName,
      seatNumber: p.seatNumber,
      idNumber: p.idNumber,
      dateOfBirth: p.dateOfBirth?.toISOString(),
    })) || [],
    seats: seatNumbers.length > 0 ? seatNumbers : passengerSeats,
    totalPrice: {
      amount: Number(booking.totalPrice),
      currency: 'VND',
      breakdown: {
        tickets:
          Number(booking.totalPrice) - Number(booking.serviceFee) + Number(booking.discount || 0),
        serviceFee: Number(booking.serviceFee),
        discount: Number(booking.discount || 0),
        total: Number(booking.totalPrice),
      },
    },
    promoCode: booking.promoCode ?? undefined,
    paymentDeadline: booking.paymentDeadline.toISOString(),
    createdAt: booking.createdAt.toISOString(),
  };
}

export function formatCreateBookingResponse(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  booking: any,
  route: Route & {
    operator: {
      id: string;
      firstName: string;
      lastName: string;
      operatorAvatarUrl?: string | null;
    };
  },
  request: CreateBookingRequest,
  priceBreakdown: PriceBreakdown,
  selectedSeats?: string[]
): CreateBookingResponse {
  const operatorName = route.operator
    ? `${route.operator.firstName} ${route.operator.lastName}`.trim()
    : 'Unknown Operator';

  const departureDate = booking.departureDate
    ? formatUtcDateOnly(
        booking.departureDate instanceof Date
          ? booking.departureDate
          : new Date(booking.departureDate)
      )
    : request.departureDate;

  return {
    id: booking.id,
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    routeId: route.id,
    departureDate,
    status: booking.status,
    route: {
      id: route.id,
      name: route.name,
      origin: route.origin,
      destination: route.destination,
      departureLocation: route.departureLocation,
      arrivalLocation: route.arrivalLocation,
      departureTime: route.departureTime.toISOString(),
      arrivalTime: route.arrivalTime.toISOString(),
      duration: route.duration,
      busType: route.busType,
      licensePlate: route.licensePlate ?? null,
      pickupPoints: route.pickupPoints ?? null,
      dropoffPoints: route.dropoffPoints ?? null,
      operatorId: route.operatorId,
      operatorName,
      operator: route.operator
        ? {
            id: route.operator.id,
            name: operatorName,
            firstName: route.operator.firstName,
            lastName: route.operator.lastName,
            operatorAvatarUrl: route.operator.operatorAvatarUrl ?? null,
          }
        : undefined,
    },
    passengers: request.passengers,
    seats: selectedSeats || request.seats,
    totalPrice: {
      amount: priceBreakdown.total,
      currency: 'VND',
      breakdown: priceBreakdown,
    },
    promoCode: booking.promoCode ?? undefined,
    paymentDeadline: booking.paymentDeadline.toISOString(),
    createdAt: booking.createdAt.toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function formatBookingDetailResponse(booking: any): BookingDetailResponse {
  const baseResponse = formatBookingResponse(booking);
  return {
    ...baseResponse,
    pickupPointId: booking.pickupPointId || '',
    dropoffPointId: booking.dropoffPointId || '',
    contactInfo: {
      email: booking.contactEmail,
      phone: booking.contactPhone,
    },
    promoCode: booking.promoCode,
    confirmedAt: booking.confirmedAt?.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString(),
    cancellationReason: booking.cancellationReason,
    notes: booking.notes,
  };
}

export function formatAdminBooking(row: AdminBookingRow): AdminBooking {
  const { user, route } = row;

  const fullName = [user?.firstName, user?.lastName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .trim();

  const seatNumbers = row.seats.map((seat) => seat.seatNumber);
  const fallbackSeats = row.passengers.map((passenger) => passenger.seatNumber);
  const seats = (seatNumbers.length > 0 ? seatNumbers : fallbackSeats)
    .slice()
    .sort((a, b) => a.localeCompare(b));

  const operatorName = [route.operator?.firstName, route.operator?.lastName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .trim();

  return {
    id: row.id,
    bookingCode: row.bookingCode,
    customerName: fullName || row.contactEmail || 'Guest',
    customerEmail: user?.email ?? row.contactEmail,
    customerPhone: user?.phone ?? row.contactPhone,
    operatorId: route.operatorId,
    operatorName: operatorName || 'Unknown Operator',
    routeId: route.id,
    routeName: `${route.origin} → ${route.destination}`,
    departureDate: formatUtcDateOnly(row.departureDate),
    seats,
    status: row.status,
    paymentStatus: row.payments[0]?.status ?? null,
    totalAmount:
      Math.round((Number(row.totalPrice) + Number(row.serviceFee) - Number(row.discount)) * 100) /
      100,
    createdAt: row.createdAt.toISOString(),
  };
}
