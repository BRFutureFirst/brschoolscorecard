import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ALL, BASELINE, GROUPS, TARGET, WAIVER_YEARS, first, fmt, fmtPct, latestOf, where } from '../lib/format.js'
import { FEEDS, STAGES, SHORT_NAME, schoolList, stageOf } from '../data/feeders.js'
import { change, gap, list } from '../lib/insights.js'
import { useUrlState } from '../lib/urlState.js'
import { CohortChart, FeederPath } from '../components/FeederTracker.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import { Card, Control, DataTable, Stat, axisProps, gridProps, pctAxis, tooltipFmt, waiverBand } from '../components/ui.jsx'

const GRADE_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)']
const TEST_ORDER = ['Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Algebra I', 'Geometry', 'Algebra II']

/** Parent view: one school's results by grade, its trend, its peers and its K-12 path. */
export default function SchoolView({ data }) {
  const schools = schoolList(data.meta.schools)
  const codes = schools.map((s) => s.code)
  const [code, setCode] = useUrlState('school', codes[0], codes)
  const [subject, setSubject] = useUrlState('subject', 'ELA', ['ELA', 'Math', 'Science'])
  const [group, setGroup] = useUrlState('group', ALL, GROUPS)
  const school = schools.find((s) => s.code === code)
  const stage = STAGES.find((s) => s.id === stageOf(code))
  const years = data.meta.years
  const rec = (f) => where(data.proficiency, { districtCode: TARGET, schoolCode: code, ...f })

  // Which tests this school has, for the chosen subject (grade tests and end-of-course tests).
  const tests = TEST_ORDER.filter((t) => rec({ subject, test: t, group }).some((r) => r.rate != null))
  const subjects = ['ELA', 'Math', 'Science'].filter((s) => rec({ subject: s, test: 'All', group: ALL }).length)
  const rows = years.map((y) => {
    const row = { year: y }
    for (const t of tests) row[t] = first(data.proficiency, { districtCode: TARGET, schoolCode: code, subject, test: t, group, year: y })?.rate ?? null
    row['All tested grades'] = first(data.proficiency, { districtCode: TARGET, schoolCode: code, subject, test: 'All', group, year: y })?.rate ?? null
    // State rate for the same grades, weighted by this school's test takers (NJDOE publishes the state rate per grade).
    const gr = tests.map((t) => first(data.proficiency, { districtCode: TARGET, schoolCode: code, subject, test: t, group, year: y }))
      .filter((r) => r?.stateRate != null && r.validScores)
    const w = gr.reduce((a, r) => a + r.validScores, 0)
    row['NJ state, same grades'] = w ? Math.round((gr.reduce((a, r) => a + r.stateRate * r.validScores, 0) / w) * 10) / 10 : null
    return row
  })

  // Sibling schools at the same level (all primaries, both intermediates).
  const siblings = schools.filter((s) => s.stage === school?.stage)
  const sibRows = years.map((y) => {
    const row = { year: y }
    for (const s of siblings) row[SHORT_NAME(s.name)] = first(data.proficiency, { districtCode: TARGET, schoolCode: s.code, subject, test: 'All', group, year: y })?.rate ?? null
    row['NJ state, same grades'] = rows.find((r) => r.year === y)?.['NJ state, same grades'] ?? null
    return row
  })

  // KPI tiles.
  const latestAll = (s) => latestOf(rec({ subject: s, test: 'All', group }).filter((r) => r.rate != null))
  const baseAll = (s) => first(data.proficiency, { districtCode: TARGET, schoolCode: code, subject: s, test: 'All', group, year: BASELINE })
  const abs = latestOf(where(data.absenteeism, { districtCode: TARGET, schoolCode: code, group }).filter((r) => r.rate != null))
  const growth = (s) => latestOf(where(data.growth, { districtCode: TARGET, schoolCode: code, subject: s, grade: 'All', group }).filter((r) => r.msgp != null))
  const staff = latestOf(where(data.staffing, { districtCode: TARGET, schoolCode: code }).filter((r) => r.enrollment))

  // Headlines.
  const last = [...rows].reverse().find((r) => r['All tested grades'] != null)
  const prevSame = last && [...rows].reverse().find((r) => r.year < last.year && !WAIVER_YEARS.includes(r.year) && r['All tested grades'] != null)
  const gradeBits = last ? tests.filter((t) => last[t] != null).map((t) => `${fmtPct(last[t])} in ${t.startsWith('Grade') ? t.toLowerCase() : t}`) : []
  const gradeTake = last ? `In ${last.year}, ${fmtPct(last['All tested grades'])} of ${SHORT_NAME(school.name)} students were proficient in ${subject} (${list(gradeBits)})${
    prevSame ? `, ${change(last['All tested grades'] - prevSame['All tested grades'])} from ${prevSame.year}` : ''}${
    last['NJ state, same grades'] != null ? ` and ${gap(last['All tested grades'] - last['NJ state, same grades'])} the state for the same grades` : ''}.` : null
  const sibLast = last ? siblings.map((s) => ({ s, v: sibRows.find((r) => r.year === last.year)?.[SHORT_NAME(s.name)] })).filter((x) => x.v != null).sort((a, z) => z.v - a.v) : []
  const pos = sibLast.findIndex((x) => x.s.code === code)
  const sibTake = siblings.length > 1 && pos >= 0
    ? `${SHORT_NAME(school.name)} ranked ${pos + 1} of ${sibLast.length} BRRSD ${stage.label.toLowerCase()} schools in ${subject} in ${last.year}${pos > 0 ? `; ${SHORT_NAME(sibLast[0].s.name)} was highest at ${fmtPct(sibLast[0].v)}` : ''}.`
    : last && last['NJ state, same grades'] != null ? `${SHORT_NAME(school.name)} is the district's only ${stage.label.toLowerCase()}; it was ${gap(last['All tested grades'] - last['NJ state, same grades'])} the state for the same grades in ${last.year}.` : null

  const groupRows = GROUPS.map((g) => {
    const v = (s) => latestOf(where(data.proficiency, { districtCode: TARGET, schoolCode: code, subject: s, test: 'All', group: g }).filter((r) => r.rate != null))
    const a = latestOf(where(data.absenteeism, { districtCode: TARGET, schoolCode: code, group: g }).filter((r) => r.rate != null))
    return { group: g, ELA: v('ELA')?.rate ?? null, Math: v('Math')?.rate ?? null, Science: v('Science')?.rate ?? null, absent: a?.rate ?? null, year: v('ELA')?.year ?? a?.year }
  })
  const swd = groupRows[2], all = groupRows[0]
  const groupTake = all.ELA != null && swd.ELA != null
    ? `Students with disabilities were ${fmt(all.ELA - swd.ELA)} points behind all students in ELA${all.Math != null && swd.Math != null ? ` and ${fmt(all.Math - swd.Math)} in Math` : ''} in ${all.year}.` : null

  if (!school) return null
  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>For parents</p>
            <h2 className="text-xl font-semibold mt-0.5">{school.name}</h2>
            <p className="text-sm text-secondary mt-0.5">
              {stage?.label} school, grades {stage?.grades} from 2026-27 (grades {stage?.formerGrades} through 2025-26).
              {staff && <> {Math.round(staff.enrollment).toLocaleString()} students and {fmt(staff.studentTeacherRatio, 0)} students per teacher in {staff.year}.</>}
            </p>
          </div>
          <Control label="School" value={code} onChange={setCode} options={schools.map((s) => ({ value: s.code, label: s.name }))} />
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {subjects.map((s) => {
          const l = latestAll(s), b = baseAll(s)
          const st = l && s === subject ? rows.find((r) => r.year === l.year)?.['NJ state, same grades'] : null
          return <Stat key={s} label={`${s} proficiency · ${l?.year ?? ''}`} value={fmtPct(l?.rate)}
            delta={l && b?.rate != null ? l.rate - b.rate : null} deltaLabel={`vs ${BASELINE}`}
            note={st != null ? `State, same grades: ${fmtPct(st)}` : undefined} />
        })}
        {['ELA', 'Math'].map((s) => growth(s)).filter(Boolean).slice(0, 4 - subjects.length - (abs ? 1 : 0)).map((g) => (
          <Stat key={g.subject} label={`${g.subject} growth · ${g.year}`} term={<MetricTooltip term="SGP"><span className="sr-only">What is mSGP?</span></MetricTooltip>}
            value={fmt(g.msgp)} note={`Median SGP; 50 = typical. State ${fmt(g.stateMsgp ?? 50)}`} />
        ))}
        {abs && <Stat label={`Chronic absenteeism · ${abs.year}`} term={<MetricTooltip term="Chronic Absenteeism"><span className="sr-only">What is chronic absenteeism?</span></MetricTooltip>}
          value={fmtPct(abs.rate)} note={abs.stateRate != null ? `State ${fmtPct(abs.stateRate)} (lower is better)` : 'Lower is better'} />}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
        <Control label="Subject" value={subject} onChange={setSubject} options={subjects} />
        <Control label="Student group" value={group} onChange={setGroup} options={GROUPS} />
      </div>

      <Card id="school-grades" title={`${subject} proficiency by grade: ${SHORT_NAME(school.name)}`}
        subtitle={<>{group}; % <MetricTooltip term="Proficiency">meeting or exceeding expectations</MetricTooltip> on the <MetricTooltip term="NJSLA">NJSLA</MetricTooltip></>}
        takeaway={gradeTake} gaps={['waiver', 'suppressed', 'structure']}
        name={`school_${code}_${subject.toLowerCase()}_by_grade`} rows={rows}
        table={<DataTable rows={rows} columns={[{ key: 'year', label: 'Year' }, ...[...tests, 'All tested grades', 'NJ state, same grades'].map((t) => ({ key: t, label: t, render: fmtPct }))]} />}
        footnote="Each grade line is a different group of students each year, so it shows how that grade is doing, not how one class progressed. To follow one class, see the pathway chart below. The state line weights NJDOE's statewide rate for each grade by this school's number of test takers.">
        {tests.length ? (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={rows} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="year" {...axisProps} />
              <YAxis {...pctAxis} />
              <Tooltip formatter={tooltipFmt} />
              <Legend />
              {waiverBand(years)}
              {tests.map((t, i) => <Line key={t} dataKey={t} stroke={GRADE_COLORS[i % 5]} strokeWidth={2} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />)}
              <Line dataKey="NJ state, same grades" stroke="var(--neutral-series)" strokeDasharray="2 3" strokeWidth={1.75} dot={false} connectNulls={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <p className="text-sm text-muted">No {subject} results for this school and group.</p>}
      </Card>

      <Card id="school-siblings" title={siblings.length > 1 ? `${SHORT_NAME(school.name)} vs. other BRRSD ${stage.label.toLowerCase()} schools` : `${SHORT_NAME(school.name)} vs. the state`}
        subtitle={`${subject}, ${group}; all tested grades combined`} takeaway={sibTake} gaps={['waiver']}
        name={`school_${code}_${subject.toLowerCase()}_vs_siblings`} rows={sibRows}
        table={<DataTable rows={sibRows} columns={[{ key: 'year', label: 'Year' }, ...[...siblings.map((s) => SHORT_NAME(s.name)), 'NJ state, same grades'].map((k) => ({ key: k, label: k, render: fmtPct }))]} />}
        footnote={siblings.length > 1 ? 'Gray lines are the other schools at the same level. Schools serve different neighborhoods, so differences partly reflect who attends, not only teaching.' : undefined}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={sibRows} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...pctAxis} />
            <Tooltip formatter={tooltipFmt} />
            <Legend />
            {waiverBand(years)}
            {siblings.filter((s) => s.code !== code).map((s) => (
              <Line key={s.code} dataKey={SHORT_NAME(s.name)} stroke="var(--neutral-series)" strokeOpacity={0.55} strokeWidth={1.25} dot={false} legendType="none" connectNulls={false} isAnimationActive={false} />
            ))}
            <Line dataKey={SHORT_NAME(school.name)} stroke="var(--series-1)" strokeWidth={3} dot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
            <Line dataKey="NJ state, same grades" stroke="var(--text-primary)" strokeDasharray="2 3" strokeWidth={1.75} dot={false} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card id="school-groups" title={`Student groups at ${SHORT_NAME(school.name)}`} subtitle="Latest year; % proficient and chronic absenteeism"
        takeaway={groupTake} gaps={['suppressed']} name={`school_${code}_groups`} rows={groupRows}>
        <div className="overflow-x-auto">
          <DataTable rows={groupRows} columns={[{ key: 'group', label: 'Group' },
            ...subjects.map((s) => ({ key: s, label: s, render: fmtPct })),
            { key: 'absent', label: 'Chronic absenteeism', render: fmtPct }, { key: 'year', label: 'Year' }]} />
        </div>
      </Card>

      <Card id="school-pathway" title="K-12 pathway" subtitle="Where students from this school go next (pick a primary or intermediate school to switch)"
        takeaway={stage.id === 'primary' || stage.id === 'intermediate'
          ? `${SHORT_NAME(school.name)} students continue to ${stage.id === 'primary' ? `${SHORT_NAME(data.meta.schools[`${TARGET}-${FEEDS[code]}`] ?? '')}, then ` : ''}Bridgewater-Raritan Middle School and Bridgewater-Raritan High School.`
          : `Every BRRSD student attends Bridgewater-Raritan Middle School and Bridgewater-Raritan High School.`}>
        <FeederPath data={data} active={stage.id === 'primary' || stage.id === 'intermediate' ? code : null} onSelect={setCode} />
      </Card>

      {(stage.id === 'primary' || stage.id === 'intermediate') && (
        <CohortChart data={data} active={code} subject={subject === 'Science' ? 'ELA' : subject} setSubject={setSubject} />
      )}
    </div>
  )
}
