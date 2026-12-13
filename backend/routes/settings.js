import { Router } from 'express';
import { query } from '../services/db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();
const seasonalThemes = new Set([
  'christmas',
  'lunar-new-year',
  'halloween',
  'mid-autumn',
  'default',
]);

router.get('/theme', async (req, res) => {
  try {
    const result = await query(
      'SELECT setting_value FROM site_settings WHERE setting_key = $1',
      ['seasonal_theme']
    );
    const theme = result.rows[0]?.setting_value || 'default';
    if (!seasonalThemes.has(theme)) {
      return res.status(500).json({ message: 'Giao diện theo mùa trong database không hợp lệ.' });
    }
    res.json({ theme });
  } catch (error) {
    console.error('[settings] Failed to load seasonal theme:', error.message);
    res.status(500).json({ message: 'Không thể tải giao diện theo mùa.' });
  }
});

router.put('/theme', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { theme } = req.body || {};
    if (typeof theme !== 'string' || !seasonalThemes.has(theme)) {
      return res.status(400).json({ message: 'Giao diện đã chọn không hợp lệ.' });
    }

    const result = await query(
      `INSERT INTO site_settings (setting_key, setting_value, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (setting_key)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now()
       RETURNING setting_value, updated_at`,
      ['seasonal_theme', theme]
    );
    res.json({
      theme: result.rows[0].setting_value,
      updatedAt: result.rows[0].updated_at,
    });
  } catch (error) {
    console.error('[settings] Failed to save seasonal theme:', error.message);
    res.status(500).json({ message: 'Không thể lưu giao diện theo mùa.' });
  }
});

export default router;
