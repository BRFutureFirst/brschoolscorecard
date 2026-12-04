/*
 * Agent-readable versions of the scorecard, written at build time from brrsdData.json:
 *   /llms.txt            index for AI assistants and agents (llmstxt.org format)
 *   /llms-full.txt       every view's figures as Markdown, in one file
 *   /md/<view>.md        one view as Markdown (also served by functions/index.js when a
 *                        request for /?view=<view> asks for text/markdown)
 *   /md/school-<code>.md one school as Markdown
 *   /data/README.md      data dictionary for the CSV and JSON downloads
 * Every figure is read straight from the data the charts use; nothing is estimated, and
 * suppressed values print as "–". All of it refreshes with each monthly data run.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { FEEDS, HIGH, MIDDLE, schoolList } from './src/data/feeders.js'
import { SITE_NAME, SITE_URL, VIEW_META, canonicalFor } from './src/lib/seo.js'

const T = '35-0555'
const ALL = 'All Students'
const BASE = '2018-19'
const dash = '–'
const p1 = (v) => (v == null ? dash : `${Number(v).toFixed(1)}%`)
const n1 = (v) => (v == null ? dash : Number(v).toFixed(1))
const usd = (v) => (v == null ? dash : `$${Math.round(v).toLocaleString('en-US')}`)
const usdM = (v) => (v == null ? dash : `$${(v / 1e6).toFixed(1)}M`)
const int = (v) => (v == null ? dash : Math.round(v).toLocaleString('en-US'))
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n')

const BENCH_LABELS = {
  ela: 'ELA proficiency', math: 'Math proficiency', science: 'Science proficiency', elaMath: 'ELA + Math proficiency (average)',
  algebra1: 'Algebra I proficiency', math58: 'Grades 5-8 Math proficiency', msgpEla: 'ELA growth (mSGP)', msgpMath: 'Math growth (mSGP)',
  absenteeism: 'Chronic absenteeism (lower is better)', apCourse: 'Students in AP/IB courses', apScore3: 'Students scoring 3+ on an AP exam',
  dualEnroll: 'Students in dual-enrollment courses', satTotal: 'SAT average (Math + Reading & Writing)', grad4: '4-year graduation rate',
  grad5: '5-year graduation rate',
}
const HS_LABELS = { grad4: '4-year graduation rate', grad5: '5-year graduation rate', satTotal: 'SAT average', apScore3: 'Students scoring 3+ on an AP exam', apCourse: 'Students in AP/IB courses', dualEnroll: 'Students in dual enrollment' }

function context(d) {
  const latest = d.meta.latestYear
  const names = Object.fromEntries(Object.entries(d.meta.districts).map(([k, v]) => [k, v.short]))
  const districts = [T, ...Object.keys(d.meta.districts).filter((k) => k !== T)]
  const prof = (code, subject, year, { school, test = 'All', group = ALL } = {}) => d.proficiency.find((r) => r.districtCode === code
    && (school ? r.schoolCode === school : !r.schoolCode) && r.subject === subject && r.year === year && r.test === test && r.group === group)
  const verified = new Date(d.meta.lastVerifiedAgainstNJDOE).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return { d, latest, names, districts, prof, verified }
}

/* ---------- sections, one per view ---------- */

function overview(c) {
  const { latest, prof, districts, names } = c
  const rows = ['ELA', 'Math', 'Science'].map((s) => {
    const now = prof(T, s, latest); const base = prof(T, s, BASE)
    return [s, p1(now?.rate), p1(now?.stateRate), p1(base?.rate), now?.rate != null && base?.rate != null ? `${(now.rate - base.rate).toFixed(1)} pts` : dash]
  })
  const peers = districts.map((k) => [names[k], ...['ELA', 'Math', 'Science'].map((s) => p1(prof(k, s, latest)?.rate))])
  return `Share of students meeting or exceeding New Jersey standards (NJSLA), all tested grades, Bridgewater-Raritan Regional School District:

${table(['Subject', latest, `New Jersey ${latest}`, `${BASE} (pre-COVID)`, 'Change'], rows)}

Neighboring districts, ${latest} (Watchung Hills serves grades 9-12 only):

${table(['District', 'ELA', 'Math', 'Science'], peers)}`
}

