// Accepts "@name", "name" or a pasted profile link. Returns the bare handle,
// or null when it isn't one (a link to a post or reel, for example).
export function instagramHandle(raw) {
  let v = String(raw || '').trim()
  const link = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i)
  if (link) v = link[1]
  v = v.replace(/^@/, '')
  if (['p', 'reel', 'reels', 'stories', 'explore'].includes(v.toLowerCase()) && link) return null
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null
}

export const instagramUrl = (handle) => `https://www.instagram.com/${handle}/`
