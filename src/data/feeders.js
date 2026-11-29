/*
 * BRRSD feeder pattern, 2026-27 configuration (primaries K-3, intermediates 4-5,
 * BRMS 6-8, BRHS 9-12). Edit here if the district changes school assignments.
 * Through 2025-26 the grades were K-4 / 5-6 / 7-8 / 9-12, which is what NJDOE's
 * test results (through 2024-25) reflect.
 */
export const STAGES = [
  { id: 'primary', label: 'Primary', grades: 'K-3', testedGrades: ['Grade 3', 'Grade 4'], formerGrades: 'K-4' },
  { id: 'intermediate', label: 'Intermediate', grades: '4-5', testedGrades: ['Grade 5', 'Grade 6'], formerGrades: '5-6' },
  { id: 'middle', label: 'Middle school', grades: '6-8', testedGrades: ['Grade 7', 'Grade 8', 'Algebra I'], formerGrades: '7-8' },
  { id: 'high', label: 'High school', grades: '9-12', testedGrades: ['Grade 9', 'Grade 10', 'Algebra I', 'Geometry'], formerGrades: '9-12' },
]

// Primary school -> intermediate school.
export const FEEDS = {
  '030': '065', // Adamsville -> Hillside
  '045': '065', // Crim -> Hillside
  '063': '065', // Hamilton -> Hillside
  '040': '048', // Bradley Gardens -> Eisenhower
  '067': '048', // John F. Kennedy -> Eisenhower
  '085': '048', // Milltown -> Eisenhower
  '105': '048', // Van Holten -> Eisenhower
}
export const MIDDLE = '010'
export const HIGH = '005'
export const INTERMEDIATES = ['065', '048']

export const stageOf = (code) => (FEEDS[code] ? 'primary' : INTERMEDIATES.includes(code) ? 'intermediate' : code === MIDDLE ? 'middle' : code === HIGH ? 'high' : null)

/** The full K-12 path that runs through a school (primary → intermediate → BRMS → BRHS). */
export function pathFor(code) {
  if (FEEDS[code]) return { primary: [code], intermediate: [FEEDS[code]], middle: [MIDDLE], high: [HIGH] }
  if (INTERMEDIATES.includes(code)) {
    return { primary: Object.keys(FEEDS).filter((p) => FEEDS[p] === code), intermediate: [code], middle: [MIDDLE], high: [HIGH] }
  }
  return null
}

const ORDER = ['primary', 'intermediate', 'middle', 'high']
/** meta.schools ({ '35-0555-065': 'Hillside Intermediate School' }) -> sorted [{ code, name, stage }] */
export function schoolList(schools) {
  return Object.entries(schools ?? {})
    .map(([k, name]) => ({ code: k.split('-').pop(), name, stage: stageOf(k.split('-').pop()) }))
    .sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage) || a.name.localeCompare(b.name))
}

export const SHORT_NAME = (name) => (name.startsWith('Bridgewater-Raritan')
  ? name.replace('Bridgewater-Raritan', 'BR').replace(' Regional', '')
  : name.replace(/ (Primary|Intermediate) School$/, ''))
