import crypto from 'crypto';
import { BookingStatus } from '@vexeviet/database';
import { config } from '../config';
import { formatUtcDateOnly } from './booking-formatters';

const SHARE_TOKEN_VERSION = 1;
const SHARE_KEY_DOMAIN = 'vexeviet:trip-share:v1';
const MAX_SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const POST_TRIP_GRACE_MS = 48 * 60 * 60 * 1000;

interface ShareTokenPayload {
  bid: string;
  exp: number;
  v: number;
}

export type VerifyShareTokenResult =
  | { ok: true; bookingId: string; expiresAt: Date }
  | { ok: false; code: 'INVALID_SHARE_TOKEN' | 'SHARE_TOKEN_EXPIRED'; message: string };

export interface SharedTripPoint {
  id: string;
  time?: string;
  location?: string;
  address?: string;
}

export interface SharedTripResponse {
  bookingCode: string;
  status: BookingStatus;
  departureDate: string;
  seatCount: number;
  seats: string[];
  route: {
    id: string;
    name: string;
    origin: string;
    destination: string;
    departureLocation: string | null;
    arrivalLocation: string | null;
    departureTime: string;
    arrivalTime: string;
    duration: number;
    busType: string;
    licensePlate: string | null;
    operator: {
      id: string;
      name: string;
      operatorAvatarUrl: string | null;
    } | null;
    pickupPoint: SharedTripPoint | null;
    dropoffPoint: SharedTripPoint | null;
  };
  expiresAt: string;
}

export function resolveShareSecret(explicitSecret?: string): string {
  const configured = explicitSecret ?? config.tripShare.secret;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  return crypto.createHmac('sha256', config.jwt.secret).update(SHARE_KEY_DOMAIN).digest('hex');
}

export function computeShareExpiry(
  departureDate: Date,
  arrivalTime?: Date | null,
  nowMs: number = Date.now()
): Date {
  const defaultTtlMs = config.tripShare.defaultTtlHours * 60 * 60 * 1000;
  const tripAnchorMs = Math.max(
    departureDate.getTime(),
    arrivalTime ? arrivalTime.getTime() : 0
  );
  const targetMs = Math.max(nowMs + defaultTtlMs, tripAnchorMs + POST_TRIP_GRACE_MS);
  const clampedMs = Math.min(targetMs, nowMs + MAX_SHARE_TTL_MS);
  return new Date(clampedMs);
}

export function signTripShareToken(
  bookingId: string,
  expiresAt: Date,
  explicitSecret?: string
): string {
  const payload: ShareTokenPayload = {
    bid: bookingId,
    exp: Math.floor(expiresAt.getTime() / 1000),
    v: SHARE_TOKEN_VERSION,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', resolveShareSecret(explicitSecret))
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifyTripShareToken(
  token: string,
  nowMs: number = Date.now(),
  explicitSecret?: string
): VerifyShareTokenResult {
  if (!token || typeof token !== 'string') {
    return {
      ok: false,
      code: 'INVALID_SHARE_TOKEN',
      message: 'Liên kết chia sẻ hành trình không hợp lệ',
    };
  }

  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      code: 'INVALID_SHARE_TOKEN',
      message: 'Liên kết chia sẻ hành trình không hợp lệ',
    };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', resolveShareSecret(explicitSecret))
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      ok: false,
      code: 'INVALID_SHARE_TOKEN',
      message: 'Chữ ký liên kết chia sẻ không hợp lệ',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return {
      ok: false,
      code: 'INVALID_SHARE_TOKEN',
      message: 'Dữ liệu liên kết chia sẻ không hợp lệ',
    };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as ShareTokenPayload).v !== SHARE_TOKEN_VERSION ||
    typeof (parsed as ShareTokenPayload).bid !== 'string' ||
    !(parsed as ShareTokenPayload).bid ||
    typeof (parsed as ShareTokenPayload).exp !== 'number' ||
    !Number.isFinite((parsed as ShareTokenPayload).exp)
  ) {
    return {
      ok: false,
      code: 'INVALID_SHARE_TOKEN',
      message: 'Nội dung liên kết chia sẻ không hợp lệ',
    };
  }

  const payload = parsed as ShareTokenPayload;
  const expiresAtMs = payload.exp * 1000;
  if (expiresAtMs <= nowMs) {
    return {
      ok: false,
      code: 'SHARE_TOKEN_EXPIRED',
      message: 'Liên kết chia sẻ hành trình đã hết hạn',
    };
  }

  return {
    ok: true,
    bookingId: payload.bid,
    expiresAt: new Date(expiresAtMs),
  };
}

