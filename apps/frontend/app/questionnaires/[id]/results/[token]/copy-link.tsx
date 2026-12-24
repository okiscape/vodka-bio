'use client'

import { useState } from 'react'

export default function CopyResultLink({ qnsId, token }: { qnsId: string; token: string }) {
  const [msg, setMsg] = useState('')
  async function copy() {
    const url = `${window.location.origin}/questionnaires/${qnsId}/results/${token}`
    try {
      await navigator.clipboard.writeText(url)
      setMsg('copied')
      setTimeout(() => setMsg(''), 2000)
    } catch {
      setMsg('copy failed')
    }
  }
  return (
    <button type="button" className="copy-result-btn" onClick={copy}>
      {msg || 'copy result link'}
    </button>
  )
}