import { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  ALL, BASELINE, DISTRICT_COLOR, GROUPS, GROUP_COLOR, RECOVERY_START, SUBJECT_COLOR, SUBJECT_METRIC, TARGET, WAIVER_YEARS,
  first, fmt, fmtPct, isK12, mean, money, orderedDistricts, pctDiff, signed, signedMoney, where,
} from '../lib/format.js'
import {
  BENCH_STYLE, METRIC_ORDER, METRIC_SECTIONS, PROF_BENCH, SPEND_BENCH, benchFmt, benchLabel, shortfall, universeShort,
  useBench, useMetricValue, useProfRef, useSpendRef,
} from '../lib/benchmarks.js'
import { cap, change, extremes, gap, lastPoint, list, relMoney } from '../lib/insights.js'
import { useUrlState } from '../lib/urlState.js'
import { BenchmarkToggle, benchLines, benchRefs, useBenchmarks } from '../components/BenchmarkToggle.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import {
  Card, Control, DataTable, DownloadButtons, PeerBars, Stat, axisProps, gridProps, pctAxis, tooltipFmt, waiverBand,
} from '../components/ui.jsx'

/* ------------------------------------------------------------------------- */
/* View 6: Spending vs. peers (NJDOE Taxpayers' Guide to Education Spending)  */
/* ------------------------------------------------------------------------- */
const STATE = 'STATE_AVG'
const GROUP = 'GROUP_AVG:G'
const TOP20 = 'TOP20_MEDIAN'
// Variance table: what each line costs vs. neighbors, the Top 20 achievers and the state.
const VARIANCE_CATS = [
  ['budgetaryCost', false], ['classroom', false], ['support', false], ['admin', false], ['admin', true], ['operations', false],
  ['extracurricular', false], ['legal', false], ['benefitsPctSalaries', false], ['medianTeacherSalary', false],
  ['studentTeacherRatio', false], ['studentAdminRatio', false], ['medianAdminSalary', false], ['totalSpending', false],
]
const SPEND_CATS = ['classroom', 'support', 'admin', 'operations', 'extracurricular', 'classroomSupplies']
const STAFF_CATS = ['studentTeacherRatio', 'studentSupportRatio', 'studentAdminRatio', 'medianTeacherSalary', 'medianSupportSalary', 'medianAdminSalary']
const TABLE_CATS = ['budgetaryCost', 'classroom', 'classroomSalBen', 'classroomSupplies', 'classroomPurchased', 'support', 'supportSalBen',
  'admin', 'adminSalBen', 'legal', 'operations', 'operationsSalBen', 'extracurricular', 'equipment', 'benefitsPctSalaries',
  'studentTeacherRatio', 'medianTeacherSalary', 'studentSupportRatio', 'medianSupportSalary', 'studentAdminRatio', 'medianAdminSalary',
  'facultyAdminRatio', 'totalSpending']
const SHORT = {
  classroom: 'Classroom instruction', support: 'Support services', admin: 'Administration', operations: 'Operations & maintenance',
  extracurricular: 'Extracurricular', classroomSupplies: 'Classroom supplies & textbooks',
  studentTeacherRatio: 'Students per teacher', studentSupportRatio: 'Students per support staffer', studentAdminRatio: 'Students per administrator',
  medianTeacherSalary: 'Median teacher salary', medianSupportSalary: 'Median support-staff salary', medianAdminSalary: 'Median administrator salary',
}

function useSpendIndex(data) {
  return useMemo(() => {
    const m = new Map()
    for (const r of data.spending ?? []) m.set(`${r.year}|${r.entity}|${r.metric}`, r)
    return (year, entity, metric) => m.get(`${year}|${entity}|${metric}`)
  }, [data])
}

// Format a metric value according to its unit.
function fmtMetric(meta, metric, v, asPct = false) {
  if (v == null) return '–'
  if (asPct) return `${fmt(v)}%`
  const unit = meta.metrics[metric]?.unit
  if (unit === 'usd') return money(v)
  if (unit === 'pct') return `${fmt(v)}%`
  return fmt(v)
}


const SOMERSET = 'SOMERSET_AVG'
const TREND_OPTIONS = ['classroom', 'support', 'admin', 'operations', 'extracurricular', 'classroomSupplies', 'legal', 'budgetaryCost', 'benefitsPctSalaries']

