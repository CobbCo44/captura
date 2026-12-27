-- Artists at a tattoo shop. Each one links to their own Instagram from the
-- scan page. Safe to run more than once.
CREATE TABLE IF NOT EXISTS store_artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  instagram TEXT NOT NULL CHECK (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  style TEXT CHECK (char_length(style) <= 60),
  photo_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_store_artists_brand ON store_artists (brand_id, sort_order);

ALTER TABLE store_artists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage own artists" ON store_artists;
CREATE POLICY "Owners manage own artists" ON store_artists
  FOR ALL USING (brand_id IN (SELECT id FROM brands WHERE user_id = auth.uid()))
  WITH CHECK (brand_id IN (SELECT id FROM brands WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Anyone reads artists" ON store_artists;
CREATE POLICY "Anyone reads artists" ON store_artists
  FOR SELECT USING (true);

GRANT SELECT ON store_artists TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON store_artists TO authenticated;
