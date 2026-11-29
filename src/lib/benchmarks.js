/* Statewide benchmarks (Top 20 cutoffs, ranks, Somerset averages) and comparison lines. */
import { useMemo } from 'react'
import { TARGET, fmt, fmtPct, isK12, match, mean, orderedDistricts } from './format.js'

// How each benchmark metric is read from the district datasets.
export const METRIC_SPEC = {
  ela: { ds: 'proficiency', f: { subject: 'ELA', test: 'All' }, field: 'rate', state: 'stateRate' },
  math: { ds: 'proficiency', f: { subject: 'Math', test: 'All' }, field: 'rate', state: 'stateRate' },
  science: { ds: 'proficiency', f: { subject: 'Science', test: 'All' }, field: 'rate', state: 'stateRate' },
  algebra1: { ds: 'proficiency', f: { subject: 'Math', test: 'Algebra I' }, field: 'rate', state: 'stateRate' },
  math58: { ds: 'proficiency', f: { subject: 'Math', test: 'Grades 5-8' }, field: 'rate', state: 'stateRate' },
  msgpEla: { ds: 'growth', f: { subject: 'ELA', grade: 'All' }, field: 'msgp', state: 'stateMsgp' },
  msgpMath: { ds: 'growth', f: { subject: 'Math', grade: 'All' }, field: 'msgp', state: 'stateMsgp' },
  absenteeism: { ds: 'absenteeism', f: {}, field: 'rate', state: 'stateRate' },
  grad4: { ds: 'highschool', f: { metric: 'grad4' }, field: 'value', state: 'stateValue' },
  grad5: { ds: 'highschool', f: { metric: 'grad5' }, field: 'value', state: 'stateValue' },
  apCourse: { ds: 'highschool', f: { metric: 'apCourse' }, field: 'value', state: 'stateValue' },
  apScore3: { ds: 'highschool', f: { metric: 'apScore3' }, field: 'value', state: 'stateValue' },
  dualEnroll: { ds: 'highschool', f: { metric: 'dualEnroll' }, field: 'value', state: 'stateValue' },
  satTotal: { ds: 'highschool', f: { metric: 'satTotal' }, field: 'value', state: 'stateValue' },
}
export const METRIC_SECTIONS = [
  { title: 'State tests (grades 3-11)', metrics: ['ela', 'math', 'science', 'algebra1', 'math58', 'msgpEla', 'msgpMath'] },
  { title: 'High school: AP, SAT and graduation', metrics: ['apCourse', 'apScore3', 'satTotal', 'grad4', 'grad5', 'dualEnroll'] },
  { title: 'Attendance', metrics: ['absenteeism'] },
]
export const METRIC_ORDER = METRIC_SECTIONS.flatMap((s) => s.metrics)
const UNIVERSE_SHORT = { k12: 'NJ K-12 districts', all: 'all NJ districts' }
export const universeShort = (meta, metric, universe) => (universe === 'k12' && meta?.metrics?.[metric]?.highSchool ? 'NJ districts with a high school' : UNIVERSE_SHORT[universe])

export function useBench(data) {
  return useMemo(() => {
    const m = new Map()
    for (const b of data.benchmarks ?? []) m.set(`${b.year}|${b.metric}|${b.group}|${b.universe}`, b)
    return (year, metric, group, universe = 'k12') => m.get(`${year}|${metric}|${group}|${universe}`)
  }, [data])
}

// get(metric, year, districtCode, group) -> value; getState(metric, year, group) -> NJ state average.
export function useMetricValue(data) {
  return useMemo(() => {
    const m = new Map()
    const s = new Map()
    for (const [metric, spec] of Object.entries(METRIC_SPEC)) {
      for (const r of data[spec.ds] ?? []) {
        if (r.schoolCode || !match(r, spec.f)) continue
        m.set(`${metric}|${r.year}|${r.districtCode}|${r.group}`, r[spec.field])
        if (r.districtCode === TARGET && r[spec.state] != null) s.set(`${metric}|${r.year}|${r.group}`, r[spec.state])
      }
    }
    const get = (metric, year, d, group) => m.get(`${metric}|${year}|${d}|${group}`) ?? null
    get.state = (metric, year, group) => s.get(`${metric}|${year}|${group}`) ?? null
    return get
  }, [data])
}

