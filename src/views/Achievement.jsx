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

const TERM = { msgpEla: 'SGP', msgpMath: 'SGP', absenteeism: 'Chronic Absenteeism', ela: 'Proficiency', math: 'Proficiency', science: 'Proficiency' }

function GoalTile({ meta, metric, value, bench, year }) {
  const info = meta.metrics[metric]
  const f = benchFmt(meta, metric)
  const rank = bench?.ranks?.[TARGET]
  const short = shortfall(meta, metric, value, bench?.top20)
  const inTop = rank != null && rank <= meta.topN
  // Meter runs from the state median (left) to the best district (right); lower-is-better metrics are flipped.
  const pos = (x) => {
    if (x == null || !bench) return null
    const t = info.higherIsBetter ? (x - bench.median) / (bench.best - bench.median) : (bench.median - x) / (bench.median - bench.best)
    return Math.max(0, Math.min(1, t)) * 100
  }
  return (
    <div className="card p-4 kpi-accent flex flex-col gap-2">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{info.label}
        {TERM[metric] && <> <MetricTooltip term={TERM[metric]}><span className="sr-only">What does this mean?</span></MetricTooltip></>}</div>
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-3xl font-semibold tabular">{f(value)}</div>
        {rank != null && <div className="text-sm text-secondary tabular text-right">#{rank}<span className="text-muted"> of {bench.n}</span></div>}
      </div>
      {bench && value != null ? (
        <>
          <div className="relative h-2.5 rounded-full mt-1" style={{ background: 'var(--surface-2)' }} aria-hidden="true">
            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pos(value)}%`, background: 'var(--series-1)' }} />
            <div className="absolute -top-1 -bottom-1 w-0.5" style={{ left: `${pos(bench.top20)}%`, background: 'var(--text-primary)' }} />
          </div>
          <div className="flex justify-between text-[11px] text-muted tabular">
            <span>Median {f(bench.median)}</span><span>Top {meta.topN} {f(bench.top20)}</span><span>Best {f(bench.best)}</span>
          </div>
          <div>
            {inTop
              ? <span className="chip" style={{ color: 'var(--good)', borderColor: 'var(--good)' }}><span aria-hidden="true">✓</span> In the Top {meta.topN}</span>
              : <span className="chip"><span aria-hidden="true" style={{ color: 'var(--warning)' }}>▲</span>
                {info.unit === 'score' ? Math.round(Math.abs(short)) : fmt(Math.abs(short))} pts {info.higherIsBetter ? 'below' : 'above'} Top {meta.topN} cutoff</span>}
          </div>
        </>
      ) : <div className="text-xs text-muted">{value == null ? `No ${year} result` : 'No statewide benchmark for this year'}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* View: Achievement vs. peers and the Top 20                                 */
/* ------------------------------------------------------------------------- */
export default function Achievement({ data }) {
  const meta = data.meta.benchmarks
  const bench = useBench(data)
  const get = useMetricValue(data)
  const years = meta?.years ?? []
  const [year, setYear] = useUrlState('year', years[years.length - 1], years)
  const [group, setGroup] = useUrlState('group', ALL, GROUPS)
  const [universe, setUniverse] = useUrlState('universe', 'k12', ['k12', 'all'])
  const [trendMetric, setTrendMetric] = useUrlState('measure', 'math', METRIC_ORDER)
  const [selected] = useBenchmarks(PROF_BENCH)
  const ref = useProfRef(data)
  if (!meta || !years.length) return <div className="card p-4">Statewide benchmarks have not been built yet.</div>
  const topN = meta.topN
  // Watchung Hills (9-12) is only compared on high-school measures.
  const allDistricts = orderedDistricts(data.meta)
  const districtsFor = (m) => (meta.metrics[m]?.highSchool ? allDistricts : allDistricts.filter((d) => data.meta.districts[d].grades !== '09-12'))
  const name = (d) => data.meta.districts[d].short
  const b = (m, y = year) => bench(y, m, group, universe)
  const metrics = METRIC_ORDER.filter((m) => years.some((y) => b(m, y)))
  const tm = metrics.includes(trendMetric) ? trendMetric : metrics[0]
  const tf = benchFmt(meta, tm)
  const districts = districtsFor(tm)
  const peerCols = allDistricts.filter((d) => d !== TARGET)

  const scoreRows = metrics.map((m) => {
    const bb = b(m), v = get(m, year, TARGET, group)
    const short = shortfall(meta, m, v, bb?.top20)
    return {
      metric: meta.metrics[m].label, year, group, comparedWith: universeShort(meta, m, universe),
      brrsd: v, rank: bb?.ranks?.[TARGET] ?? null, districtsRanked: bb?.n ?? null,
      top20Cutoff: bb?.top20 ?? null, top10Cutoff: bb?.top10 ?? null, best: bb?.best ?? null, median: bb?.median ?? null,
      ptsToTop20: short == null ? null : Number(Math.max(0, short).toFixed(1)),
      ...Object.fromEntries(peerCols.map((d) => [`${name(d)} rank`, bb?.ranks?.[d] ?? null])),
    }
  })
  const reached = scoreRows.filter((r) => r.rank != null && r.rank <= topN).length
  const ranked = scoreRows.filter((r) => r.rank != null).length

  const trendYears = data.meta.years.filter((y) => y >= years[0])
  const trend = trendYears.map((y) => {
    const row = { year: y }
    for (const d of districts) row[name(d)] = get(tm, y, d, group)
    for (const k of PROF_BENCH) row[benchLabel(k)] = ref(k, tm, y, group, universe)
    row['Top 10 cutoff'] = b(tm, y)?.top10 ?? null
    row['Statewide median'] = b(tm, y)?.median ?? null
    return row
  })
  const rankTrend = trendYears.map((y) => {
    const row = { year: y }
    for (const d of districts) row[name(d)] = b(tm, y)?.ranks?.[d] ?? null
    return row
  })
  const maxRank = Math.max(topN + 5, ...rankTrend.flatMap((r) => districts.map((d) => r[name(d)] ?? 0)))

  const leadersBench = bench(year, tm, ALL, universe)
  const leaders = (leadersBench?.leaders ?? []).map((l, i) => ({ rank: i + 1, ...l }))
  const extra = districts.filter((d) => !leaders.some((l) => l.districtCode === d) && leadersBench?.ranks?.[d] != null)
    .map((d) => ({ rank: leadersBench.ranks[d], districtCode: d, name: data.meta.districts[d].name, value: get(tm, year, d, ALL) }))
    .sort((a, z) => a.rank - z.rank)

  // Plain-English headlines.
  const rankedRows = scoreRows.map((r, i) => ({ ...r, m: metrics[i] })).filter((r) => r.rank != null)
  const bestR = [...rankedRows].sort((a, z) => a.rank / a.districtsRanked - z.rank / z.districtsRanked)[0]
  const worstR = [...rankedRows].sort((a, z) => z.rank / z.districtsRanked - a.rank / a.districtsRanked)[0]
  const scoreTake = ranked ? `In ${year}, BRRSD is in the Top ${topN} on ${reached} of ${ranked} measures. Its strongest showing is ${bestR.metric} (#${bestR.rank} of ${bestR.districtsRanked}); its weakest is ${worstR.metric} (#${worstR.rank} of ${worstR.districtsRanked}).` : null
  const tSeries = trend.map((r) => ({ year: r.year, v: r[name(TARGET)], cut: r[`Top ${topN} cutoff`] }))
  const tLast = [...tSeries].reverse().find((p) => p.v != null && p.cut != null)
  const tFirst = tSeries.find((p) => p.v != null && p.cut != null)
  const tShort = tLast ? shortfall(meta, tm, tLast.v, tLast.cut) : null
  const tShort0 = tFirst ? shortfall(meta, tm, tFirst.v, tFirst.cut) : null
  const unitWord = meta.metrics[tm]?.unit === 'score' ? 'point' : 'point'
  const trendTake = tLast ? `${meta.metrics[tm].label}: BRRSD ${tShort <= 0 ? `cleared the Top ${topN} cutoff in ${tLast.year}` : `was ${fmt(tShort, meta.metrics[tm]?.unit === 'score' ? 0 : 1)} ${unitWord}s short of the Top ${topN} cutoff in ${tLast.year}`}${tFirst && tFirst !== tLast && tShort0 != null ? `, ${Math.abs(tShort) < Math.abs(tShort0) ? 'closer than' : Math.abs(tShort) > Math.abs(tShort0) ? 'further away than' : 'the same distance as'} in ${tFirst.year} (${fmt(Math.abs(tShort0), meta.metrics[tm]?.unit === 'score' ? 0 : 1)})` : ''}.` : null
  const rSeries = rankTrend.map((r) => ({ year: r.year, v: r[name(TARGET)] })).filter((p) => p.v != null)
  const r0 = rSeries[0], r1 = rSeries[rSeries.length - 1]
  const rankTake = r1 ? `BRRSD ranked #${r1.v} in ${r1.year}${r0 && r0 !== r1 ? `, ${r1.v < r0.v ? `up ${r0.v - r1.v} places` : r1.v > r0.v ? `down ${r1.v - r0.v} places` : 'the same place as'} ${r1.v === r0.v ? '' : 'from'} #${r0.v} in ${r0.year}` : ''}${r1.v <= topN ? `, inside the Top ${topN}` : ''}.`.replace('  ', ' ') : null
  const lead = leaders[0]
  const leaderTake = lead ? `${lead.name} leads New Jersey at ${tf(lead.value)}${extra.find((e) => e.districtCode === TARGET) ? `; BRRSD is #${leadersBench.ranks[TARGET]} at ${tf(get(tm, year, TARGET, ALL))}` : leaders.some((l) => l.districtCode === TARGET) ? '; BRRSD is on the list' : ''}.` : null

  return (
    <div className="space-y-5">
      <div className="card p-4 sm:p-5 text-sm text-secondary leading-relaxed">
        <strong className="text-[color:var(--text-primary)]">Aiming for the <MetricTooltip term="Top 20">Top {topN}</MetricTooltip>.</strong> The state average includes
        many districts facing very different circumstances, so beating it is a low bar for Bridgewater-Raritan. Here each
        result is measured against the <strong>Top {topN} cutoff</strong>: the score of the {topN}th-best district in New
        Jersey that year. Matching it would put BRRSD in the Top {topN}. By default the ranking compares {meta.universes.k12.split(' (')[0]} like
        BRRSD, so K-8 elementary districts and small charters aren't included.
      </div>
      <div className="flex flex-wrap gap-4 items-center">
        <Control label="Year" value={year} onChange={setYear} options={[...years].reverse()} />
        <Control label="Student group" value={group} onChange={setGroup} options={GROUPS} />
        <Control label="Rank among" value={universe} onChange={setUniverse}
          options={[{ value: 'k12', label: 'NJ K-12 districts' }, { value: 'all', label: 'All NJ districts & charters' }]} />
        {ranked > 0 && <span className="chip">BRRSD is in the Top {topN} on {reached} of {ranked} measures</span>}
      </div>
      <BenchmarkToggle />
      {METRIC_SECTIONS.map((sec) => {
        const ms = sec.metrics.filter((m) => metrics.includes(m))
        if (!ms.length) return null
        return (
          <section key={sec.title} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-secondary">{sec.title}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ms.map((m) => <GoalTile key={m} meta={meta} metric={m} value={get(m, year, TARGET, group)} bench={b(m)} year={year} />)}
            </div>
          </section>
        )
      })}

      <Card id="achievement-scorecard" takeaway={scoreTake} gaps={['suppressed']}
        title={`Neighbors vs. the benchmarks · ${year}`} subtitle={`${group}. Bars show each district; dashed lines show the comparisons you picked.`}
        name={`achievement_scorecard_${year}`} rows={scoreRows}
        table={<DataTable rows={scoreRows} columns={[
          { key: 'metric', label: 'Measure' }, { key: 'brrsd', label: 'BRRSD', render: (v, r) => benchFmt(meta, metrics[scoreRows.indexOf(r)])(v) },
          { key: 'rank', label: 'Rank', render: (v, r) => (v == null ? '–' : `${v} of ${r.districtsRanked}`) },
          { key: 'top20Cutoff', label: `Top ${topN} cutoff`, render: (v, r) => benchFmt(meta, metrics[scoreRows.indexOf(r)])(v) },
          { key: 'ptsToTop20', label: 'Pts to go', render: (v) => (v == null ? '–' : v === 0 ? '✓' : fmt(v)) },
          ...peerCols.map((d) => ({ key: `${name(d)} rank`, label: `${name(d)} rank`, render: (v) => v ?? '–' })),
        ]} />}
        footnote={`Ranks are among ${meta.universes[universe]} that reported the measure in ${year}. Watchung Hills Regional (grades 9-12) appears only on high-school measures, which rank every district that runs a high school. AP = students in grades 9-12 taking an AP/IB course, and students scoring 3+ on an AP exam (4+ on IB). SAT = average Math + Evidence-Based Reading & Writing. Graduation = NJ adjusted cohort rate. Chronic absenteeism: lower is better.`}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {metrics.map((m) => {
            const bb = b(m), f = benchFmt(meta, m)
            return <PeerBars key={m} title={meta.metrics[m].label} format={f}
              rows={districtsFor(m).map((d) => ({ district: name(d), code: d, v: get(m, year, d, group) }))}
              refs={benchRefs(selected, (k) => ref(k, m, year, group, universe))}
              note={bb?.ranks?.[TARGET] ? `BRRSD ranks ${bb.ranks[TARGET]} of ${bb.n}` : null} />
          })}
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card id="achievement-trend" takeaway={trendTake} gaps={['waiver']}
          title={`${meta.metrics[tm].label} vs. the benchmarks`} subtitle={`${group}; statewide benchmarks start ${years[0]}`}
          name={`achievement_trend_${tm}`} rows={trend}
          table={<DataTable rows={trend} columns={[{ key: 'year', label: 'Year' },
            ...[...districts.map(name), ...selected.map((k) => benchLabel(k)), 'Top 10 cutoff', 'Statewide median'].map((k) => ({ key: k, label: k, render: tf }))]} />}>
          <div className="mb-3"><Control label="Measure" value={tm} onChange={setTrendMetric}
            options={metrics.map((m) => ({ value: m, label: meta.metrics[m].label }))} /></div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trend} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="year" {...axisProps} />
              <YAxis {...axisProps} width={44} domain={['auto', 'auto']} tickFormatter={tf} />
              <Tooltip formatter={tf} />
              <Legend />
              {waiverBand(trendYears)}
              {districts.map((d) => (
                <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2} dot={{ r: d === TARGET ? 5 : 3 }}
                  connectNulls={false} isAnimationActive={false} />
              ))}
              {benchLines(selected)}
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card id="achievement-rank" takeaway={rankTake} gaps={['waiver']} title={`Statewide rank: ${meta.metrics[tm].label}`} subtitle={`Rank among ${universeShort(meta, tm, universe)} (1 = best). Shaded band = Top ${topN}.`}
          name={`achievement_rank_${tm}`} rows={rankTrend}
          table={<DataTable rows={rankTrend} columns={[{ key: 'year', label: 'Year' }, ...districts.map((d) => ({ key: name(d), label: name(d), render: (v) => v ?? '–' }))]} />}>
          <div className="mb-3 h-[38px] hidden lg:block" />
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={rankTrend} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="year" {...axisProps} />
              <YAxis {...axisProps} width={40} reversed domain={[1, Math.ceil(maxRank / 20) * 20]} allowDecimals={false}
                ticks={[1, ...Array.from({ length: Math.ceil(maxRank / 20) }, (_, i) => (i + 1) * 20)]} />
              <Tooltip formatter={(v) => `#${v}`} />
              <Legend />
              <ReferenceArea y1={1} y2={topN} fill="var(--good)" fillOpacity={0.1} stroke="none"
                label={{ value: `Top ${topN}`, position: 'insideBottomRight', fill: 'var(--text-muted)', fontSize: 11 }} />
              {districts.map((d) => (
                <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2} dot={{ r: d === TARGET ? 5 : 3 }}
                  connectNulls={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {leaders.length > 0 && (
        <Card id="achievement-leaders" takeaway={leaderTake} title={`Who's in the Top ${topN}: ${meta.metrics[tm].label} · ${year}`} subtitle={`All students; ${universeShort(meta, tm, universe)}. Districts to learn from.`}
          name={`top${topN}_${tm}_${year}`} rows={[...leaders, ...extra].map(({ rank, name: n, value }) => ({ rank, district: n, value }))}>
          <div className="overflow-x-auto">
            <table className="data-table tabular">
              <thead><tr><th scope="col">Rank</th><th scope="col" style={{ textAlign: 'left' }}>District</th><th scope="col">{meta.metrics[tm].label}</th><th scope="col">BRRSD gap</th></tr></thead>
              <tbody>
                {[...leaders, ...(extra.length ? [{ gap: true }] : []), ...extra].map((l, i) => l.gap
                  ? <tr key="gap"><td colSpan={4} className="text-muted" style={{ textAlign: 'center' }}>⋯</td></tr>
                  : (
                    <tr key={i} style={DISTRICT_COLOR[l.districtCode] ? { background: 'var(--surface-2)', fontWeight: 600 } : undefined}>
                      <td>{l.rank}</td>
                      <td style={{ textAlign: 'left' }}>
                        {DISTRICT_COLOR[l.districtCode] && <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: DISTRICT_COLOR[l.districtCode] }} />}
                        {l.name}
                      </td>
                      <td>{tf(l.value)}</td>
                      <td>{l.districtCode === TARGET ? '–' : signed(shortfall(meta, tm, get(tm, year, TARGET, ALL), l.value) == null ? null
                        : -shortfall(meta, tm, get(tm, year, TARGET, ALL), l.value))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
