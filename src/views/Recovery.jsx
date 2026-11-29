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
/* View 2: Neighbor recovery benchmark                                        */
/* ------------------------------------------------------------------------- */
export default function Recovery({ data }) {
  const [subject, setSubject] = useUrlState('subject', 'Math', ['ELA', 'Math', 'Science'])
  const [group, setGroup] = useUrlState('group', ALL, GROUPS)
  const [selected] = useBenchmarks(PROF_BENCH)
  const ref = useProfRef(data)
  const districts = orderedDistricts(data.meta)
  const name = (d) => data.meta.districts[d].short
  const years = data.meta.years

  const rows = useMemo(() => years.map((year) => {
    const row = { year }
    for (const d of districts) {
      row[name(d)] = first(data.proficiency, { year, districtCode: d, schoolCode: null, subject, test: 'All', group })?.rate ?? null
    }
    for (const k of PROF_BENCH) row[benchLabel(k)] = ref(k, SUBJECT_METRIC[subject], year, group)
    return row
  }), [data, subject, group, ref]) // eslint-disable-line react-hooks/exhaustive-deps

  const metrics = useMemo(() => districts.map((d) => {
    const series = where(data.proficiency, { districtCode: d, schoolCode: null, subject, test: 'All', group })
      .sort((a, b) => a.year.localeCompare(b.year))
    const at = (y) => series.find((r) => r.year === y)?.rate ?? null
    const latest = series.filter((r) => r.year >= RECOVERY_START).pop()
    const trough = at(RECOVERY_START)
    const baseline = at(BASELINE)
    const span = latest ? Number(latest.year.slice(0, 4)) - Number(RECOVERY_START.slice(0, 4)) : 0
    const velocity = latest && trough != null && span > 0 ? (latest.rate - trough) / span : null
    const lost = baseline != null && trough != null ? baseline - trough : null
    return {
      district: name(d), districtCode: d, subject, group, baseline2019: baseline, trough2022: trough,
      latestYear: latest?.year ?? null, latest: latest?.rate ?? null,
      velocityPtsPerYear: velocity == null ? null : Number(velocity.toFixed(2)),
      netVsBaseline: latest && baseline != null ? Number((latest.rate - baseline).toFixed(1)) : null,
      pctOfLossRecovered: lost > 0 && latest ? Math.round(((latest.rate - trough) / lost) * 100) : null,
    }
  }), [data, subject, group]) // eslint-disable-line react-hooks/exhaustive-deps

  const brrsd = metrics.find((m) => m.districtCode === TARGET)
  // K-12 peers only: Watchung Hills (9-12) tests a different set of grades.
  const peers = metrics.filter((m) => m.districtCode !== TARGET && m.velocityPtsPerYear != null && data.meta.districts[m.districtCode].grades !== '09-12')
  const peerAvg = peers.length ? peers.reduce((s, m) => s + m.velocityPtsPerYear, 0) / peers.length : null

  // Plain-English headlines.
  const k12 = metrics.filter((m) => isK12(data.meta, m.districtCode) && m.latest != null)
  const { top } = extremes(k12.map((m) => ({ ...m, v: m.latest })))
  const trendTake = brrsd?.latest != null
    ? `${brrsd.latestYear}: ${fmtPct(brrsd.latest)} of BRRSD students were proficient in ${subject}${brrsd.netVsBaseline != null ? `, ${change(brrsd.netVsBaseline)} from before the pandemic` : ''}${top && top.districtCode !== TARGET ? `. ${top.district} leads the K-12 neighbors at ${fmtPct(top.latest)}` : top ? '. That leads the K-12 neighbors' : ''}.`
    : null
  const velTake = brrsd?.velocityPtsPerYear != null && peerAvg != null
    ? `Since ${RECOVERY_START}, BRRSD has ${brrsd.velocityPtsPerYear >= 0 ? 'gained' : 'lost'} ${fmt(Math.abs(brrsd.velocityPtsPerYear))} points a year in ${subject}, ${brrsd.velocityPtsPerYear > peerAvg ? 'faster than' : brrsd.velocityPtsPerYear < peerAvg ? 'slower than' : 'matching'} the K-12 neighbor average of ${signed(peerAvg, '')}.`
    : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
        <Control label="Subject" value={subject} onChange={setSubject} options={['ELA', 'Math', 'Science']} />
        <Control label="Student group" value={group} onChange={setGroup} options={GROUPS} />
        <BenchmarkToggle />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`BRRSD ${subject} · ${brrsd?.latestYear ?? ''}`} value={fmtPct(brrsd?.latest)}
          delta={brrsd?.netVsBaseline} deltaLabel={`vs ${BASELINE}`} />
        <Stat label="BRRSD recovery velocity" value={brrsd?.velocityPtsPerYear == null ? '–' : `${signed(brrsd.velocityPtsPerYear, '')}`}
          note={`pts per year since ${RECOVERY_START}`} />
        <Stat label="Peer average velocity" value={peerAvg == null ? '–' : signed(peerAvg, '')}
          note={`pts per year · K-12 peers: ${peers.map((p) => p.district).join(', ')}`} />
        <Stat label="Share of pandemic loss recovered" value={brrsd?.pctOfLossRecovered == null ? '–' : `${brrsd.pctOfLossRecovered}%`}
          note={`(latest − ${RECOVERY_START}) ÷ (${BASELINE} − ${RECOVERY_START})`} />
      </div>
      <Card id="recovery-trend" takeaway={trendTake} gaps={['waiver', 'suppressed']} title={`${subject} proficiency: Bridgewater-Raritan vs. neighbors`} subtitle={`${group}; % meeting or exceeding expectations`}
        name={`recovery_${subject.toLowerCase()}_trend`} rows={rows}
        table={<DataTable rows={rows} columns={[{ key: 'year', label: 'Year' },
          ...districts.map((d) => ({ key: name(d), label: name(d), render: fmtPct })), ...selected.map((k) => ({ key: benchLabel(k), label: benchLabel(k), render: fmtPct }))]} />}
        footnote="Watchung Hills Regional serves grades 9-12 only, so its rates reflect high-school tests (e.g., Algebra I/Geometry, Grade 9-10 ELA) and are not directly comparable to K-12 districts.">
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={rows} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...pctAxis} />
            <Tooltip formatter={tooltipFmt} />
            <Legend />
            {waiverBand(years)}
            <ReferenceLine x={RECOVERY_START} stroke="var(--text-muted)" strokeDasharray="4 4"
              label={{ value: 'Recovery starts', position: 'insideBottomLeft', fill: 'var(--text-muted)', fontSize: 11 }} />
            {districts.map((d) => (
              <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2}
                dot={{ r: d === TARGET ? 5 : 4 }} connectNulls={false} isAnimationActive={false} />
            ))}
            {benchLines(selected)}
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <Card id="recovery-velocity" takeaway={velTake} title="Recovery velocity since 2021-22" subtitle="Average change in proficiency, percentage points per year"
        name={`recovery_${subject.toLowerCase()}_metrics`} rows={metrics}
        table={<DataTable rows={metrics} columns={[
          { key: 'district', label: 'District' }, { key: 'baseline2019', label: BASELINE, render: fmtPct },
          { key: 'trough2022', label: RECOVERY_START, render: fmtPct }, { key: 'latest', label: 'Latest', render: fmtPct },
          { key: 'velocityPtsPerYear', label: 'Pts / yr', render: (v) => signed(v, '') },
          { key: 'netVsBaseline', label: 'Net vs 2018-19', render: (v) => signed(v) },
          { key: 'pctOfLossRecovered', label: '% of loss recovered', render: (v) => (v == null ? '–' : `${v}%`) },
        ]} />}>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={metrics} layout="vertical" margin={{ top: 4, right: 48, left: 8, bottom: 0 }} barCategoryGap={6}>
            <CartesianGrid {...gridProps} horizontal={false} vertical />
            <XAxis type="number" {...axisProps} tickFormatter={(v) => `${v}`} />
            <YAxis type="category" dataKey="district" {...axisProps} width={120} />
            <ReferenceLine x={0} stroke="var(--text-muted)" />
            <Tooltip formatter={(v) => `${signed(v, ' pts/yr')}`} />
            <Bar dataKey="velocityPtsPerYear" name="Pts per year" radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {metrics.map((m) => <Cell key={m.districtCode} fill={DISTRICT_COLOR[m.districtCode]} />)}
              <LabelList dataKey="velocityPtsPerYear" position="right" formatter={(v) => signed(v, '')}
                style={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  )
}
