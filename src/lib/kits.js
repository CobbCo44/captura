// Scan page kits: each is a complete look (surfaces, text, corner radius and a
// heading typeface), not just a background tint.
//   font/weight/transform/tracking style tile labels and section headings.
//   light: true means dark text on a light page.
//   glow: true adds a soft accent glow behind tiles.
//   storefrontOnly: the product scan page doesn't support it yet.
//   tattoo: offered to tattoo shops only.
//   fontScale evens out typefaces that run wide or small.
//   borderW: outline thickness (default 1). pattern/patternSize: page texture.
const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`

const WAVES = svg(48, 24, [[24, 24], [0, 12], [48, 12], [24, 0], [0, 36], [48, 36]].map(([x, y]) =>
  [22, 16, 10, 4].map(q => `<circle cx='${x}' cy='${y}' r='${q}'/>`).join('')).join('').replace(/^/, "<g fill='#0B1220' stroke='#1D2C46' stroke-width='1'>") + '</g>')
const DOTS = svg(14, 14, "<g fill='#fff' fill-opacity='.11'><circle cx='3' cy='3' r='.9'/><circle cx='10' cy='10' r='.9'/></g>")

export const KITS = [
  {
    id: 'clean', name: 'Clean', desc: 'Modern and minimal',
    bg: '#09090B', card: '#141417', border: '#26262B', text: '#FAFAFA', muted: 'rgba(250,250,250,0.56)',
    radius: 18, font: 'Inter', weight: 700, transform: 'none', tracking: '-0.01em',
  },
  {
    id: 'heritage', name: 'Heritage', desc: 'Warm, classic serif',
    bg: '#15100C', card: '#221912', border: '#3B2D21', text: '#F5EADB', muted: 'rgba(245,234,219,0.6)',
    radius: 10, font: 'DM Serif Display', weight: 400, transform: 'none', tracking: '0',
  },
  {
    id: 'field', name: 'Field', desc: 'Rugged and condensed',
    bg: '#10120E', card: '#1A1D16', border: '#30352B', text: '#ECEADC', muted: 'rgba(236,234,220,0.58)',
    radius: 6, font: 'Barlow Condensed', weight: 700, transform: 'uppercase', tracking: '0.04em',
  },
  {
    id: 'night', name: 'Night', desc: 'Deep blue with a glow',
    bg: '#050913', card: '#0D1426', border: '#1B2744', text: '#EEF2FF', muted: 'rgba(238,242,255,0.58)',
    radius: 20, font: 'Sora', weight: 600, transform: 'none', tracking: '-0.01em', glow: true,
  },
  {
    id: 'daylight', name: 'Daylight', desc: 'Bright, light background',
    bg: '#F3F3F0', card: '#FFFFFF', border: '#E3E3DE', text: '#131313', muted: 'rgba(19,19,19,0.58)',
    radius: 18, font: 'Inter', weight: 700, transform: 'none', tracking: '-0.01em', light: true, storefrontOnly: true,
  },
  {
    id: 'blackwork', name: 'Blackwork', desc: 'Black, white and blackletter', tattoo: true, storefrontOnly: true,
    bg: '#000000', card: '#0B0B0B', border: '#F4F4F4', text: '#FFFFFF', muted: 'rgba(255,255,255,0.66)',
    radius: 2, font: 'Grenze Gotisch', weight: 600, transform: 'none', tracking: '0', fontScale: 1.32, borderW: 1.5,
    pattern: DOTS, patternSize: '14px 14px',
  },
  {
    id: 'traditional', name: 'Traditional', desc: 'Flash sheet with bold outlines', tattoo: true, storefrontOnly: true,
    bg: '#EFE1C3', card: '#FBF3DF', border: '#1B1511', text: '#1B1511', muted: 'rgba(27,21,17,0.7)',
    radius: 8, font: 'Rye', weight: 400, transform: 'none', tracking: '0', fontScale: 0.92, borderW: 3, light: true,
  },
  {
    id: 'fineline', name: 'Fine Line', desc: 'Airy, thin and delicate', tattoo: true, storefrontOnly: true,
    bg: '#F6F4F0', card: '#FFFFFF', border: '#BDB7AD', text: '#23201C', muted: 'rgba(35,32,28,0.66)',
    radius: 0, font: 'Cormorant Garamond', weight: 600, transform: 'none', tracking: '0', fontScale: 1.24, light: true,
  },
  {
    id: 'irezumi', name: 'Irezumi', desc: 'Ink blue with Japanese waves', tattoo: true, storefrontOnly: true,
    bg: '#0B1220', card: '#101B2E', border: '#C9B48A', text: '#F5EEDD', muted: 'rgba(245,238,221,0.68)',
    radius: 4, font: 'Shippori Mincho', weight: 700, transform: 'none', tracking: '0.01em',
    pattern: WAVES, patternSize: '48px 24px',
  },
  {
    id: 'custom', name: 'Custom', desc: 'Pick your own colors',
    bg: '#0A0A0A', card: '#18181B', border: '#27272A', text: '#FAFAFA', muted: 'rgba(250,250,250,0.56)',
    radius: 16, font: 'Inter', weight: 700, transform: 'none', tracking: '-0.01em',
  },
]

// Lettering a tattoo shop can swap in, whatever its kit
export const LETTERING = [
  { id: 'Grenze Gotisch', name: 'Blackletter', weight: 600, fontScale: 1.32 },
  { id: 'Pirata One', name: 'Old English', weight: 400, fontScale: 1.24 },
  { id: 'Kaushan Script', name: 'Script', weight: 400, fontScale: 1.05 },
  { id: 'Permanent Marker', name: 'Marker', weight: 400, fontScale: 0.96 },
  { id: 'Rye', name: 'Western', weight: 400, fontScale: 0.92 },
  { id: 'Alfa Slab One', name: 'Slab', weight: 400, fontScale: 0.94 },
  { id: 'Cormorant Garamond', name: 'Fine serif', weight: 600, fontScale: 1.24 },
  { id: 'Inter', name: 'Modern', weight: 700, fontScale: 1 },
]

const FONT_QUERY = {
  'DM Serif Display': '', 'Barlow Condensed': ':wght@600;700', Sora: ':wght@500;600', 'Grenze Gotisch': ':wght@600',
  'Pirata One': '', 'Kaushan Script': '', 'Permanent Marker': '', Rye: '', 'Alfa Slab One': '',
  'Cormorant Garamond': ':wght@600', 'Shippori Mincho': ':wght@700',
}
const fontsUrl = (fonts) => `https://fonts.googleapis.com/css2?${fonts.map(f => `family=${f.replace(/ /g, '+')}${FONT_QUERY[f]}`).join('&')}&display=swap`
// Inter is already on the page. Customers download only the face they'll see.
export const kitFontUrl = (font) => (font in FONT_QUERY ? fontsUrl([font]) : null)
export const KIT_FONTS_URL = fontsUrl(Object.keys(FONT_QUERY))

