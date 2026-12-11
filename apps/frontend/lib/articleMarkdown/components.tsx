import type { Components } from 'react-markdown'
import { isValidElement, type AnchorHTMLAttributes, type ReactElement, type ReactNode } from 'react'

function fenceLangFromClassName(className: unknown): string {
  if (typeof className !== 'string') return ''
  for (const part of className.split(/\s+/)) {
    if (part.startsWith('language-')) return part.slice('language-'.length)
  }
  return ''
}

function fenceLangFromPreChildren(children: ReactNode): string {
  const nodes = Array.isArray(children) ? children : [children]
  for (const node of nodes) {
    if (isValidElement(node)) {
      const lang = fenceLangFromClassName((node as ReactElement<{ className?: string }>).props.className)
      if (lang) return lang
    }
  }
  return ''
}

function mdLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { href, children, ...rest } = props
  return (
    <a href={href} className="md-a" target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  )
}

export const articleMarkdownComponents: Components = {
  h1: ({ children }) => <h1 className="md-h1">{children}</h1>,
  h2: ({ children }) => <h2 className="md-h2">{children}</h2>,
  h3: ({ children }) => <h3 className="md-h3">{children}</h3>,
  h4: ({ children }) => <h4 className="md-h4">{children}</h4>,
  p: ({ children }) => <p className="md-p">{children}</p>,
  strong: ({ children }) => <strong className="md-strong">{children}</strong>,
  em: ({ children }) => <em className="md-em">{children}</em>,
  del: ({ children }) => <del className="md-del">{children}</del>,
  blockquote: ({ children }) => <blockquote className="md-blockquote">{children}</blockquote>,
  ul: ({ children }) => <ul className="md-ul">{children}</ul>,
  ol: ({ children }) => <ol className="md-ol">{children}</ol>,
  li: ({ children }) => <li className="md-li">{children}</li>,
  a: mdLink,
  img: ({ src, alt, title }) => (
    <img className="md-img" src={src ?? ''} alt={alt ?? ''} title={title} loading="lazy" />
  ),
  table: ({ children }) => (
    <div className="md-table-wrap">
      <table className="md-table">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="md-thead">{children}</thead>,
  tbody: ({ children }) => <tbody className="md-tbody">{children}</tbody>,
  tr: ({ children }) => <tr className="md-tr">{children}</tr>,
  th: ({ children }) => <th className="md-th">{children}</th>,
  td: ({ children }) => <td className="md-td">{children}</td>,
  hr: () => <hr className="md-hr" />,
  pre: ({ children }) => {
    const lang = fenceLangFromPreChildren(children)
    return (
      <div className="md-code-wrap">
        <pre className="md-pre">
          {lang ? <span className="md-code-lang">{lang}</span> : null}
          {children}</pre>
      </div>
    )
  },
  code: ({ className, children, ...rest }) => {
    const cls = typeof className === 'string' ? className : ''
    const plainChild = typeof children === 'string' || typeof children === 'number'
    const highlighted = /hljs/.test(cls)
    const hasLang = /language-/.test(cls)
    const isBlock =
      highlighted
      || hasLang
      || !plainChild
      || (typeof children === 'string' && children.includes('\n'))

    if (isBlock) {
      return (
        <code className={['md-code', className].filter(Boolean).join(' ')} {...rest}>
          {children as ReactNode}
        </code>
      )
    }
    return (
      <code className="md-code-inline" {...rest}>
        {children as ReactNode}
      </code>
    )
  },
}
