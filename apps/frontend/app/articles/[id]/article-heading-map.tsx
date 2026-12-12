'use client'

import { useEffect, useState } from 'react'

type Item = { level: number; text: string }

const isHeading = (el: Element) => /^H[123]$/.test(el.tagName)

export default function ArticleHeadingMap({ contentKey }: { contentKey: string }) {
  const [headings, setHeadings] = useState<Item[]>([])
  const [visible, setVisible] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    const root = document.querySelector('.article-page .content.md-reader')
    if (!root) return
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3'))
    setHeadings(
      nodes.map((el) => ({
        level: Number(el.tagName[1]),
        text: el.textContent?.trim() ?? '',
      })),
    )

    const owner = new WeakMap<Element, number>()
    const onScreen = new Set<Element>()
    const flush = () => {
      const next = new Set<number>()
      for (const el of onScreen) next.add(owner.get(el)!)
      setVisible(next)
    }

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target)
        else onScreen.delete(e.target)
      }
      flush()
    })

    nodes.forEach((h, i) => {
      let el: Element | null = h
      while (el) {
        if (el !== h && isHeading(el)) break
        owner.set(el, i)
        io.observe(el)
        el = el.nextElementSibling
      }
    })

    return () => io.disconnect()
  }, [contentKey])

  if (!headings.length) return null

  return (
    <div className="heading-map">
      {headings.map((h, i) => (
        <div
          key={i}
          className={`heading-map-item level-${h.level}${visible.has(i) ? ' visible' : ''}`}
        >
          {h.text}
        </div>
      ))}
    </div>
  )
}
