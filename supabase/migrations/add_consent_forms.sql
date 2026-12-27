-- Consent forms: a shop's editable form, the signed records, and private
-- storage for signatures and license photos.
-- Signed records are only ever read or written by the Netlify functions
-- (service role), which require the owner's two-step login and log each view.
-- Safe to run more than once.

-- 1. The shop's current form. Customers read it, but only while it's turned on.
CREATE TABLE IF NOT EXISTS consent_forms (
  brand_id UUID PRIMARY KEY REFERENCES brands(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  require_id_photo BOOLEAN NOT NULL DEFAULT true,
  retention_years INTEGER CHECK (retention_years BETWEEN 1 AND 25),
  version INTEGER NOT NULL DEFAULT 1,
  content JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT retention_chosen_before_use CHECK (NOT enabled OR retention_years IS NOT NULL)
);

-- 2. Every wording the form has ever had, so a signature is always tied to
--    exactly what the customer read.
CREATE TABLE IF NOT EXISTS consent_form_versions (
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content JSONB NOT NULL,
  require_id_photo BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (brand_id, version)
);

-- 3. Signed records. RESTRICT: a shop that holds signed forms can't be deleted
--    until those records are dealt with.
CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
  form_version INTEGER NOT NULL,
  form_snapshot JSONB NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  answers JSONB NOT NULL,
  initials JSONB NOT NULL,
  signature_name TEXT NOT NULL,
  signature_path TEXT NOT NULL,
  id_photo_path TEXT,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  id_checked_at TIMESTAMPTZ,
  id_checked_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_consent_records_brand ON consent_records (brand_id, signed_at DESC);

-- 4. Who opened, checked or deleted which record. Kept after the record is gone.
CREATE TABLE IF NOT EXISTS consent_access_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_id UUID NOT NULL,
  record_id UUID,
  user_id UUID,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consent_access_log ON consent_access_log (brand_id, created_at DESC);

-- 5. A signed record can't be edited. The only change allowed is recording the
--    ID check, once.
CREATE OR REPLACE FUNCTION lock_consent_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.id_checked_at IS NOT NULL
     OR (to_jsonb(NEW) - 'id_checked_at' - 'id_checked_by')
        IS DISTINCT FROM (to_jsonb(OLD) - 'id_checked_at' - 'id_checked_by') THEN
    RAISE EXCEPTION 'Signed consent records cannot be changed.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_lock_consent_record ON consent_records;
CREATE TRIGGER trg_lock_consent_record
  BEFORE UPDATE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION lock_consent_record();

-- 6. Access: browsers can read a form that's turned on, and nothing else.
ALTER TABLE consent_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_form_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_access_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON consent_forms, consent_form_versions, consent_records, consent_access_log FROM anon, authenticated;
GRANT SELECT ON consent_forms TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone reads a live consent form" ON consent_forms;
CREATE POLICY "Anyone reads a live consent form" ON consent_forms
  FOR SELECT USING (enabled = true);

-- 7. Private bucket for signatures and license photos.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('consent-records', 'consent-records', false, 4194304, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- RESTRICTIVE: blocks browsers from this bucket even if another storage
-- policy is written broadly enough to allow every bucket.
DROP POLICY IF EXISTS "Consent files are server only" ON storage.objects;
CREATE POLICY "Consent files are server only" ON storage.objects
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'consent-records')
  WITH CHECK (bucket_id <> 'consent-records');
