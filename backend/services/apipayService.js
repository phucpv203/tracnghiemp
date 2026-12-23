import crypto from 'node:crypto';

const API_BASE = process.env.APIPAY_API_BASE || 'https://app.apipay.vn';

function getConfig() {
  const accessKey = process.env.APIPAY_ACCESS_KEY;
  const secretKey = process.env.APIPAY_SECRET_KEY;
  const bankPublicId = process.env.APIPAY_BANK_PUBLIC_ID;

  if (!accessKey || !secretKey || !bankPublicId) {
    throw new Error('APIPAY_ACCESS_KEY, APIPAY_SECRET_KEY và APIPAY_BANK_PUBLIC_ID phải được cấu hình.');
  }

  return { accessKey, secretKey, bankPublicId };
}

function getAuthorization(accessKey, secretKey) {
  return Buffer.from(`${accessKey}:${secretKey}`).toString('base64');
}

export async function createPaymentLink(params) {
  const { accessKey, secretKey, bankPublicId } = getConfig();
  const response = await fetch(`${API_BASE}/v1/client/payment-requests`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAuthorization(accessKey, secretKey)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      bankPublicId,
      amount: String(params.amount),
      content: `ORDER${params.orderCode}`,
      title: params.description || 'Nạp điểm',
      redirectUrl: params.redirectUrl,
    }),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.message || `ApiPay request failed (${response.status})`);
  }
  if (!body.data?.payUrl || !body.data?.publicId) {
    throw new Error('ApiPay response missing payUrl or publicId');
  }

  return {
    checkoutUrl: body.data?.payUrl,
    paymentLinkId: body.data?.publicId,
    orderCode: params.orderCode,
  };
}

export async function getPaymentInfo(publicId) {
  const { accessKey, secretKey } = getConfig();
  const response = await fetch(`${API_BASE}/v1/client/payment-requests/${encodeURIComponent(publicId)}`, {
    headers: {
      Authorization: `Bearer ${getAuthorization(accessKey, secretKey)}`,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.message || `ApiPay request failed (${response.status})`);
  }
  return body.data;
}

export function verifyWebhookSignature(rawBody, signature) {
  const webhookSecret = process.env.APIPAY_WEBHOOK_SECRET;
  if (!webhookSecret) return false;

  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest();
  const received = Buffer.from(String(signature || ''), 'hex');
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}
