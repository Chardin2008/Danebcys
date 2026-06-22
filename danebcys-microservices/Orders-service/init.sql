-- ============================================================
-- Orders Service — Schema
-- Base : danebcys (ou danebcys_orders)
-- ============================================================

-- ─── Cart items ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  product_id UUID NOT NULL,
  product_title VARCHAR(255) NOT NULL,
  price_at_add DECIMAL(12,2) NOT NULL CHECK (price_at_add >= 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, product_id)
);

-- ─── Orders ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_email VARCHAR(255),
  total_amount DECIMAL(12,2) NOT NULL CHECK (total_amount >= 0),
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  payment_status VARCHAR(50) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Order items ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL,
  product_title VARCHAR(255) NOT NULL,
  price_at_add DECIMAL(12,2) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Payments ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'pending_approval',
  card_last4 VARCHAR(4),
  card_holder VARCHAR(255),
  invoice_number VARCHAR(50),
  invoice_qr_data TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(order_id)
);

-- ─── Index ──────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status) WHERE status = 'pending_approval';

-- Migration: user_email si absente
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);
-- Migration: deleted pour soft delete
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted BOOLEAN NOT NULL DEFAULT FALSE;

-- ─── Return requests ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS return_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  reason TEXT NOT NULL,
  refund_amount DECIMAL(12,2) NOT NULL CHECK (refund_amount >= 0),
  status VARCHAR(50) NOT NULL DEFAULT 'return_pending_deposit',
  relay_address VARCHAR(255),
  relay_postal_code VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deposited_at TIMESTAMPTZ,
  admin_validated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests (order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_return_requests_order_unique ON return_requests (order_id);
