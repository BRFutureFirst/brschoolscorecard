import { useState } from 'react'
import { goTo, hrefFor } from '../lib/urlState.js'
import { schoolList } from '../data/feeders.js'

/** Three entry points for the three most common visitors. */
export default function QuickStart({ data }) {
  const schools = schoolList(data.meta.schools)
  const [school, setSchool] = useState(schools[0]?.code ?? '')
  const link = (view, params) => ({
    href: hrefFor(view, params),
    onClick: (e) => { e.preventDefault(); goTo(view, params) },
  })
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="quickstart-heading">
      <h2 id="quickstart-heading" className="text-base font-semibold">Start here</h2>
      <p className="text-sm text-secondary mt-0.5">Pick what brings you here for a shorter, focused view. Everything else is in the tabs above.</p>
      <div className="mt-3 grid md:grid-cols-3 gap-3">
        <form className="persona" onSubmit={(e) => { e.preventDefault(); goTo('school', { school }) }}>
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>Parents</span>
          <label className="font-semibold leading-snug" htmlFor="qs-school">I have a child at…</label>
          <div className="flex gap-2 flex-wrap">
            <select id="qs-school" className="select flex-1 min-w-0" value={school} onChange={(e) => setSchool(e.target.value)}>
              {schools.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
            <button type="submit" className="btn" style={{ color: 'var(--text-primary)' }}>Go <span aria-hidden="true">→</span></button>
          </div>
          <span className="text-xs text-secondary">Your school's results by grade, its trends and its path from primary school to BRHS.</span>
        </form>
        <a className="persona" {...link('fiscal')}>
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>Taxpayers</span>
          <span className="font-semibold leading-snug">I'm a resident or taxpayer <span aria-hidden="true" className="text-muted">→</span></span>
          <span className="text-xs text-secondary">What we spend per student, where it goes, school taxes, and what results that spending buys compared with other districts.</span>
        </a>
        <a className="persona" {...link('snapshot')}>
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent-ink)' }}>New families</span>
          <span className="font-semibold leading-snug">I'm moving to Bridgewater-Raritan <span aria-hidden="true" className="text-muted">→</span></span>
          <span className="text-xs text-secondary">A one-page district snapshot and how students move from kindergarten to graduation, school by school.</span>
        </a>
      </div>
    </section>
  )
}
