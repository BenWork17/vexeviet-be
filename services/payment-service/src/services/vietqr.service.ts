import crypto from 'crypto';
import {
  Payment,
  PaymentMethod,
  PaymentStatus,
  TransactionStatus,
  TransactionType,
} from '@prisma/client';
import { prisma, writeAuditLog } from '@vexeviet/database';
import { createLogger } from '@vexeviet/common';
import { paymentConfig } from '../config';
import {
  TokenPayload,
  VietQRConfirmationResult,
  VietQRPayload,
  VietQRWebhookPayload,
} from '../types';
import { paymentRepository } from '../repositories/payment.repository';
import { bookingSyncService, BookingSyncError } from './booking-sync.service';
import { PaymentError } from '../middlewares/error.middleware';

const logger = createLogger('payment-service:vietqr');

export interface VietQRConfigLike {
  bankId: string;
  bankCode: string;
  bankName: string;
  accountNo: string;
  accountName: string;
  template: string;
}

export function buildVietQRPayload(params: {
  amount: number;
  bookingCode: string;
  expiresAt: Date;
  configOverride?: VietQRConfigLike;
}): VietQRPayload {
  const cfg = params.configOverride ?? paymentConfig.vietqr;
  const roundedAmount = Math.max(0, Math.round(params.amount));
  const transferContent = `VXV ${params.bookingCode.trim().toUpperCase()}`;

  const bankSegment = encodeURIComponent(cfg.bankId);
  const accountSegment = encodeURIComponent(cfg.accountNo);
  const templateSegment = encodeURIComponent(cfg.template);

  const query = new URLSearchParams({
    amount: String(roundedAmount),
    addInfo: transferContent,
    accountName: cfg.accountName,
  });

  const vietqrUrl = `https://img.vietqr.io/image/${bankSegment}-${accountSegment}-${templateSegment}.png?${query.toString()}`;

  return {
    vietqrUrl,
    bankId: cfg.bankId,
    bankCode: cfg.bankCode,
    bankName: cfg.bankName,
    accountNo: cfg.accountNo,
    accountName: cfg.accountName,
    amount: roundedAmount,
    transferContent,
    expiresAt: params.expiresAt.toISOString(),
  };
}

export function extractBookingCodeFromTransfer(input: {
  bookingCode?: string;
  transferContent?: string;
  description?: string;
}): string | null {
  if (input.bookingCode && input.bookingCode.trim().length > 0) {
    return input.bookingCode.trim().toUpperCase();
  }

  const text = (input.transferContent || input.description || '').trim();
  if (!text) {
    return null;
  }

  // Matches "VXV VXV892041" or standalone "VXV892041"
  const prefixedVxvCode = text.match(/\bVXV[\s-]+(VXV[A-Z0-9]{4,12})\b/i);
  if (prefixedVxvCode?.[1]) {
    return prefixedVxvCode[1].toUpperCase();
  }

  const directVxvCode = text.match(/\b(VXV[A-Z0-9]{4,12})\b/i);
  if (directVxvCode?.[1]) {
    return directVxvCode[1].toUpperCase();
  }

  const genericAfterPrefix = text.match(/\bVXV[\s-]+([A-Z0-9]{4,12})\b/i);
  if (genericAfterPrefix?.[1]) {
    return genericAfterPrefix[1].toUpperCase();
  }

  return null;
}

