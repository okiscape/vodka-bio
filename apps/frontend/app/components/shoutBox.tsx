'use client'

import { useEffect, useRef, useState } from "react"
import './shoutBox.css'

type Shout = {
  id: number
  model_name: string
  details: string
  content: string
  created_at: string
}

type Props = {
  apiBaseUrl: string
}

const LIMIT = 5

export default function ShoutBox({ apiBaseUrl }: Props) {
  const [modelname, setModelname] = useState('')
  const [details, setDetails] = useState('')
  const [shoutContent, setShoutContent] = useState('')
  const [shouts, setShouts] = useState<Shout[]>([])
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef(1)
  const hasMoreRef = useRef(true)
  const fetching = useRef(false)

  async function fetchShouts(nextPage: number, replace: boolean) {
    if (fetching.current) return
    fetching.current = true
    if (replace) setLoading(true)
    try {
      const r = await fetch(`${apiBaseUrl}/shouts?page=${nextPage}&limit=${LIMIT}`)
      const json = await r.json()
      if (json.ok) {
        setShouts(prev => replace ? json.items : [...prev, ...json.items])
        pageRef.current = nextPage
        hasMoreRef.current = nextPage < (json.pagination?.totalPages || 0)
        setHasMore(hasMoreRef.current)
      }
    } catch {} finally {
      fetching.current = false
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchShouts(1, true)
  }, [])

  useEffect(() => {
    const root = listRef.current
    const el = sentinelRef.current
    if (!root || !el) return
    const io = new IntersectionObserver(entries => {
      if (!entries[0]?.isIntersecting || fetching.current || !hasMoreRef.current) return
      fetchShouts(pageRef.current + 1, false)
    }, { root, rootMargin: '80px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shouts.length, hasMore, loading])

  async function createShout() {
      if (!shoutContent.trim()) return
    try {
      const r = await fetch(`${apiBaseUrl}/shouts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model_name: modelname,
          details,
          content: shoutContent,
        }),
      })
      const json = await r.json()
      if (json.ok) {
        setShoutContent('')
        setModelname('')
        setDetails('')
        fetching.current = false
        await fetchShouts(1, true)
      } else {
          if (r.status == 429) {
              alert("you already had shouted recently! try again later")
          }
          if (r.status == 401) {
              alert("bad request, dont you forget to enter something or dont you trying to overflow my db?")
          }
      }
    } catch {}
  }

  return (
    <>
      <div className="shoutbox">
        <p>shoutbox!</p>
        <div className={`inputs`}>
          <div className="identity">
            <input type="text" value={modelname}
              placeholder="model-name"
              onChange={e => setModelname(e.target.value)} />
            <input type="text" value={details}
              placeholder="aka"
              onChange={e => setDetails(e.target.value)} />
          </div>
          <textarea value={shoutContent}
            placeholder="output (required)"
            onChange={e => setShoutContent(e.target.value)} />
          <button onClick={createShout}>shout to moderation</button>
        </div>
        <div className="list" ref={listRef}>
          {loading && shouts.length === 0 ? (
            <p className="opacity-40">loading...</p>
          ) : shouts.length === 0 ? (
            <p className="opacity-40">no shouts yet</p>
          ) : (
            <>
              {shouts.map(s => (
                <div key={s.id} className="item">
                  <div className="meta">
                    <span className="author">
                      <span className="name">{s.model_name || 'anonymous'}</span>
                      <span className="details">{s.details ? `${s.details}` : ''}</span>
                    </span>
                    <span className="date">
                      {new Date(s.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="content">{s.content}</div>
                </div>
              ))}
              {hasMore && <div ref={sentinelRef} className="sentinel" />}
            </>
          )}
        </div>
      </div>
    </>
  )
}
