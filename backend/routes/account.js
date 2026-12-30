import { randomInt } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware/auth.js';
import { query, withTransaction } from '../services/db.js';
import { sendEmailChangeOtpEmail } from '../services/emailService.js';

const router = Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.use(requireAuth);

router.get('/profile', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, email, role, points, last_login, email_verified, password_hash, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const user = result.rows[0];
    if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        points: Number(user.points),
        lastLogin: user.last_login,
        emailVerified: user.email_verified,
        hasPassword: Boolean(user.password_hash),
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    console.error('[account] Load profile failed:', error.message);
    res.status(500).json({ message: 'Không thể tải hồ sơ tài khoản.' });
  }
});

router.patch('/profile', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 150) {
      return res.status(400).json({ message: 'Tên phải có từ 1 đến 150 ký tự.' });
    }

    const result = await query(
      `UPDATE users SET name = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, name, email, role, points, last_login, email_verified, password_hash, created_at`,
      [name, req.user.id]
    );
    const user = result.rows[0];
    if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        points: Number(user.points),
        lastLogin: user.last_login,
        emailVerified: user.email_verified,
        hasPassword: Boolean(user.password_hash),
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    console.error('[account] Update profile failed:', error.message);
    res.status(500).json({ message: 'Không thể cập nhật hồ sơ.' });
  }
});

router.post('/password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ message: 'Mật khẩu mới phải có từ 6 đến 128 ký tự.' });
    }

    const userResult = await query(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user.id]
    );
    const user = userResult.rows[0];
    if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    if (user.password_hash && (
      typeof currentPassword !== 'string' ||
      !(await bcrypt.compare(currentPassword, user.password_hash))
    )) {
      return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const devicesResult = await query(
      "SELECT to_regclass('user_devices') IS NOT NULL AS available"
    );
    const devicesAvailable = devicesResult.rows[0].available;
    const currentDeviceId = req.headers['x-device-id'];

    await withTransaction(async (tx) => {
      await tx('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        passwordHash,
        req.user.id,
      ]);
      if (devicesAvailable) {
        if (currentDeviceId) {
          await tx('DELETE FROM user_devices WHERE user_id = $1 AND device_id <> $2', [
            req.user.id,
            currentDeviceId,
          ]);
        } else {
          await tx('DELETE FROM user_devices WHERE user_id = $1', [req.user.id]);
        }
      }
    });

    res.json({ message: 'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.' });
  } catch (error) {
    console.error('[account] Change password failed:', error.message);
    res.status(500).json({ message: 'Không thể đổi mật khẩu.' });
  }
});

router.post('/email-change/request', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 255 || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ message: 'Địa chỉ email không hợp lệ.' });
    }

    const userResult = await query(
      'SELECT name, email FROM users WHERE id = $1',
      [req.user.id]
    );
    const user = userResult.rows[0];
    if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    if (email.toLowerCase() === user.email.toLowerCase()) {
      return res.status(400).json({ message: 'Email mới phải khác email hiện tại.' });
    }

    const existing = await query(
      'SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2',
      [email, req.user.id]
    );
    if (existing.rows.length) {
      return res.status(409).json({ message: 'Email này đã được sử dụng.' });
    }

    const otp = randomInt(100000, 1000000).toString();
    await withTransaction(async (tx) => {
      await tx(
        'DELETE FROM account_email_change_codes WHERE user_id = $1 AND used_at IS NULL',
        [req.user.id]
      );
      await tx(
        `INSERT INTO account_email_change_codes (user_id, target_email, code, expires_at)
         VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')`,
        [req.user.id, email, otp]
      );
    });

    await sendEmailChangeOtpEmail(email, otp, user.name);
    res.json({
      message: 'Mã xác nhận đã được gửi đến email mới.',
      email,
    });
  } catch (error) {
    console.error('[account] Request email change failed:', error.message);
    res.status(500).json({ message: 'Không thể gửi mã xác nhận đổi email.' });
  }
});