function achievement(c) {
  const { d } = c
  const rows = Object.keys(BENCH_LABELS).map((m) => {
    const recs = d.benchmarks.filter((r) => r.metric === m && r.universe === 'k12' && r.group === ALL)
    const b = recs.sort((a, z) => a.year.localeCompare(z.year)).at(-1)
    if (!b) return null
    const rank = b.ranks?.[T]
    return [BENCH_LABELS[m], b.year, rank ? `#${rank} of ${b.n}` : dash, rank && rank <= 20 ? 'yes' : 'no', n1(b.top20), n1(b.median), n1(b.somerset)]
  }).filter(Boolean)
  const math = d.benchmarks.filter((r) => r.metric === 'math' && r.universe === 'k12' && r.group === ALL).sort((a, z) => a.year.localeCompare(z.year))
  return `Bridgewater-Raritan's rank among New Jersey K-12 districts on each measure (rank 1 = best). The Top 20 cutoff is the value of the 20th-best district. Somerset = simple average of Somerset County K-12 districts.

${table(['Measure', 'Year', 'BRRSD rank', 'In Top 20?', 'Top 20 cutoff', 'NJ median', 'Somerset avg'], rows)}

Math rank over time: ${math.map((b) => `${b.year} #${b.ranks?.[T] ?? dash} of ${b.n}`).join('; ')}.`
}

function recovery(c) {
  const { d, prof, districts, names, latest } = c
  const years = [BASE, ...d.meta.years.filter((y) => y >= '2021-22' && y <= latest)]
  const block = (s) => table(['District', ...years], districts.map((k) => [names[k], ...years.map((y) => p1(prof(k, s, y)?.rate))]))
  return `No state tests were given in 2019-20 or 2020-21. Proficiency by year, all tested grades:

ELA:

${block('ELA')}

Math:

${block('Math')}`
}

