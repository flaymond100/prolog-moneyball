// The metrics documentation (docs/metrics/*.md), bundled at build time so the
// app shows exactly what the repo holds. The Markdown files stay the single
// source; this module only lists them and works out where their links point.

const files = import.meta.glob<string>('../../../../docs/metrics/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Where repo files outside docs/metrics open: the repo on GitHub. */
const REPO_DOCS_URL = 'https://github.com/flaymond100/prolog-moneyball/blob/main/docs/'

export interface DocPage {
  /** URL slug: the file name without its number prefix; '' for the index (README.md). */
  slug: string
  /** File name, e.g. `03-ratings.md`. */
  file: string
  /** The page's first `# ` heading. */
  title: string
  markdown: string
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

function slugOf(file: string): string {
  return file === 'README.md' ? '' : file.replace(/^\d+-/, '').replace(/\.md$/, '')
}

function titleOf(markdown: string, file: string): string {
  return /^# (.+)$/m.exec(markdown)?.[1]?.trim() ?? file
}

/** Every page, the index first, then in file-name order. */
export const DOC_PAGES: readonly DocPage[] = Object.entries(files)
  .map(([path, markdown]) => {
    const file = fileName(path)
    return { slug: slugOf(file), file, title: titleOf(markdown, file), markdown }
  })
  .sort((a, b) => (a.slug === '' ? -1 : b.slug === '' ? 1 : a.file.localeCompare(b.file)))

const BY_FILE = new Map(DOC_PAGES.map((p) => [p.file, p]))
const BY_SLUG = new Map(DOC_PAGES.map((p) => [p.slug, p]))

export function docPage(slug: string): DocPage | undefined {
  return BY_SLUG.get(slug)
}

/** Where a link in a page points. */
export type DocLink =
  { kind: 'doc'; slug: string; hash: string | undefined } | { kind: 'external'; href: string }

/**
 * Resolves a link as written in the Markdown: another metrics page (with an
 * optional #anchor), an anchor on the current page, a repo file outside
 * docs/metrics (opened on GitHub), or an external URL.
 */
export function resolveDocLink(href: string, currentSlug: string): DocLink {
  if (/^[a-z]+:/i.test(href)) return { kind: 'external', href }
  const [path = '', hash] = href.split('#', 2)
  if (path === '') return { kind: 'doc', slug: currentSlug, hash }
  const page = BY_FILE.get(path)
  if (page) return { kind: 'doc', slug: page.slug, hash }
  // A repo file outside docs/metrics, e.g. ../runbook.md or ../TODO.md.
  const repoPath = path.replace(/^\.\.\//, '')
  return { kind: 'external', href: `${REPO_DOCS_URL}${repoPath}${hash ? `#${hash}` : ''}` }
}
