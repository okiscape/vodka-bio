'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'
import { articleMarkdownComponents } from './components'
import { remarkUnderline } from './remarkUnderline'
import { articleMarkdownSanitizeSchema } from './sanitizeSchema'
import 'highlight.js/styles/github-dark.css'
import './article-markdown.css'

export default function ArticleMarkdown({
  source,
  className = '',
}: {
  source: string
  className?: string
}) {
  return (
    <div className={`md-reader ${className}`.trim()}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkUnderline]}
        rehypePlugins={[
          rehypeRaw,
          [rehypeSanitize, articleMarkdownSanitizeSchema],
          rehypeHighlight,
        ]}
        components={articleMarkdownComponents}
      >
        {source}
      </ReactMarkdown>
    </div>
  )
}