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
/* View 1: Overview & pre-pandemic baseline                                   */
/* ------------------------------------------------------------------------- */
import QuickStart from '../components/QuickStart.jsx'
import { goTo, hrefFor } from '../lib/urlState.js'

const SUBJECTS = ['ELA', 'Math', 'Science']

// Why the site exists and how to read it. Shown at the top of the Overview tab.
const ABOUT_TABS = [
  ['achievement', 'Top 20 Goal', 'BRRSD\'s statewide rank on every measure, from state tests to AP, SAT and graduation, and how far it is from the Top 20.'],
  ['recovery', 'Recovery & Growth', 'How quickly scores have recovered since the pandemic, and how much students grow each year.'],
  ['schools', 'Schools & Algebra I', 'Every BRRSD school, color-coded against the Top 20 cutoff or the state average.'],
  ['spending', 'Budget & Spending', 'Where each dollar goes, compared with neighbors, the state and the Top 20 districts.'],
]
function About({ topN }) {
  return (
    <section className="card p-4 sm:p-5 text-sm leading-relaxed" aria-labelledby="about-heading">
      <h2 id="about-heading" className="text-base font-semibold">Why this site exists</h2>
      <p className="mt-1 text-secondary max-w-3xl">
        Every Bridgewater-Raritan student deserves the best possible education, at every grade and in every school. This site
        gives residents and parents a clear, easy look at how the district is doing: how it ranks against its neighbors
        (Bernards, Montgomery, Hillsborough and Watchung Hills), against the state, and against New Jersey's Top {topN} school
        districts, on both state test results and budgets. The goal is transparency, so the community can focus on what
        matters most: student outcomes.
      </p>
      <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ABOUT_TABS.map(([id, title, text]) => (
          <a key={id} href={hrefFor(id)} onClick={(e) => { e.preventDefault(); goTo(id) }} className="about-link rounded-lg p-3 block" style={{ background: 'var(--surface-2)' }}>
            <div className="font-semibold">{title} <span aria-hidden="true" className="text-muted">→</span></div>
            <div className="text-xs text-secondary mt-0.5">{text}</div>
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted max-w-3xl">
        Every number comes from New Jersey Department of Education public reports: School Performance Reports, the Taxpayers'
        Guide to Education Spending and User-Friendly Budgets. Nothing is estimated, and suppressed values are left blank. Each
        chart can be downloaded as CSV. This is an independent project, not affiliated with the school district.
      </p>
    </section>
  )
}

export default function Overview({ data }) {
  const [group, setGroup] = useUrlState('group', ALL, GROUPS)
  const [subject, setSubject] = useUrlState('subject', 'All', ['All', ...SUBJECTS])
  const [selected] = useBenchmarks(PROF_BENCH)
  const bench = useBench(data)
  const ref = useProfRef(data)
  const topN = data.meta.benchmarks?.topN ?? 20
  const years = data.meta.years
  const subjects = subject === 'All' ? SUBJECTS : [subject]
  const refKey = (s, k) => `${s} · ${benchLabel(k)}`
  const rows = useMemo(() => years.map((year) => {
    const row = { year, era: null }
    for (const s of SUBJECTS) {
      const r = first(data.proficiency, { year, districtCode: TARGET, schoolCode: null, subject: s, test: 'All', group })
      row[s] = r?.rate ?? null
      for (const k of PROF_BENCH) row[refKey(s, k)] = ref(k, SUBJECT_METRIC[s], year, group)
      row[`${s} rank`] = bench(year, SUBJECT_METRIC[s], group)?.ranks?.[TARGET] ?? null
      if (r) row.era = r.era
    }
    return row
  }), [data, group, years, bench, ref]) // eslint-disable-line react-hooks/exhaustive-deps
  const latest = [...rows].reverse().find((r) => r.ELA != null || r.Math != null)
  const base = rows.find((r) => r.year === BASELINE)
  const latestBench = (m) => bench(latest?.year, m, group)
  const absLatest = [...where(data.absenteeism, { districtCode: TARGET, schoolCode: null, group })]
    .sort((a, b) => a.year.localeCompare(b.year)).pop()
  const absBase = first(data.absenteeism, { districtCode: TARGET, schoolCode: null, group, year: BASELINE })

  // Headline: each subject's change since the pre-pandemic baseline, plus the first selected benchmark.
  const lead = selected[0]
  const shown = subjects.filter((s) => latest?.[s] != null)
  const deltas = shown.map((s) => (base?.[s] != null ? latest[s] - base[s] : null))
  const clauses = shown.map((s, i) => `${fmtPct(latest[s])} in ${s}${shown.length === 1 && deltas[i] != null ? ` (${change(deltas[i])} since ${BASELINE})` : ''}`)
  const sinceClause = shown.length > 1 && deltas.every((d) => d != null)
    ? (deltas.every((d) => d < 0) ? ` (down ${list(deltas.map((d) => fmt(-d)))} points since ${BASELINE})`
      : deltas.every((d) => d > 0) ? ` (up ${list(deltas.map((d) => fmt(d)))} points since ${BASELINE})`
        : ` (${list(deltas.map((d, i) => `${shown[i]} ${signed(d)}`))} since ${BASELINE})`) : ''
  const gaps = lead ? shown.map((s) => [s, latest[refKey(s, lead)] != null ? latest[s] - latest[refKey(s, lead)] : null]).filter(([, g]) => g != null) : []
  const benchClause = !gaps.length ? ''
    : gaps.length === 1 ? `, ${gap(gaps[0][1])} the ${benchLabel(lead)}`
      : gaps.every(([, g]) => g < 0) ? `, trailing the ${benchLabel(lead)} by ${list(gaps.map(([s, g]) => `${fmt(-g)} (${s})`))} points`
        : gaps.every(([, g]) => g > 0) ? `, ahead of the ${benchLabel(lead)} by ${list(gaps.map(([s, g]) => `${fmt(g)} (${s})`))} points`
          : `; versus the ${benchLabel(lead)}: ${list(gaps.map(([s, g]) => `${s} ${signed(g)}`))}`
  const who = group === ALL ? 'BRRSD' : `BRRSD ${group.toLowerCase()} students'`
  const takeaway = latest && clauses.length ? `In ${latest.year}, ${who} proficiency was ${list(clauses)}${sinceClause}${benchClause}.` : null

  return (
    <div className="space-y-5">
      <QuickStart data={data} />
      <About topN={topN} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {SUBJECTS.map((s) => (
          <Stat key={s} label={`${s} proficiency · ${latest?.year ?? ''}`} value={fmtPct(latest?.[s])}
            delta={latest?.[s] != null && base?.[s] != null ? latest[s] - base[s] : null}
            deltaLabel={`vs ${BASELINE}`}
            note={latestBench(SUBJECT_METRIC[s])
              ? `Top ${topN} cutoff ${fmtPct(latestBench(SUBJECT_METRIC[s]).top20)} · rank ${latestBench(SUBJECT_METRIC[s]).ranks?.[TARGET] ?? '–'} of ${latestBench(SUBJECT_METRIC[s]).n}`
              : latest?.[refKey(s, 'state')] != null ? `State: ${fmtPct(latest[refKey(s, 'state')])}` : undefined} />
        ))}
        <Stat label={`Chronic absenteeism · ${absLatest?.year ?? ''}`} term={<MetricTooltip term="Chronic Absenteeism"><span className="sr-only">What is chronic absenteeism?</span></MetricTooltip>}
          value={fmtPct(absLatest?.rate)}
          delta={absLatest && absBase ? absLatest.rate - absBase.rate : null} lowerIsBetter
          deltaLabel={`vs ${BASELINE} (lower is better)`}
          note={bench(absLatest?.year, 'absenteeism', group)
            ? `Top ${topN} cutoff ${fmtPct(bench(absLatest.year, 'absenteeism', group).top20)} · rank ${bench(absLatest.year, 'absenteeism', group).ranks?.[TARGET] ?? '–'} of ${bench(absLatest.year, 'absenteeism', group).n}`
            : absLatest?.stateRate != null ? `State: ${fmtPct(absLatest.stateRate)}` : undefined} />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
        <Control label="Student group" value={group} onChange={setGroup} options={GROUPS} />
        <Control label="Subject" value={subject} onChange={setSubject} options={[{ value: 'All', label: 'ELA, Math & Science' }, ...SUBJECTS]} />
        <BenchmarkToggle />
      </div>
      <Card id="overview-trend" title={<>Proficiency trend: <MetricTooltip term="PARCC">PARCC</MetricTooltip> → no tests → <MetricTooltip term="NJSLA">NJSLA</MetricTooltip></>}
        subtitle={<>Bridgewater-Raritan, {group}: % of students <MetricTooltip term="Proficiency">meeting or exceeding expectations</MetricTooltip></>}
        takeaway={takeaway} gaps={['waiver', 'suppressed']}
        name={`brrsd_overview_${group.replace(/\s+/g, '_').toLowerCase()}`} rows={rows}
        table={<DataTable rows={rows} columns={[
          { key: 'year', label: 'Year' },
          ...subjects.flatMap((s) => [
            { key: s, label: `BRRSD ${s}`, render: fmtPct },
            ...selected.map((k) => ({ key: refKey(s, k), label: `${s}: ${benchLabel(k)}`, render: fmtPct })),
            { key: `${s} rank`, label: `${s} NJ rank`, render: (v) => v ?? '–', deltaFmt: (d) => (d === 0 ? 'unchanged' : `${d < 0 ? 'up' : 'down'} ${Math.abs(d)} places`) }]),
        ]} />}
        footnote={`Solid lines are BRRSD; dashed lines are the comparisons you pick above${subjects.length > 1 ? ', in the matching subject color' : ''}. The Top ${topN} cutoff is the score of the ${topN}th-best NJ K-12 district (from 2016-17). The dashed vertical line marks the 2018-19 pre-pandemic baseline. PARCC (2015-2018) and NJSLA (2019-) share a blueprint and scale, but NJDOE cautions against over-reading small changes across the switch. Science (NJSLA-S) begins in 2018-19.`}>
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={rows} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...pctAxis} />
            <Tooltip formatter={tooltipFmt} />
            <Legend />
            {waiverBand(years)}
            <ReferenceLine x={BASELINE} stroke="var(--text-muted)" strokeDasharray="4 4"
              label={{ value: 'Baseline', position: 'insideBottomLeft', fill: 'var(--text-muted)', fontSize: 11 }} />
            {subjects.map((s) => (
              <Line key={s} type="linear" dataKey={s} name={subjects.length > 1 ? s : `BRRSD ${s}`} stroke={SUBJECT_COLOR[s]} strokeWidth={2.5} dot={{ r: 4 }}
                activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
            ))}
            {subjects.flatMap((s) => benchLines(selected, { keyOf: (k) => refKey(s, k), color: subjects.length > 1 ? SUBJECT_COLOR[s] : undefined }))}
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  )
}
