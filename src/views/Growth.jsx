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
/* View 3: Growth (mSGP)                                                       */
/* ------------------------------------------------------------------------- */
export default function Growth({ data }) {
  const median = data.meta.statewideMsgpMedian ?? 50
  const gradeYears = [...new Set(where(data.growth, { districtCode: TARGET, schoolCode: null, group: ALL })
    .filter((r) => r.grade !== 'All').map((r) => r.year))].sort()
  const [year, setYear] = useUrlState('year', gradeYears[gradeYears.length - 1], gradeYears)
  const [subject, setSubject] = useUrlState('subject', 'Math', ['ELA', 'Math'])
  const districts = orderedDistricts(data.meta).filter((d) => data.meta.districts[d].grades !== '09-12')
  const name = (d) => data.meta.districts[d].short

  const byGrade = ['Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'].map((grade) => {
    const g = (s) => first(data.growth, { year, districtCode: TARGET, schoolCode: null, subject: s, grade, group: ALL })?.msgp ?? null
    return { grade, ELA: g('ELA'), Math: g('Math') }
  })
  const below = byGrade.flatMap((r) => ['ELA', 'Math'].filter((s) => r[s] != null && r[s] < median).map((s) => `${r.grade} ${s} (${r[s]})`))

  // Keep years without mSGP on the axis so the 2019-20 to 2021-22 gap stays visible.
  const growthYears = where(data.growth, { grade: 'All', group: ALL, schoolCode: null }).map((r) => r.year).sort()
  const trendYears = data.meta.years.filter((y) => y >= growthYears[0])
  const trend = trendYears.map((y) => {
    const row = { year: y }
    for (const d of districts) row[name(d)] = first(data.growth, { year: y, districtCode: d, schoolCode: null, subject, grade: 'All', group: ALL })?.msgp ?? null
    return row
  })
  const subgroupRows = GROUPS.map((group) => {
    const g = (s) => first(data.growth, { year, districtCode: TARGET, schoolCode: null, subject: s, grade: 'All', group })
    return { group, ELA: g('ELA')?.msgp ?? null, 'ELA (state)': g('ELA')?.stateMsgp ?? null, Math: g('Math')?.msgp ?? null, 'Math (state)': g('Math')?.stateMsgp ?? null }
  })
  const flag = (v) => (v == null ? '–' : v < median
    ? <span style={{ color: 'var(--critical-ink)' }} className="font-semibold">▼ {fmt(v)} <span className="text-xs font-normal">below median</span></span>
    : fmt(v))
  const BelowMark = (props) => {
    const { x, y, width, value } = props
    if (value == null || value >= median) return null
    return <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={12} fill="var(--critical)" aria-label="below state median">▼</text>
  }

  // Plain-English headlines.
  const tested = byGrade.flatMap((r) => ['ELA', 'Math'].filter((s) => r[s] != null))
  const gradeTake = tested.length ? (below.length
    ? `In ${year}, ${below.length} of ${tested.length} grade-and-subject results fell below the state median of ${median}: ${list(below)}.`
    : `In ${year}, every grade grew at or above the state median of ${median} in both ELA and Math.`) : null
  const tb = trend.map((r) => ({ year: r.year, v: r[name(TARGET)] }))
  const tl = lastPoint(tb)
  const peersAbove = tl ? districts.filter((d) => d !== TARGET && (trend.find((r) => r.year === tl.year)?.[name(d)] ?? -1) > tl.v).map(name) : []
  const trendTake = tl ? `BRRSD's districtwide ${subject} mSGP was ${fmt(tl.v)} in ${tl.year}, ${gap(tl.v - median, 'point')} the state median${peersAbove.length ? `; ${list(peersAbove)} ${peersAbove.length > 1 ? 'were' : 'was'} higher` : ', the highest of its K-12 neighbors'}.` : null
  const subLows = subgroupRows.flatMap((r) => ['ELA', 'Math'].filter((s) => r[s] != null).map((s) => ({ group: r.group, s, v: r[s], st: r[`${s} (state)`] })))
  const low = [...subLows].sort((a, z) => a.v - z.v)[0]
  const subTake = low ? `The lowest growth in ${year} was ${low.group.toLowerCase()} in ${low.s} (mSGP ${fmt(low.v)}${low.st != null ? ` vs. ${fmt(low.st)} for the same group statewide` : ''}).` : null

  return (
    <div className="space-y-5">
      <div className="card p-4 text-sm text-secondary leading-relaxed">
        <strong className="text-[color:var(--text-primary)]">Why growth matters:</strong> a median <MetricTooltip term="SGP">Student Growth Percentile</MetricTooltip> compares
        each student's progress with students statewide who started at a similar score. It is largely independent of demographics
        and starting achievement. <strong>50 is the statewide median</strong>: below 50 means typical BRRSD students grew less than
        academic peers elsewhere. NJDOE did not compute mSGP for 2019-20 through 2021-22.
      </div>
      <div className="flex flex-wrap gap-4">
        <Control label="Year" value={year} onChange={setYear} options={gradeYears} />
      </div>
      <Card id="growth-grades" takeaway={gradeTake} title={`mSGP by grade · ${year}`} subtitle={`Bridgewater-Raritan, all students. ▼ marks grades below the ${median} state median.`}
        name={`msgp_by_grade_${year}`} rows={byGrade}
        table={<DataTable rows={byGrade} columns={[{ key: 'grade', label: 'Grade' },
          { key: 'ELA', label: 'ELA mSGP', render: flag }, { key: 'Math', label: 'Math mSGP', render: flag }]} />}
        footnote={below.length ? `Below the state median in ${year}: ${below.join('; ')}.` : `No grade fell below the state median in ${year}.`}>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={byGrade} margin={{ top: 24, right: 16, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="grade" {...axisProps} />
            <YAxis {...axisProps} domain={[0, 100]} width={36} />
            <Tooltip formatter={(v) => (v < median ? `${v} (below state median)` : v)} />
            <Legend />
            <ReferenceLine y={median} stroke="var(--text-primary)" strokeDasharray="5 4"
              label={{ value: `State median ${median}`, position: 'insideTopRight', fill: 'var(--text-secondary)', fontSize: 11 }} />
            {['ELA', 'Math'].map((s) => (
              <Bar key={s} dataKey={s} fill={SUBJECT_COLOR[s]} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey={s} content={<BelowMark />} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card id="growth-trend" takeaway={trendTake} gaps={['growthGap']} title={`Districtwide ${subject} mSGP over time`} subtitle="K-8 districts only (Watchung Hills is grades 9-12, where mSGP is not reported)"
        name={`msgp_trend_${subject.toLowerCase()}`} rows={trend}
        table={<DataTable rows={trend} columns={[{ key: 'year', label: 'Year' }, ...districts.map((d) => ({ key: name(d), label: name(d), render: flag }))]} />}>
        <div className="mb-3"><Control label="Subject" value={subject} onChange={setSubject} options={['ELA', 'Math']} /></div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={trend} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} domain={[30, 70]} width={36} />
            <Tooltip />
            <Legend />
            {waiverBand(trendYears)}
            <ReferenceArea y1={30} y2={median} fill="var(--band)" stroke="none" />
            <ReferenceLine y={median} stroke="var(--text-primary)" strokeDasharray="5 4"
              label={{ value: 'State median', position: 'insideBottomRight', fill: 'var(--text-secondary)', fontSize: 11 }} />
            {districts.map((d) => (
              <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2} dot={{ r: 4 }}
                connectNulls={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <Card id="growth-groups" takeaway={subTake} gaps={['suppressed']} title={`mSGP by student group · ${year}`} subtitle="District median vs. the statewide median for the same group"
        name={`msgp_subgroups_${year}`} rows={subgroupRows}>
        <div className="overflow-x-auto">
          <DataTable rows={subgroupRows} columns={[{ key: 'group', label: 'Group' },
            { key: 'ELA', label: 'ELA', render: flag }, { key: 'ELA (state)', label: 'ELA state', render: (v) => fmt(v) },
            { key: 'Math', label: 'Math', render: flag }, { key: 'Math (state)', label: 'Math state', render: (v) => fmt(v) }]} />
        </div>
      </Card>
    </div>
  )
}
