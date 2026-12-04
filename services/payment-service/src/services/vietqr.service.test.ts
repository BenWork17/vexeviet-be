import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVietQRPayload,
  extractBookingCodeFromTransfer,
  extractVietQRFromProviderData,
  signVietQRWebhook,
  verifyVietQRWebhookAuth,
} from './vietqr.service';

test('buildVietQRPayload generates valid NAPAS img.vietqr.io URL and transferContent', () => {
  const expiresAt = new Date('2026-05-10T10:15:00.000Z');
  const payload = buildVietQRPayload({
    amount: 320000,
    bookingCode: 'vxv892041',
    expiresAt,
    configOverride: {
      bankId: '970422',
      bankCode: 'MB',
      bankName: 'Ngân hàng Quân đội (MB Bank)',
      accountNo: '0386868686',
      accountName: 'CONG TY CO PHAN VEXEVIET',
      template: 'compact2',
    },
  });

  assert.equal(payload.bankId, '970422');
  assert.equal(payload.bankCode, 'MB');
  assert.equal(payload.accountNo, '0386868686');
  assert.equal(payload.amount, 320000);
  assert.equal(payload.transferContent, 'VXV VXV892041');
  assert.equal(payload.expiresAt, '2026-05-10T10:15:00.000Z');
  assert.ok(
    payload.vietqrUrl.startsWith(
      'https://img.vietqr.io/image/970422-0386868686-compact2.png?'
    )
  );
  const parsedUrl = new URL(payload.vietqrUrl);
  assert.equal(parsedUrl.searchParams.get('amount'), '320000');
  assert.equal(parsedUrl.searchParams.get('addInfo'), 'VXV VXV892041');
  assert.equal(parsedUrl.searchParams.get('accountName'), 'CONG TY CO PHAN VEXEVIET');
});

test('extractBookingCodeFromTransfer parses prefixed, direct, and bank-wrapped transfer memos', () => {
  assert.equal(
    extractBookingCodeFromTransfer({ transferContent: 'VXV VXV892041' }),
    'VXV892041'
  );
  assert.equal(
    extractBookingCodeFromTransfer({ transferContent: 'MBVCB.123456.VXV892041.CT tu 090' }),
    'VXV892041'
  );
  assert.equal(
    extractBookingCodeFromTransfer({ description: 'chuyen tien vxv abc1234' }),
    'ABC1234'
  );
  assert.equal(
    extractBookingCodeFromTransfer({ bookingCode: '  vxv999111 ' }),
    'VXV999111'
  );
  assert.equal(extractBookingCodeFromTransfer({ transferContent: 'hello world' }), null);
});

test('verifyVietQRWebhookAuth validates HMAC-SHA256, secret header, and production fail-closed', () => {
  const secret = 'test-vietqr-webhook-secret-xyz';
  const body = { transferContent: 'VXV VXV892041', amount: 320000 };
  const rawBody = JSON.stringify(body);
  const validSig = signVietQRWebhook(rawBody, secret);

  assert.equal(
    verifyVietQRWebhookAuth({
      signatureHeader: validSig,
      rawBody,
      parsedBody: body,
      configuredSecret: secret,
      nodeEnv: 'production',
    }).ok,
    true
  );

  assert.equal(
    verifyVietQRWebhookAuth({
      secretHeader: secret,
      rawBody,
      parsedBody: body,
      configuredSecret: secret,
      nodeEnv: 'production',
    }).ok,
    true
  );

  const badSig = verifyVietQRWebhookAuth({
    signatureHeader: '0'.repeat(64),
    rawBody,
    parsedBody: body,
    configuredSecret: secret,
    nodeEnv: 'production',
  });
  assert.equal(badSig.ok, false);
  if (!badSig.ok) {
    assert.equal(badSig.statusCode, 401);
    assert.equal(badSig.code, 'INVALID_WEBHOOK_SIGNATURE');
  }

  // Production with missing secret must fail closed (503)
  const prodUnconfigured = verifyVietQRWebhookAuth({
    rawBody,
    parsedBody: body,
    configuredSecret: '',
    nodeEnv: 'production',
  });
  assert.equal(prodUnconfigured.ok, false);
  if (!prodUnconfigured.ok) {
    assert.equal(prodUnconfigured.statusCode, 503);
    assert.equal(prodUnconfigured.code, 'VIETQR_WEBHOOK_NOT_CONFIGURED');
  }
});

test('extractVietQRFromProviderData reconstructs VietQRPayload cleanly', () => {
  const sample = buildVietQRPayload({
    amount: 250000,
    bookingCode: 'VXV123456',
    expiresAt: new Date('2026-05-10T10:15:00.000Z'),
  });

  const extracted = extractVietQRFromProviderData({ vietqr: sample });
  assert.deepEqual(extracted, sample);
  assert.equal(extractVietQRFromProviderData(null), undefined);
});
