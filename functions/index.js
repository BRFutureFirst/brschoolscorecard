/*
 * Cloudflare Pages Function for "/" only (assets and data files are served directly).
 *
 * 1. The app keeps its views in the query string (?view=fiscal, ?view=school&school=063), so
 *    this rewrites the title, description, canonical and link-preview tags in index.html to
 *    match the view being linked. Link previews don't run JavaScript, and search engines get
 *    the right canonical before rendering.
 * 2. AI agents that ask for Markdown (Accept: text/markdown, or ?format=md) get the same
 *    view as Markdown, built from the data at deploy time (/md/<view>.md).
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

/** True when the client prefers Markdown or plain text over HTML. */
function wantsMarkdown(request, q) {
  if (q.get('format') === 'md') return true
  const accept = (request.headers.get('accept') || '').toLowerCase()
  if (!accept || accept.includes('text/html')) return false
  return accept.includes('text/markdown') || accept.includes('text/plain')
}

export async function onRequestGet({ request, env, next }) {
  const q = new URL(request.url).searchParams
  const view = VIEW_META[q.get('view')] ? q.get('view') : 'overview'
  const names = view === 'school' ? await schools(env, request) : {}
  const code = q.get('school')
  const schoolName = code && names[code] ? names[code] : null
  const { title, description, url, md: mdPath } = metaFor(view, { school: schoolName ? code : null, schoolName })

  if (wantsMarkdown(request, q)) {
    const md = await env.ASSETS.fetch(new URL(mdPath, request.url))
    if (md.ok) {
      return new Response(md.body, {
        headers: { 'content-type': 'text/markdown; charset=utf-8', vary: 'Accept', 'cache-control': 'public, max-age=3600' },
      })
    }
  }

  const res = await next()
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res

  const out = new HTMLRewriter()
    .on('link[rel="alternate"][type="text/markdown"]', new SetAttr('href', mdPath))
  if (view !== 'overview') {
    out.on('title', new SetText(title))
      .on('meta[name="description"]', new SetAttr('content', description))
      .on('link[rel="canonical"]', new SetAttr('href', url))
      .on('meta[property="og:url"]', new SetAttr('content', url))
      .on('meta[property="og:title"]', new SetAttr('content', title))
      .on('meta[property="og:description"]', new SetAttr('content', description))
      .on('meta[name="twitter:title"]', new SetAttr('content', title))
      .on('meta[name="twitter:description"]', new SetAttr('content', description))
  }
  const html = out.transform(res)
  const headers = new Headers(html.headers)
  headers.append('vary', 'Accept')
  headers.append('link', `<${mdPath}>; rel="alternate"; type="text/markdown", </llms.txt>; rel="describedby"; type="text/plain"`)
  return new Response(html.body, { status: html.status, headers })
}
