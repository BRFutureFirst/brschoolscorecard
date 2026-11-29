import {
  Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { ALL, DISTRICT_COLOR, TARGET, fmt, fmtPct, isK12, mean, money, orderedDistricts, pctDiff, signed, where } from '../lib/format.js'
import { BENCH_STYLE, SPEND_BENCH, benchLabel, useBench, useMetricValue, useSpendRef } from '../lib/benchmarks.js'
import { list, relMoney } from '../lib/insights.js'
import { goTo, hrefFor, useUrlState } from '../lib/urlState.js'
import { BenchmarkToggle, benchLines, useBenchmarks } from '../components/BenchmarkToggle.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import { Card, Control, DataTable, Stat, axisProps, gridProps } from '../components/ui.jsx'

const SHARE_CATS = ['classroom', 'support', 'admin', 'operations', 'extracurricular']

/** Resident / taxpayer view: cost per pupil, where it goes, school taxes, and what results it buys. */
export default function FiscalView({ data }) {
  const meta = data.meta.spending
  const sref = useSpendRef(data)
  const get = useMetricValue(data)
  const bench = useBench(data)
  const [selected] = useBenchmarks(SPEND_BENCH)
  const years = (meta?.years ?? []).filter((y) => sref.val(y, TARGET, 'budgetaryCost', false) != null)
  const [year, setYear] = useUrlState('year', meta?.latestActualYear ?? years[years.length - 1], years)
  if (!meta || !years.length) return <div className="card p-4">Spending data has not been loaded yet.</div>
  const name = (d) => data.meta.districts[d].short
  const k12 = orderedDistricts(data.meta).filter((d) => isK12(data.meta, d))
  const cost = (k, y = year, m = 'budgetaryCost', pct = false) => sref(k, y, m, pct)
  const mine = (m, pct = false, y = year) => sref.val(y, TARGET, m, pct)
  const basisOf = (e) => (data.spending ?? []).find((r) => r.year === year && r.entity === e && r.metric === 'budgetaryCost')?.basis
  const isBudget = (y) => (data.spending ?? []).find((r) => r.year === y && r.entity === TARGET && r.metric === 'budgetaryCost')?.basis === 'budgeted'

  /* ---- Value: cost vs. ELA + Math proficiency ---------------------------- */
  const testYears = data.meta.benchmarks?.years ?? []
  const ty = [...testYears].reverse().find((y) => y <= year) ?? testYears[0]
  const em = (d) => { const e = get('ela', ty, d, ALL), m = get('math', ty, d, ALL); return e != null && m != null ? Math.round(((e + m) / 2) * 10) / 10 : null }
  const top20Members = meta.top20?.members?.[ty] ?? []
  const median = (vs) => { const x = vs.filter((v) => v != null).sort((a, b) => a - b); if (!x.length) return null; const h = Math.floor(x.length / 2); return x.length % 2 ? x[h] : (x[h - 1] + x[h]) / 2 }
  const stateEm = (() => { const e = get.state('ela', ty, ALL), m = get.state('math', ty, ALL); return e != null && m != null ? Math.round(((e + m) / 2) * 10) / 10 : null })()
  const benchEm = {
    top20: median(top20Members.map((m) => m.value)),
    state: stateEm,
    somerset: bench(ty, 'elaMath', ALL)?.somerset ?? null,
    peers: mean(k12.filter((d) => d !== TARGET).map(em)),
    group: null,
  }
  const points = [
    ...k12.map((d) => ({ id: d, label: name(d), x: sref.val(year, d, 'budgetaryCost', false), y: em(d), color: DISTRICT_COLOR[d], district: true })),
    ...selected.filter((k) => benchEm[k] != null).map((k) => ({ id: k, label: benchLabel(k, true), x: cost(k), y: benchEm[k], color: BENCH_STYLE[k].stroke })),
  ].filter((p) => p.x != null && p.y != null)
  const me = points.find((p) => p.id === TARGET)
  const t20 = points.find((p) => p.id === 'top20')
  const cheaperBetter = points.filter((p) => p.district && p.id !== TARGET && me && p.x <= me.x && p.y > me.y).map((p) => p.label)
  const valueTake = me ? `In ${year}, BRRSD spent ${money(me.x)} per pupil for ${fmtPct(me.y)} average ELA + Math proficiency${
    t20 ? `; the Top 20 districts' median was ${money(t20.x)} for ${fmtPct(t20.y)}` : ''}${
    cheaperBetter.length ? `. ${list(cheaperBetter)} spent less and scored higher` : ''}.` : null

  /* ---- Cost trend --------------------------------------------------------- */
  const trend = years.map((y) => {
    const row = { year: isBudget(y) ? `${y}*` : y, BRRSD: mine('budgetaryCost', false, y) }
    for (const k of SPEND_BENCH) row[benchLabel(k, true)] = cost(k, y)
    return row
  })
  const firstActual = years.find((y) => mine('budgetaryCost', false, y) != null)
  const c0 = mine('budgetaryCost', false, firstActual), c1 = mine('budgetaryCost', false, year)
  const s0 = cost('state', firstActual), s1 = cost('state', year)
  const trendTake = c0 != null && c1 != null && firstActual !== year
    ? `BRRSD's cost per pupil grew ${fmt(pctDiff(c1, c0), 0)}% from ${firstActual} to ${year}${s0 != null && s1 != null ? `, vs. ${fmt(pctDiff(s1, s0), 0)}% for the state average` : ''}.` : null

  /* ---- Where the money goes ---------------------------------------------- */
  const shareRows = SHARE_CATS.map((m) => {
    const row = { category: meta.metrics[m]?.label ?? m, BRRSD: mine(m, true), 'BRRSD $': mine(m, false) }
    for (const k of selected) row[benchLabel(k, true)] = cost(k, year, m, true)
    return row
  })
  const cls = shareRows[0]
  const lead = selected.find((k) => cls[benchLabel(k, true)] != null)
  const shareTake = cls.BRRSD != null ? `${fmtPct(cls.BRRSD)} of BRRSD's budgetary cost goes to classroom instruction${lead ? `, vs. ${fmtPct(cls[benchLabel(lead, true)])} for the ${benchLabel(lead, true)}` : ''}; administration takes ${fmtPct(shareRows[2].BRRSD)}.` : null

  /* ---- School taxes ------------------------------------------------------- */
  const budget = where(data.budget, { districtCode: TARGET }).sort((a, b) => a.year.localeCompare(b.year))
  const levy = budget.filter((b) => b.generalFundTaxLevy != null).map((b) => ({
    year: b.stage === 'audited' ? b.year : `${b.year}*`, levy: b.generalFundTaxLevy, stage: b.stage,
  }))
  const lv = levy[levy.length - 1], lp = levy[levy.length - 2], lf = levy[0]
  const levyTake = lv && lp ? `The school tax levy is ${money(lv.levy)} in ${lv.year.replace('*', '')} (${lv.stage}), ${signed(pctDiff(lv.levy, lp.levy), '%')} from the year before and ${signed(pctDiff(lv.levy, lf.levy), '%')} since ${lf.year}.` : null
  const rates = budget.filter((b) => b.taxRates?.length).flatMap((b) => b.taxRates.filter((t) => t.municipality).map((t) => ({ year: b.year, municipality: t.municipality, rate: t.rate })))
  const towns = [...new Set(rates.map((r) => r.municipality))]
  const rateRows = [...new Set(rates.map((r) => r.year))].sort().map((y) => ({ year: y, ...Object.fromEntries(towns.map((t) => [t, rates.find((r) => r.year === y && r.municipality === t)?.rate ?? null])) }))

  const adm = mine('admin'), admT = cost('top20', year, 'admin'), admS = cost('somerset', year, 'admin')
  const stage = (data.spending ?? []).find((r) => r.year === year && r.entity === TARGET && r.metric === 'budgetaryCost')?.stage

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-5 text-sm text-secondary leading-relaxed">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>For residents &amp; taxpayers</p>
        <h2 className="text-xl font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>What we spend, and what it buys</h2>
        <p className="mt-1 max-w-3xl">
          School taxes are the largest part of most local property-tax bills. This page compares Bridgewater-Raritan's cost per
          student with similar districts and with the state's top performers, shows where each dollar goes, and sets spending
          against results. Cost uses NJDOE's <MetricTooltip term="Budgetary Cost Per Pupil">budgetary cost per pupil</MetricTooltip>,
          the state's own apples-to-apples measure. For every line item, see <a className="underline" href={hrefFor('spending')}
            onClick={(e) => { e.preventDefault(); goTo('spending', { year }) }}>Spending vs. Peers</a> and <a className="underline" href={hrefFor('budget')}
            onClick={(e) => { e.preventDefault(); goTo('budget') }}>Budget &amp; Staffing</a>.
        </p>
      </section>

      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
        <Control label="Year" value={year} onChange={setYear} options={[...years].reverse().map((y) => ({ value: y, label: isBudget(y) ? `${y} (budget)` : y }))} />
        <BenchmarkToggle options={SPEND_BENCH} spend />
      </div>
      {(isBudget(year) || basisOf('STATE_AVG') === 'budgeted') && (
        <div className="card p-3 text-sm text-secondary" role="note">
          <span aria-hidden="true" style={{ color: 'var(--warning)' }}>▲</span>{' '}
          {isBudget(year) ? `BRRSD's ${year} figures are the ${stage ?? 'budget'}, not audited actuals.` : `BRRSD's ${year} figures are audited actuals, but NJDOE's state and comparison figures for ${year} are still budgets.`}
          {' '}They're updated once NJDOE publishes actuals.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`Cost per pupil · ${year}`} term={<MetricTooltip term="Budgetary Cost Per Pupil"><span className="sr-only">What is budgetary cost per pupil?</span></MetricTooltip>}
          value={money(c1)} neutral
          note={list([cost('top20') != null && `Top 20 median ${money(cost('top20'))}`, cost('somerset') != null && `Somerset ${money(cost('somerset'))}`, cost('state') != null && `State ${money(cost('state'))}`])} />
        <Stat label={`Administration per pupil · ${year}`} value={money(adm)} neutral
          note={list([admT != null && `Top 20 median ${money(admT)}`, admS != null && `Somerset ${money(admS)}`])} />
        <Stat label={`School tax levy · ${lv?.year.replace('*', '') ?? ''}`} term={<MetricTooltip term="Tax Levy"><span className="sr-only">What is the tax levy?</span></MetricTooltip>}
          value={money(lv?.levy)} neutral unit="%" delta={lv && lp ? pctDiff(lv.levy, lp.levy) : undefined} deltaLabel="vs prior year" />
        <Stat label={`ELA + Math proficiency · ${ty}`} value={fmtPct(me?.y)}
          note={list([benchEm.top20 != null && `Top 20 median ${fmtPct(benchEm.top20)}`, benchEm.somerset != null && `Somerset ${fmtPct(benchEm.somerset)}`])} />
      </div>

      <Card id="fiscal-value" title={`What we spend vs. what students achieve · ${year}`}
        subtitle={`Cost per pupil (across) and average ELA + Math proficiency in ${ty} (up). Up and to the left = more results per dollar.`}
        takeaway={valueTake} name={`fiscal_value_${year}`}
        rows={points.map(({ label, x, y }) => ({ year, testYear: ty, entity: label, costPerPupil: x, elaMathProficiency: y }))}
        table={<DataTable rows={points} mobile="rows" columns={[{ key: 'label', label: 'District / benchmark' }, { key: 'x', label: 'Cost per pupil', render: money }, { key: 'y', label: 'ELA + Math proficiency', render: fmtPct }]} />}
        footnote="Districts are the four K-12 districts compared on this site (Watchung Hills, grades 9-12, takes different tests). Benchmarks follow the Compare with buttons: the Top 20 point is the median cost and median proficiency of the 20 highest-scoring NJ K-12 districts. Spending and results moving together does not prove one causes the other: community income, special-education needs and enrollment size also matter.">
        <ResponsiveContainer width="100%" height={340}>
          <ScatterChart margin={{ top: 24, right: 24, left: 8, bottom: 8 }}>
            <CartesianGrid {...gridProps} vertical />
            <XAxis type="number" dataKey="x" name="Cost per pupil" {...axisProps} domain={['auto', 'auto']} tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
              label={{ value: 'Cost per pupil', position: 'insideBottomRight', offset: -4, fill: 'var(--text-muted)', fontSize: 11 }} />
            <YAxis type="number" dataKey="y" name="ELA + Math" {...axisProps} width={44} domain={['auto', 'auto']} tickFormatter={(v) => `${v}%`} />
            <ZAxis range={[90, 90]} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} formatter={(v, n) => (n === 'Cost per pupil' ? money(v) : fmtPct(v))}
              labelFormatter={() => ''} />
            {points.map((p) => (
              <Scatter key={p.id} name={p.label} data={[p]} fill={p.color} shape={p.district ? 'circle' : 'diamond'} isAnimationActive={false}>
                <LabelList dataKey="label" content={({ x, y, width, height, value }) => (p.district
                  ? <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">{value}</text>
                  : <text x={x - 6} y={y + height / 2 + 4} textAnchor="end" fontSize={11} fill="var(--text-muted)">{value}</text>)} />
              </Scatter>
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </Card>

      <Card id="fiscal-trend" title="Cost per pupil over time" subtitle="Budgetary cost per pupil; dashed lines are the comparisons you picked. * = budgeted year."
        takeaway={trendTake} gaps={['budget']} name="fiscal_cost_trend" rows={trend}
        table={<DataTable rows={trend} columns={[{ key: 'year', label: 'Year' }, { key: 'BRRSD', label: 'BRRSD', render: money }, ...selected.map((k) => ({ key: benchLabel(k, true), label: benchLabel(k, true), render: money }))]} />}
        footnote="Not adjusted for inflation. Each year uses audited actuals once NJDOE publishes them.">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={trend} margin={{ top: 16, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={56} domain={['auto', 'auto']} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
            <Tooltip formatter={(v) => money(v)} />
            <Legend />
            <Line dataKey="BRRSD" name="Bridgewater-Raritan" stroke={DISTRICT_COLOR[TARGET]} strokeWidth={3} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
            {benchLines(selected, { spend: true })}
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card id="fiscal-shares" title={`Where each dollar goes · ${year}`} subtitle="Share of budgetary cost per pupil, BRRSD vs. the comparisons you picked"
        takeaway={shareTake} name={`fiscal_shares_${year}`} rows={shareRows}>
        <div className="overflow-x-auto">
          <DataTable rows={shareRows} columns={[{ key: 'category', label: 'Category' }, { key: 'BRRSD', label: 'BRRSD', render: fmtPct },
            { key: 'BRRSD $', label: 'BRRSD $/pupil', render: money }, ...selected.map((k) => ({ key: benchLabel(k, true), label: benchLabel(k, true), render: fmtPct }))]} />
        </div>
      </Card>

      {levy.length > 0 && (
        <Card id="fiscal-levy" title="School tax levy" subtitle="General-fund property tax raised for BRRSD each year. * = budget, not yet audited."
          takeaway={levyTake} gaps={['budget']} name="fiscal_tax_levy" rows={levy}
          table={<DataTable rows={rateRows} columns={[{ key: 'year', label: 'Year' }, ...towns.map((t) => ({ key: t, label: `${t} rate`, render: (v) => (v == null ? '–' : `$${v.toFixed(3)}`), deltaFmt: (d) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}$${Math.abs(d).toFixed(3)}` }))]} />}
          footnote="The table view shows the estimated school tax rate per $100 of assessed value in each town. Rates differ because each town's share of the levy is split by equalized property value, while assessments are on each town's own basis.">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={levy} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="year" {...axisProps} />
              <YAxis {...axisProps} width={56} tickFormatter={(v) => `$${Math.round(v / 1e6)}M`} />
              <Tooltip formatter={(v) => money(v)} cursor={{ fill: 'var(--band)' }} />
              <Bar dataKey="levy" name="Tax levy" fill="var(--series-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}
    </div>
  )
}
