/*
 * Search and social metadata for each view. Pure ESM (no JSX, no DOM at import time)
 * so the build plugin (vite.seo.js) can reuse it for the sitemap and static fallback.
 */
export const SITE_URL = 'https://brschoolscorecard.com'
export const SITE_NAME = 'BR School Scorecard'
const SUFFIX = ` | ${SITE_NAME}`

export const VIEW_META = {
  overview: {
    title: 'Bridgewater-Raritan School Test Scores, Rankings & Spending',
    description: 'Free, independent scorecard for Bridgewater-Raritan Regional School District: NJ test scores, statewide rankings, student growth, budgets and spending per student vs. neighbors and NJ\'s Top 20 districts.',
  },
  school: {
    title: "My Child's School: Bridgewater-Raritan School Results",
    description: 'Look up any Bridgewater-Raritan school: NJ state test results by grade vs. the state average, student growth, chronic absenteeism and its K-12 feeder pathway.',
  },
  fiscal: {
    title: 'Bridgewater-Raritan School Spending, Taxes & Value',
    description: 'What Bridgewater-Raritan spends per student, how it compares with Somerset County, the state and NJ\'s Top 20 districts, where each dollar goes, and the school tax levy and rates.',
  },
  snapshot: {
    title: 'Moving to Bridgewater-Raritan? School District Snapshot',
    description: 'One-page snapshot of Bridgewater-Raritan schools for new families: enrollment, graduation rate, SAT, cost per pupil, comparisons with Somerset County and the state, and which schools feed where.',
  },
  achievement: {
    title: "How Bridgewater-Raritan Ranks vs. NJ's Top 20 Districts",
    description: 'Bridgewater-Raritan\'s statewide rank and distance to the Top 20 on ELA, math, science, Algebra I, growth, AP, SAT, graduation and attendance, with the rank over time.',
  },
  recovery: {
    title: 'Bridgewater-Raritan Post-COVID Recovery vs. Neighbors',
    description: 'How fast Bridgewater-Raritan test scores have recovered since 2021-22 compared with Bernards, Montgomery, Hillsborough and Watchung Hills.',
  },
  growth: {
    title: 'Bridgewater-Raritan Student Growth (mSGP) by Grade',
    description: 'Median Student Growth Percentiles for Bridgewater-Raritan in ELA and math, by grade and student group, against the New Jersey median of 50.',
  },
  schools: {
    title: 'Bridgewater-Raritan School-by-School Results & Algebra I',
    description: 'Every Bridgewater-Raritan school\'s ELA, math and science proficiency side by side, Algebra I results by student group, and grades 5-8 math vs. neighboring districts.',
  },
  budget: {
    title: 'Bridgewater-Raritan School Budget, Tax Levy & Staffing',
    description: 'Bridgewater-Raritan school budget from NJDOE User-Friendly Budgets: tax levy, state aid, out-of-district tuition, enrollment, teachers and administrators over time.',
  },
  spending: {
    title: 'Bridgewater-Raritan Spending per Pupil vs. Peer Districts',
    description: 'Bridgewater-Raritan budgetary cost per pupil, classroom share and administration cost vs. neighbors, Somerset County, the state and the Top 20 districts, from NJ Taxpayers\' Guide data.',
  },
}

/** Canonical URL for a view: only the view (and school for the school view), never filters. */
export function canonicalFor(view, school) {
  if (!view || view === 'overview') return `${SITE_URL}/`
  const q = new URLSearchParams({ view })
  if (view === 'school' && school) q.set('school', school)
  return `${SITE_URL}/?${q.toString()}`
}

/** { title, description, url } for a view; schoolName personalizes the school view. */
export function metaFor(view, { school, schoolName } = {}) {
  const m = VIEW_META[view] ?? VIEW_META.overview
  let title = m.title
  let description = m.description
  if (view === 'school' && schoolName) {
    title = `${schoolName} Test Scores & Results`
    description = `${schoolName} (Bridgewater-Raritan): NJ state test results by grade vs. the state average, trends since 2018-19, student growth, chronic absenteeism and where students go next.`
  }
  const md = view === 'school' && school ? `/md/school-${school}.md` : `/md/${VIEW_META[view] ? view : 'overview'}.md`
  return { title: `${title}${SUFFIX}`, description, url: canonicalFor(view, school), md }
}

/** Point the document head at the current view (Google renders JS, so each view gets its own title). */
export function applyHeadMeta({ title, description, url, md }) {
  if (typeof document === 'undefined') return
  document.title = title
  const set = (selector, make, attr, value) => {
    let el = document.head.querySelector(selector)
    if (!el) { el = make(); document.head.appendChild(el) }
    el.setAttribute(attr, value)
  }
  const meta = (key, isProp) => () => {
    const el = document.createElement('meta')
    el.setAttribute(isProp ? 'property' : 'name', key)
    return el
  }
  set('meta[name="description"]', meta('description'), 'content', description)
  set('meta[property="og:title"]', meta('og:title', true), 'content', title)
  set('meta[property="og:description"]', meta('og:description', true), 'content', description)
  set('meta[property="og:url"]', meta('og:url', true), 'content', url)
  set('meta[name="twitter:title"]', meta('twitter:title'), 'content', title)
  set('meta[name="twitter:description"]', meta('twitter:description'), 'content', description)
  set('link[rel="canonical"]', () => { const l = document.createElement('link'); l.rel = 'canonical'; return l }, 'href', url)
  if (md) {
    set('link[rel="alternate"][type="text/markdown"]', () => {
      const l = document.createElement('link'); l.rel = 'alternate'; l.type = 'text/markdown'; return l
    }, 'href', md)
  }
}
