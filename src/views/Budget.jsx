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
import { useUrlState } from '../lib/urlState.js'
import { BenchmarkToggle, benchLines, benchRefs, useBenchmarks } from '../components/BenchmarkToggle.jsx'
import MetricTooltip from '../components/MetricTooltip.jsx'
import {
  Card, Control, DataTable, DownloadButtons, PeerBars, Stat, axisProps, gridProps, pctAxis, tooltipFmt, waiverBand,
} from '../components/ui.jsx'

/* ------------------------------------------------------------------------- */
/* View 5: Budget & staffing                                                  */
/* ------------------------------------------------------------------------- */
const STAGE_LABEL = { audited: 'actual', 'revised budget': 'revised budget', 'proposed budget': 'proposed budget' }
const BUDGET_LINES = ['regularInstruction', 'specialEdInstruction', 'tuition', 'relatedServices', 'childStudyTeams', 'guidance',
  'libraryMedia', 'healthServices', 'schoolAdministration', 'generalAdministration', 'centralServices', 'plantOperations',
  'transportation', 'athletics', 'employeeBenefits', 'debtService']

export default function Budget({ data, fiscal }) {
  const staff = where(data.staffing, { districtCode: TARGET, schoolCode: null }).sort((a, b) => a.year.localeCompare(b.year))
  const fy = fiscal?.years ?? {}
  const budgetRows = where(data.budget, { districtCode: TARGET })
  const bud = (y) => budgetRows.find((r) => r.year === y)
  const spendOf = (y, m) => (data.spending ?? []).find((r) => r.year === y && r.entity === TARGET && r.metric === m)?.value ?? null
  const years = [...new Set([...staff.map((s) => s.year), ...budgetRows.map((b) => b.year), ...Object.keys(fy)])].sort()
  // NJDOE figures, unless fiscal_overrides.json sets a value for that year.
  const pickF = (f, key, auto) => (f[key] ?? auto ?? null)
  const rows = years.map((y) => {
    const s = staff.find((r) => r.year === y) ?? {}
    const f = fy[y] ?? {}
    const b = bud(y) ?? {}
    return {
      year: y, enrollment: s.enrollment ?? null, teachers: s.teachers ?? null, administrators: s.administrators ?? null,
      teachersEstimated: s.teachersEstimated ?? false, administratorsEstimated: s.administratorsEstimated ?? false,
      studentTeacherRatio: s.studentTeacherRatio ?? null, studentAdminRatio: s.studentAdminRatio ?? null,
      teachersPerAdmin: s.teachersPerAdmin ?? null,
      budgetStage: b.stage ? STAGE_LABEL[b.stage] : null,
      totalOperatingBudget: pickF(f, 'totalOperatingBudget', b.totalOperatingBudget),
      generalFundTaxLevy: b.generalFundTaxLevy ?? null, stateAid: b.stateAid ?? null, employeeBenefits: b.employeeBenefits ?? null,
      adminCostPerPupil: pickF(f, 'adminCostPerPupil', spendOf(y, 'admin')),
      budgetedCostPerPupil: pickF(f, 'budgetedCostPerPupil', spendOf(y, 'budgetaryCost')),
    }
  })
  const hasFiscal = rows.some((r) => r.totalOperatingBudget != null || r.adminCostPerPupil != null)
  const latestB = [...budgetRows].sort((a, z) => a.year.localeCompare(z.year)).pop()
  const prevB = latestB && budgetRows.find((r) => r.year === years[years.indexOf(latestB.year) - 1])
  const pctChange = (k) => (latestB?.[k] && prevB?.[k] ? ((latestB[k] - prevB[k]) / prevB[k]) * 100 : null)
  const fields = data.meta.budget?.fields ?? {}
  const lineYears = budgetRows.map((r) => r.year).sort()
  const lineRows = BUDGET_LINES.filter((k) => budgetRows.some((r) => r[k] != null)).map((k) => {
    const o = { line: fields[k] ?? k, key: k }
    for (const y of lineYears) o[y] = bud(y)?.[k] ?? null
    const a = bud(lineYears[0])?.[k], z = bud(lineYears[lineYears.length - 1])?.[k]
    o.change = a && z ? Math.round(((z - a) / a) * 100) : null
    return o
  })
  const taxRows = budgetRows.filter((r) => r.taxRates?.length).flatMap((r) => r.taxRates.map((t) => ({ year: r.year, ...t })))
  const munis = [...new Set(taxRows.map((t) => t.municipality))]
  const taxTable = [...new Set(taxRows.map((t) => t.year))].sort().map((y) => ({
    year: y, ...Object.fromEntries(munis.map((m) => [m, taxRows.find((t) => t.year === y && t.municipality === m)?.rate ?? null])),
  }))
  // Indexed overlay: every measure relative to its own first available year = 100 (one shared axis, no dual scale).
  const measures = [
    { key: 'teachers', label: 'Classroom teachers', color: 'var(--series-1)' },
    { key: 'administrators', label: 'Administrators', color: 'var(--series-2)' },
    { key: 'enrollment', label: 'Enrollment', color: 'var(--series-3)' },
    { key: 'totalOperatingBudget', label: 'Operating budget', color: 'var(--series-4)' },
    { key: 'adminCostPerPupil', label: 'Admin cost / pupil', color: 'var(--series-5)' },
  ].filter((m) => rows.some((r) => r[m.key] != null))
  const baseYear = rows.find((r) => measures.every((m) => r[m.key] != null))?.year ?? rows.find((r) => r.teachers != null)?.year
  const baseRow = rows.find((r) => r.year === baseYear) ?? {}
  const indexed = rows.map((r) => {
    const o = { year: r.year }
    for (const m of measures) o[m.label] = r[m.key] != null && baseRow[m.key] ? Number(((r[m.key] / baseRow[m.key]) * 100).toFixed(1)) : null
    return o
  }).filter((r) => measures.some((m) => r[m.label] != null))

  const districts = orderedDistricts(data.meta)
  const latestYear = [...new Set(where(data.staffing, { schoolCode: null }).filter((r) => r.studentTeacherRatio).map((r) => r.year))].sort().pop()
  const peerRows = districts.map((d) => {
    const s = first(data.staffing, { year: latestYear, districtCode: d, schoolCode: null }) ?? {}
    return { district: data.meta.districts[d].short, districtCode: d, year: latestYear, studentTeacherRatio: s.studentTeacherRatio ?? null,
      studentAdminRatio: s.studentAdminRatio ?? null, teachers: s.teachers ?? null, administrators: s.administrators ?? null, teachersPerAdmin: s.teachersPerAdmin ?? null }
  })

  // Plain-English headlines.
  const lastRow = [...rows].reverse().find((r) => r.teachers != null && r.enrollment != null)
  const pctCh = (k) => (lastRow?.[k] != null && baseRow[k] ? Math.round(((lastRow[k] - baseRow[k]) / baseRow[k]) * 100) : null)
  const pc = (v) => (v == null ? null : v === 0 ? 'unchanged' : `${v > 0 ? 'up' : 'down'} ${Math.abs(v)}%`)
  const idxTake = lastRow && baseYear && lastRow.year !== baseYear
    ? `From ${baseYear} to ${lastRow.year}, enrollment is ${pc(pctCh('enrollment'))}, classroom teachers ${pc(pctCh('teachers'))} and administrators ${pc(pctCh('administrators'))}.` : null
  const hcTake = lastRow ? `In ${lastRow.year}, BRRSD had ${Math.round(lastRow.teachers).toLocaleString()} classroom teachers and ${Math.round(lastRow.administrators)} administrators${lastRow.teachersPerAdmin ? `, about ${fmt(lastRow.teachersPerAdmin, 0)} teachers per administrator` : ''}.` : null
  const pr = peerRows.filter((r) => r.studentAdminRatio != null).sort((a, z) => z.studentAdminRatio - a.studentAdminRatio)
  const me = pr.find((r) => r.districtCode === TARGET)
  const ratioTake = me ? `BRRSD has ${fmt(me.studentAdminRatio, 0)} students per administrator in ${latestYear}, #${pr.indexOf(me) + 1} of ${pr.length} neighbors (higher = leaner administration).` : null
  const bigLine = [...lineRows].filter((r) => r.change != null).sort((a, z) => z.change - a.change)[0]
  const lineTake = bigLine ? `The fastest-growing line since ${lineYears[0]} is ${bigLine.line.toLowerCase()} (${bigLine.change > 0 ? '+' : ''}${bigLine.change}%).` : null
  const taxLast = taxTable[taxTable.length - 1]
  const taxTake = taxLast ? `${taxLast.year} school tax rate: ${list(munis.filter((m) => taxLast[m] != null).map((m) => `$${taxLast[m].toFixed(3)} in ${m}`))} per $100 of assessed value.` : null

  return (
    <div className="space-y-5">
      {!hasFiscal && (
        <div className="card p-4 text-sm text-secondary leading-relaxed" role="note">
          <strong className="text-[color:var(--text-primary)]">Budget figures not available.</strong> NJDOE's User-Friendly Budget
          files could not be loaded this time; they are retried on the next monthly update. Staffing data below comes from NJDOE.
        </div>
      )}
      {latestB && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{latestB.year} budget <span className="chip ml-1">{STAGE_LABEL[latestB.stage]}</span></h2>
            <a className="text-xs underline text-muted" href={data.meta.budget.source}>NJDOE User-Friendly Budget summaries</a>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[['totalOperatingBudget', 'Operating budget'], ['generalFundTaxLevy', 'School tax levy'], ['stateAid', 'State aid'], ['employeeBenefits', 'Employee benefits']].map(([k, label]) => (
              <Stat key={k} label={label} value={money(latestB[k])} neutral unit="%"
                delta={pctChange(k)} deltaLabel={prevB ? `vs ${prevB.year} ${STAGE_LABEL[prevB.stage]}` : ''} />
            ))}
          </div>
        </>
      )}
      <Card id="budget-indexed" takeaway={idxTake} title="Staffing, enrollment & budget, indexed" subtitle={`Each line = 100 in ${baseYear ?? 'the first year'}; one shared scale so different units can be compared without a misleading dual axis`}
        name="brrsd_staffing_budget" rows={rows}
        table={<DataTable rows={rows} columns={[
          { key: 'year', label: 'Year' }, { key: 'enrollment', label: 'Enrollment', render: (v) => (v == null ? '–' : v.toLocaleString()) },
          { key: 'teachers', label: 'Teachers', render: (v, r) => (v == null ? '–' : `${v}${r.teachersEstimated ? '*' : ''}`) },
          { key: 'administrators', label: 'Admins', render: (v, r) => (v == null ? '–' : `${v}${r.administratorsEstimated ? '*' : ''}`) },
          { key: 'studentTeacherRatio', label: 'Students / teacher', render: (v) => fmt(v, 0) },
          { key: 'studentAdminRatio', label: 'Students / admin', render: (v) => fmt(v, 0) },
          { key: 'totalOperatingBudget', label: 'Operating budget', render: money },
          { key: 'budgetStage', label: 'Budget basis', render: (v) => v ?? '–' },
          { key: 'budgetedCostPerPupil', label: 'Budgetary cost / pupil', render: money },
          { key: 'adminCostPerPupil', label: 'Admin $ / pupil', render: money },
        ]} />}
        footnote="* Estimated as enrollment ÷ NJDOE's published student-to-staff ratio for years that did not publish headcounts. Staff counts are NJDOE full-time-equivalent figures as of October of the school year. Budget figures come from NJDOE's User-Friendly Budget summaries: audited actuals where available, otherwise the revised or proposed budget (see 'Budget basis' in the table). Admin $ / pupil is NJDOE's budgetary-cost administration figure. Values in public/data/fiscal_overrides.json, if any, take precedence.">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={indexed} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="year" {...axisProps} />
            <YAxis {...axisProps} width={40} domain={['auto', 'auto']} />
            <Tooltip formatter={(v) => `${fmt(v)} (index)`} />
            <Legend />
            <ReferenceLine y={100} stroke="var(--text-muted)" strokeDasharray="4 4" />
            {measures.map((m) => <Line key={m.key} dataKey={m.label} stroke={m.color} strokeWidth={2} dot={{ r: 4 }} connectNulls isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card id="budget-headcount" takeaway={hcTake} title="Teachers vs. administrators" subtitle="Bridgewater-Raritan headcount (NJDOE)" name="brrsd_headcount" rows={rows.filter((r) => r.teachers != null)}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={rows.filter((r) => r.teachers != null)} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} barGap={2}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="year" {...axisProps} />
              <YAxis {...axisProps} width={40} />
              <Tooltip />
              <Legend />
              <Bar dataKey="teachers" name="Teachers" fill="var(--series-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="administrators" name="Administrators" fill="var(--series-2)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card id="budget-admin-ratio" takeaway={ratioTake} title={`Students per administrator · ${latestYear ?? ''}`} subtitle="Higher = leaner central/building administration"
          name="peer_staff_ratios" rows={peerRows}
          table={<DataTable rows={peerRows} columns={[{ key: 'district', label: 'District' },
            { key: 'studentTeacherRatio', label: 'Students / teacher', render: (v) => fmt(v, 0) },
            { key: 'studentAdminRatio', label: 'Students / admin', render: (v) => fmt(v, 0) },
            { key: 'teachers', label: 'Teachers', render: (v) => v ?? '–' }, { key: 'administrators', label: 'Admins', render: (v) => v ?? '–' }]} />}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={peerRows} layout="vertical" margin={{ top: 4, right: 48, left: 8, bottom: 0 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} />
              <YAxis type="category" dataKey="district" {...axisProps} width={120} />
              <Tooltip />
              <Bar dataKey="studentAdminRatio" name="Students per admin" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                {peerRows.map((r) => <Cell key={r.districtCode} fill={DISTRICT_COLOR[r.districtCode]} />)}
                <LabelList dataKey="studentAdminRatio" position="right" style={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
      {lineRows.length > 0 && (
        <Card id="budget-lines" takeaway={lineTake} gaps={['budget']} title="Selected budget lines" subtitle={`Bridgewater-Raritan, whole-district dollars. ${lineYears.filter((y) => bud(y)?.basis === 'budgeted').map((y) => `${y} = ${STAGE_LABEL[bud(y).stage]}`).join('; ')}; earlier years are audited actuals.`}
          name="brrsd_budget_lines" rows={lineRows.map(({ key, ...r }) => r)}
          footnote="Each line is the NJDOE 'Total' for that budget function in the general fund (debt service is its own fund). Employee benefits are budgeted centrally, so the lines above them are mostly salaries, supplies and services.">
          <div className="overflow-x-auto">
            <DataTable rows={lineRows} columns={[{ key: 'line', label: 'Budget line' },
              ...lineYears.map((y) => ({ key: y, label: `${y}${bud(y)?.basis === 'budgeted' ? '*' : ''}`, render: money })),
              { key: 'change', label: `Change since ${lineYears[0]}`, render: (v) => (v == null ? '–' : `${v > 0 ? '+' : ''}${v}%`) }]} />
          </div>
        </Card>
      )}
      {taxTable.length > 0 && (
        <Card id="budget-tax" takeaway={taxTake} title={<>Estimated school tax rates <MetricTooltip term="Tax Levy"><span className="sr-only">What is the tax levy?</span></MetricTooltip></>} subtitle="General-fund school tax rate per $100 of assessed value, set with each year's proposed budget"
          name="brrsd_school_tax_rates" rows={taxTable}
          footnote="Rates differ by town because each municipality's share of the levy is apportioned by equalized property value, while assessments are on each town's own basis. Equalized tax rates are included in brrsdData.json.">
          <div className="overflow-x-auto">
            <DataTable rows={taxTable} columns={[{ key: 'year', label: 'Year' }, ...munis.map((m) => ({ key: m, label: m, render: (v) => (v == null ? '–' : `$${v.toFixed(3)}`) }))]} />
          </div>
        </Card>
      )}
    </div>
  )
}
