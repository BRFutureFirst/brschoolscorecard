import { useEffect, useState } from 'react'
import MethodologyDrawer from './components/MethodologyDrawer.jsx'
import { ToastHost } from './components/Toast.jsx'
import { schoolList } from './data/feeders.js'
import { applyHeadMeta, metaFor } from './lib/seo.js'
import { goTo, hrefFor, migrateLegacyHash, useUrlState, useView } from './lib/urlState.js'
import Achievement from './views/Achievement.jsx'
import Budget from './views/Budget.jsx'
import FiscalView from './views/FiscalView.jsx'
import Growth from './views/Growth.jsx'
import Overview from './views/Overview.jsx'
import Recovery from './views/Recovery.jsx'
import SchoolView from './views/SchoolView.jsx'
import Schools from './views/Schools.jsx'
import SnapshotView from './views/SnapshotView.jsx'
import Spending from './views/Spending.jsx'

// Persona views first (for parents, taxpayers and new families), then the full data views.
const PERSONA_TABS = [
  { id: 'school', label: "My Child's School" },
  { id: 'fiscal', label: 'Taxpayer View' },
  { id: 'snapshot', label: 'Moving Here?' },
]
const DATA_TABS = [
  { id: 'achievement', label: 'Top 20 Goal' },
  { id: 'recovery', label: 'Neighbor Recovery' },
  { id: 'growth', label: 'Growth (mSGP)' },
  { id: 'schools', label: 'Schools & Algebra I' },
  { id: 'budget', label: 'Budget & Staffing' },
  { id: 'spending', label: 'Spending vs. Peers' },
]
const VIEW_IDS = ['overview', ...PERSONA_TABS.map((t) => t.id), ...DATA_TABS.map((t) => t.id)]
if (typeof window !== 'undefined') migrateLegacyHash(VIEW_IDS)

