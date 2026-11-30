'use client'

import { useEffect, useState } from "react"
import "./facts.css"

type props = { apiBaseUrl: string }
type Fact = { key: string; value?: string }

export default function Facts({ apiBaseUrl }: props) {
  const [facts, setFacts] = useState<Fact[]>([])

  useEffect(() => {
    fetch(`${apiBaseUrl}/info`)
      .then(r => r.json())
      .then(d => {
        if (d.ok && d.item?.about?.facts) {
          setFacts(d.item.about.facts)
        }
      })
      .catch(() => {})
  }, [apiBaseUrl])

  if (facts.length === 0) return null

  return (
    <div className="facts">
      <h1>more about me!</h1>
      <div className="content">
        {facts.map((fact) => (
          <div className="fact" key={fact.key}>
            <p className="key">{fact.key}</p>
            {fact.value && <div className="value" dangerouslySetInnerHTML={{ __html: fact.value }} />}
          </div>
        ))}
      </div>
    </div>
  )
}