export const benchFmt = (meta, metric) => (v) => (v == null ? '–'
  : meta?.metrics?.[metric]?.unit === 'score' ? Math.round(v).toLocaleString()
    : meta?.metrics?.[metric]?.unit === 'sgp' ? fmt(v) : fmtPct(v))
// Positive = short of the goal, in the metric's own units (points).
export function shortfall(meta, metric, value, goal) {
  if (value == null || goal == null) return null
  return meta.metrics[metric].higherIsBetter ? goal - value : value - goal
}

/* ---- Benchmark comparison lines (the multi-select toggle) ------------------ */
// Neutral inks with distinct dash patterns: district colors stay reserved for districts.
export const BENCH_STYLE = {
  top20: { label: 'Top 20 cutoff', spendLabel: 'Top 20 median', term: 'Top 20', stroke: 'var(--text-primary)', dash: '6 3' },
  state: { label: 'NJ state average', term: null, stroke: 'var(--neutral-series)', dash: '2 3' },
  peers: { label: 'Neighbor average', term: 'Neighbors', stroke: 'var(--text-secondary)', dash: '10 3 2 3' },
  somerset: { label: 'Somerset County avg', term: 'Somerset', stroke: 'var(--text-muted)', dash: '12 4' },
  group: { label: 'K-12 3,501+ avg', term: null, stroke: 'var(--text-muted)', dash: '1 4' },
}
export const PROF_BENCH = ['top20', 'state', 'peers', 'somerset']
export const SPEND_BENCH = ['top20', 'state', 'peers', 'somerset', 'group']
export const DEFAULT_BENCH = ['top20', 'state']
export const benchLabel = (key, spend) => (spend && BENCH_STYLE[key].spendLabel) || BENCH_STYLE[key].label

/** profRef(key, metric, year, group, universe) -> benchmark value for a test / outcome measure. */
export function useProfRef(data) {
  const bench = useBench(data)
  const get = useMetricValue(data)
  return useMemo(() => {
    const peers = orderedDistricts(data.meta).filter((d) => d !== TARGET)
    const hs = (m) => data.meta.benchmarks?.metrics?.[m]?.highSchool
    return (key, metric, year, group, universe = 'k12') => {
      if (key === 'top20') return bench(year, metric, group, universe)?.top20 ?? null
      if (key === 'somerset') return bench(year, metric, group, universe)?.somerset ?? null
      if (key === 'state') return get.state(metric, year, group)
      if (key === 'peers') {
        const v = mean(peers.filter((d) => hs(metric) || isK12(data.meta, d)).map((d) => get(metric, year, d, group)))
        return v == null ? null : Math.round(v * 10) / 10
      }
      return null
    }
  }, [data, bench, get])
}

/** spendRef(key, year, metric, pct) -> benchmark value for a spending indicator. */
export function useSpendRef(data) {
  return useMemo(() => {
    const m = new Map()
    for (const r of data.spending ?? []) m.set(`${r.year}|${r.entity}|${r.metric}`, r)
    const val = (y, e, metric, pct) => { const r = m.get(`${y}|${e}|${metric}`); return (pct ? r?.pct : r?.value) ?? null }
    const k12Peers = orderedDistricts(data.meta).filter((d) => d !== TARGET && isK12(data.meta, d))
    const ENT = { top20: 'TOP20_MEDIAN', state: 'STATE_AVG', somerset: 'SOMERSET_AVG', group: 'GROUP_AVG:G' }
    const ref = (key, y, metric, pct) => {
      if (key === 'peers') return mean(k12Peers.map((d) => val(y, d, metric, pct)))
      return ENT[key] ? val(y, ENT[key], metric, pct) : null
    }
    ref.val = val
    ref.k12Peers = k12Peers
    return ref
  }, [data])
}
