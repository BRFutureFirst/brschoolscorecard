const SPR = { label: 'NJDOE School Performance Reports', href: 'https://www.nj.gov/education/spr/download/' }
const TGES = { label: "NJDOE Taxpayers' Guide to Education Spending", href: 'https://www.nj.gov/education/guide/' }
const UFB = { label: 'NJDOE User-Friendly Budget summaries', href: 'https://www.nj.gov/education/budget/ufb/' }

const TESTS = [
  'Proficiency = the share of valid test takers who met or exceeded expectations (Level 4+ in ELA and Math, Level 3+ in Science).',
  'There were no state tests in 2019-20 or 2020-21; those years are left blank, never filled in.',
  'Results for groups of fewer than 10 students are suppressed by NJDOE and shown as "–".',
  '2014-15 and 2015-16 district figures are weighted from school-level rows, because NJDOE published no district table those years.',
]
const RANKS = [
  'Ranks and the Top 20 cutoff use every district-level row in NJDOE\'s statewide file for that year; by default only K-12 districts are ranked. AP, SAT and graduation rank every district with a high school.',
  'Somerset County average = simple average of the county\'s K-12 districts (or districts with a high school, for high-school measures), when at least 5 reported.',
  'Neighbor average = Bernards, Montgomery and Hillsborough; Watchung Hills Regional (grades 9-12) only on high-school measures.',
]
const MONEY = [
  'Budgetary cost per pupil is NJDOE\'s comparative cost: benefits are counted where staff work; transportation, out-of-district tuition, debt, construction and state-paid pensions are left out.',
  'Each year uses audited actuals once NJDOE publishes them; newer years are the revised or proposed budget and are marked as such.',
  'Top 20 median = median of the 20 NJ K-12 districts with the highest average ELA + Math proficiency (latest test year at or before the spending year).',
  'Somerset County average = simple average of the county\'s K-12 districts in the Taxpayers\' Guide. NJDOE\'s retired District Factor Groups (census-based) are not used.',
]

const METHODS = {
  overview: { sources: [SPR], points: [...TESTS, ...RANKS] },
  school: {
    sources: [SPR],
    points: [
      'School results are NJDOE\'s school-level School Performance Report rows; each line is one tested grade or course.',
      'Through 2025-26, primary schools served K-4, intermediates 5-6 and BRMS 7-8. From 2026-27 the district moved to K-3, 4-5 and 6-8; the feeder pathway uses the new arrangement.',
      'Feeder assignments are by home address. Confirm yours with the district\'s registration office.',
      ...TESTS.slice(0, 3),
    ],
  },
  fiscal: {
    sources: [TGES, UFB, SPR],
    points: [...MONEY, '"Value" compares cost per pupil with the average of ELA and Math proficiency for the same year (or the latest test year before it). It shows a relationship, not cause and effect.'],
  },
  snapshot: { sources: [SPR, TGES], points: [...TESTS.slice(0, 3), ...RANKS] },
  achievement: { sources: [SPR], points: [...RANKS, ...TESTS] },
  recovery: { sources: [SPR], points: ['Recovery velocity = (latest − 2021-22) ÷ years since 2021-22, in percentage points per year.', 'Share of loss recovered = (latest − 2021-22) ÷ (2018-19 − 2021-22).', ...TESTS] },
  growth: { sources: [SPR], points: ['Median Student Growth Percentile (mSGP) is published by NJDOE for grades 4-8 ELA and Math; 50 is the statewide median.', 'NJDOE did not compute mSGP for 2019-20 through 2021-22.'] },
  schools: { sources: [SPR], points: ['Each cell is colored by its distance from the goal you choose (Top 20 district cutoff or state average).', ...TESTS] },
  budget: { sources: [UFB, SPR], points: ['Staff counts are NJDOE full-time-equivalent figures as of October; some years are estimated from published ratios (marked *).', 'Budget lines are the NJDOE "Total" for each general-fund function.'] },
  spending: { sources: [TGES, UFB], points: MONEY },
}

/** Collapsible "Data source & methodology" panel shown at the end of every view. */
export default function MethodologyDrawer({ view, lastVerified }) {
  const m = METHODS[view]
  if (!m) return null
  return (
    <details className="card method-drawer">
      <summary className="p-4 sm:px-5 cursor-pointer flex items-center justify-between gap-3">
        <span className="font-semibold text-sm">Data source &amp; methodology</span>
        <span className="text-xs text-muted drawer-hint">Show</span>
      </summary>
      <div className="px-4 sm:px-5 pb-5 text-sm text-secondary leading-relaxed space-y-3">
        <p>
          Sources:{' '}
          {m.sources.map((s, i) => <span key={s.href}>{i > 0 && ' · '}<a className="underline" href={s.href} target="_blank" rel="noreferrer">{s.label}</a></span>)}
          {lastVerified && <span className="text-muted"> · checked against NJDOE {lastVerified}</span>}
        </p>
        <ul className="list-disc pl-5 space-y-1">{m.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <p className="text-xs text-muted">Nothing on this site is guessed: every figure is NJDOE's own or computed directly from NJDOE files (the few derived values are labeled). Downloads (CSV/JSON) on each chart contain the exact numbers shown.</p>
      </div>
    </details>
  )
}
