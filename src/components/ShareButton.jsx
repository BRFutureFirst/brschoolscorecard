import { toast } from './Toast.jsx'

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers / non-secure contexts: fall back to a hidden textarea.
    const ta = Object.assign(document.createElement('textarea'), { value: text })
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    return ok
  }
}

/** Copies a link to this chart, including every filter currently in the URL. */
export default function ShareButton({ anchor, label = 'Copy link' }) {
  const onClick = async () => {
    const url = `${location.origin}${location.pathname}${location.search}${anchor ? `#${anchor}` : ''}`
    if (await copy(url)) toast('Link to this chart copied')
    else window.prompt('Copy this link:', url)
  }
  return (
    <button type="button" className="btn" onClick={onClick} aria-label={`${label} to this chart`}>
      <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.8 2.8 0 014 4L11 8.5M9 11.5l-1.2 1.2a2.8 2.8 0 01-4-4L5 7.5" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
