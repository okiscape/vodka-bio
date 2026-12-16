'use client'

import { useEffect, useState } from "react"
import { Montserrat } from 'next/font/google'
import "./liveActivity.css"

type Props = {
  apiBaseUrl: string
}

const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

export default function ScrobbleLiveActivity({ apiBaseUrl }: Props) {
  const [nowPlaying, setNowPlaying] = useState<{title: string, artist: string, cover: string, url: string} | null>(null)

  useEffect(() => {
    async function fetchState() {
      try {
        const res = await fetch(`${apiBaseUrl}/scrobbles/nowplaying`)
        const data = await res.json()
        if (!data.track || !data.track.nowplaying) {
          setNowPlaying(null)
          return
        }

        setNowPlaying({
          title: data.track.name,
          artist: data.track.artist.name,
          cover: data.track.image,
          url: data.track.url
        })
      } catch {
        setNowPlaying(null)
      }
    }

    fetchState()
    const interval = setInterval(fetchState, 15000)
    return () => clearInterval(interval)
  }, [apiBaseUrl])

  if (!nowPlaying) return null

  return (
    <div>
      <a className="nowplaying-container" href={nowPlaying.url} target="_blank" rel="noreferrer">
        {nowPlaying.cover && <img src={nowPlaying.cover} className="cover" alt="" />}
        <div className="meta">
          <p className={`artist ${montserrat.className} mb-2`}>now playing</p>
          <p className="title">{nowPlaying.title}</p>
          <p className={`artist ${montserrat.className}`}>{nowPlaying.artist}</p>
        </div>
      </a>
    </div>
  )
}
