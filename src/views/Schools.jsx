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
import { goTo, hrefFor, useUrlState } from '../lib/urlState.js'
import { BenchmarkToggle, benchLines, benchRefs, useBenchmarks } from '../components/BenchmarkToggle.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import {
  Card, Control, DataTable, Sparkline, DownloadButtons, PeerBars, Stat, axisProps, gridProps, pctAxis, tooltipFmt, waiverBand,
} from '../components/ui.jsx'

/* ------------------------------------------------------------------------- */
/* View 4: School-by-school & Algebra I                                       */
/* ------------------------------------------------------------------------- */
// Diverging scale around a goal: red = below it, neutral = at it, green = above it.
// The number is always printed in the cell, so color is never the only cue.
const DIV_STEPS = ['--div-n3', '--div-n2', '--div-n1', '--div-0', '--div-p1', '--div-p2', '--div-p3']
const DIV_EDGES = [-15, -7.5, -2.5, 2.5, 7.5, 15]
const DIV_LABELS = ['15+ below', '7.5-15 below', '2.5-7.5 below', 'within 2.5', '2.5-7.5 above', '7.5-15 above', '15+ above']
function divStyle(gap) {
  if (gap == null) return {}
  let i = 0
  while (i < DIV_EDGES.length && gap >= DIV_EDGES[i]) i++
  return { background: `var(${DIV_STEPS[i]})`, color: i === 0 || i === 6 ? 'var(--div-ink-strong)' : 'var(--div-ink)' }
}
function DivLegend({ goal }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted mb-3" aria-label={`Color key: points relative to the ${goal}`}>
      <span>Points vs. {goal}:</span>
      {DIV_STEPS.map((v, i) => (
        <span key={v} className="inline-flex items-center gap-1">
          <span className="inline-block w-3.5 h-3.5 rounded-sm" style={{ background: `var(${v})`, border: '1px solid var(--border)' }} />{DIV_LABELS[i]}
        </span>
      ))}
    </div>
  )
}

