interface About {
  title: string
  aka: string
  contactUrl?: string
  description: string[]
  links: { href: string; name: string }[]
}

interface Project {
  title: string
  description: string
  url: string
}

interface InfoResponse {
  ok: boolean
  item?: { about: About }
}

interface ProjectsResponse {
  ok: boolean
  items?: Project[]
}

const useAnsi = !process.env.NO_COLOR

const R = useAnsi ? '\x1b[0m' : ''
const syntax = (text: string) => (useAnsi ? `\x1b[90m${text}${R}` : text)
const whiteMuted = (text: string) => (useAnsi ? `\x1b[2;37m${text}${R}` : text)
const bold = (text: string) => (useAnsi ? `\x1b[1m${text}${R}` : text)

const stripHtml = (text: string) => text.replace(/<[^>]*>/g, '').trim()

export async function buildCurlHomeBody(apiBaseUrl: string): Promise<string> {
  const base = apiBaseUrl.replace(/\/$/, '')
  if (!base) {
    return ` ${syntax('>')} kks: api is not available now(\n`
  }

  try {
    const [infoRes, projectsRes] = await Promise.all([
      fetch(`${base}/info`, { cache: 'default' }),
      fetch(`${base}/projects`, { cache: 'default' }),
    ])

    const infoJson = (await infoRes.json()) as InfoResponse
    const projectsJson = (await projectsRes.json()) as ProjectsResponse

    if (!infoJson.ok || !infoJson.item?.about) {
      return ` ${syntax('>')} could not load site info from API.\n`
    }

    const about = infoJson.item.about
    const projects: Project[] = projectsJson.ok ? (projectsJson.items ?? []) : []

    const aka = about.aka?.trim() ?? ''
    const titleLine = aka
      ? `${syntax(' #')} ${bold(about.title)}  ${whiteMuted('a.k.a.')} ${whiteMuted(aka)}`
      : bold(about.title)

    const description = (about.description ?? [])
      .map((paragraph) => stripHtml(paragraph))
      .filter(Boolean)
      .join('\n')

    const links = about.links ?? []
    const maxLinkName = links.length > 0 ? Math.max(...links.map((link) => link.name.length)) : 0
    const linksBlock =
      links.length > 0
        ? `\n${syntax('>>')} links\n${links
            .map(
              (link) =>
                `${syntax(' . ')}${bold(link.name.padEnd(maxLinkName))}  ${link.href.trim()}`,
            )
            .join('\n')}\n`
        : ''

    const contact = about.contactUrl?.trim()
    const aboutBlock = `${titleLine}
${description ? `${syntax('>>')} about me\n${description}\n` : ''}${contact ? `${whiteMuted('contact:')} ${contact}\n` : ''}${linksBlock}`.trimEnd()

    const maxProjectTitle =
      projects.length > 0 ? Math.max(...projects.map((project) => project.title.length)) : 0
    const projectsSection =
      projects.length > 0
        ? `${syntax('>>')} my projects\n${projects
            .map((project) => {
              const desc = stripHtml(project.description)
              const title = bold(project.title.padEnd(maxProjectTitle))
              const detail = desc ? `${syntax(' / ')} ${desc}` : ''
              return `${syntax(' - ')}${title}${detail}\n${syntax('   ')}${whiteMuted(project.url)}`
            })
            .join('\n')}`
        : ''

    return ` ${syntax('>')} kks: how dare you look at my beautiful website through curl?

${aboutBlock}${projectsSection ? `\n\n${projectsSection}` : ''}
`
  } catch {
    return `${syntax('>')} kks: api is not available rn(\n`
  }
}
