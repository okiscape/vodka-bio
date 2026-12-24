'use client'

import { useEffect, useState } from "react"
import GalleryTab from "./tabs/gallery"
import BannersTab from "./tabs/banners"
import ArticlesTab from "./tabs/articles"
import MainTab from "./tabs/main"
import ShoutsTab from "./tabs/shouts"
import ProjectsTab from "./tabs/projects"
import DonatesTab from "./tabs/donates"
import QuestionnairesTab from "./tabs/questionnaires"

type Props = {
  apiBaseUrl: string
}

const STORAGE_KEY = 'admin_token'

export default function AdminPanel({ apiBaseUrl }: Props) {
  const [tab, setTab] = useState<'main' | 'gallery' | 'banners' | 'articles' | 'questionnaires' | 'shouts' | 'projects' | 'donates'>('main')
  const [token, setToken] = useState('')
  const [tokenInput, setTokenInput] = useState('')
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean, text: string } | null>(null)

  const [authChecking, setAuthChecking] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function restoreSession() {
      const saved = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY)
      if (saved) {
        localStorage.removeItem(STORAGE_KEY)
      }
      if (!saved) {
        if (!cancelled) setAuthChecking(false)
        return
      }
      if (!apiBaseUrl) {
        if (!cancelled) setAuthChecking(false)
        return
      }
      try {
        const r = await fetch(`${apiBaseUrl}/admin/check`, {
          headers: { Authorization: `Bearer ${saved}` },
        })
        if (!cancelled) {
          if (r.ok) {
            sessionStorage.setItem(STORAGE_KEY, saved)
            setToken(saved)
          } else {
            sessionStorage.removeItem(STORAGE_KEY)
          }
          setAuthChecking(false)
        }
      } catch {
        if (!cancelled) {
          sessionStorage.removeItem(STORAGE_KEY)
          setAuthChecking(false)
        }
      }
    }
    restoreSession()
    return () => { cancelled = true }
  }, [apiBaseUrl])

  async function saveToken() {
    if (!tokenInput) return
    try {
      const r = await fetch(`${apiBaseUrl}/admin/check`, {
        headers: { 'Authorization': `Bearer ${tokenInput}` },
      })
      if (!r.ok) throw new Error('Invalid token')
      sessionStorage.setItem(STORAGE_KEY, tokenInput)
      setToken(tokenInput)
    } catch {
      setStatusMsg({ ok: false, text: 'invalid token or api unreachable' })
      setTimeout(() => setStatusMsg(null), 3000)
    }
  }

  function clearToken() {
    sessionStorage.removeItem(STORAGE_KEY)
    setToken('')
    setTokenInput('')
  }

  function headers() {
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    }
  }

  function showStatus(ok: boolean, text: string) {
    setStatusMsg({ ok, text })
    setTimeout(() => setStatusMsg(null), 3000)
  }

  if (authChecking) {
    return <p className="opacity-40 mt-5 text-center text-sm">checking session...</p>
  }

  if (!token) {
    return (
      <div className="flex flex-col items-center mt-5 gap-4 w-full px-2 admin-login">
        <p className="text-2xl">admin panel</p>
        <input
          className="px-4 py-2 text-sm font-mono text-center admin-token-input"
          type="password"
          placeholder="token"
          value={tokenInput}
          onChange={e => setTokenInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && saveToken()}
        />
        <button className="text-sm opacity-60 hover:opacity-100" onClick={saveToken}>login</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center w-full self-center admin-shell">
      <div className="w-full flex items-center justify-between gap-3 mb-6">
        <p className="text-2xl">admin panel</p>
        <button className="text-xs opacity-40 hover:opacity-100 shrink-0" onClick={clearToken}>logout</button>
      </div>

      {statusMsg && (
        <p className={`mb-4 text-sm text-center ${statusMsg.ok ? 'opacity-60' : 'opacity-40'}`}>{statusMsg.text}</p>
      )}

      <div className="admin-tabs">
        {(['main', 'gallery', 'banners', 'articles', 'questionnaires', 'shouts', 'projects', 'donates'] as const).map(t => (
          <button
            key={t}
            className={`admin-tab ${tab === t ? 'active' : 'opacity-40 hover:opacity-100'}`}
            onClick={() => setTab(t)}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'main' && <MainTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'gallery' && <GalleryTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'banners' && <BannersTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'articles' && <ArticlesTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'questionnaires' && <QuestionnairesTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'shouts' && <ShoutsTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'projects' && <ProjectsTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
      {tab === 'donates' && <DonatesTab apiBaseUrl={apiBaseUrl} headers={headers} showStatus={showStatus} />}
    </div>
  )
}