export default function Schools({ data }) {
  const schools = data.meta.schools
  const [subject, setSubject] = useUrlState('subject', 'ELA', ['ELA', 'Math', 'Science'])
  const [group, setGroup] = useUrlState('group', ALL, GROUPS)
  const [goal, setGoal] = useUrlState('goal', 'top20', ['top20', 'state'])
  const bench = useBench(data)
  const topN = data.meta.benchmarks?.topN ?? 20
  // Goal for a year: the Top-20 district cutoff (K-12 districts), else NJDOE's state rate.
  const goalOf = (y, stateRate) => (goal === 'top20' ? bench(y, SUBJECT_METRIC[subject], group)?.top20 ?? stateRate ?? null : stateRate ?? null)
  const stateFallback = (y) => goal === 'top20' && !bench(y, SUBJECT_METRIC[subject], group)
  const goalLabel = goal === 'top20' ? `Top ${topN} district cutoff` : 'state average'
  const years = data.meta.years.filter((y) => !WAIVER_YEARS.includes(y))
  const codeOf = (k) => k.split('-').pop()
  const schoolList = Object.entries(schools).sort((a, b) => a[1].localeCompare(b[1]))

  const matrix = schoolList.map(([key, sname]) => {
    const row = { school: sname, schoolCode: codeOf(key) }
    for (const y of years) {
      const r = first(data.proficiency, { year: y, districtCode: TARGET, schoolCode: codeOf(key), subject, test: 'All', group })
      row[y] = r?.rate ?? null
      row[`${y} goal`] = goalOf(y, r?.stateRate)
    }
    const ab = where(data.absenteeism, { districtCode: TARGET, schoolCode: codeOf(key), group: ALL }).sort((a, b) => a.year.localeCompare(b.year)).pop()
    row.chronicAbsenteeism = ab?.rate ?? null
    row.chronicAbsenteeismYear = ab?.year ?? null
    return row
  }).filter((r) => years.some((y) => r[y] != null) || r.chronicAbsenteeism != null)
  const shownYears = years.filter((y) => matrix.some((r) => r[y] != null))
  const districtRec = (y) => first(data.proficiency, { year: y, districtCode: TARGET, schoolCode: null, subject, test: 'All', group })
  const district = Object.fromEntries(shownYears.map((y) => [y, districtRec(y)?.rate ?? null]))
  const districtGoal = Object.fromEntries(shownYears.map((y) => [y, goalOf(y, districtRec(y)?.stateRate)]))

  // Algebra I
  // Charts keep the waiver years (as gaps); the heat table drops them.
  const chartYears = data.meta.years
  const alg = chartYears.map((y) => {
    const row = { year: y }
    for (const g of GROUPS) row[g] = first(data.proficiency, { year: y, districtCode: TARGET, schoolCode: null, subject: 'Math', test: 'Algebra I', group: g })?.rate ?? null
    row['State (all)'] = first(data.proficiency, { year: y, districtCode: TARGET, schoolCode: null, subject: 'Math', test: 'Algebra I', group: ALL })?.stateRate ?? null
    return row
  })
  const districts = orderedDistricts(data.meta)
  const name = (d) => data.meta.districts[d].short
  const mid = chartYears.map((y) => {
    const row = { year: y }
    for (const d of districts) {
      if (data.meta.districts[d].grades === '09-12') continue
      row[name(d)] = first(data.proficiency, { year: y, districtCode: d, schoolCode: null, subject: 'Math', test: 'Grades 5-8', group })?.rate ?? null
    }
    return row
  })
  const algRaw = where(data.proficiency, { districtCode: TARGET, test: 'Algebra I' })

  // Plain-English headlines.
  const ly = [...shownYears].reverse().find((y) => matrix.some((r) => r[y] != null))
  const inYear = matrix.filter((r) => r[ly] != null).map((r) => ({ ...r, v: r[ly], g: r[`${ly} goal`] }))
  const above = inYear.filter((r) => r.g != null && r.v >= r.g)
  const { top: hi, bottom: lo } = extremes(inYear)
  const matrixTake = ly && inYear.length ? `In ${ly}, ${above.length} of ${inYear.length} schools ${inYear.some((r) => r.g != null) ? `matched or beat the ${goalLabel} in ${subject}` : `reported ${subject} results`}; ${hi.school} was highest at ${fmtPct(hi.v)} and ${lo.school} lowest at ${fmtPct(lo.v)}.` : null
  const al = lastPoint(alg.map((r) => ({ year: r.year, v: r[ALL], st: r['State (all)'] })))
  const algTake = al ? `In ${al.year}, ${fmtPct(al.v)} of BRRSD Algebra I test takers were proficient${al.st != null ? `, ${gap(al.v - al.st)} the state's ${fmtPct(al.st)}` : ''}.` : null
  const k12Names = districts.filter((d) => isK12(data.meta, d)).map(name)
  const ml = [...mid].reverse().find((r) => r[name(TARGET)] != null)
  const midRank = ml ? 1 + k12Names.filter((n) => (ml[n] ?? -1) > ml[name(TARGET)]).length : null
  const midTake = ml ? `In ${ml.year}, ${fmtPct(ml[name(TARGET)])} of BRRSD grade 5-8 students were proficient on grade-level math, #${midRank} of ${k12Names.filter((n) => ml[n] != null).length} K-12 neighbors.` : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4">
        <Control label="Subject" value={subject} onChange={setSubject} options={['ELA', 'Math', 'Science']} />
        <Control label="Student group" value={group} onChange={setGroup} options={GROUPS} />
        <Control label="Color against" value={goal} onChange={setGoal}
          options={[{ value: 'top20', label: `Top ${topN} district cutoff` }, { value: 'state', label: 'State average' }]} />
      </div>
      <Card id="schools-matrix" takeaway={matrixTake} gaps={['waiver', 'suppressed']} title={`School-by-school ${subject} proficiency`} subtitle={`${group}; % meeting or exceeding expectations. Each cell is colored by how far it sits from the ${goalLabel} for that year.`}
        name={`schools_${subject.toLowerCase()}_${group.replace(/\s+/g, '_').toLowerCase()}`} rows={matrix}
        footnote={goal === 'top20'
          ? `The Top ${topN} cutoff is the districtwide ${subject} rate of the ${topN}th-best NJ K-12 district (all tested grades), a stretch goal for each school. Years marked * have no statewide ranking (or none for this group), so they're compared with the state average where NJDOE published one; 2014-15 and 2015-16 files have no all-grades state rate, so those columns are left uncolored. "–" = not tested or suppressed (n<10).`
          : 'Compared with NJDOE\'s statewide rate for the same school year and group. "–" = not tested or suppressed (n<10).'}>
        <DivLegend goal={goalLabel} />
        <div className="md:hidden grid gap-2">
          {matrix.map((r) => {
            const ys = shownYears.filter((y) => r[y] != null)
            const z = ys[ys.length - 1], a = ys[0]
            const g = z && r[`${z} goal`] != null ? r[z] - r[`${z} goal`] : null
            return (
              <a key={r.schoolCode} className="summary-card" href={hrefFor('school', { school: r.schoolCode, subject })}
                onClick={(e) => { e.preventDefault(); goTo('school', { school: r.schoolCode, subject }) }} style={{ color: 'inherit', textDecoration: 'none' }}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{r.school}</div>
                  {z ? <div className="text-xs text-secondary tabular flex flex-wrap items-center gap-x-2">
                    <span className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>{fmtPct(r[z])}</span>
                    <span>{z}</span>
                    {g != null && <span className="rounded px-1.5" style={divStyle(g)}>{signed(g)} vs goal</span>}
                    {a !== z && <span>{signed(r[z] - r[a])} since {a}</span>}
                  </div> : <div className="text-xs text-muted">No {subject} results</div>}
                </div>
                <Sparkline values={shownYears.map((y) => r[y])} label={`${r.school} ${subject} trend`} />
              </a>
            )
          })}
        </div>
        <div className="overflow-x-auto hidden md:block">
          <table className="data-table tabular">
            <thead>
              <tr>
                <th scope="col">School</th>
                {shownYears.map((y) => <th key={y} scope="col" title={stateFallback(y) ? 'Colored against the state average' : undefined}>{y}{stateFallback(y) ? '*' : ''}</th>)}
                <th scope="col">Chronic absent.</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((r) => (
                <tr key={r.schoolCode}>
                  <td className="whitespace-nowrap"><a className="underline decoration-dotted underline-offset-2" href={hrefFor('school', { school: r.schoolCode, subject })}
                    onClick={(e) => { e.preventDefault(); goTo('school', { school: r.schoolCode, subject }) }}>{r.school}</a></td>
                  {shownYears.map((y) => (
                    <td key={y} title={`${r.school} · ${y}: ${fmtPct(r[y])}${r[`${y} goal`] != null ? ` (goal ${fmtPct(r[`${y} goal`])}, ${signed(r[y] - r[`${y} goal`])})` : ''}`}
                      style={divStyle(r[y] != null && r[`${y} goal`] != null ? r[y] - r[`${y} goal`] : null)}>
                      {fmt(r[y], 0)}
                    </td>
                  ))}
                  <td title={r.chronicAbsenteeismYear ?? ''}>{fmtPct(r.chronicAbsenteeism)}</td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold">District</td>
                {shownYears.map((y) => (
                  <td key={y} className="font-semibold" style={divStyle(district[y] != null && districtGoal[y] != null ? district[y] - districtGoal[y] : null)}>
                    {fmt(district[y], 0)}</td>))}
              </tr>
              <tr>
                <td className="text-muted">Goal ({goal === 'top20' ? `Top ${topN}` : 'state'})</td>
                {shownYears.map((y) => <td key={y} className="text-muted">{fmt(districtGoal[y], 0)}</td>)}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card id="schools-algebra1" takeaway={algTake} gaps={['waiver', 'suppressed']} title="Algebra I proficiency by student group" subtitle="Bridgewater-Raritan, all grades taking the Algebra I end-of-course test"
        name="brrsd_algebra1" rows={algRaw}
        table={<DataTable rows={alg} columns={[{ key: 'year', label: 'Year' }, ...GROUPS.map((g) => ({ key: g, label: g, render: fmtPct })),
          { key: 'State (all)', label: 'State', render: fmtPct }]} />}
        footnote="Algebra I is taken by advanced 7th/8th graders as well as high-school students, so year-to-year changes can reflect who sits the test (e.g., course-placement policy) as much as instruction.">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={alg} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...pctAxis} />
            <Tooltip formatter={tooltipFmt} />
            <Legend />
            {waiverBand(chartYears)}
            {GROUPS.map((g) => <Line key={g} dataKey={g} stroke={GROUP_COLOR[g]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />)}
            <Line dataKey="State (all)" stroke="var(--neutral-series)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <Card id="schools-math58" takeaway={midTake} gaps={['waiver']} title="Grades 5-8 Math (weighted) vs. neighbors" subtitle={`${group}; grade-level math tests 5-8 combined, weighted by test takers`}
        name="grades5to8_math" rows={mid}
        table={<DataTable rows={mid} columns={[{ key: 'year', label: 'Year' }, ...districts.filter((d) => data.meta.districts[d].grades !== '09-12').map((d) => ({ key: name(d), label: name(d), render: fmtPct }))]} />}
        footnote="Students who take Algebra I in middle school are excluded from the grade-level test, which lowers grade 7-8 rates in districts that accelerate many students.">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={mid} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...pctAxis} />
            <Tooltip formatter={tooltipFmt} />
            <Legend />
            {waiverBand(chartYears)}
            {districts.filter((d) => data.meta.districts[d].grades !== '09-12').map((d) => (
              <Line key={d} dataKey={name(d)} stroke={DISTRICT_COLOR[d]} strokeWidth={d === TARGET ? 3 : 2} dot={{ r: 4 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  )
}
