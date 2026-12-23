import { Router } from 'express';
import { query } from '../services/db.js';
import { verifyWebhookSignature } from '../services/apipayService.js';

const router = Router();

router.post('/webhook', async (req, res) => {
  const rawBody = req.rawBody;
  if (!rawBody || !verifyWebhookSignature(rawBody, req.get('ApiPay-Signature'))) {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  try {
    const payload = JSON.parse(rawBody.toString('utf8'));
    if (payload.event !== 'payment_request.completed') {
      return res.status(200).json({ received: true });
    }

    const publicId = payload.data?.paymentRequest?.publicId;
    const status = payload.data?.paymentRequest?.status;
    if (!publicId || status !== 'COMPLETED') {
      return res.status(200).json({ received: true });
    }

    const paymentRes = await query(
      'SELECT * FROM payment_history WHERE payment_link_id = $1 AND gateway = $2',
      [publicId, 'apipay']
    );
    if (!paymentRes.rows.length) {
      return res.status(200).json({ received: true });
    }

    const payment = paymentRes.rows[0];
    if (payment.status !== 'pending') {
      return res.status(200).json({ received: true });
    }

    await query(
      'UPDATE payment_history SET status = $1, paid_at = NOW(), updated_at = NOW() WHERE order_code = $2',
      ['paid', payment.order_code]
    );
    await query(
      'UPDATE users SET points = points + $1, updated_at = NOW() WHERE id = $2',
      [payment.points, payment.user_id]
    );
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('[ApiPay] Webhook error:', error);
    return res.status(200).json({ received: true, note: 'Error logged' });
  }
});

router.get('/webhook', (_req, res) => {
  res.json({ success: true, message: 'ApiPay webhook endpoint is active' });
});

export default router;
