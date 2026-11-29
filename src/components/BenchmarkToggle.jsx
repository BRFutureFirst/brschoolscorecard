import { Line } from 'recharts'
import { BENCH_STYLE, DEFAULT_BENCH, PROF_BENCH, benchLabel } from '../lib/benchmarks.js'
import { useUrlList } from '../lib/urlState.js'
import MetricTooltip from './MetricTooltip.jsx'

const ALL_KEYS = Object.keys(BENCH_STYLE)

/** The reader's selected comparison lines, shared by every chart and kept in ?cmp=… */
export function useBenchmarks(options = PROF_BENCH) {
  const [list, setList] = useUrlList('cmp', DEFAULT_BENCH, ALL_KEYS)
  return [list.filter((k) => options.includes(k)), setList, list]
}

/** Multi-select chips: "Compare with: [Top 20] [NJ state] [Neighbors] [Somerset]". */
export function BenchmarkToggle({ options = PROF_BENCH, spend = false }) {
  const [, setList, all] = useBenchmarks(options)
  const toggle = (k) => setList(all.includes(k) ? all.filter((x) => x !== k) : [...all, k])
  return (
    <fieldset className="flex flex-wrap items-center gap-2 text-sm">
      <legend className="sr-only">Compare with</legend>
      <span className="text-secondary mr-1" aria-hidden="true">Compare with</span>
      {options.map((k) => {
        const s = BENCH_STYLE[k]
        const on = all.includes(k)
        return (
          <span key={k} className="inline-flex items-center">
            <button type="button" className="bench-chip" aria-pressed={on} onClick={() => toggle(k)}>
              <svg width="18" height="6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" stroke={s.stroke} strokeWidth="2" strokeDasharray={s.dash} /></svg>
              {benchLabel(k, spend)}
              <span aria-hidden="true" className="bench-check">{on ? '✓' : '+'}</span>
            </button>
            {s.term && <span className="ml-0.5"><MetricTooltip term={s.term}><span className="sr-only">What is the {benchLabel(k, spend)}?</span></MetricTooltip></span>}
          </span>
        )
      })}
    </fieldset>
  )
}

/** Recharts <Line> elements for the selected benchmarks (call as a function: Recharts needs direct children). */
export function benchLines(selected, { spend = false, keyOf = (k) => benchLabel(k, spend), color } = {}) {
  return selected.map((k) => (
    <Line key={`bench-${k}`} dataKey={keyOf(k)} name={keyOf(k)} stroke={color ?? BENCH_STYLE[k].stroke} strokeDasharray={BENCH_STYLE[k].dash}
      strokeWidth={k === 'top20' ? 2 : 1.75} dot={false} connectNulls={false} isAnimationActive={false} />
  ))
}

/** PeerBars reference descriptors for the selected benchmarks. */
export const benchRefs = (selected, valueOf, spend = false) => selected.map((k) => ({
  value: valueOf(k), label: benchLabel(k, spend), stroke: BENCH_STYLE[k].stroke, dash: BENCH_STYLE[k].dash,
}))
