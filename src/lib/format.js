/* Shared constants and pure helpers. */
export const TARGET = '35-0555'
export const BASELINE = '2018-19'
export const RECOVERY_START = '2021-22'
export const WAIVER_YEARS = ['2019-20', '2020-21']
export const ALL = 'All Students'
export const GROUPS = ['All Students', 'Economically Disadvantaged', 'Students with Disabilities']

// Color follows the entity, in fixed categorical order.
export const DISTRICT_COLOR = {
  '35-0555': 'var(--series-1)',
  '35-0350': 'var(--series-2)',
  '35-3320': 'var(--series-3)',
  '35-2170': 'var(--series-4)',
  '35-5550': 'var(--series-5)',
}
// Display order: target first, then peers.
export const DISTRICT_ORDER = ['35-0555', '35-0350', '35-3320', '35-2170', '35-5550']
export const orderedDistricts = (meta) => DISTRICT_ORDER.filter((d) => meta.districts[d])
export const isK12 = (meta, d) => meta.districts[d]?.grades !== '09-12'
export const SUBJECT_COLOR = { ELA: 'var(--series-1)', Math: 'var(--series-2)', Science: 'var(--series-3)' }
export const GROUP_COLOR = { [GROUPS[0]]: 'var(--series-1)', [GROUPS[1]]: 'var(--series-2)', [GROUPS[2]]: 'var(--series-3)' }
export const SUBJECT_METRIC = { ELA: 'ela', Math: 'math', Science: 'science' }

export const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d))
export const fmtPct = (v) => (v == null ? '–' : `${fmt(v)}%`)
export const signed = (v, unit = ' pts') => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmt(Math.abs(v))}${unit}`)
export const money = (v) => (v == null ? '–' : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v).toLocaleString()}`)
export const signedMoney = (v) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${money(Math.abs(v))}`)
export const mean = (vs) => { const x = vs.filter((v) => v != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null }
export const pctDiff = (a, b) => (a == null || b == null || !b ? null : ((a - b) / b) * 100)

export function match(r, f) {
  for (const [k, v] of Object.entries(f)) {
    if (v === null) { if (r[k] != null) return false }
    else if (r[k] !== v) return false
  }
  return true
}
export const where = (rows, f) => (rows || []).filter((r) => match(r, f))
export const first = (rows, f) => (rows || []).find((r) => match(r, f))
export const latestOf = (rows, key = 'year') => [...rows].sort((a, b) => a[key].localeCompare(b[key])).pop()

export function toCSV(rows) {
  if (!rows?.length) return ''
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const esc = (v) => {
    if (v == null) return ''
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
}
export function save(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
