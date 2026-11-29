import { useMemo } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ALL, TARGET, fmtPct, latestOf, where } from '../lib/format.js'
import { FEEDS, HIGH, INTERMEDIATES, MIDDLE, SHORT_NAME, STAGES, pathFor, schoolList } from '../data/feeders.js'
import { change, list } from '../lib/insights.js'
import { Card, DataTable, axisProps, gridProps, pctAxis, tooltipFmt } from './ui.jsx'

const latestRate = (data, code, subject) => latestOf(where(data.proficiency, { districtCode: TARGET, schoolCode: code, subject, test: 'All', group: ALL }))

/**
 * K-12 pathway: primary → intermediate → BRMS → BRHS. Selecting a primary or
 * intermediate school highlights the path through it.
 */
export function FeederPath({ data, active, onSelect }) {
  const schools = schoolList(data.meta.schools)
  const byStage = (id) => schools.filter((s) => s.stage === id)
  const path = active ? pathFor(active) : null
  const inPath = (code, stage) => !path || path[stage]?.includes(code)
  return (
    <div>
      <ol className="grid md:grid-cols-4 gap-3 md:gap-4" aria-label="Feeder pathway, kindergarten to grade 12">
        {STAGES.map((st, i) => (
          <li key={st.id} className="relative">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1.5 flex items-baseline justify-between">
              <span>{st.label}</span><span className="tabular normal-case font-medium">Grades {st.grades}</span>
            </div>
            <div className={`grid gap-1.5 ${st.id === 'primary' ? 'grid-cols-2 md:grid-cols-1' : ''}`}>
              {byStage(st.id).map((s) => {
                const ela = latestRate(data, s.code, 'ELA'), math = latestRate(data, s.code, 'Math')
                const on = path && inPath(s.code, st.id)
                const selectable = onSelect && (FEEDS[s.code] || INTERMEDIATES.includes(s.code))
                const Tag = selectable ? 'button' : 'div'
                return (
                  <Tag key={s.code} type={selectable ? 'button' : undefined} className="feeder-node" data-on={on ? 'true' : undefined}
                    data-dim={path && !on ? 'true' : undefined} aria-pressed={selectable ? s.code === active : undefined}
                    onClick={selectable ? () => onSelect(s.code) : undefined}>
                    <div className="text-sm font-semibold leading-tight">{SHORT_NAME(s.name)}</div>
                    <div className="text-xs text-secondary tabular mt-0.5">
                      ELA {fmtPct(ela?.rate)} · Math {fmtPct(math?.rate)}
                    </div>
                    {st.id === 'intermediate' && (
                      <div className="text-[11px] text-muted mt-0.5">From {list(Object.keys(FEEDS).filter((p) => FEEDS[p] === s.code)
                        .map((p) => SHORT_NAME(data.meta.schools[`${TARGET}-${p}`] ?? p)))}</div>
                    )}
                  </Tag>
                )
              })}
            </div>
            {i < STAGES.length - 1 && <div aria-hidden="true" className="md:hidden text-center text-muted mt-2">↓</div>}
            {i < STAGES.length - 1 && <div aria-hidden="true" className="hidden md:block absolute top-1/2 -right-3.5 text-muted">→</div>}
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted mt-3 leading-relaxed">
        Grades shown are the 2026-27 arrangement (primaries K-3, intermediates 4-5, BRMS 6-8). Test results shown are each school's
        latest ({latestRate(data, MIDDLE, 'ELA')?.year ?? 'latest year'}), when primaries served K-4, intermediates 5-6 and BRMS 7-8.
        Feeder assignments depend on your address; confirm yours with the district.
      </p>
    </div>
  )
}

// Which schools served each tested grade before 2026-27 (the years NJDOE results cover).
function stageForGrade(path, g) {
  if (g <= 4) return path.primary
  if (g <= 6) return path.intermediate
  if (g <= 8) return [MIDDLE]
  return [HIGH]
}
const BANDS = [['Grade 3', 'Grade 4', 'Primary'], ['Grade 5', 'Grade 6', 'Intermediate'], ['Grade 7', 'Grade 8', 'BRMS'], ['Grade 9', 'Grade 10', 'BRHS']]
const COHORT_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)']

/**
 * Follow a class through its schools: each line is one class (by the year it took the
 * grade 3 test), plotted at the school that taught each grade along this path.
 */
export function CohortChart({ data, active, subject = 'ELA', setSubject }) {
  const path = pathFor(active) ?? { primary: Object.keys(FEEDS), intermediate: INTERMEDIATES }
  const pathName = active ? list([...path.primary.map((c) => SHORT_NAME(data.meta.schools[`${TARGET}-${c}`] ?? c))].slice(0, 3)) : 'all BRRSD schools'
  const maxGrade = subject === 'Math' ? 8 : 10
  const grades = Array.from({ length: maxGrade - 2 }, (_, i) => i + 3)
  const years = data.meta.years
  const { rows, cohorts } = useMemo(() => {
    // Weighted rate for grade g in year y across the schools serving that grade on this path.
    const rate = (g, y) => {
      const recs = stageForGrade(path, g).map((c) => where(data.proficiency, { districtCode: TARGET, schoolCode: c, subject, test: `Grade ${g}`, group: ALL, year: y })[0])
        .filter((r) => r?.rate != null)
      if (!recs.length) return null
      const w = recs.reduce((a, r) => a + (r.validScores ?? 0), 0)
      return w ? Math.round((recs.reduce((a, r) => a + r.rate * (r.validScores ?? 0), 0) / w) * 10) / 10 : recs[0].rate
    }
    const yearAt = (start, g) => {
      const y0 = Number(start.slice(0, 4)) + (g - 3)
      return `${y0}-${String(y0 + 1).slice(2)}`
    }
    const starts = years.filter((y) => rate(3, y) != null)
    const all = starts.map((s) => {
      const pts = grades.map((g) => (years.includes(yearAt(s, g)) ? rate(g, yearAt(s, g)) : null))
      return { start: s, cls: Number(s.slice(0, 4)) + 10, pts }
    }).filter((c) => c.pts.filter((v) => v != null).length >= 2)
    const picked = all.slice(-4)
    return {
      cohorts: picked,
      rows: grades.map((g, i) => ({ grade: `Grade ${g}`, ...Object.fromEntries(picked.map((c) => [`Class of ${c.cls}`, c.pts[i]])) })),
    }
  }, [data, active, subject]) // eslint-disable-line react-hooks/exhaustive-deps

  const best = [...cohorts].reverse().find((c) => c.pts.filter((v) => v != null).length >= 3) ?? cohorts[cohorts.length - 1]
  let take = null
  if (best) {
    const idx = best.pts.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
    const a = idx[0], z = idx[idx.length - 1]
    const d = best.pts[z] - best.pts[a]
    take = `The class of ${best.cls} went from ${fmtPct(best.pts[a])} proficient in ${subject} in grade ${grades[a]} to ${fmtPct(best.pts[z])} in grade ${grades[z]} (${change(d)}).`
  }
  return (
    <Card id="feeder-cohorts" title={`Follow a class through ${active ? 'this pathway' : 'BRRSD'}: ${subject}`}
      subtitle={`Each line is one class, by graduation year. Points are the share proficient at the school that taught each grade (${pathName}${active && path.primary.length > 3 ? ' and others' : ''}).`}
      takeaway={take} gaps={['waiver', 'structure']}
      name={`feeder_cohorts_${active ?? 'district'}_${subject.toLowerCase()}`} rows={rows}
      table={<DataTable rows={rows} mobile="rows" columns={[{ key: 'grade', label: 'Grade' }, ...cohorts.map((c) => ({ key: `Class of ${c.cls}`, label: `Class of ${c.cls}`, render: fmtPct }))]} />}
      footnote="Classes are matched by grade and year (grade 3 in one year, grade 4 the next, and so on), so students who move in or out change the group a little. Where several primary schools feed one intermediate, their results are combined, weighted by test takers. Algebra I replaces the grade-level math test for some middle schoolers, so Math stops at grade 8.">
      {setSubject && (
        <div className="mb-3 flex gap-2" role="group" aria-label="Subject">
          {['ELA', 'Math'].map((s) => <button key={s} type="button" className="bench-chip" aria-pressed={subject === s} onClick={() => setSubject(s)}>{s}</button>)}
        </div>
      )}
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={rows} margin={{ top: 22, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          {BANDS.filter(([a]) => rows.some((r) => r.grade === a)).map(([a, b, label], i) => (
            <ReferenceArea key={label} x1={a} x2={rows.some((r) => r.grade === b) ? b : a} fill={i % 2 ? 'var(--band)' : 'transparent'} stroke="none"
              label={{ value: label, position: 'insideTop', fill: 'var(--text-muted)', fontSize: 11 }} ifOverflow="extendDomain" />
          ))}
          <XAxis dataKey="grade" {...axisProps} tickFormatter={(g) => g.replace('Grade ', 'Gr ')} />
          <YAxis {...pctAxis} />
          <Tooltip formatter={tooltipFmt} />
          <Legend />
          {cohorts.map((c, i) => (
            <Line key={c.cls} dataKey={`Class of ${c.cls}`} stroke={COHORT_COLORS[(i + 4 - cohorts.length) % 4]} strokeWidth={i === cohorts.length - 1 ? 3 : 2}
              dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </Card>
  )
}

