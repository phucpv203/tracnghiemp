CREATE TABLE IF NOT EXISTS site_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO site_settings (setting_key, setting_value)
VALUES ('seasonal_theme', 'default')
ON CONFLICT (setting_key) DO NOTHING;