export function isLightColor(hex) {
  const h = String(hex || '').replace('#', '')
  if (h.length < 6) return false
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}

export function getKit(id, brand) {
  const kit = baseKit(id, brand)
  const face = LETTERING.find(l => l.id === brand?.kit_font)
  return face
    ? { ...kit, font: face.id, weight: face.weight, fontScale: face.fontScale, transform: 'none', tracking: '0' }
    : kit
}

function baseKit(id, brand) {
  if (id === 'custom' && brand) {
    const base = KITS.find(k => k.id === 'custom')
    const bg = brand.kit_bg || base.bg
    const light = isLightColor(bg)
    return {
      ...base,
      bg,
      card: brand.kit_card || base.card,
      border: brand.kit_border || base.border,
      text: light ? '#131313' : '#FAFAFA',
      muted: light ? 'rgba(19,19,19,0.58)' : 'rgba(250,250,250,0.56)',
      light,
    }
  }
  return KITS.find(k => k.id === id) || KITS.find(k => k.id === 'clean')
}

// Header logo height for the Logo Size slider (20-100). Sizes up to 70 keep
// their old height; above that the logo and the header bar grow, to 80px tall.
export function logoHeight(size) {
  const s = Math.min(100, Math.max(20, Number(size) || 70))
  return s <= 70 ? Math.round(46 * s / 100) : Math.round(32 + ((s - 70) / 30) * 48)
}
export const headerBarHeight = (size) => Math.max(46, logoHeight(size) + 14)
