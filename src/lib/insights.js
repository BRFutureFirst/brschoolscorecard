/* Plain-English sentence builders for chart headlines. Every number comes from the data passed in. */
import { fmt } from './format.js'

/** "up 3.2 points" / "down 1.0 point" / "unchanged". */
export function change(d, unit = 'point', digits = 1) {
  if (d == null) return null
  const r = Number(Math.abs(d).toFixed(digits))
  if (r === 0) return 'unchanged'
  return `${d > 0 ? 'up' : 'down'} ${fmt(r, digits)} ${unit}${r === 1 ? '' : 's'}`
}

/** "3.2 points above" / "1.0 point below" / "level with". */
export function gap(d, unit = 'point', digits = 1) {
  if (d == null) return null
  const r = Number(Math.abs(d).toFixed(digits))
  if (r === 0) return 'level with'
  return `${fmt(r, digits)} ${unit}${r === 1 ? '' : 's'} ${d > 0 ? 'above' : 'below'}`
}

/** "3% more than" / "5% less than" for money comparisons. */
export function relMoney(pct) {
  if (pct == null) return null
  const r = Math.round(Math.abs(pct))
  if (r === 0) return 'about the same as'
  return `${r}% ${pct > 0 ? 'more than' : 'less than'}`
}

/** Last non-null point of a series: [{ year, v }] -> { year, v } */
export const lastPoint = (series) => [...series].reverse().find((p) => p.v != null)
export const firstPoint = (series) => series.find((p) => p.v != null)

/** Joins clauses: "a, b and c". */
export function list(items) {
  const x = items.filter(Boolean)
  if (x.length <= 1) return x[0] ?? ''
  return `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

/** Highest / lowest entry by v. */
export function extremes(rows) {
  const x = rows.filter((r) => r.v != null)
  if (!x.length) return {}
  const sorted = [...x].sort((a, b) => b.v - a.v)
  return { top: sorted[0], bottom: sorted[sorted.length - 1] }
}

/** Capitalize the first letter. */
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
