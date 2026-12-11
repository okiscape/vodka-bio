import type { Root } from 'mdast'
import { findAndReplace } from 'mdast-util-find-and-replace'

const underlinePattern = /(?<!\\)\+\+((?:\\.|[^+])+)\+\+/g

/** ++underline++ (escape literals with \++). */
export function remarkUnderline() {
  return (tree: Root) => {
    findAndReplace(tree, [
      underlinePattern,
      (_, inner: string) => ({
        type: 'html',
        value: `<u class="md-u">${inner.replace(/\\(.)/g, '$1')}</u>`,
      }),
    ])
  }
}
