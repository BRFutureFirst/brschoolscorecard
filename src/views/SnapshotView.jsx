import { ALL, TARGET, fmt, fmtPct, isK12, latestOf, money, orderedDistricts, where } from '../lib/format.js'
import { PROF_BENCH, benchFmt, benchLabel, useBench, useMetricValue, useProfRef, useSpendRef } from '../lib/benchmarks.js'
import { list } from '../lib/insights.js'
import { goTo, hrefFor, useUrlState } from '../lib/urlState.js'
import { FEEDS, INTERMEDIATES } from '../data/feeders.js'
import { BenchmarkToggle, benchRefs, useBenchmarks } from '../components/BenchmarkToggle.jsx'
import { CohortChart, FeederPath } from '../components/FeederTracker.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import { Card, DataTable, PeerBars, Stat } from '../components/ui.jsx'

const COMPARE = ['ela', 'math', 'science', 'msgpEla', 'msgpMath', 'grad4', 'satTotal', 'apScore3', 'absenteeism']
const PATH_CODES = [...Object.keys(FEEDS), ...INTERMEDIATES]

/** New-family view: a one-page district snapshot and the K-12 feeder pathway. */
export default function SnapshotView({ data }) {
  const bm = data.meta.benchmarks
  const bench = useBench(data)
  const get = useMetricValue(data)
  const ref = useProfRef(data)
  const sref = useSpendRef(data)
  const [selected] = useBenchmarks(PROF_BENCH)
  const [path, setPath] = useUrlState('path', '', ['', ...PATH_CODES])
  const [subject, setSubject] = useUrlState('subject', 'ELA', ['ELA', 'Math'])
  const latestYear = (m) => [...(bm?.years ?? [])].reverse().find((y) => get(m, y, TARGET, ALL) != null)
  const f = (m) => benchFmt(bm, m)
  const k12 = orderedDistricts(data.meta).filter((d) => isK12(data.meta, d))

  const staff = latestOf(where(data.staffing, { districtCode: TARGET, schoolCode: null }).filter((r) => r.enrollment))
  const nSchools = Object.keys(data.meta.schools ?? {}).length
  const costYear = data.meta.spending?.latestActualYear
  const cost = sref.val(costYear, TARGET, 'budgetaryCost', false)

  const rows = COMPARE.filter((m) => bm?.metrics?.[m] && latestYear(m)).map((m) => {
    const y = latestYear(m), b = bench(y, m, ALL)
    const v = get(m, y, TARGET, ALL)
    return {
      metric: m, label: bm.metrics[m].label, year: y, brrsd: v, rank: b?.ranks?.[TARGET] ?? null, n: b?.n ?? null,
      somerset: b?.somerset ?? null, state: get.state(m, y, ALL), top20: b?.top20 ?? null, higher: bm.metrics[m].higherIsBetter,
    }
  })
  const better = (r, k) => (r.brrsd == null || r[k] == null ? null : r.higher ? r.brrsd >= r[k] : r.brrsd <= r[k])
  const beatS = rows.filter((r) => better(r, 'somerset') != null)
  const beatSt = rows.filter((r) => better(r, 'state') != null)
  const inTop = rows.filter((r) => r.rank != null && r.rank <= (bm?.topN ?? 20))
  const compareTake = rows.length ? `BRRSD beats the Somerset County average on ${beatS.filter((r) => better(r, 'somerset')).length} of ${beatS.length} measures and the state average on ${beatSt.filter((r) => better(r, 'state')).length} of ${beatSt.length}${inTop.length ? `, and ranks in New Jersey's Top ${bm.topN} on ${list(inTop.map((r) => r.label))}` : ''}.` : null

  const subjYear = latestYear('ela')
  const barsTake = (() => {
    const lead = selected[0]
    if (!lead) return null
    const parts = ['ela', 'math', 'science'].map((m) => [m, get(m, subjYear, TARGET, ALL), ref(lead, m, subjYear, ALL)]).filter(([, v, r]) => v != null && r != null)
    const ahead = parts.filter(([, v, r]) => v >= r).map(([m]) => bm.metrics[m].label.replace(' proficiency', ''))
    const behind = parts.filter(([, v, r]) => v < r).map(([m]) => bm.metrics[m].label.replace(' proficiency', ''))
    const label = benchLabel(lead)
    return `In ${subjYear}, BRRSD was ${ahead.length ? `at or above the ${label} in ${list(ahead)}` : ''}${ahead.length && behind.length ? ` and below it in ${list(behind)}` : behind.length ? `below the ${label} in ${list(behind)}` : ''}.`
  })()

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-5 text-sm text-secondary leading-relaxed">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>For new families</p>
        <h2 className="text-xl font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>Bridgewater-Raritan at a glance</h2>
        <p className="mt-1 max-w-3xl">
          Bridgewater-Raritan Regional serves Bridgewater Township and Raritan Borough in Somerset County: {nSchools} schools from
          kindergarten through grade 12, with every student attending the same middle and high school. Below is how the district
          compares with Somerset County, the state and New Jersey's top districts, and how children move from school to school.
        </p>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`Students · ${staff?.year ?? ''}`} value={staff ? Math.round(staff.enrollment).toLocaleString() : '–'}
          note={staff?.studentTeacherRatio ? `${fmt(staff.studentTeacherRatio, 0)} students per teacher` : undefined} />
        {['grad4', 'satTotal'].filter((m) => latestYear(m)).map((m) => {
          const y = latestYear(m)
          return <Stat key={m} label={`${bm.metrics[m].label} · ${y}`} value={f(m)(get(m, y, TARGET, ALL))}
            note={list([bench(y, m, ALL)?.somerset != null && `Somerset ${f(m)(bench(y, m, ALL).somerset)}`, get.state(m, y, ALL) != null && `State ${f(m)(get.state(m, y, ALL))}`])} />
        })}
        <Stat label={`Cost per pupil · ${costYear ?? ''}`} term={<MetricTooltip term="Budgetary Cost Per Pupil"><span className="sr-only">What is cost per pupil?</span></MetricTooltip>}
          value={money(cost)} neutral
          note={list([sref('somerset', costYear, 'budgetaryCost', false) != null && `Somerset ${money(sref('somerset', costYear, 'budgetaryCost', false))}`,
            sref('state', costYear, 'budgetaryCost', false) != null && `State ${money(sref('state', costYear, 'budgetaryCost', false))}`])} />
      </div>

      <Card id="snapshot-compare" title="How BRRSD compares" subtitle="Latest year for each measure, all students"
        takeaway={compareTake} gaps={['suppressed']} name="snapshot_compare" rows={rows.map(({ metric, higher, ...r }) => r)}
        footnote={`Rank is among ${bm?.universes?.k12 ?? 'NJ K-12 districts'} (high-school measures rank every district with a high school); 1 = best. Chronic absenteeism: lower is better.`}>
        <div className="overflow-x-auto">
          <DataTable rows={rows} columns={[
            { key: 'label', label: 'Measure', render: (v, r) => (
              <span>{v}{r.metric.startsWith('msgp') && <> <MetricTooltip term="SGP"><span className="sr-only">What is mSGP?</span></MetricTooltip></>}
                {r.metric === 'absenteeism' && <> <MetricTooltip term="Chronic Absenteeism"><span className="sr-only">What is chronic absenteeism?</span></MetricTooltip></>}</span>) },
            { key: 'brrsd', label: 'BRRSD', render: (v, r) => <strong>{f(r.metric)(v)}</strong> },
            { key: 'rank', label: 'NJ rank', render: (v, r) => (v == null ? '–' : `${v} of ${r.n}`) },
            { key: 'somerset', label: 'Somerset avg', render: (v, r) => f(r.metric)(v) },
            { key: 'state', label: 'NJ state', render: (v, r) => f(r.metric)(v) },
            { key: 'top20', label: `Top ${bm?.topN ?? 20} cutoff`, render: (v, r) => f(r.metric)(v) },
            { key: 'year', label: 'Year' },
          ]} />
        </div>
      </Card>

      <div className="flex flex-wrap gap-x-5 gap-y-3 items-center"><BenchmarkToggle /></div>
      <Card id="snapshot-subjects" title={`Test results vs. neighbors · ${subjYear}`} subtitle="All students; % proficient. Dashed lines are the comparisons you picked."
        takeaway={barsTake} name={`snapshot_subjects_${subjYear}`}
        rows={['ela', 'math', 'science'].flatMap((m) => k12.map((d) => ({ year: subjYear, measure: bm.metrics[m].label, district: data.meta.districts[d].short, value: get(m, subjYear, d, ALL) })))}>
        <div className="grid sm:grid-cols-3 gap-3">
          {['ela', 'math', 'science'].map((m) => (
            <PeerBars key={m} title={bm.metrics[m].label} format={f(m)}
              rows={k12.map((d) => ({ district: data.meta.districts[d].short, code: d, v: get(m, subjYear, d, ALL) }))}
              refs={benchRefs(selected, (k) => ref(k, m, subjYear, ALL))} />
          ))}
        </div>
      </Card>

      <Card id="snapshot-pathway" title="From kindergarten to graduation"
        subtitle="Pick a primary or intermediate school to highlight its path"
        takeaway={`Seven primary schools feed two intermediate schools, and all students then attend Bridgewater-Raritan Middle School and High School.`}
        footnote={<>School assignments are by home address. To confirm yours, contact the district's registration office (<a className="underline" href="https://www.brrsd.org" target="_blank" rel="noreferrer">brrsd.org</a>). For one school's details, open <a className="underline" href={hrefFor('school', { school: path || undefined })}
          onClick={(e) => { e.preventDefault(); goTo('school', path ? { school: path } : {}) }}>My Child's School</a>.</>}>
        <FeederPath data={data} active={path || null} onSelect={(c) => setPath(c === path ? '' : c)} />
      </Card>

      <CohortChart data={data} active={path || null} subject={subject} setSubject={setSubject} />
    </div>
  )
}
