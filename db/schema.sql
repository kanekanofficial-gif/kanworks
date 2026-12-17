CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(1000) NOT NULL DEFAULT '',
  price_rub INTEGER CHECK (price_rub IS NULL OR price_rub >= 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  service_name VARCHAR(120) NOT NULL,
  price_rub INTEGER NOT NULL CHECK (price_rub >= 0),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 5000),
  token_hash CHAR(64) NOT NULL UNIQUE,
  public_code VARCHAR(24) NOT NULL UNIQUE,
  status VARCHAR(24) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_progress', 'waiting_payment', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
CREATE INDEX IF NOT EXISTS services_active_sort_idx ON services (is_active, sort_order);

-- Service names match the existing four cards on the current site.
-- Prices remain unset until the owner configures them; no prices are invented.
INSERT INTO services (slug, name, description, is_active, sort_order)
VALUES
  ('websites', 'Сайты', 'Сайты для бизнеса, личных проектов и услуг.', FALSE, 1),
  ('web-applications', 'Веб-приложения', 'Интерактивные сервисы и инструменты.', FALSE, 2),
  ('telegram-bots', 'Telegram-боты', 'Боты для автоматизации процессов и приёма заявок.', FALSE, 3),
  ('project-improvements', 'Доработка проектов', 'Исправление ошибок и развитие существующих проектов.', FALSE, 4)
ON CONFLICT (slug) DO NOTHING;
