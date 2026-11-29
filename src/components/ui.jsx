import { useState } from 'react'
import { Bar, BarChart, Cell, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { DISTRICT_COLOR, WAIVER_YEARS, fmt, fmtPct, money, save, signed, signedMoney, toCSV } from '../lib/format.js'
import GapNote from './GapNote.jsx'
import ShareButton from './ShareButton.jsx'

export function DownloadButtons({ name, rows }) {
  const disabled = !rows?.length
  return (
    <div className="flex gap-2">
      <button className="btn" disabled={disabled} onClick={() => save(`${name}.csv`, toCSV(rows), 'text/csv')}
        aria-label={`Download ${name} as CSV`}>⬇ CSV</button>
      <button className="btn hidden sm:inline-flex" disabled={disabled}
        onClick={() => save(`${name}.json`, JSON.stringify(rows, null, 2), 'application/json')}
        aria-label={`Download ${name} as JSON`}>⬇ JSON</button>
    </div>
  )
}

/**
 * A chart panel. `takeaway` is the one-sentence plain-English headline shown above the
 * chart; `gaps` adds data-gap annotations; `id` makes the panel linkable (Copy link).
 */
export function Card({ id, title, subtitle, takeaway, gaps, name, rows, children, table, footnote }) {
  const [showTable, setShowTable] = useState(false)
  const anchor = id ? `chart-${id}` : undefined
  return (
    <section className="card p-4 sm:p-5 chart-card" id={anchor} aria-labelledby={anchor ? `${anchor}-title` : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1 basis-64">
          <h3 id={anchor ? `${anchor}-title` : undefined} className="text-base font-semibold">{title}</h3>
          {subtitle && <p className="text-sm text-secondary mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex gap-2 flex-wrap">
          {table && <button className="btn" onClick={() => setShowTable((s) => !s)} aria-pressed={showTable}>
            {showTable ? 'Show chart' : 'Show table'}</button>}
          {name && <DownloadButtons name={name} rows={rows} />}
          {anchor && <ShareButton anchor={anchor} />}
        </div>
      </div>
      {takeaway && <p className="takeaway">{takeaway}</p>}
      {showTable && table ? <div className="overflow-auto max-h-[420px] md:max-h-[420px] max-md:max-h-none">{table}</div> : children}
      <GapNote kinds={gaps} />
      {footnote && <p className="text-xs text-muted mt-3 leading-relaxed">{footnote}</p>}
    </section>
  )
}

/** Tiny trend line for summary cards. Gaps (null) break the line. */
export function Sparkline({ values, width = 96, height = 28, color = 'var(--series-1)', label }) {
  const nums = values.filter((v) => v != null)
  if (nums.length < 2) return <svg width={width} height={height} aria-hidden="true" />
  const lo = Math.min(...nums), hi = Math.max(...nums)
  const x = (i) => 2 + (i / (values.length - 1)) * (width - 4)
  const y = (v) => (hi === lo ? height / 2 : height - 3 - ((v - lo) / (hi - lo)) * (height - 6))
  const segs = []
  let cur = []
  values.forEach((v, i) => {
    if (v == null) { if (cur.length) segs.push(cur); cur = [] } else cur.push(`${x(i)},${y(v)}`)
  })
  if (cur.length) segs.push(cur)
  const li = values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0).pop()
  return (
    <svg width={width} height={height} role="img" aria-label={label ?? 'trend'} className="shrink-0">
      {segs.map((s, i) => (s.length > 1
        ? <polyline key={i} points={s.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        : <circle key={i} cx={s[0].split(',')[0]} cy={s[0].split(',')[1]} r="1.5" fill={color} />))}
      <circle cx={x(li)} cy={y(values[li])} r="3" fill={color} stroke="var(--surface-1)" strokeWidth="1.5" />
    </svg>
  )
}

const numeric = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
function deltaFor(col) {
  if (col.deltaFmt) return col.deltaFmt
  if (col.render === fmtPct) return (d) => signed(d)
  if (col.render === money) return signedMoney
  return (d) => signed(d, '')
}

/** Year-by-series table → one summary card per series (latest value, change, sparkline). */
function SeriesCards({ rows, columns }) {
  const [yearCol, ...series] = columns
  const years = rows.map((r) => r[yearCol.key])
  return (
    <div className="grid gap-2">
      {series.map((c) => {
        const vals = rows.map((r) => numeric(r[c.key]))
        const idx = vals.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
        if (!idx.length) return null
        const a = idx[0], z = idx[idx.length - 1]
        const render = c.render ?? ((v) => v ?? '–')
        return (
          <div key={c.key} className="summary-card">
            <div className="min-w-0">
              <div className="text-xs text-muted truncate">{c.label}</div>
              <div className="text-lg font-semibold tabular">{render(rows[z][c.key], rows[z])}<span className="text-xs font-normal text-muted"> · {years[z]}</span></div>
              {z > a && <div className="text-xs text-secondary tabular">{deltaFor(c)(vals[z] - vals[a])} since {years[a]}</div>}
            </div>
            <Sparkline values={vals} label={`${c.label} trend, ${years[a]} to ${years[z]}`} />
          </div>
        )
      })}
    </div>
  )
}

/** Any other table → one stacked card per row. */
function RowCards({ rows, columns }) {
  const [head, ...rest] = columns
  return (
    <div className="grid gap-2">
      {rows.map((r, i) => (
        <div key={i} className="summary-card block">
          <div className="font-semibold text-sm mb-1">{head.render ? head.render(r[head.key], r) : r[head.key] ?? '–'}</div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
            {rest.map((c) => (
              <div key={c.key} className="contents">
                <dt className="text-muted">{c.label}</dt>
                <dd className="text-right tabular">{c.render ? c.render(r[c.key], r) : r[c.key] ?? '–'}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}

/** Table on desktop; summary cards below the md breakpoint. */
export function DataTable({ rows, columns, mobile = 'auto' }) {
  const series = mobile === 'series' || (mobile === 'auto' && columns[0]?.key === 'year')
  return (
    <>
      <table className="data-table tabular hidden md:table">
        <thead><tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r[c.key], r) : r[c.key] ?? '–'}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <div className="md:hidden">{series ? <SeriesCards rows={rows} columns={columns} /> : <RowCards rows={rows} columns={columns} />}</div>
    </>
  )
}

export function Stat({ label, value, delta, note, deltaLabel, lowerIsBetter = false, neutral = false, unit = ' pts', term }) {
  // neutral: the direction is informative but not good/bad (e.g., spending mix), so no status color.
  const better = delta == null || neutral ? null : lowerIsBetter ? delta <= 0 : delta >= 0
  const tone = better == null ? 'var(--text-muted)' : better ? 'var(--good)' : 'var(--critical)'
  return (
    <div className="card p-4 kpi-accent">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}{term}</div>
      <div className="text-3xl font-semibold mt-1 tabular">{value}</div>
      {delta !== undefined && (
        <div className="text-sm mt-1 tabular flex items-center gap-1.5">
          <span aria-hidden="true" style={{ color: tone }}>{delta == null ? '•' : delta >= 0 ? '▲' : '▼'}</span>
          <span className="sr-only">{better == null ? '' : better ? 'improved' : 'worsened'}</span>
          <span className="text-secondary">{signed(delta, unit)} {deltaLabel}</span>
        </div>
      )}
      {note && <div className="text-xs text-muted mt-1">{note}</div>}
    </div>
  )
}

export function Control({ label, value, onChange, options }) {
  return (
    <label className="flex items-center gap-2 text-sm text-secondary min-w-0 max-w-full">
      <span className="shrink-0">{label}</span>
      <select className="select min-w-0 max-w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (typeof o === 'string'
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </label>
  )
}

export const axisProps = { stroke: 'var(--grid)', tickLine: false }
export const pctAxis = { ...axisProps, domain: [0, 100], tickFormatter: (v) => `${v}%`, width: 44 }
export const gridProps = { stroke: 'var(--grid)', strokeDasharray: '0', vertical: false }
export const tooltipFmt = (v) => (typeof v === 'number' ? `${fmt(v)}%` : v)

// Recharts 2 only renders reference elements that are direct children, so this is a
// plain function returning the element rather than a component.
export function waiverBand(years) {
  if (!years.includes(WAIVER_YEARS[0]) || !years.includes(WAIVER_YEARS[1])) return null
  return (
    <ReferenceArea x1={WAIVER_YEARS[0]} x2={WAIVER_YEARS[1]} fill="var(--band)" stroke="none" ifOverflow="extendDomain"
      label={{ value: 'No tests (COVID)', position: 'insideTop', fill: 'var(--text-muted)', fontSize: 11 }} />
  )
}

// refs: [{ value, label, stroke, dash }] reference lines (e.g., state average, Top-20 cutoff).
export function PeerBars({ title, rows, refs = [], format, note }) {
  const shown = refs.filter((r) => r.value != null)
  const max = Math.max(...rows.map((r) => r.v ?? 0), ...shown.map((r) => r.value))
  return (
    <div className="rounded-lg p-3" style={{ background: 'var(--surface-2)' }}>
      <div className="text-sm font-semibold">{title}</div>
      <div className="text-xs text-muted tabular mb-1 flex flex-wrap gap-x-3">
        {refs.map((r) => (
          <span key={r.label} className="inline-flex items-center gap-1">
            <svg width="16" height="6" aria-hidden="true"><line x1="0" y1="3" x2="16" y2="3" stroke={r.stroke} strokeWidth="2" strokeDasharray={r.dash} /></svg>
            {r.label} {format(r.value)}
          </span>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={rows.length * 30 + 12}>
        <BarChart data={rows.map((r) => ({ ...r, label: format(r.v) }))} layout="vertical" margin={{ top: 4, right: 0, left: 0, bottom: 4 }} barCategoryGap={4}>
          <XAxis type="number" hide domain={[0, max * 1.04]} />
          <YAxis type="category" dataKey="district" {...axisProps} width={112} axisLine={false} tick={{ fontSize: 11 }} />
          {/* Values in their own right-hand column so they never collide with the reference lines. */}
          <YAxis yAxisId="values" orientation="right" type="category" dataKey="label" {...axisProps} axisLine={false} width={58} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v) => format(v)} cursor={{ fill: 'var(--band)' }} />
          <Bar dataKey="v" name={title} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.code} fill={r.color ?? DISTRICT_COLOR[r.code]} />)}
          </Bar>
          {shown.map((r) => <ReferenceLine key={r.label} x={r.value} stroke={r.stroke} strokeDasharray={r.dash} strokeWidth={1.5} ifOverflow="extendDomain" />)}
        </BarChart>
      </ResponsiveContainer>
      {note && <div className="text-xs text-muted mt-1">{note}</div>}
    </div>
  )
}
