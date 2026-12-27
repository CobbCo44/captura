-- Art controls for the scan page: a lettering choice, and per-tile artwork and
-- size. tile_styles is { "<tile key>": { image, position, bare, size } }.
-- Safe to run more than once.
ALTER TABLE brands ADD COLUMN IF NOT EXISTS kit_font TEXT;
ALTER TABLE brands ADD COLUMN IF NOT EXISTS tile_styles JSONB NOT NULL DEFAULT '{}'::jsonb;
