/*
 * Cloudflare Pages Function for "/" only (assets and data files are served directly).
 * The app keeps its views in the query string (?view=fiscal, ?view=school&school=063), so
 * this rewrites the title, description, canonical and link-preview tags in index.html to
 * match the view being linked. Facebook and other link previews don't run JavaScript, and
 * search engines get the right canonical before rendering.
 */
import { VIEW_META, metaFor } from '../src/lib/seo.js'

let schoolNames = null
async function schools(env, request) {
  if (schoolNames) return schoolNames
  try {
    const r = await env.ASSETS.fetch(new URL('/seo/schools.json', request.url))
    schoolNames = r.ok ? await r.json() : {}
  } catch {
    schoolNames = {}
  }
  return schoolNames
}

class SetAttr {
  constructor(attr, value) { this.attr = attr; this.value = value }
  element(el) { el.setAttribute(this.attr, this.value) }
}
class SetText {
  constructor(value) { this.value = value }
  element(el) { el.setInnerContent(this.value) }
}

export async function onRequestGet({ request, env, next }) {
  const res = await next()
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res

  const q = new URL(request.url).searchParams
  const view = VIEW_META[q.get('view')] ? q.get('view') : 'overview'
  if (view === 'overview') return res // index.html already carries the overview tags

  const names = view === 'school' ? await schools(env, request) : {}
  const code = q.get('school')
  const schoolName = code && names[code] ? names[code] : null
  const { title, description, url } = metaFor(view, { school: schoolName ? code : null, schoolName })

  return new HTMLRewriter()
    .on('title', new SetText(title))
    .on('meta[name="description"]', new SetAttr('content', description))
    .on('link[rel="canonical"]', new SetAttr('href', url))
    .on('meta[property="og:url"]', new SetAttr('content', url))
    .on('meta[property="og:title"]', new SetAttr('content', title))
    .on('meta[property="og:description"]', new SetAttr('content', description))
    .on('meta[name="twitter:title"]', new SetAttr('content', title))
    .on('meta[name="twitter:description"]', new SetAttr('content', description))
    .transform(res)
}