export default function Spending({ data }) {
  const meta = data.meta.spending
  const get = useSpendIndex(data)
  const districts = orderedDistricts(data.meta)
  const name = (d) => data.meta.districts[d].short
  const years = meta?.years ?? []
  const [year, setYear] = useUrlState('year', meta?.latestActualYear ?? years[years.length - 1], years)
  const [mode, setMode] = useUrlState('show', 'pct', ['pct', 'usd'])
  const [trendMetric, setTrendMetric] = useUrlState('category', 'classroom', TREND_OPTIONS)
  const [selected] = useBenchmarks(SPEND_BENCH)
  const sref = useSpendRef(data)
  const refsFor = (m, pct) => benchRefs(selected, (k) => sref(k, year, m, pct), true)
  if (!meta || !years.length) return <div className="card p-4">Spending data has not been loaded yet.</div>

  const isBudget = (y) => get(y, TARGET, 'budgetaryCost')?.basis === 'budgeted'
  const stageOf = (y) => get(y, TARGET, 'budgetaryCost')?.stage ?? 'budget'
  const yearOptions = [...years].reverse().map((y) => ({ value: y, label: isBudget(y) ? `${y} (${stageOf(y)})` : y }))
  const stateRec = get(year, STATE, 'budgetaryCost')
  const stateNote = !stateRec
    ? `NJDOE hasn't published state or group averages for ${year} yet; they arrive with its Taxpayers' Guide, about a year after the budget. District figures for ${year} come from the User-Friendly Budget summaries, so only the five districts are compared and there are no ranks.`
    : stateRec.basis === 'budgeted' && !isBudget(year)
      ? `District figures for ${year} are audited actuals, but NJDOE's state and group averages for that year are still budget figures. Compare with care.`
      : null
  const asPct = mode === 'pct'
  const val = (y, e, m, pct = asPct) => { const r = get(y, e, m); return (pct ? r?.pct : r?.value) ?? null }
  const rankOf = (y, m) => { const r = get(y, TARGET, m)?.rank; return r && r.includes('|') ? r.split('|') : null }

  // KPI tiles: BRRSD vs. state average for the selected year.
  const tile = (m, pct) => {
    const b = val(year, TARGET, m, pct), s = val(year, STATE, m, pct)
    return { b, s, diff: b != null && s != null ? b - s : null }
  }
  const cost = tile('budgetaryCost', false)
  const kpis = [['classroom', 'Classroom share'], ['support', 'Support services share'], ['admin', 'Administration share']]
    .map(([m, label]) => ({ m, label, ...tile(m, true) }))
  const k12Peers = districts.filter((d) => d !== TARGET && data.meta.districts[d].grades !== '09-12')
  const peerAvg = (y, m, pct) => {
    const vs = k12Peers.map((d) => val(y, d, m, pct)).filter((v) => v != null)
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null
  }
  const top20Rec = get(year, TOP20, 'budgetaryCost')
  const top20Info = meta.top20
  const top20Members = top20Rec ? top20Info?.members?.[top20Rec.topYear] ?? [] : []
  const admin = { b: val(year, TARGET, 'admin', false), t: val(year, TOP20, 'admin', false), p: peerAvg(year, 'admin', false), s: val(year, STATE, 'admin', false) }

  // Variance table: BRRSD vs. K-12 peer average, Top 20 median and state average.
  const variance = VARIANCE_CATS.map(([m, pct]) => {
    const info = meta.metrics[m]
    const b = val(year, TARGET, m, pct), p = peerAvg(year, m, pct), t = val(year, TOP20, m, pct), st = val(year, STATE, m, pct), so = val(year, SOMERSET, m, pct)
    const isUsd = info?.unit === 'usd' && !pct
    return {
      metricKey: m, pct, label: `${info?.label ?? m}${pct ? ' (% of budgetary cost)' : ''}`, isUsd,
      brrsd: b, peerAvg: p, top20Median: t, stateAvg: st,
      vsPeers: b != null && p != null ? b - p : null, vsPeersPct: isUsd ? pctDiff(b, p) : null,
      vsTop20: b != null && t != null ? b - t : null, vsTop20Pct: isUsd ? pctDiff(b, t) : null,
      vsState: b != null && st != null ? b - st : null,
      somersetAvg: so, vsSomerset: b != null && so != null ? b - so : null, vsSomersetPct: isUsd ? pctDiff(b, so) : null,
    }
  }).filter((r) => r.brrsd != null)
  const vFmt = (r) => (v) => fmtMetric(meta, r.metricKey, v, r.pct)
  const vDiff = (r, abs, rel) => {
    if (abs == null) return '–'
    const sign = abs > 0 ? '+' : abs < 0 ? '−' : '±'
    const body = r.isUsd ? money(Math.abs(abs)) : r.pct || meta.metrics[r.metricKey]?.unit === 'pct' ? `${fmt(Math.abs(abs))} pts` : fmt(Math.abs(abs))
    return <span>{sign}{body}{rel != null && <span className="text-muted"> ({rel > 0 ? '+' : rel < 0 ? '−' : ''}{fmt(Math.abs(rel))}%)</span>}</span>
  }
  const varianceExport = variance.map((r) => ({
    year, indicator: r.label, BRRSD: r.brrsd, 'K-12 peer average': r.peerAvg, 'Top 20 median': r.top20Median, 'State average': r.stateAvg,
    'BRRSD minus peers': r.vsPeers, 'BRRSD vs peers (%)': r.vsPeersPct, 'BRRSD minus Top 20 median': r.vsTop20,
    'BRRSD vs Top 20 median (%)': r.vsTop20Pct, 'BRRSD minus state': r.vsState,
    'Somerset County average': r.somersetAvg, 'BRRSD minus Somerset': r.vsSomerset, 'BRRSD vs Somerset (%)': r.vsSomersetPct,
  }))

  const fmtV = (m) => (v) => fmtMetric(meta, m, v, asPct && meta.metrics[m]?.unit === 'usd')
  const barRows = (m, pct) => districts.map((d) => ({ district: name(d), code: d, v: val(year, d, m, pct) }))

  // Trend: one metric over time, districts plus state/group averages.
  const trendPct = asPct && trendMetric !== 'budgetaryCost'
  const trend = years.map((y) => {
    const row = { year: isBudget(y) ? `${y}*` : y }
    for (const d of districts) row[name(d)] = val(y, d, trendMetric, trendPct)
    for (const k of SPEND_BENCH) row[benchLabel(k, true)] = sref(k, y, trendMetric, trendPct)
    return row
  })
  const trendFmt = (v) => fmtMetric(meta, trendMetric, v, trendPct)

  // Detail table: every indicator for every entity in the selected year.
  const entities = [...districts.map((d) => ({ id: d, label: name(d) })), { id: TOP20, label: 'Top 20 median' }, { id: SOMERSET, label: 'Somerset avg' }, { id: GROUP, label: 'K-12 3,501+ avg' }, { id: STATE, label: 'State avg' }]
  const detail = TABLE_CATS.map((m) => {
    const info = meta.metrics[m]
    const hasPct = get(year, TARGET, m)?.pct != null
    const row = { metric: info?.label ?? m, metricKey: m, indicator: info?.indicator }
    for (const e of entities) {
      row[e.id] = get(year, e.id, m)?.value ?? null
      if (hasPct) row[`${e.id} %`] = get(year, e.id, m)?.pct ?? null
    }
    const rk = rankOf(year, m)
    row.brrsdRank = rk ? `${rk[0]} of ${rk[1]}` : null
    return row
  })
  const detailCols = [
    { key: 'metric', label: 'Indicator' },
    ...entities.map((e) => ({ key: e.id, label: e.label, render: (v, r) => (
      <span>{fmtMetric(meta, r.metricKey, v)}{r[`${e.id} %`] != null && <span className="text-muted"> · {fmt(r[`${e.id} %`])}%</span>}</span>) })),
    { key: 'brrsdRank', label: 'BRRSD rank', render: (v) => v ?? '–' },
  ]
  const detailExport = detail.map((r) => {
    const o = { year, basis: isBudget(year) ? 'budgeted' : 'actual', indicator: r.indicator, metric: r.metric }
    for (const e of entities) { o[e.label] = r[e.id]; if (`${e.id} %` in r) o[`${e.label} (% of budgetary cost)`] = r[`${e.id} %`] }
    o['BRRSD rank (1 = lowest cost / leanest)'] = r.brrsdRank
    return o
  })
  const rawRows = (data.spending ?? []).filter((r) => r.year === year)

  // Plain-language observations computed from the data (no hand-written numbers).
  const firstYr = years.find((y) => val(y, TARGET, 'classroom', true) != null)
  const stateFirst = years.find((y) => y >= firstYr && val(y, STATE, 'classroom', true) != null)
  const lastActual = meta.latestActualYear
  const obs = []
  const c0 = val(firstYr, TARGET, 'classroom', true), c1 = val(lastActual, TARGET, 'classroom', true)
  const stateLast = [...years].reverse().find((y) => get(y, STATE, 'classroom')?.basis === 'actual')
  const s0 = val(stateFirst, STATE, 'classroom', true), s1 = val(stateLast, STATE, 'classroom', true)
  if (c0 != null && c1 != null) {
    obs.push(`BRRSD's classroom-instruction share went from ${fmt(c0)}% in ${firstYr} to ${fmt(c1)}% in ${lastActual} (${signed(c1 - c0)})`
      + (s0 != null && s1 != null ? `; the state average went from ${fmt(s0)}% in ${stateFirst} to ${fmt(s1)}% in ${stateLast} (${signed(s1 - s0)}).` : '.'))
  }
  const sp0 = val(firstYr, TARGET, 'support', true), sp1 = val(lastActual, TARGET, 'support', true)
  if (sp0 != null && sp1 != null) obs.push(`Support services rose from ${fmt(sp0)}% to ${fmt(sp1)}% of BRRSD's budgetary cost (${signed(sp1 - sp0)}).`)
  const bc = val(stateLast, TARGET, 'budgetaryCost', false), bcs = val(stateLast, STATE, 'budgetaryCost', false)
  const bcr = rankOf(stateLast, 'budgetaryCost')
  if (bc != null && bcs != null) obs.push(`Budgetary cost per pupil in ${stateLast}: ${money(bc)} vs. ${money(bcs)} state average${bcr ? `, ranked ${bcr[0]} of ${bcr[1]} large K-12 districts (1 = lowest)` : ''}.`)
  const newest = years[years.length - 1]
  const prior = years[years.length - 2]
  const nb = val(newest, TARGET, 'budgetaryCost', false), pb = val(prior, TARGET, 'budgetaryCost', false)
  if (isBudget(newest) && nb != null && pb != null) {
    const peersUp = districts.filter((d) => d !== TARGET && val(newest, d, 'budgetaryCost', false) != null)
      .map((d) => `${name(d)} ${money(val(newest, d, 'budgetaryCost', false))}`)
    obs.push(`The ${stageOf(newest)} for ${newest} sets budgetary cost at ${money(nb)} per pupil (${signed(((nb - pb) / pb) * 100, '%')} vs. ${prior}), with ${fmt(val(newest, TARGET, 'classroom', true))}% for classroom instruction. Peers: ${peersUp.join(', ')}.`)
  }

  const trendOptions = TREND_OPTIONS.map((m) => ({ value: m, label: meta.metrics[m]?.label ?? m }))

  // Plain-English headlines.
  const bc0 = variance.find((r) => r.metricKey === 'budgetaryCost')
  const varTake = bc0 ? `In ${year}, BRRSD's budgetary cost was ${money(bc0.brrsd)} per pupil: ${list([
    bc0.peerAvg != null && `${relMoney(bc0.vsPeersPct)} its K-12 neighbors`,
    bc0.top20Median != null && `${relMoney(bc0.vsTop20Pct)} the Top 20 median`,
    bc0.somersetAvg != null && `${relMoney(bc0.vsSomersetPct)} the Somerset County average`,
  ])}.` : null
  const cls = val(year, TARGET, 'classroom', true), clsS = val(year, STATE, 'classroom', true), clsT = val(year, TOP20, 'classroom', true)
  const catTake = cls != null ? `Classroom instruction takes ${fmtPct(cls)} of BRRSD's budgetary cost${clsT != null ? `, vs. ${fmtPct(clsT)} for the Top 20 median` : ''}${clsS != null ? ` and ${fmtPct(clsS)} statewide` : ''}.` : null
  const tl = lastPoint(trend.map((r) => ({ year: r.year, v: r[name(TARGET)] })))
  const tf0 = trend.map((r) => ({ year: r.year, v: r[name(TARGET)] })).find((p) => p.v != null)
  const trendTake = tl && tf0 && tl !== tf0 ? `${meta.metrics[trendMetric]?.label ?? trendMetric}: BRRSD went from ${trendFmt(tf0.v)} in ${tf0.year} to ${trendFmt(tl.v)} in ${tl.year}.` : null
  const str = val(year, TARGET, 'studentTeacherRatio', false), strP = peerAvg(year, 'studentTeacherRatio', false)
  const staffTake = str != null ? `BRRSD has ${fmt(str)} students per teacher in ${year}${strP != null ? `, vs. ${fmt(strP)} for its K-12 neighbors` : ''} (lower = more teachers per student).` : null
  const bcrY = rankOf(year, 'budgetaryCost')
  const detailTake = bcrY ? `On budgetary cost per pupil, BRRSD ranks ${bcrY[0]} of ${bcrY[1]} large K-12 districts in ${year} (1 = lowest cost).`
    : `NJDOE hasn't ranked districts for ${year} yet; budgetary cost per pupil was ${money(val(year, TARGET, 'budgetaryCost', false))}.`

  return (
    <div className="space-y-5">
      <div className="card p-4 text-sm text-secondary leading-relaxed">
        <strong className="text-[color:var(--text-primary)]">Where each dollar goes, compared fairly.</strong> These figures come from
        NJDOE's <a className="underline" href={meta.source}>Taxpayers' Guide to Education Spending</a>, extended with the
        newest years from the <a className="underline" href={meta.budgetSource}>User-Friendly Budget summaries</a>. "Budgetary cost per pupil"
        puts each district's employee benefits back into the category where the staff work, and leaves out transportation,
        out-of-district tuition, debt, construction and state-paid pensions, so districts of different shapes can be compared.
        The state and "K-12 3,501+" lines are NJDOE's own averages.
      </div>
      {obs.length > 0 && (
        <ul className="card p-4 text-sm leading-relaxed list-disc pl-8 space-y-1">
          {obs.map((o) => <li key={o}>{o}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
        <Control label="Year" value={year} onChange={setYear} options={yearOptions} />
        <Control label="Show" value={mode} onChange={setMode}
          options={[{ value: 'pct', label: '% of budgetary cost' }, { value: 'usd', label: '$ per pupil' }]} />
        <BenchmarkToggle options={SPEND_BENCH} spend />
      </div>
      {isBudget(year) && (
        <div className="card p-3 text-sm text-secondary" role="note">
          <span aria-hidden="true" style={{ color: 'var(--warning)' }}>▲</span> {year} figures are the <strong>{stageOf(year)}</strong>,
          not audited actuals. They're replaced with actuals once NJDOE publishes them.
        </div>
      )}
      {stateNote && (
        <div className="card p-3 text-sm text-secondary" role="note">
          <span aria-hidden="true" style={{ color: 'var(--warning)' }}>▲</span> {stateNote}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label={`Budgetary cost / pupil · ${year}`} term={<MetricTooltip term="Budgetary Cost Per Pupil"><span className="sr-only">What is budgetary cost per pupil?</span></MetricTooltip>} value={money(cost.b)} neutral
          note={[val(year, TOP20, 'budgetaryCost', false) != null && `Top 20 median ${money(val(year, TOP20, 'budgetaryCost', false))}`,
            cost.s != null && `State avg ${money(cost.s)}`].filter(Boolean).join(' · ') || undefined} />
        <Stat label={`Administration $ / pupil · ${year}`} value={money(admin.b)} neutral
          note={[admin.t != null && `Top 20 median ${money(admin.t)}`, admin.p != null && `Peers ${money(admin.p)}`,
            admin.s != null && `State ${money(admin.s)}`].filter(Boolean).join(' · ') || undefined} />
        {kpis.map((k) => (
          <Stat key={k.m} label={`${k.label} · ${year}`} value={fmtPct(k.b)} delta={k.diff} deltaLabel="vs state avg" neutral
            note={[val(year, TOP20, k.m, true) != null && `Top 20 median ${fmtPct(val(year, TOP20, k.m, true))}`, k.s != null && `State avg ${fmtPct(k.s)}`].filter(Boolean).join(' · ') || undefined} />
        ))}
      </div>

      <Card id="spending-variance" takeaway={varTake} gaps={isBudget(year) ? ['budget'] : undefined} title={`Spending variance vs. peers and the Top 20 · ${year}`}
        subtitle="Positive = BRRSD spends more (or, for staff ratios, has more students per staff member)"
        name={`spending_variance_${year}`} rows={varianceExport}
        footnote={`Peer average = ${k12Peers.map(name).join(', ')} (K-12 districts; Watchung Hills, a 9-12 regional, is left out because its cost mix isn't comparable). ${top20Info?.definition ?? ''}${top20Rec ? ` This year uses the ${top20Rec.topYear} Top 20 (${top20Rec.n} with spending data)${top20Rec.basis === 'budgeted' ? '; their figures for this year are still budgets, not audited actuals' : ''}.` : ' NJDOE has not yet published every district\'s figures for this year, so there is no Top 20 median.'} A higher or lower figure isn't good or bad by itself: it shows where BRRSD's spending differs.`}>
        <div className="md:hidden grid gap-2">
          {variance.map((r) => (
            <div key={r.label} className="summary-card block" style={r.metricKey === 'admin' ? { outline: '1px solid var(--border)' } : undefined}>
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-sm font-semibold">{r.label}</div>
                <div className="text-base font-semibold tabular">{vFmt(r)(r.brrsd)}</div>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs mt-1">
                {[['Neighbors', r.peerAvg, r.vsPeers, r.vsPeersPct], ['Top 20 median', r.top20Median, r.vsTop20, r.vsTop20Pct],
                  ['Somerset avg', r.somersetAvg, r.vsSomerset, r.vsSomersetPct], ['State avg', r.stateAvg, r.vsState, null]]
                  .filter(([, v]) => v != null).map(([lbl, v, d, rel]) => (
                    <div key={lbl} className="contents">
                      <dt className="text-muted">vs {lbl} ({vFmt(r)(v)})</dt>
                      <dd className="text-right tabular">{vDiff(r, d, rel)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto hidden md:block">
          <table className="data-table tabular">
            <thead><tr>
              <th scope="col" style={{ textAlign: 'left' }}>Indicator</th><th scope="col">BRRSD</th>
              <th scope="col">Peer avg</th><th scope="col">vs peers</th>
              <th scope="col">Top 20 median</th><th scope="col">vs Top 20</th>
              <th scope="col">Somerset avg</th><th scope="col">vs Somerset</th>
              <th scope="col">State avg</th><th scope="col">vs state</th>
            </tr></thead>
            <tbody>
              {variance.map((r) => (
                <tr key={r.label} style={r.metricKey === 'admin' ? { background: 'var(--surface-2)', fontWeight: 600 } : undefined}>
                  <td style={{ textAlign: 'left' }}>{r.label}</td>
                  <td>{vFmt(r)(r.brrsd)}</td>
                  <td>{vFmt(r)(r.peerAvg)}</td><td>{vDiff(r, r.vsPeers, r.vsPeersPct)}</td>
                  <td>{vFmt(r)(r.top20Median)}</td><td>{vDiff(r, r.vsTop20, r.vsTop20Pct)}</td>
                  <td>{vFmt(r)(r.somersetAvg)}</td><td>{vDiff(r, r.vsSomerset, r.vsSomersetPct)}</td>
                  <td>{vFmt(r)(r.stateAvg)}</td><td>{vDiff(r, r.vsState, null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {top20Members.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-secondary">Which districts are in the Top 20 ({top20Rec.topYear} ELA + Math proficiency)?</summary>
            <ol className="mt-2 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-1 list-decimal pl-6 text-secondary">
              {top20Members.map((m) => <li key={m.districtCode}>{m.name} <span className="text-muted tabular">{fmtPct(m.value)}</span></li>)}
            </ol>
          </details>
        )}
      </Card>

      <Card id="spending-categories" takeaway={catTake} title={`Spending categories vs. neighbors · ${year}`}
        subtitle={asPct ? 'Each category as a share of budgetary cost per pupil' : 'Dollars per pupil (budgetary cost basis)'}
        name={`spending_categories_${year}`} rows={SPEND_CATS.flatMap((m) => barRows(m, asPct && meta.metrics[m]?.unit === 'usd').map((r) => ({ year, metric: meta.metrics[m]?.label, district: r.district, value: r.v, stateAvg: val(year, STATE, m), groupAvg: val(year, GROUP, m) })))}
        footnote="Top 20 median = the median of the 20 NJ K-12 districts with the highest ELA + Math proficiency. Somerset County avg = simple average of the county's K-12 districts. State = state average (all operating types). K-12 3,501+ = average of NJ K-12 districts with 3,501+ students (BRRSD's NJDOE comparison group). Neighbor average = Bernards, Montgomery and Hillsborough. Watchung Hills is a 9-12 regional district in a different NJDOE group, so its mix naturally differs.">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SPEND_CATS.map((m) => {
            const pct = asPct && meta.metrics[m]?.unit === 'usd'
            const f = (v) => fmtMetric(meta, m, v, pct)
            const rk = rankOf(year, m)
            return <PeerBars key={m} title={SHORT[m]} rows={barRows(m, pct)} refs={refsFor(m, pct)}
              format={f} note={rk ? `BRRSD ranks ${rk[0]} of ${rk[1]} on $/pupil (1 = lowest)` : null} />
          })}
        </div>
      </Card>

      <Card id="spending-trend" takeaway={trendTake} gaps={['budget']} title={`${meta.metrics[trendMetric]?.label ?? trendMetric} over time`}
        subtitle={`${trendPct ? '% of budgetary cost' : meta.metrics[trendMetric]?.unit === 'usd' ? 'Dollars per pupil' : 'Percent'}. * = budgeted year.`}
        name={`spending_trend_${trendMetric}`} rows={trend}
        table={<DataTable rows={trend} columns={[{ key: 'year', label: 'Year' },
          ...[...districts.map(name), ...selected.map((k) => benchLabel(k, true))].map((k) => ({ key: k, label: k, render: trendFmt }))]} />}
        footnote="Figures for each year come from the newest NJDOE edition that reports that year as an actual. Earlier editions sometimes restate a year slightly.">
        <div className="mb-3"><Control label="Category" value={trendMetric} onChange={setTrendMetric} options={trendOptions} /></div>
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={trend} margin={{ top: 16, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={56} domain={['auto', 'auto']} tickFormatter={trendFmt} />
            <Tooltip formatter={trendFmt} />
            <Legend />
            {districts.map((d) => (
              <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2} dot={{ r: d === TARGET ? 5 : 3 }}
                connectNulls={false} isAnimationActive={false} />
            ))}
            {benchLines(selected, { spend: true })}
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card id="spending-staffing" takeaway={staffTake} title={`Staffing levels & pay vs. neighbors · ${year}`} subtitle="Students per staff member (higher = fewer staff per student) and median salaries"
        name={`staffing_peers_${year}`} rows={STAFF_CATS.flatMap((m) => barRows(m, false).map((r) => ({ year, metric: meta.metrics[m]?.label, district: r.district, value: r.v, stateAvg: val(year, STATE, m, false), groupAvg: val(year, GROUP, m, false) })))}
        footnote="NJDOE staff ratios use full-time-equivalent staff as of October. Support staff include guidance counselors, librarians, nurses, child-study teams and similar roles. A lower students-per-staff number means more staff per student.">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STAFF_CATS.map((m) => {
            const rk = rankOf(year, m)
            return <PeerBars key={m} title={SHORT[m]} rows={barRows(m, false)} refs={refsFor(m, false)}
              format={(v) => fmtMetric(meta, m, v)} note={rk ? `BRRSD ranks ${rk[0]} of ${rk[1]}` : null} />
          })}
        </div>
      </Card>

      <Card id="spending-indicators" takeaway={detailTake} title={`All NJDOE spending indicators · ${year}`} subtitle="$ per pupil · share of budgetary cost (where NJDOE reports one)"
        name={`spending_indicators_${year}`} rows={detailExport}
        footnote={`Ranks are among ${meta.groupLabels?.G ?? 'large K-12 districts'}; NJDOE ranks 1 = lowest cost, or for staff ratios, 1 = most students per staff member. Salary-and-benefit lines are subsets of the category above them. Total spending per pupil counts every fund (including transportation, tuition, debt and state-paid pensions) and isn't comparable to budgetary cost.`}>
        <div className="overflow-x-auto">
          <DataTable rows={detail} columns={detailCols} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2 items-center text-xs text-muted">
          <span>Raw records for {year}:</span><DownloadButtons name={`spending_raw_${year}`} rows={rawRows} />
        </div>
      </Card>
    </div>
  )
}
