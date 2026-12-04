export type VoucherDiscountType = 'PERCENT' | 'FIXED';

export interface VoucherDefinition {
  code: string;
  title: string;
  description: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscount: number;
  minOrderAmount: number;
  isActive: boolean;
}

export interface ValidateVoucherInput {
  code: string;
  subtotal: number;
  routeId?: string;
  operatorId?: string;
}

export interface ValidateVoucherResult {
  valid: boolean;
  code: string;
  title?: string;
  description?: string;
  discountType?: VoucherDiscountType;
  discountValue?: number;
  maxDiscount?: number;
  minOrderAmount?: number;
  discountAmount: number;
  finalAmount: number;
  reason?: 'INVALID_CODE' | 'MIN_ORDER_NOT_MET';
  message?: string;
}

const PROMO_CATALOG: readonly VoucherDefinition[] = [
  {
    code: 'VEXEVUI',
    title: 'Giảm 10% tối đa 50.000đ',
    description: 'Áp dụng cho đơn đặt vé từ 200.000đ',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscount: 50000,
    minOrderAmount: 200000,
    isActive: true,
  },
  {
    code: 'CHAOBAN',
    title: 'Giảm ngay 30.000đ',
    description: 'Ưu đãi chào bạn mới cho đơn đặt vé từ 150.000đ',
    discountType: 'FIXED',
    discountValue: 30000,
    maxDiscount: 30000,
    minOrderAmount: 150000,
    isActive: true,
  },
  {
    code: 'KHUHOI10',
    title: 'Giảm 10% tối đa 80.000đ',
    description: 'Ưu đãi đặt vé khứ hồi cho đơn từ 300.000đ',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscount: 80000,
    minOrderAmount: 300000,
    isActive: true,
  },
  {
    code: 'VXV50K',
    title: 'Giảm ngay 50.000đ',
    description: 'Áp dụng cho đơn đặt vé từ 400.000đ',
    discountType: 'FIXED',
    discountValue: 50000,
    maxDiscount: 50000,
    minOrderAmount: 400000,
    isActive: true,
  },
];

const PROMO_BY_CODE = new Map<string, VoucherDefinition>(
  PROMO_CATALOG.map((item) => [item.code, item])
);

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export class VoucherService {
  listPublicVouchers(): VoucherDefinition[] {
    return PROMO_CATALOG.filter((item) => item.isActive).map((item) => ({ ...item }));
  }

  validateVoucher(input: ValidateVoucherInput): ValidateVoucherResult {
    const normalizedCode = input.code.trim().toUpperCase();
    const safeSubtotal = Number.isFinite(input.subtotal)
      ? Math.max(0, Math.round(input.subtotal))
      : 0;

    const promo = PROMO_BY_CODE.get(normalizedCode);
    if (!promo || !promo.isActive) {
      return {
        valid: false,
        code: normalizedCode,
        discountAmount: 0,
        finalAmount: safeSubtotal,
        reason: 'INVALID_CODE',
        message: 'Mã ưu đãi không hợp lệ hoặc đã hết hạn',
      };
    }

    if (safeSubtotal < promo.minOrderAmount) {
      return {
        valid: false,
        code: promo.code,
        title: promo.title,
        description: promo.description,
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        maxDiscount: promo.maxDiscount,
        minOrderAmount: promo.minOrderAmount,
        discountAmount: 0,
        finalAmount: safeSubtotal,
        reason: 'MIN_ORDER_NOT_MET',
        message: `Đơn tối thiểu ${formatVnd(promo.minOrderAmount)} để áp dụng mã ${promo.code}`,
      };
    }

    const rawDiscount =
      promo.discountType === 'PERCENT'
        ? Math.min(Math.round((safeSubtotal * promo.discountValue) / 100), promo.maxDiscount)
        : Math.min(promo.discountValue, promo.maxDiscount);

    const discountAmount = Math.min(Math.max(0, rawDiscount), safeSubtotal);

    return {
      valid: true,
      code: promo.code,
      title: promo.title,
      description: promo.description,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      maxDiscount: promo.maxDiscount,
      minOrderAmount: promo.minOrderAmount,
      discountAmount,
      finalAmount: Math.max(0, safeSubtotal - discountAmount),
    };
  }
}

export const voucherService = new VoucherService();