/* ------------------------------------------------------------------------- */
/* App shell                                                                  */
/* ------------------------------------------------------------------------- */
export default function App() {
  const [data, setData] = useState(null)
  const [fiscal, setFiscal] = useState(null)
  const [error, setError] = useState(null)
  const tab = useView(VIEW_IDS)
  const [schoolParam] = useUrlState('school', null)

  // Per-view title, description and canonical URL for search engines and link previews.
  useEffect(() => {
    // Matches functions/index.js: a school is named only when ?school= is a real school code.
    const schools = data ? schoolList(data.meta.schools) : []
    const school = tab === 'school' ? schools.find((s) => s.code === schoolParam) : null
    applyHeadMeta(metaFor(tab, { school: school?.code, schoolName: school?.name }))
  }, [tab, schoolParam, data])

  useEffect(() => {
    fetch('/data/brrsdData.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(setData)
      .catch((e) => setError(e.message))
    fetch('/data/fiscal_overrides.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then(setFiscal).catch(() => {})
  }, [])
  // A shared "Copy link" URL ends in #chart-…: scroll to that chart once it has rendered.
  useEffect(() => {
    const id = location.hash.slice(1)
    if (!data || !id.startsWith('chart-')) return undefined
    const t = setTimeout(() => {
      const el = document.getElementById(id)
      if (!el) return
      el.scrollIntoView({ block: 'start' })
      el.classList.add('flash')
      setTimeout(() => el.classList.remove('flash'), 2400)
    }, 150)
    return () => clearTimeout(t)
  }, [data, tab])
  const tabButton = (t) => (
    <a key={t.id} role="tab" aria-selected={tab === t.id} className="tab" href={hrefFor(t.id)}
      onClick={(e) => { e.preventDefault(); goTo(t.id) }}>{t.label}</a>
  )
  const verified = data?.meta?.lastVerifiedAgainstNJDOE
    ? new Date(data.meta.lastVerifiedAgainstNJDOE).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null

  return (
    <div className="min-h-screen">
      <header className="border-b hero" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-6xl mx-auto px-4 pt-6 pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-ink)' }}>BR School Scorecard · Independent civic dashboard</p>
              <h1 className="text-2xl sm:text-3xl font-semibold mt-1">Bridgewater-Raritan Schools, by the Numbers</h1>
              <p className="text-sm text-secondary mt-1 max-w-2xl">
                An easy way for Bridgewater-Raritan residents and parents to see how our schools rank against neighboring
                districts, the state and New Jersey's Top 20 districts, on state test results and budgets. Built from New Jersey
                Department of Education data and updated automatically each month.
              </p>
            </div>
            {verified && (
              <div className="rounded-full px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                title={`Latest NJDOE report year in this dataset: ${data.meta.latestYear}`}>
                <span aria-hidden="true" style={{ color: 'var(--good)' }}>●</span>
                Last verified against NJDOE archives: {verified} · data through {data.meta.latestYear}
              </div>
            )}
          </div>
          <nav className="flex gap-1 mt-5 overflow-x-auto pb-1" role="tablist" aria-label="Dashboard views">
            {tabButton({ id: 'overview', label: 'District Overview' })}
            {PERSONA_TABS.map(tabButton)}
            <span className="tab-sep" aria-hidden="true" />
            {DATA_TABS.map(tabButton)}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {error && <div className="card p-4" role="alert">Could not load data ({error}). Try refreshing.</div>}
        {!data && !error && <div className="text-secondary">Loading NJDOE data…</div>}
        {data && (
          <>
            <div key={tab} className="space-y-5">
            {tab === 'overview' && <Overview data={data} />}
            {tab === 'school' && <SchoolView data={data} />}
            {tab === 'fiscal' && <FiscalView data={data} />}
            {tab === 'snapshot' && <SnapshotView data={data} />}
            {tab === 'achievement' && <Achievement data={data} />}
            {tab === 'recovery' && <Recovery data={data} />}
            {tab === 'growth' && <Growth data={data} />}
            {tab === 'schools' && <Schools data={data} />}
            {tab === 'budget' && <Budget data={data} fiscal={fiscal} />}
            {tab === 'spending' && <Spending data={data} />}
            <MethodologyDrawer view={tab} lastVerified={verified} />
            </div>
          </>
        )}
      </main>

      <footer className="max-w-6xl mx-auto px-4 pb-10 text-xs text-muted leading-relaxed space-y-2">
        {data && (
          <p>
            Full datasets:{' '}
            {['proficiency', 'growth', 'absenteeism', 'staffing', 'algebra1', 'highschool', 'spending', 'budget', 'benchmarks'].map((f, i) => (
              <span key={f}>{i > 0 && ' · '}<a className="underline" href={`/data/exports/${f}.csv`} download>{f}.csv</a></span>
            ))}{' · '}<a className="underline" href="/data/brrsdData.json" download>brrsdData.json</a>
          </p>
        )}
        <p>
          Sources: <a className="underline" href="https://www.nj.gov/education/spr/download/">NJDOE School Performance Reports</a> and{' '}
          <a className="underline" href="https://www.nj.gov/education/guide/">NJDOE Taxpayers' Guide to Education Spending</a>.
          Suppressed NJDOE values (small groups) are left blank, never estimated. Rows marked “derived” in the downloads were
          computed from NJDOE school-level data.
        </p>
        <p className="font-medium text-secondary">
          An independent project, not affiliated with or endorsed by the Bridgewater-Raritan Regional School District.
          Every figure comes from New Jersey Department of Education public data.
        </p>
        <p className="pt-3 border-t text-secondary" style={{ borderColor: 'var(--border)' }}>
          Developed by Inderpreet Banga. Questions, comments or concerns? Please reach out at{' '}
          <a className="underline" href="mailto:bridgewaterfuturefirst@gmail.com">bridgewaterfuturefirst@gmail.com</a>.
        </p>
      </footer>
      <ToastHost />
    </div>
  )
}
