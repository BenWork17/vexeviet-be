import test from 'node:test';
import assert from 'node:assert/strict';
import { voucherService } from './voucher.service';

test('voucherService validates VEXEVUI percentage discount with 50k cap and 200k minimum', () => {
  const belowMin = voucherService.validateVoucher({ code: 'vexevui', subtotal: 199000 });
  assert.equal(belowMin.valid, false);
  assert.equal(belowMin.reason, 'MIN_ORDER_NOT_MET');
  assert.equal(belowMin.discountAmount, 0);

  const normal = voucherService.validateVoucher({ code: '  VEXEVUI  ', subtotal: 350000 });
  assert.equal(normal.valid, true);
  assert.equal(normal.code, 'VEXEVUI');
  assert.equal(normal.discountAmount, 35000);
  assert.equal(normal.finalAmount, 315000);

  const capped = voucherService.validateVoucher({ code: 'VEXEVUI', subtotal: 800000 });
  assert.equal(capped.valid, true);
  assert.equal(capped.discountAmount, 50000);
  assert.equal(capped.finalAmount, 750000);
});

test('voucherService validates CHAOBAN, KHUHOI10, VXV50K and rejects unknown codes', () => {
  const chaoban = voucherService.validateVoucher({ code: 'chaoban', subtotal: 150000 });
  assert.equal(chaoban.valid, true);
  assert.equal(chaoban.discountAmount, 30000);
  assert.equal(chaoban.finalAmount, 120000);

  const khuhoi = voucherService.validateVoucher({ code: 'KHUHOI10', subtotal: 1000000 });
  assert.equal(khuhoi.valid, true);
  assert.equal(khuhoi.discountAmount, 80000);

  const vxv50 = voucherService.validateVoucher({ code: 'VXV50K', subtotal: 400000 });
  assert.equal(vxv50.valid, true);
  assert.equal(vxv50.discountAmount, 50000);

  const invalid = voucherService.validateVoucher({ code: 'NOTREAL', subtotal: 500000 });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.reason, 'INVALID_CODE');
  assert.equal(invalid.discountAmount, 0);
});
