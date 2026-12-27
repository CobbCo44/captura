// Places tiles on the scan page's two-column grid when a shop has picked its
// own sizes. Fills in order, then stretches neighbours so there are never holes.
export const TILE_SIZES = [
  { id: '', name: 'Automatic' },
  { id: 'small', name: 'Small' },
  { id: 'tall', name: 'Tall' },
  { id: 'wide', name: 'Wide' },
  { id: 'large', name: 'Large' },
]
const SPAN = { small: [1, 1], tall: [1, 2], wide: [2, 1], large: [2, 2] }

// items: [{ key, size }] in display order
// returns { rows, places: { key: { col, row, w, h } } }, counted from 0
export function layoutTiles(items) {
  const placed = []
  const at = (r, c) => placed.find(p => r >= p.row && r < p.row + p.h && c >= p.col && c < p.col + p.w)
  const free = (row, col, w, h) => {
    for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) if (at(r, c)) return false
    return true
  }
  for (const { key, size } of items) {
    const [w, h] = SPAN[size] || SPAN.small
    search: for (let row = 0; ; row++) {
      for (let col = 0; col + w <= 2; col++) {
        if (free(row, col, w, h)) { placed.push({ key, col, row, w, h }); break search }
      }
    }
  }
  const rows = Math.max(0, ...placed.map(p => p.row + p.h))
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 2; c++) {
      if (at(r, c)) continue
      const beside = at(r, 1 - c)
      const above = r > 0 && at(r - 1, c)
      const below = at(r + 1, c)
      if (beside && free(beside.row, c, 1, beside.h)) { beside.w = 2; beside.col = 0 }
      else if (above && above.w === 1) above.h += 1
      else if (below && below.w === 1) { below.row -= 1; below.h += 1 }
    }
  }
  return { rows, places: Object.fromEntries(placed.map(({ key, ...p }) => [key, p])) }
}
