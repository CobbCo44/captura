// Who gets access to what, shared by the dashboard and the Netlify functions.
// Pure functions only: this file is bundled into both.

// Brands created before this moment are founding accounts: every feature
// unlocked without a subscription. Anything created after must pick a plan.
export const FOUNDING_CUTOFF = '2026-11-18T00:00:00Z'

const LIVE_STATUSES = ['trialing', 'active', 'past_due']

export function isFoundingBrand(brand) {
  if (!brand || brand.subscription_status) return false
  if (!brand.created_at) return false
  return new Date(brand.created_at) < new Date(FOUNDING_CUTOFF)
}

// A plan given for free by an admin (no Stripe): 'starter' | 'growth' | 'pro'
export function compTier(brand) {
  return ['starter', 'growth', 'pro'].includes(brand?.comp_tier) ? brand.comp_tier : null
}

// The tier whose features apply: a free plan wins over a paid one
export function effectiveTier(brand) {
  return compTier(brand) || brand?.tier || null
}

// True when the brand can use the dashboard: founding, a free plan, or a live
// subscription (past_due keeps access while the owner fixes their card).
export function hasActivePlan(brand) {
  return isFoundingBrand(brand) || !!compTier(brand) || LIVE_STATUSES.includes(brand?.subscription_status)
}

// Growth-tier features: blasts, win-back emails.
export function hasGrowthFeatures(brand) {
  if (isFoundingBrand(brand)) return true
  if (brand?.business_type === 'storefront') return hasActivePlan(brand)
  return hasActivePlan(brand) && ['growth', 'pro'].includes(effectiveTier(brand))
}

// Storefronts have one plan: every feature, billed per location
export const STOREFRONT_PLAN = {
  tier: 'starter', name: 'Storefront', price: 99,
  desc: 'Everything included. Turn first-time customers into regulars.',
  features: [
    'Your own scan page with menu, hours and locations',
    'Digital punch card: customers earn points and rewards',
    'Giveaways and promos',
    'Email marketing: 4 campaigns a month, with photos',
    'Automatic welcome, reward and "we miss you" emails',
    'Live map of where your QR codes and labels get scanned',
    'Detailed insights and reports',
    'Download your customer list',
    'Connect your Shopify store',
  ],
}

// Names shown when a feature isn't in a brand's plan
export const FEATURE_NAMES = {
  promos: 'Giveaways and promos',
  customerExport: 'Downloading your customer list',
  emailMarketing: 'Email marketing',
  winback: '"We miss you" emails',
  insights: 'Insights and reports',
  shopify: 'Shopify',
}

const TIER_RANK = { starter: 1, growth: 2, pro: 3 }

// Product brands: Launch (tier 'starter') and Growth
export const BRAND_FEATURES = {
  insights: { tier: 'growth', name: 'AI insights and reports' },
  passport: { tier: 'growth', name: 'Digital Product Passport' },
}

// What each brand plan includes. Contacts are billed by Stripe; codes are a fair-use cap.
export const BRAND_PLAN_LIMITS = {
  starter: { name: 'Launch', price: 299, contacts: 300, perContact: 1, codesPerYear: 100000 },
  growth: { name: 'Growth', price: 999, contacts: 1250, perContact: 0.8, codesPerYear: 2000000 },
}

export function featureInfo(brand, feature) {
  return brand?.business_type === 'storefront' ? null : BRAND_FEATURES[feature] || null
}

export function canUseFeature(brand, feature) {
  if (!brand || brand.id === 'demo') return true
  if (isFoundingBrand(brand)) return true
  if (!hasActivePlan(brand)) return false
  const needed = featureInfo(brand, feature)?.tier || 'starter'
  return (TIER_RANK[effectiveTier(brand)] || 0) >= TIER_RANK[needed]
}

// True when adding or removing a location changes this storefront's Stripe bill
export function isBilledPerLocation(brand) {
  return brand?.business_type === 'storefront' && !compTier(brand)
    && !!brand.stripe_subscription_id && LIVE_STATUSES.includes(brand.subscription_status)
}

// Serialized codes a product brand can print per rolling year (Infinity = no cap)
export function brandCodeLimit(brand) {
  if (!brand || brand.id === 'demo' || isFoundingBrand(brand)) return Infinity
  const tier = effectiveTier(brand)
  if (tier === 'pro') return Infinity
  return BRAND_PLAN_LIMITS[tier]?.codesPerYear ?? BRAND_PLAN_LIMITS.starter.codesPerYear
}
