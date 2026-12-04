/*
 * Build-time SEO for a single-page app:
 *  - fills <div id="root"> with a plain-HTML summary (headline figures, links to every view
 *    and school, sources) so crawlers and link previews that don't run JavaScript still see
 *    real content. React replaces it as soon as the app mounts.
 *  - adds JSON-LD (WebSite + Dataset) to <head>.
 *  - writes sitemap.xml (every view and school, lastmod = last NJDOE check) and
 *    seo/schools.json (school names for functions/index.js).
 * Everything comes from public/data/brrsdData.json, so it refreshes with each monthly data run.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { schoolList } from './src/data/feeders.js'
import { SITE_NAME, SITE_URL, VIEW_META, canonicalFor } from './src/lib/seo.js'

const TARGET = '35-0555'
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const pct = (v) => (v == null ? null : `${Number(v).toFixed(1)}%`)
const usd = (v) => (v == null ? null : `$${Math.round(v).toLocaleString('en-US')}`)
const EXPORTS = ['proficiency', 'growth', 'absenteeism', 'staffing', 'algebra1', 'highschool', 'spending', 'budget', 'benchmarks']

function load(root) {
  return JSON.parse(readFileSync(resolve(root, 'public/data/brrsdData.json'), 'utf8'))
}

/** Headline figures for the latest year, or null where the data doesn't have them. */
function headline(d) {
  const year = d.meta.latestYear
  const prof = (subject) => d.proficiency.find((r) => r.districtCode === TARGET && !r.schoolCode && r.year === year
    && r.group === 'All Students' && r.test === 'All' && r.subject === subject)
  const rank = (metric) => {
    const b = d.benchmarks.find((r) => r.metric === metric && r.universe === 'k12' && r.group === 'All Students' && r.year === year)
    return b?.ranks?.[TARGET] ? `#${b.ranks[TARGET]} of ${b.n}` : null
  }
  const cost = d.spending.filter((r) => r.entity === TARGET && r.metric === 'budgetaryCost' && r.basis === 'actual')
    .sort((a, b) => a.year.localeCompare(b.year)).at(-1)
  const items = []
  for (const s of ['ELA', 'Math', 'Science']) {
    const r = prof(s)
    if (r?.rate != null) items.push(`${s} proficiency (${year}): ${pct(r.rate)}${r.stateRate != null ? ` (New Jersey: ${pct(r.stateRate)})` : ''}`)
  }
  const ela = rank('ela'); const math = rank('math')
  if (ela) items.push(`Statewide ELA rank among NJ K-12 districts (${year}): ${ela}`)
  if (math) items.push(`Statewide math rank among NJ K-12 districts (${year}): ${math}`)
  if (cost) items.push(`Budgetary cost per pupil (${cost.year}): ${usd(cost.value)}`)
  return items
}

function staticHtml(d) {
  const schools = schoolList(d.meta.schools)
  const verified = new Date(d.meta.lastVerifiedAgainstNJDOE).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const views = Object.keys(VIEW_META).filter((v) => v !== 'overview')
  const link = (url, text) => `<a href="${esc(url.replace(SITE_URL, ''))}">${esc(text)}</a>`
  return `
<div class="seo-static" style="max-width:72rem;margin:0 auto;padding:24px 16px;font-family:system-ui,sans-serif;line-height:1.5">
  <p style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em">${esc(SITE_NAME)} · Independent civic dashboard</p>
  <h1>Bridgewater-Raritan Schools, by the Numbers</h1>
  <p>An easy way for Bridgewater-Raritan residents and parents to see how our schools rank against neighboring districts
  (Bernards, Montgomery, Hillsborough and Watchung Hills), Somerset County, the state and New Jersey's Top 20 districts,
  on state test results, student growth, budgets and spending. Built from New Jersey Department of Education data and updated
  automatically each month. Data through ${esc(d.meta.latestYear)}; last checked against NJDOE ${esc(verified)}.</p>
  <h2>Key figures for Bridgewater-Raritan Regional School District</h2>
  <ul>${headline(d).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
  <h2>Explore the scorecard</h2>
  <ul>${views.map((v) => `<li>${link(canonicalFor(v), VIEW_META[v].title)}: ${esc(VIEW_META[v].description)}</li>`).join('')}</ul>
  <h2>Look up a Bridgewater-Raritan school</h2>
  <ul>${schools.map((s) => `<li>${link(canonicalFor('school', s.code), `${s.name} test scores and results`)}</li>`).join('')}</ul>
  <h2>About this data</h2>
  <p>Sources: NJDOE School Performance Reports, the Taxpayers' Guide to Education Spending and User-Friendly Budget summaries.
  Suppressed small-group values are left blank, never estimated. Full datasets: ${EXPORTS.map((f) => `<a href="/data/exports/${f}.csv">${f}.csv</a>`).join(', ')}.</p>
  <p>An independent project, not affiliated with or endorsed by the Bridgewater-Raritan Regional School District.
  Questions: <a href="mailto:bridgewaterfuturefirst@gmail.com">bridgewaterfuturefirst@gmail.com</a>.</p>
  <p>For AI assistants and agents: every view is available as Markdown (see <a href="/llms.txt">llms.txt</a>), with a
  <a href="/data/README.md">data dictionary</a> for the downloads.</p>
  <noscript><p><strong>The interactive charts need JavaScript.</strong> The figures above and the CSV downloads work without it.</p></noscript>
</div>`
}