function growth(c) {
  const { d, latest, districts, names } = c
  const g = (code, subject, grade, group = ALL) => d.growth.find((r) => r.districtCode === code && !r.schoolCode && r.year === latest && r.subject === subject && r.grade === grade && r.group === group)
  const grades = ['All', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8']
  const byGrade = ['ELA', 'Math'].map((s) => [s, ...grades.map((gr) => n1(g(T, s, gr)?.msgp))])
  const groups = ['All Students', 'Economically Disadvantaged', 'Students with Disabilities'].flatMap((grp) => ['ELA', 'Math'].map((s) => {
    const r = g(T, s, 'All', grp)
    return [grp, s, n1(r?.msgp), n1(r?.stateMsgp)]
  }))
  const peers = districts.filter((k) => k !== '35-5550').map((k) => [names[k], n1(g(k, 'ELA', 'All')?.msgp), n1(g(k, 'Math', 'All')?.msgp)])
  return `Median Student Growth Percentile (mSGP), ${latest}. 50 is the New Jersey median: above 50 means students grew more than similar students statewide.

Bridgewater-Raritan by grade:

${table(['Subject', ...grades.map((x) => (x === 'All' ? 'District' : x))], byGrade)}

By student group (state figure is the same group statewide, where published):

${table(['Group', 'Subject', 'BRRSD', 'New Jersey'], groups)}

Neighbors (district mSGP):

${table(['District', 'ELA', 'Math'], peers)}`
}

function schools(c) {
  const { d, latest, prof } = c
  const rows = schoolList(d.meta.schools).map((s) => [`[${s.name}](${canonicalFor('school', s.code)})`, ...['ELA', 'Math', 'Science'].map((sub) => p1(prof(T, sub, latest, { school: s.code })?.rate))])
  const alg = prof(T, 'Math', latest, { test: 'Algebra I' })
  const m58 = c.districts.filter((k) => k !== '35-5550').map((k) => [c.names[k], p1(prof(k, 'Math', latest, { test: 'Grades 5-8' })?.rate)])
  return `Proficiency by school, ${latest}, all tested grades in each school. Schools test different grades, so compare each school with the state for the same grades on its own page (linked). Schools are listed by the 2026-27 configuration: primaries K-3, intermediates 4-5, middle school 6-8, high school 9-12; test results through ${latest} reflect the earlier K-4 / 5-6 / 7-8 grade spans.

${table(['School', 'ELA', 'Math', 'Science'], rows)}

Algebra I (district, ${latest}): ${p1(alg?.rate)} (New Jersey ${p1(alg?.stateRate)}). Many accelerated students take Algebra I instead of the grade-level math test, which lowers grade 7-8 math rates.

Grades 5-8 math proficiency, ${latest}:

${table(['District', 'Grades 5-8 Math'], m58)}`
}

function spending(c) {
  const { d, names } = c
  const year = d.meta.spending.latestActualYear
  const ents = [T, '35-0350', '35-3320', '35-2170', 'TOP20_MEDIAN', 'SOMERSET_AVG', 'STATE_AVG']
  const label = { TOP20_MEDIAN: 'Top 20 districts (median)', SOMERSET_AVG: 'Somerset County average', STATE_AVG: 'New Jersey average', ...names }
  const s = (e, m, y = year) => d.spending.find((r) => r.entity === e && r.metric === m && r.year === y)
  const rows = ents.map((e) => {
    const bc = s(e, 'budgetaryCost')
    return [label[e], bc?.basis ?? dash, usd(bc?.value), `${usd(s(e, 'classroom')?.value)} (${p1(s(e, 'classroom')?.pct)})`, usd(s(e, 'support')?.value), usd(s(e, 'admin')?.value), usd(s(e, 'operations')?.value)]
  })
  const trend = d.spending.filter((r) => r.entity === T && r.metric === 'budgetaryCost').sort((a, z) => a.year.localeCompare(z.year))
    .map((r) => [r.year, r.basis, usd(r.value), p1(s(T, 'classroom', r.year)?.pct)])
  return `Budgetary cost per pupil (NJDOE Taxpayers' Guide to Education Spending, Indicator 1) allocates benefits to each category and excludes transportation, out-of-district tuition, debt, capital outlay and state-paid pensions, so districts can be compared. "budgeted" figures are budgets until NJDOE publishes audited actuals.

${year}, per pupil (classroom share of budgetary cost in parentheses):

${table(['District / benchmark', 'Basis', 'Budgetary cost', 'Classroom', 'Support services', 'Administration', 'Operations'], rows)}

Bridgewater-Raritan over time:

${table(['Year', 'Basis', 'Budgetary cost per pupil', 'Classroom share'], trend)}`
}

function budget(c) {
  const { d } = c
  const b = d.budget.filter((r) => r.districtCode === T).sort((a, z) => a.year.localeCompare(z.year))
  const rows = b.map((r) => [r.year, r.stage, usdM(r.generalFundTaxLevy), usdM(r.totalOperatingBudget), usdM(r.stateAid), usdM(r.tuition), int(r.enrollmentOnRoll)])
  const rates = b.at(-1)?.taxRates ?? []
  const staff = d.staffing.filter((r) => r.districtCode === T && !r.schoolCode).sort((a, z) => a.year.localeCompare(z.year))
    .map((r) => [r.year, int(r.enrollment), int(r.teachers), int(r.administrators), n1(r.studentTeacherRatio), int(r.studentAdminRatio)])
  return `From NJDOE User-Friendly Budget summaries. Each year shows its most final stage (audited, revised budget, or proposed budget).

${table(['Year', 'Stage', 'School tax levy', 'Operating budget', 'State aid', 'Out-of-district tuition', 'Enrollment on roll'], rows)}

Estimated school tax rates, ${b.at(-1)?.year} (per $100 of assessed value; the two towns assess on different bases, so the rates are not directly comparable): ${rates.map((t) => `${t.municipality} $${t.rate.toFixed(3)} (levy ${usdM(t.levy)})`).join('; ') || dash}.

Staffing (NJDOE School Performance Reports):

${table(['Year', 'Enrollment', 'Teachers', 'Administrators', 'Students per teacher', 'Students per administrator'], staff)}`
}

function fiscal(c) {
  return `${spending(c)}\n\n### Budget and tax levy\n\n${budget(c)}`
}

function snapshot(c) {
  const { d, latest, names, districts } = c
  const hs = (code, m) => d.highschool.filter((r) => r.districtCode === code && !r.schoolCode && r.metric === m && r.group === ALL).sort((a, z) => a.year.localeCompare(z.year)).at(-1)
  const rows = Object.keys(HS_LABELS).map((m) => {
    const r = hs(T, m)
    const fmt = m === 'satTotal' ? int : p1
    return [HS_LABELS[m], r?.year ?? dash, fmt(r?.value), fmt(r?.stateValue), ...districts.slice(1).map((k) => fmt(hs(k, m)?.value))]
  })
  const staff = d.staffing.filter((r) => r.districtCode === T && !r.schoolCode && r.year === latest)[0]
  const bc = d.spending.filter((r) => r.entity === T && r.metric === 'budgetaryCost' && r.basis === 'actual').sort((a, z) => a.year.localeCompare(z.year)).at(-1)
  return `Enrollment (${latest}): ${int(staff?.enrollment)} students in 11 schools. Budgetary cost per pupil (${bc?.year}, actual): ${usd(bc?.value)}.

Feeder pattern (2026-27): Adamsville, Crim and Hamilton primary schools (K-3) feed Hillside Intermediate (4-5); Bradley Gardens, John F. Kennedy, Milltown and Van Holten feed Eisenhower Intermediate (4-5); both feed Bridgewater-Raritan Middle School (6-8) and then Bridgewater-Raritan High School (9-12).

High school outcomes (latest year available):

${table(['Measure', 'Year', 'BRRSD', 'New Jersey', ...districts.slice(1).map((k) => names[k])], rows)}

${overview(c)}`
}

const SECTIONS = { overview, school: schools, fiscal, snapshot, achievement, recovery, growth, schools, budget, spending }

/* ---------- per-school page ---------- */

function schoolMd(c, s) {
  const { d, latest, prof } = c
  const tests = ['Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Algebra I', 'Geometry', 'Algebra II', 'Biology']
  const rows = []
  for (const sub of ['ELA', 'Math', 'Science']) {
    const all = prof(T, sub, latest, { school: s.code }); const base = prof(T, sub, BASE, { school: s.code })
    if (all) rows.push([sub, 'All tested grades', p1(all.rate), `${p1(all.stateRate)} (all grades statewide)`, p1(base?.rate)])
    for (const t of tests) {
      const r = prof(T, sub, latest, { school: s.code, test: t })
      if (r) rows.push([sub, t, p1(r.rate), p1(r.stateRate), p1(prof(T, sub, BASE, { school: s.code, test: t })?.rate)])
    }
  }
  const abs = d.absenteeism.find((r) => r.districtCode === T && r.schoolCode === s.code && r.year === latest && r.group === ALL)
  const gr = (sub) => d.growth.find((r) => r.districtCode === T && r.schoolCode === s.code && r.year === latest && r.subject === sub && r.grade === 'All' && r.group === ALL)
  const next = FEEDS[s.code] ? d.meta.schools[`${T}-${FEEDS[s.code]}`] : ['065', '048'].includes(s.code) ? d.meta.schools[`${T}-${MIDDLE}`] : s.code === MIDDLE ? d.meta.schools[`${T}-${HIGH}`] : null
  return `# ${s.name}: test scores and results

> Bridgewater-Raritan Regional School District, New Jersey (NJDOE school ${T}-${s.code}). Source: NJDOE School Performance Reports via ${SITE_NAME}. Data through ${latest}; checked ${c.verified}.

Interactive view: ${canonicalFor('school', s.code)}${next ? `\nStudents go on to: ${next}.` : ''}

## Proficiency, ${latest}

Share of students meeting or exceeding New Jersey standards. On grade rows, "New Jersey" is the statewide rate for the same grade or test; on the all-grades row it covers every tested grade statewide, so use the grade rows for a like-for-like comparison.

${table(['Subject', 'Grade / test', latest, 'New Jersey', BASE], rows)}

## Attendance and growth, ${latest}

- Chronic absenteeism: ${p1(abs?.rate)}${abs?.stateRate != null ? ` (New Jersey ${p1(abs.stateRate)})` : ''}
- ELA growth (mSGP, 50 = state median): ${n1(gr('ELA')?.msgp)}
- Math growth (mSGP): ${n1(gr('Math')?.msgp)}

${FOOTER(c)}`
}

/* ---------- shared text ---------- */

const FOOTER = (c) => `---
Source: New Jersey Department of Education (School Performance Reports, Taxpayers' Guide to Education Spending, User-Friendly Budgets), compiled by ${SITE_NAME} (${SITE_URL}/), an independent project not affiliated with the Bridgewater-Raritan Regional School District. Data through ${c.latest}; last checked against NJDOE ${c.verified}. Suppressed small-group values are shown as "${dash}" and never estimated. Please cite "${SITE_NAME}, using NJDOE data" and link to the page.`

const ABOUT = (c) => `> Free, independent scorecard for Bridgewater-Raritan Regional School District (NJDOE 35-0555), which serves Bridgewater Township and Raritan Borough in Somerset County, New Jersey: state test results, statewide rankings, student growth, budgets and spending per student, compared with neighboring districts (Bernards, Montgomery, Hillsborough, Watchung Hills), Somerset County, the state and New Jersey's Top 20 districts. Data through ${c.latest}; rebuilt monthly from New Jersey Department of Education files (last checked ${c.verified}).`

function viewMd(c, v) {
  return `# ${VIEW_META[v].title}

${ABOUT(c)}

${VIEW_META[v].description}

Interactive view: ${canonicalFor(v)}

${SECTIONS[v](c)}

${FOOTER(c)}
`
}

function llmsTxt(c) {
  const views = Object.keys(VIEW_META)
  const exp = {
    proficiency: 'ELA, Math, Science, Algebra I and grade-level proficiency by district, school, year and student group, with state rates',
    growth: 'median Student Growth Percentiles by grade, subject and group', absenteeism: 'chronic absenteeism by district, school and group',
    staffing: 'enrollment, teachers, administrators and ratios', algebra1: 'Algebra I results by group', highschool: 'AP, SAT, dual enrollment and graduation rates',
    spending: "Taxpayers' Guide per-pupil spending indicators, with Top 20 median, Somerset, state and group averages",
    budget: 'User-Friendly Budget lines, tax levy, state aid, enrollment and tax rates', benchmarks: 'statewide ranks, Top 20 cutoffs, medians and Somerset averages for every measure',
  }
  return `# ${SITE_NAME}

${ABOUT(c)}

The interactive site is a JavaScript app whose views live in the query string (for example ${SITE_URL}/?view=fiscal). Every view also has a plain Markdown version below, and requesting any view URL with \`Accept: text/markdown\` returns that Markdown. All figures come from the same data as the charts; nothing is estimated.

## Views

${views.map((v) => `- [${VIEW_META[v].title}](${SITE_URL}/md/${v}.md): ${VIEW_META[v].description}`).join('\n')}

## Schools

${schoolList(c.d.meta.schools).map((s) => `- [${s.name}](${SITE_URL}/md/school-${s.code}.md): test results by grade vs. the state, attendance and growth`).join('\n')}

## Data

- [Data dictionary](${SITE_URL}/data/README.md): every file and column, units and caveats
- [brrsdData.json](${SITE_URL}/data/brrsdData.json): the full normalized dataset behind the site
${Object.entries(exp).map(([f, t]) => `- [${f}.csv](${SITE_URL}/data/exports/${f}.csv): ${t}`).join('\n')}

## Optional

- [Everything in one file](${SITE_URL}/llms-full.txt)
- [Sitemap](${SITE_URL}/sitemap.xml)
- Contact: bridgewaterfuturefirst@gmail.com
`
}

function llmsFull(c) {
  const views = Object.keys(VIEW_META).filter((v) => v !== 'school')
  return `# ${SITE_NAME}: full text

${ABOUT(c)}

${views.map((v) => `## ${VIEW_META[v].title}\n\n${VIEW_META[v].description}\n\nInteractive view: ${canonicalFor(v)}\n\n${SECTIONS[v](c).replace(/^### /gm, '#### ')}`).join('\n\n')}

${FOOTER(c)}
`
}

/* ---------- data dictionary ---------- */

const COLS = {
  year: 'School year, e.g. 2024-25. Budget years after the latest audit are budgets.', era: 'Test era: PARCC (2014-15 to 2018-19), COVID_WAIVER (2019-20, 2020-21: no state tests), NJSLA (2021-22 on).',
  districtCode: 'NJDOE county-district code (35-0555 = Bridgewater-Raritan).', districtName: 'District name.', schoolCode: 'NJDOE school code within the district; blank = district-level row.',
  schoolName: 'School name.', subject: 'ELA, Math or Science.', test: 'Grade or course tested (All = all tested grades; Grades 5-8 = weighted grades 5-8 composite).',
  group: 'Student group: All Students, Economically Disadvantaged, Students with Disabilities.', validScores: 'Number of valid test scores.',
  rate: 'Percent (0-100) meeting or exceeding expectations, or the chronic absenteeism rate.', stateRate: 'New Jersey rate for the same grades/test and group.',
  source: 'NJDOE file and sheet the value came from; "derived" means computed by this project from NJDOE rows.', assessment: 'Assessment name.',
  grade: 'Grade for growth (All = district/school overall).', msgp: 'Median Student Growth Percentile (50 = state median).', stateMsgp: 'State mSGP for the same group.',
  metric: 'Measure id (see metricLabel).', metricLabel: 'Plain-English measure name.', value: 'Value of the measure (units depend on the metric).', stateValue: 'New Jersey value for the same measure.',
  universe: 'Districts ranked: k12 (NJ K-12 districts) or all (all districts and charters).', n: 'Number of districts ranked or averaged.',
  best: 'Best value among ranked districts.', top10: 'Value of the 10th-best district.', top20: 'Value of the 20th-best district (the Top 20 cutoff).', median: 'Median across ranked districts.',
  somerset: 'Simple average of Somerset County K-12 districts.', somersetN: 'Number of Somerset districts averaged.',
  entity: 'District code or benchmark (TOP20_MEDIAN, SOMERSET_AVG, STATE_AVG, STATE_MEDIAN, GROUP_AVG:G…).', entityName: 'Name of the district or benchmark.',
  basis: 'actual (audited) or budgeted.', edition: 'Edition year of the NJDOE publication.', pct: 'Share of budgetary cost per pupil (%).', rank: 'NJDOE rank "r|n" within the comparison group (1 = lowest cost).',
  share: 'Share of the parent category (%).', total: 'Whole-district dollars.', enrollment: 'Enrolled students.', topYear: 'Test year used to pick the Top 20 districts.',
  stage: 'Budget stage: audited, revised budget or proposed budget.', enrollmentOnRoll: 'Full-time on-roll enrollment as advertised in the budget.',
  generalFundTotal: 'General-fund appropriations total (dollars).', operatingBudgetPerPupil:'General-fund operating budget per pupil (dollars).', generalFundTaxLevy: 'School tax levy (dollars).', tuition: 'Out-of-district tuition (dollars).',
  teachers: 'Teachers (FTE).', administrators: 'Administrators (FTE).', studentTeacherRatio: 'Students per teacher.', studentAdminRatio: 'Students per administrator.',
  teachersPerAdmin: 'Teachers per administrator.', teachersEstimated: 'true if the count was estimated from ratios.', administratorsEstimated: 'true if the count was estimated from ratios.',
  studentAdminRatioCorrected: 'Students per administrator after correcting the estimate.',
}

function dataReadme(c, root) {
  const dir = resolve(root, 'public/data/exports')
  const files = readdirSync(dir).filter((f) => f.endsWith('.csv')).sort()
  const budgetFields = c.d.meta.budget.fields
  const sections = files.map((f) => {
    const cols = readFileSync(resolve(dir, f), 'utf8').split('\n', 1)[0].split(',')
    return `## ${f}\n\nURL: ${SITE_URL}/data/exports/${f}\n\n${table(['Column', 'Meaning'], cols.map((k) => {
      const rank = k.match(/^rank (.+)$/)
      return [`\`${k}\``, rank ? `Statewide rank of ${rank[1]} (1 = best; for chronic absenteeism, 1 = lowest).` : COLS[k] ?? budgetFields[k] ?? c.d.meta.spending.metrics[k]?.label ?? dash]
    }))}`
  })
  return `# ${SITE_NAME} data dictionary

