/*
 * URL query-param state. Every filter that changes what a chart shows lives in
 * the query string, so any view can be bookmarked or shared exactly as seen:
 *   /?view=school&school=065&subject=Math#chart-school-grades
 * The hash is reserved for a chart anchor. Old "#achievement"-style links are
 * rewritten to ?view=achievement on load.
 */
import { useCallback, useSyncExternalStore } from 'react'

// Keys kept when switching views (the benchmark selection follows the reader).
const GLOBAL_KEYS = ['cmp']
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
if (typeof window !== 'undefined') window.addEventListener('popstate', emit)
const snapshot = () => location.search

const params = () => new URLSearchParams(location.search)
function write(p, { push = false, hash } = {}) {
  const q = p.toString().replace(/%2C/gi, ',') // keep lists readable in shared links
  const h = hash === undefined ? location.hash : hash ? `#${hash}` : ''
  const url = `${location.pathname}${q ? `?${q}` : ''}${h}`
  if (url !== `${location.pathname}${location.search}${location.hash}`) history[push ? 'pushState' : 'replaceState'](null, '', url)
  emit()
}

export function getParam(key) {
  return params().get(key)
}

/** Change several params at once; null/undefined (or the default) removes a key. */
export function setParams(values, opts) {
  const p = params()
  for (const [k, v] of Object.entries(values)) {
    if (v == null || v === '') p.delete(k)
    else p.set(k, String(v))
  }
  write(p, opts)
}

/** Switch views: drop the old view's filters, keep global ones, push a history entry. */
export function goTo(view, values = {}, { hash = null } = {}) {
  const old = params()
  const p = new URLSearchParams()
  if (view && view !== 'overview') p.set('view', view)
  for (const k of GLOBAL_KEYS) if (old.has(k)) p.set(k, old.get(k))
  for (const [k, v] of Object.entries(values)) if (v != null && v !== '') p.set(k, String(v))
  write(p, { push: true, hash })
  window.scrollTo({ top: 0 })
}

export function hrefFor(view, values = {}) {
  const p = new URLSearchParams()
  if (view && view !== 'overview') p.set('view', view)
  for (const [k, v] of Object.entries(values)) if (v != null && v !== '') p.set(k, String(v))
  const q = p.toString()
  return `${location.pathname}${q ? `?${q}` : ''}`
}

/**
 * [value, setValue] bound to one query param. `options` (optional) is the list of
 * valid values: anything else in the URL falls back to the default.
 */
export function useUrlState(key, def, options) {
  const search = useSyncExternalStore(subscribe, snapshot, snapshot)
  const raw = new URLSearchParams(search).get(key)
  const valid = raw != null && (!options || options.includes(raw))
  const value = valid ? raw : def
  const set = useCallback((v) => setParams({ [key]: v === def ? null : v }), [key, def])
  return [value, set]
}

/** Multi-select variant: a comma-separated list. */
export function useUrlList(key, def, options) {
  const search = useSyncExternalStore(subscribe, snapshot, snapshot)
  const raw = new URLSearchParams(search).get(key)
  const list = raw == null ? def : raw === 'none' ? [] : raw.split(',').filter((v) => !options || options.includes(v))
  const set = useCallback((next) => {
    const same = next.length === def.length && next.every((v) => def.includes(v))
    setParams({ [key]: same ? null : next.length ? next.join(',') : 'none' })
  }, [key, def])
  return [list, set]
}

export function useView(validIds) {
  const search = useSyncExternalStore(subscribe, snapshot, snapshot)
  const v = new URLSearchParams(search).get('view')
  return validIds.includes(v) ? v : 'overview'
}

/** Rewrite legacy "#tab" links to "?view=tab" (keeps old shared links working). */
export function migrateLegacyHash(validIds) {
  const h = location.hash.slice(1)
  if (h && validIds.includes(h)) {
    const p = params()
    if (h === 'overview') p.delete('view')
    else p.set('view', h)
    write(p, { hash: null })
  }
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1)
    if (validIds.includes(id)) goTo(id)
  })
}