export function signVietQRWebhook(
  payload: string | Record<string, unknown>,
  secret: string
): string {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export type WebhookAuthCheck =
  | { ok: true }
  | { ok: false; statusCode: number; code: string; message: string };

export function verifyVietQRWebhookAuth(params: {
  signatureHeader?: string;
  secretHeader?: string;
  rawBody?: string;
  parsedBody: Record<string, unknown>;
  configuredSecret?: string;
  nodeEnv?: string;
}): WebhookAuthCheck {
  const secret = (params.configuredSecret ?? paymentConfig.vietqr.webhookSecret).trim();
  const nodeEnv = params.nodeEnv ?? paymentConfig.nodeEnv;

  if (!secret) {
    if (nodeEnv === 'production') {
      return {
        ok: false,
        statusCode: 503,
        code: 'VIETQR_WEBHOOK_NOT_CONFIGURED',
        message: 'VietQR webhook verification secret is not configured',
      };
    }
    return { ok: true };
  }

  const providedSecret = params.secretHeader?.trim();
  if (providedSecret && safeEqual(providedSecret, secret)) {
    return { ok: true };
  }

  const providedSig = params.signatureHeader?.trim().toLowerCase();
  if (providedSig) {
    const candidates: string[] = [];
    if (params.rawBody) {
      candidates.push(signVietQRWebhook(params.rawBody, secret).toLowerCase());
    }
    candidates.push(signVietQRWebhook(params.parsedBody, secret).toLowerCase());

    if (candidates.some((expected) => safeEqual(providedSig, expected))) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    statusCode: 401,
    code: 'INVALID_WEBHOOK_SIGNATURE',
    message: 'Invalid VietQR webhook signature or secret',
  };
}

export function extractVietQRFromProviderData(providerData: unknown): VietQRPayload | undefined {
  if (!providerData || typeof providerData !== 'object') {
    return undefined;
  }
  const record = providerData as Record<string, unknown>;
  const candidate = (record.vietqr && typeof record.vietqr === 'object'
    ? record.vietqr
    : record) as Record<string, unknown>;

  if (
    typeof candidate.vietqrUrl === 'string' &&
    typeof candidate.accountNo === 'string' &&
    typeof candidate.transferContent === 'string'
  ) {
    return {
      vietqrUrl: candidate.vietqrUrl,
      bankId: typeof candidate.bankId === 'string' ? candidate.bankId : paymentConfig.vietqr.bankId,
      bankCode:
        typeof candidate.bankCode === 'string' ? candidate.bankCode : paymentConfig.vietqr.bankCode,
      bankName:
        typeof candidate.bankName === 'string' ? candidate.bankName : paymentConfig.vietqr.bankName,
      accountNo: candidate.accountNo,
      accountName:
        typeof candidate.accountName === 'string'
          ? candidate.accountName
          : paymentConfig.vietqr.accountName,
      amount: typeof candidate.amount === 'number' ? candidate.amount : Number(candidate.amount || 0),
      transferContent: candidate.transferContent,
      expiresAt: typeof candidate.expiresAt === 'string' ? candidate.expiresAt : '',
    };
  }

  return undefined;
}

export class VietQRService {
  private async completePayment(
    payment: Payment & { booking: { id: string; bookingCode: string } },
    options: {
      providerTxnId?: string;
      bankCode?: string;
      bankTranNo?: string;
      responseMessage: string;
      auditAction: 'VIETQR_WEBHOOK_CONFIRMED' | 'VIETQR_SANDBOX_CONFIRMED';
      actor?: TokenPayload;
    }
  ): Promise<VietQRConfirmationResult> {
    if (payment.method !== PaymentMethod.BANK_TRANSFER) {
      throw new PaymentError(
        `Payment ${payment.id} is not a VietQR bank transfer payment`,
        400,
        'INVALID_PAYMENT_METHOD'
      );
    }

    if (payment.status === PaymentStatus.COMPLETED) {
      const bookingSynced = await this.trySyncBooking(payment.bookingId, payment.id);
      return {
        paymentId: payment.id,
        bookingId: payment.bookingId,
        bookingCode: payment.booking.bookingCode,
        status: PaymentStatus.COMPLETED,
        bookingSynced,
        alreadyProcessed: true,
        paidAt: (payment.paidAt ?? new Date()).toISOString(),
      };
    }

    if (payment.status !== PaymentStatus.PENDING) {
      throw new PaymentError(
        `Cannot complete payment with status ${payment.status}`,
        409,
        'INVALID_PAYMENT_STATUS'
      );
    }

    const paidAt = new Date();

    await prisma.$transaction(async (tx) => {
      await paymentRepository.updateStatus(
        payment.id,
        PaymentStatus.COMPLETED,
        { paidAt },
        tx
      );

      await tx.transaction.create({
        data: {
          payment: { connect: { id: payment.id } },
          type: TransactionType.PAYMENT,
          amount: payment.amount,
          status: TransactionStatus.COMPLETED,
          providerTxnId: options.providerTxnId ?? `VIETQR_${payment.transactionRef}`,
          bankCode: options.bankCode ?? paymentConfig.vietqr.bankCode,
          bankTranNo: options.bankTranNo ?? null,
          responseCode: '00',
          responseMessage: options.responseMessage,
        },
      });
    });

    const bookingSynced = await this.trySyncBooking(payment.bookingId, payment.id);

    await writeAuditLog({
      actorId: options.actor?.userId ?? null,
      actorName: options.actor?.email || (options.actor ? options.actor.userId : 'VIETQR_WEBHOOK'),
      actorRole: options.actor?.role ?? 'SYSTEM',
      action: options.auditAction,
      target: `payment:${payment.id}`,
      targetId: payment.id,
      severity: 'INFO',
      metadata: {
        bookingId: payment.bookingId,
        bookingCode: payment.booking.bookingCode,
        amount: payment.amount.toNumber(),
        bookingSynced,
        providerTxnId: options.providerTxnId ?? null,
      },
    });

    return {
      paymentId: payment.id,
      bookingId: payment.bookingId,
      bookingCode: payment.booking.bookingCode,
      status: PaymentStatus.COMPLETED,
      bookingSynced,
      paidAt: paidAt.toISOString(),
    };
  }

  private async trySyncBooking(bookingId: string, paymentId: string): Promise<boolean> {
    try {
      await bookingSyncService.syncBookingStatusAfterPayment(bookingId, PaymentStatus.COMPLETED);
      return true;
    } catch (error) {
      if (error instanceof BookingSyncError && error.status === 409) {
        return true;
      }
      logger.error('Booking sync failed after VietQR confirmation', {
        paymentId,
        bookingId,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  async handleWebhook(payload: VietQRWebhookPayload): Promise<VietQRConfirmationResult> {
    let payment: (Payment & { booking: { id: string; bookingCode: string } }) | null = null;

    if (payload.paymentId) {
      payment = await paymentRepository.findByIdWithBookingCode(payload.paymentId);
    }

    if (!payment) {
      const bookingCode = extractBookingCodeFromTransfer({
        bookingCode: payload.bookingCode,
        transferContent: payload.transferContent,
        description: payload.description,
      });

      if (!bookingCode) {
        throw new PaymentError(
          'Could not extract booking code from transferContent or bookingCode',
          400,
          'BOOKING_CODE_MISSING'
        );
      }

      payment = await paymentRepository.findLatestBankTransferByBookingCode(bookingCode);
    }

    if (!payment) {
      throw new PaymentError(
        'Matching VietQR payment not found',
        404,
        'PAYMENT_NOT_FOUND'
      );
    }

    const expectedAmount = Math.round(payment.amount.toNumber());
    const receivedAmount = Math.round(payload.amount);
    if (receivedAmount < expectedAmount) {
      throw new PaymentError(
        `Transfer amount (${receivedAmount}) is less than required payment amount (${expectedAmount})`,
        400,
        'AMOUNT_MISMATCH'
      );
    }

    return this.completePayment(payment, {
      providerTxnId: payload.providerTxnId,
      bankCode: payload.bankCode,
      bankTranNo: payload.bankTranNo,
      responseMessage: 'VietQR bank transfer verified via webhook',
      auditAction: 'VIETQR_WEBHOOK_CONFIRMED',
    });
  }

  async confirmSandbox(
    paymentId: string,
    actor: TokenPayload
  ): Promise<VietQRConfirmationResult> {
    if (!paymentConfig.vietqr.sandboxConfirmEnabled) {
      throw new PaymentError(
        'VietQR sandbox confirmation is disabled in this environment',
        403,
        'SANDBOX_DISABLED'
      );
    }

    const payment = await paymentRepository.findByIdWithBookingCode(paymentId);
    if (!payment) {
      throw new PaymentError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
    }

    return this.completePayment(payment, {
      providerTxnId: `SANDBOX_${Date.now()}`,
      bankCode: paymentConfig.vietqr.bankCode,
      responseMessage: 'VietQR payment confirmed in sandbox mode',
      auditAction: 'VIETQR_SANDBOX_CONFIRMED',
      actor,
    });
  }
}

export const vietqrService = new VietQRService();
