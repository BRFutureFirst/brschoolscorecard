import { useEffect, useState } from 'react'

let push = () => {}

/** Show a short status message, e.g. toast('Link copied'). */
export function toast(message) {
  push(message)
}

export function ToastHost() {
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    let timer
    push = (m) => {
      setMsg({ text: m, key: Date.now() })
      clearTimeout(timer)
      timer = setTimeout(() => setMsg(null), 2600)
    }
    return () => { push = () => {}; clearTimeout(timer) }
  }, [])
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {msg && <div key={msg.key} className="toast"><span aria-hidden="true" style={{ color: 'var(--good)' }}>✓</span> {msg.text}</div>}
    </div>
  )
}