router.post('/email-change/verify', async (req, res) => {
  try {
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: 'Mã xác nhận phải gồm 6 chữ số.' });
    }

    const user = await withTransaction(async (tx) => {
      const codeResult = await tx(
        `SELECT id, target_email FROM account_email_change_codes
         WHERE user_id = $1 AND code = $2 AND used_at IS NULL AND expires_at > NOW()
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [req.user.id, otp]
      );
      const code = codeResult.rows[0];
      if (!code) return null;

      const duplicate = await tx(
        'SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2',
        [code.target_email, req.user.id]
      );
      if (duplicate.rows.length) {
        const error = new Error('Email này đã được sử dụng.');
        error.code = 'EMAIL_IN_USE';
        throw error;
      }

      const userResult = await tx(
        `UPDATE users SET email = $1, email_verified = true, updated_at = NOW()
         WHERE id = $2
         RETURNING id, name, email, role, points, last_login, email_verified, password_hash, created_at`,
        [code.target_email, req.user.id]
      );
      await tx(
        'UPDATE account_email_change_codes SET used_at = NOW() WHERE id = $1',
        [code.id]
      );
      return userResult.rows[0];
    });

    if (!user) {
      return res.status(400).json({ message: 'Mã không đúng hoặc đã hết hạn.' });
    }

    res.json({
      message: 'Email đã được cập nhật và xác thực.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        points: Number(user.points),
        lastLogin: user.last_login,
        emailVerified: user.email_verified,
        hasPassword: Boolean(user.password_hash),
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    if (error.code === 'EMAIL_IN_USE' || error.code === '23505') {
      return res.status(409).json({ message: 'Email này đã được sử dụng.' });
    }
    console.error('[account] Verify email change failed:', error.message);
    res.status(500).json({ message: 'Không thể xác nhận email mới.' });
  }
});

router.get('/devices', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, device_id, device_name, device_type, created_at, updated_at
       FROM user_devices WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    const currentDeviceId = req.headers['x-device-id'];
    res.json({
      available: true,
      devices: result.rows.map((device) => ({
        id: device.id,
        deviceId: device.device_id,
        name: device.device_name,
        type: device.device_type,
        createdAt: device.created_at,
        updatedAt: device.updated_at,
        current: Boolean(currentDeviceId && device.device_id === currentDeviceId),
      })),
    });
  } catch (error) {
    if (/relation .*user_devices.* does not exist/i.test(error.message)) {
      return res.json({ available: false, devices: [] });
    }
    console.error('[account] Load devices failed:', error.message);
    res.status(500).json({ message: 'Không thể tải danh sách thiết bị.' });
  }
});

router.delete('/devices/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({ message: 'Mã thiết bị không hợp lệ.' });
    }
    const deviceId = req.headers['x-device-id'];
    if (!deviceId) {
      return res.status(400).json({ message: 'Không xác định được thiết bị hiện tại.' });
    }

    const targetResult = await query(
      'SELECT id, device_id FROM user_devices WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    const target = targetResult.rows[0];
    if (!target) return res.status(404).json({ message: 'Không tìm thấy thiết bị.' });
    if (target.device_id === deviceId) {
      return res.status(409).json({ message: 'Không thể đăng xuất thiết bị đang sử dụng.' });
    }

    await query('DELETE FROM user_devices WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    res.json({ message: 'Đã đăng xuất thiết bị.' });
  } catch (error) {
    if (/relation .*user_devices.* does not exist/i.test(error.message)) {
      return res.status(503).json({ message: 'Tính năng quản lý thiết bị chưa được cấu hình.' });
    }
    console.error('[account] Revoke device failed:', error.message);
    res.status(500).json({ message: 'Không thể đăng xuất thiết bị.' });
  }
});

router.get('/history', async (req, res) => {
  try {
    const [paymentTableResult, progressResult, userResult] = await Promise.all([
      query("SELECT to_regclass('payment_history') IS NOT NULL AS available"),
      query(
        `SELECT up.course_id, c.title AS course_title, up.score, up.status,
                up.started_at, up.completed_at, up.updated_at
         FROM user_progress up
         JOIN courses c ON c.id = up.course_id
         WHERE up.user_id = $1
         ORDER BY up.updated_at DESC, up.course_id`,
        [req.user.id]
      ),
      query('SELECT points FROM users WHERE id = $1', [req.user.id]),
    ]);

    const paymentsAvailable = paymentTableResult.rows[0].available;
    let payments = [];
    if (paymentsAvailable) {
      const paymentResult = await query(
        `SELECT order_code, amount, points, status, gateway, created_at, paid_at
         FROM payment_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [req.user.id]
      );
      payments = paymentResult.rows;
    }

    res.json({
      points: Number(userResult.rows[0]?.points || 0),
      paymentsAvailable,
      payments,
      progress: progressResult.rows.map((item) => ({
        courseId: item.course_id,
        courseTitle: item.course_title,
        score: Number(item.score),
        status: item.status,
        startedAt: item.started_at,
        completedAt: item.completed_at,
        updatedAt: item.updated_at,
      })),
    });
  } catch (error) {
    console.error('[account] Load history failed:', error.message);
    res.status(500).json({ message: 'Không thể tải lịch sử tài khoản.' });
  }
});

export default router;