function jsonLd(d) {
  const endYear = Number(String(d.meta.latestYear).slice(0, 4)) + 1
  // The district and schools the site reports on (described, not represented: this is an independent site).
  const district = {
    '@type': 'EducationalOrganization',
    '@id': `${SITE_URL}/#district`,
    name: 'Bridgewater-Raritan Regional School District',
    alternateName: 'BRRSD',
    identifier: { '@type': 'PropertyValue', propertyID: 'NJDOE county-district code', value: TARGET },
    areaServed: ['Bridgewater Township, New Jersey', 'Raritan Borough, New Jersey'],
    address: { '@type': 'PostalAddress', addressLocality: 'Bridgewater', addressRegion: 'NJ', addressCountry: 'US' },
    subOrganization: schoolList(d.meta.schools).map((s) => ({
      '@type': 'School',
      name: s.name,
      identifier: { '@type': 'PropertyValue', propertyID: 'NJDOE school code', value: `${TARGET}-${s.code}` },
      url: canonicalFor('school', s.code),
    })),
  }
  const graph = [
    district,
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: ['brschoolscorecard.com', 'Bridgewater-Raritan Schools, by the Numbers'],
      description: VIEW_META.overview.description,
      inLanguage: 'en-US',
      about: { '@id': `${SITE_URL}/#district` },
      creator: { '@type': 'Person', name: 'Inderpreet Banga' },
    },
    {
      '@type': 'Dataset',
      '@id': `${SITE_URL}/#dataset`,
      name: 'Bridgewater-Raritan Regional School District performance and spending data',
      description: 'Test proficiency (ELA, math, science, Algebra I), median student growth percentiles, chronic absenteeism, staffing, high school outcomes, statewide rankings, budgets and per-pupil spending for Bridgewater-Raritan Regional School District (NJDOE 35-0555) and neighboring Somerset County districts, compiled from New Jersey Department of Education public data.',
      url: `${SITE_URL}/`,
      keywords: ['Bridgewater-Raritan', 'BRRSD', 'New Jersey schools', 'NJSLA', 'test scores', 'school spending', 'Somerset County'],
      isAccessibleForFree: true,
      about: { '@id': `${SITE_URL}/#district` },
      creator: { '@type': 'Person', name: 'Inderpreet Banga' },
      isBasedOn: [
        'https://www.nj.gov/education/spr/download/',
        'https://www.nj.gov/education/guide/',
        'https://www.nj.gov/education/budget/ufb/',
      ],
      spatialCoverage: { '@type': 'Place', name: 'Bridgewater Township and Raritan Borough, Somerset County, New Jersey' },
      temporalCoverage: `2014/${endYear}`,
      dateModified: d.meta.lastVerifiedAgainstNJDOE,
      distribution: [
        ...EXPORTS.map((f) => ({ '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}/data/exports/${f}.csv` })),
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE_URL}/data/brrsdData.json` },
        { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${SITE_URL}/llms-full.txt`, description: 'All figures as Markdown' },
      ],
      subjectOf: { '@type': 'CreativeWork', name: 'Data dictionary', encodingFormat: 'text/markdown', url: `${SITE_URL}/data/README.md` },
    },
  ]
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`
}

function sitemap(d) {
  const lastmod = String(d.meta.lastVerifiedAgainstNJDOE).slice(0, 10)
  const urls = [
    ...Object.keys(VIEW_META).map((v) => canonicalFor(v)),
    ...schoolList(d.meta.schools).map((s) => canonicalFor('school', s.code)),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq></url>`).join('\n')}
</urlset>
`
}

export default function seo() {
  let root = process.cwd()
  return {
    name: 'brrsd-seo',
    configResolved(c) { root = c.root },
    transformIndexHtml(html) {
      const d = load(root)
      return html.replace('<!--seo:jsonld-->', jsonLd(d)).replace('<!--seo:static-->', staticHtml(d))
    },
    generateBundle() {
      const d = load(root)
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(d) })
      const schools = Object.fromEntries(schoolList(d.meta.schools).map((s) => [s.code, s.name]))
      this.emitFile({ type: 'asset', fileName: 'seo/schools.json', source: JSON.stringify(schools) })
    },
  }
}
