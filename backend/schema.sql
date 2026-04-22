-- ============================================================
--  FRESHMART – Supabase Schema
--  Run this entire file in: Supabase Dashboard → SQL Editor
-- ============================================================


-- ── 1. PRODUCTS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.products (
  id            BIGINT        PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name          TEXT          NOT NULL,
  description   TEXT,
  price         NUMERIC(10,2) NOT NULL,
  original_price NUMERIC(10,2),
  category      TEXT          NOT NULL,
  emoji         TEXT,
  badge         TEXT,          -- 'fresh' | 'new' | 'hot' | ''
  in_stock      BOOLEAN       DEFAULT TRUE,
  created_at    TIMESTAMPTZ   DEFAULT NOW()
);

-- ── 2. ORDERS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orders (
  id            BIGINT        PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  customer_name TEXT,
  customer_phone TEXT,
  subtotal      NUMERIC(10,2) NOT NULL,
  delivery_fee  NUMERIC(10,2) DEFAULT 29,
  total         NUMERIC(10,2) NOT NULL,
  status        TEXT          DEFAULT 'pending', -- pending | confirmed | delivered | cancelled
  created_at    TIMESTAMPTZ   DEFAULT NOW()
);

-- ── 3. ORDER ITEMS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.order_items (
  id            BIGINT        PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  order_id      BIGINT        REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id    BIGINT        REFERENCES public.products(id) ON DELETE SET NULL,
  product_name  TEXT          NOT NULL,   -- snapshot at time of order
  product_emoji TEXT,
  quantity      INT           NOT NULL CHECK (quantity > 0),
  unit_price    NUMERIC(10,2) NOT NULL,
  line_total    NUMERIC(10,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at    TIMESTAMPTZ   DEFAULT NOW()
);

-- ── 4. CONTACT MESSAGES ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id            BIGINT        PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name          TEXT          NOT NULL,
  phone         TEXT,
  message       TEXT          NOT NULL,
  is_read       BOOLEAN       DEFAULT FALSE,
  created_at    TIMESTAMPTZ   DEFAULT NOW()
);


-- ============================================================
--  INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_products_category  ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_order_items_order  ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_status      ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_messages_is_read   ON public.contact_messages(is_read);


-- ============================================================
--  ROW LEVEL SECURITY (RLS)
-- ============================================================

-- Products: public read, no writes from browser
ALTER TABLE public.products        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- Anyone can read products
CREATE POLICY "products_public_read"
  ON public.products FOR SELECT
  USING (true);

-- Anyone can place an order (anonymous checkout)
CREATE POLICY "orders_public_insert"
  ON public.orders FOR INSERT
  WITH CHECK (true);

-- Anyone can add order items
CREATE POLICY "order_items_public_insert"
  ON public.order_items FOR INSERT
  WITH CHECK (true);

-- Anyone can submit a contact message
CREATE POLICY "contact_messages_public_insert"
  ON public.contact_messages FOR INSERT
  WITH CHECK (true);

-- NOTE: SELECT on orders / contact_messages is intentionally blocked
-- for anon users. Only service key (admin) can read them.
