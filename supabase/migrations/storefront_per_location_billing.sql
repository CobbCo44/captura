-- Storefronts pay per location. Once a shop has a paid plan, extra locations
-- must be added through the server (store-location), which updates the bill.
-- Free and founding accounts, and a shop's first location, are not affected.
-- Safe to run more than once.
CREATE OR REPLACE FUNCTION require_billed_location()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon')
     AND (TG_OP = 'INSERT' OR NEW.brand_id IS DISTINCT FROM OLD.brand_id)
     AND EXISTS (
       SELECT 1 FROM brands
       WHERE id = NEW.brand_id
         AND business_type = 'storefront'
         AND comp_tier IS NULL
         AND stripe_subscription_id IS NOT NULL
         AND subscription_status IN ('trialing', 'active', 'past_due')
     )
     AND EXISTS (SELECT 1 FROM store_locations WHERE brand_id = NEW.brand_id)
  THEN
    RAISE EXCEPTION 'Refresh the page to add this location. Your plan is billed per location.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_locations_billed ON store_locations;
CREATE TRIGGER store_locations_billed
  BEFORE INSERT OR UPDATE ON store_locations
  FOR EACH ROW EXECUTE FUNCTION require_billed_location();
