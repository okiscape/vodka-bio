'use client'

import { Montserrat } from 'next/font/google'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArticleItem } from './types'
import { getArticle } from './funcs'


const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function isRecent(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return (now.getTime() - d.getTime()) < 3 * 24 * 60 * 60 * 1000
}

export default function ArticlesList({ apiBaseUrl }: { apiBaseUrl: string }) {
	const [apiAlive, setApiAlive] = useState<boolean | null>(null)
	const [filters, setFilters] = useState<string[]>([])
	const [allTags, setAllTags] = useState<string[]>([])
	const [fetchedArticles, setFetchedArticles] = useState<ArticleItem[] | null>(null)

	async function fetchArticles() {
	  try {
	    if (!apiBaseUrl) {
	      console.error('API_BASEURL is not defined')
	      setApiAlive(false)
	      return
	    }

	    const res = await getArticle(apiBaseUrl)

	    if (!res) {
	      console.error('getArticle returned null/undefined')
	      setApiAlive(false)
	      return
	    }

	    const data = res.items
	    setApiAlive(true)

	    if (data) {
	      setFetchedArticles(data)
	      setAllTags(Array.from(new Set(data.flatMap((r: ArticleItem) => r.tags || []))))
	    } else {
	      setFetchedArticles([])
	    }
	  } catch (e) {
	    console.error('fetchArticles failed:', e)
	    setApiAlive(false)
	  }
	}

	useEffect(() => {
		fetchArticles()
  }, [])

	function toggleFilter(tag: string) {
		setFilters((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : [...prev, tag]
    );
  }

	return (
		<div className="articles-page">
      <p className="articles-heading">articles!</p>
      <p className="articles-subtitle">written by me articles and shitposts!</p>

      {apiAlive === null && <p className="articles-error">loading...</p>}
      {apiAlive === false && <p className="articles-error">API is died. Try again later on contact me, my contacts is on main page.</p>}
      {fetchedArticles !== null && <>
				{fetchedArticles.length <= 0 ? <p className="articles-empty">That's pretty strange, either i've nothing rated yet, or the API is dead...</p> :
					<>
						<p className='mb-1'>tags</p>
						<div className='tags'>
							{allTags?.map(tag => (
	              <div
	                key={tag}
	                onClick={() => toggleFilter(tag)}
	                className={`tag ${filters.includes(tag) ? 'active' : ''}`}
	              >
	                {tag}
	              </div>
							))}
						</div>
							{fetchedArticles.filter((article) =>
									filters.length === 0 ||
									filters.every((tag) => article.tags?.includes(tag)))
								.length == 0 &&
									<p>no articles was found with that filters :(</p>}
						<div className="articles-grid">
							{fetchedArticles
								.sort((a, b) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime())
								.filter((article) =>
									filters.length === 0 ||
									filters.every((tag) => article.tags?.includes(tag)))
								.map((item) => (
	              <Link
	                key={item.id}
	                href={`/articles/${item.id}`}
	                className="articles-card"
	              >
	              {item.banner && (
	                <img
	                  src={item.banner}
	                  alt={item.title}
	                  className="banner"
	                />
	              )}
	              <div className="body">
	                <div className="header">
	                  <h2 className="title">{item.title}</h2>
	                  {isRecent(item.updated_at) && (
	                    <span className="recent">recently updated</span>
	                  )}
	                </div>
									{item.summary && <p className={`summary ` + montserrat.className}>{item.summary}</p>}
									{item.tags && <p className="summary">[{item.tags?.join("] [")}]</p>}

	                <div className="footer">
                    { item.scores.length > 0 ?
                      <p>Total rating: {
                      (item.scores.map((val, _, __) => (val.value))
                        .reduce((partialSum, a) => partialSum + a, 0) / item.scores.length).toFixed(1)
                    }</p> : ""}
	                  <p>{fmtDate(item.created_at)}</p>
	                </div>
	              </div>
	            </Link>
	          ))}
						</div>
          </>}
      </>}
    </div>
  )
}