function findPointById(rawPoints: unknown, pointId?: string | null): SharedTripPoint | null {
  if (!pointId || !rawPoints) {
    return null;
  }

  let list: unknown = rawPoints;
  if (typeof rawPoints === 'string') {
    try {
      list = JSON.parse(rawPoints);
    } catch {
      return null;
    }
  }

  if (!Array.isArray(list)) {
    return null;
  }

  for (const item of list) {
    if (item && typeof item === 'object' && String((item as Record<string, unknown>).id) === pointId) {
      const record = item as Record<string, unknown>;
      return {
        id: String(record.id),
        time: typeof record.time === 'string' ? record.time : undefined,
        location: typeof record.location === 'string' ? record.location : undefined,
        address: typeof record.address === 'string' ? record.address : undefined,
      };
    }
  }

  return null;
}

export interface SharedTripBookingSource {
  bookingCode: string;
  status: BookingStatus;
  departureDate: Date | string;
  routeId?: string;
  pickupPointId?: string | null;
  dropoffPointId?: string | null;
  seats?: Array<{ seatNumber: string }>;
  passengers?: Array<{ seatNumber: string }>;
  route?: {
    id: string;
    name: string;
    origin: string;
    destination: string;
    departureLocation: string | null;
    arrivalLocation: string | null;
    departureTime: Date;
    arrivalTime: Date;
    duration: number;
    busType: string;
    licensePlate: string | null;
    pickupPoints?: unknown;
    dropoffPoints?: unknown;
    operator?: {
      id: string;
      firstName: string;
      lastName: string;
      operatorAvatarUrl: string | null;
    } | null;
  } | null;
}

/**
 * Strictly sanitized public trip payload for Trip Safety Share.
 * Never includes private email, phone, passenger names/IDs, userId, or price.
 */
export function formatSharedTripResponse(
  booking: SharedTripBookingSource,
  expiresAt: Date
): SharedTripResponse {
  const seatNumbers = (booking.seats ?? []).map((s) => s.seatNumber).filter(Boolean);
  const passengerSeats = (booking.passengers ?? []).map((p) => p.seatNumber).filter(Boolean);
  const seats = seatNumbers.length > 0 ? seatNumbers : passengerSeats;

  const operatorName = booking.route?.operator
    ? `${booking.route.operator.firstName || ''} ${booking.route.operator.lastName || ''}`.trim()
    : '';

  const departureDate = booking.departureDate
    ? formatUtcDateOnly(
        booking.departureDate instanceof Date
          ? booking.departureDate
          : new Date(booking.departureDate)
      )
    : '';

  return {
    bookingCode: booking.bookingCode,
    status: booking.status,
    departureDate,
    seatCount: seats.length,
    seats,
    route: {
      id: booking.route?.id || booking.routeId || '',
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
      operator: booking.route?.operator
        ? {
            id: booking.route.operator.id,
            name: operatorName,
            operatorAvatarUrl: booking.route.operator.operatorAvatarUrl ?? null,
          }
        : null,
      pickupPoint: findPointById(booking.route?.pickupPoints, booking.pickupPointId),
      dropoffPoint: findPointById(booking.route?.dropoffPoints, booking.dropoffPointId),
    },
    expiresAt: expiresAt.toISOString(),
  };
}
