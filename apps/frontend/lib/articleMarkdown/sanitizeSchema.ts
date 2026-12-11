import { defaultSchema } from 'hast-util-sanitize'
import type { Schema } from 'hast-util-sanitize'

const classAttr = ['class']

export const articleMarkdownSanitizeSchema: Schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'u'],
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes?.['*'] ?? []), ...classAttr],
    a: [...(defaultSchema.attributes?.a ?? []), 'href', 'title', ...classAttr],
    img: [...(defaultSchema.attributes?.img ?? []), 'src', 'alt', 'title', 'loading', ...classAttr],
    code: [...(defaultSchema.attributes?.code ?? []), ...classAttr],
    u: classAttr,
  },
}
