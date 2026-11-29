import MetricTooltip from './MetricTooltip.jsx'

const NOTES = {
  waiver: ['Waiver', 'No state tests in 2019-20 or 2020-21 (COVID-19), so those years are blank.'],
  growthGap: ['Waiver', 'Growth (mSGP) was not computed for 2019-20 through 2021-22.'],
  suppressed: ['Suppressed', '"–" means NJDOE suppressed the value (fewer than 10 students) or it was not tested.'],
  budget: [null, '* = a budgeted year, not yet audited actuals.'],
  structure: [null, 'Grades shown are the ones tested at each school through 2024-25. From 2026-27, primaries serve K-3, intermediates 4-5 and BRMS 6-8.'],
}

/** Small annotations explaining gaps or caveats in a chart's data. */
export default function GapNote({ kinds }) {
  if (!kinds?.length) return null
  return (
    <ul className="gap-notes">
      {kinds.filter((k) => NOTES[k]).map((k) => {
        const [term, text] = NOTES[k]
        return (
          <li key={k}>
            <span aria-hidden="true" className="gap-mark">⋯</span>
            <span>{text}{term && <> <MetricTooltip term={term}>Why?</MetricTooltip></>}</span>
          </li>
        )
      })}
    </ul>
  )
}