${ABOUT(c)}

All files are free to use. Please credit "${SITE_NAME}, using NJDOE data". Percentages are 0-100. Blank cells are NJDOE-suppressed or not published and are never estimated.

Notes:
${[...c.d.meta.notes, ...c.d.meta.spending.notes, ...c.d.meta.budget.notes].map((n) => `- ${n}`).join('\n')}

## brrsdData.json

URL: ${SITE_URL}/data/brrsdData.json. One object with \`meta\` (districts, schools, years, definitions, Top 20 member lists) and one array per dataset (\`proficiency\`, \`growth\`, \`absenteeism\`, \`staffing\`, \`highschool\`, \`spending\`, \`budget\`, \`benchmarks\`) using the same fields as the CSVs below.

${sections.join('\n\n')}
`
}

export default function agents() {
  let root = process.cwd()
  return {
    name: 'brrsd-agents',
    configResolved(cfg) { root = cfg.root },
    generateBundle() {
      const c = context(JSON.parse(readFileSync(resolve(root, 'public/data/brrsdData.json'), 'utf8')))
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source })
      emit('llms.txt', llmsTxt(c))
      emit('llms-full.txt', llmsFull(c))
      for (const v of Object.keys(VIEW_META)) emit(`md/${v}.md`, viewMd(c, v))
      for (const s of schoolList(c.d.meta.schools)) emit(`md/school-${s.code}.md`, schoolMd(c, s))
      emit('data/README.md', dataReadme(c, root))
    },
  }
}
