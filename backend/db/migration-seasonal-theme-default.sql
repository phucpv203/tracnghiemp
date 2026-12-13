UPDATE site_settings
SET setting_value = 'default', updated_at = now()
WHERE setting_key = 'seasonal_theme'
  AND setting_value = 'christmas';
