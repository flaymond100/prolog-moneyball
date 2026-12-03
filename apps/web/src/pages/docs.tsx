import 'katex/dist/katex.min.css'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from '@tanstack/react-router'
import Markdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { DOC_PAGES, docPage, resolveDocLink } from '@/data/docs.ts'
import { useDarkTheme } from '@/data/theme-store.ts'
import { cn } from '@/lib/utils.ts'

// Documentation (requested by Kosta, 2 December 2026): docs/metrics/*.md shown
// inside the staff app. Headings get GitHub-style ids (rehype-slug), so the
// pages' #anchors work here and on GitHub alike; ```math blocks render with
// KaTeX and ```mermaid blocks with Mermaid, loaded only when a page has one.

function MermaidDiagram({ code }: { code: string }) {
  const theme = useDarkTheme() ? 'dark' : 'neutral'
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}-${theme}`
  const [diagram, setDiagram] = useState<{ id: string; svg: string | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    import('mermaid')
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, theme, fontFamily: 'inherit' })
        const result = await mermaid.render(id, code)
        if (!cancelled) setDiagram({ id, svg: result.svg })
      })
      .catch(() => {
        if (!cancelled) setDiagram({ id, svg: null })
      })
    return () => {
      cancelled = true
    }
  }, [code, id, theme])

  if (diagram?.id !== id) return <pre className="animate-pulse">{code}</pre>
  if (diagram.svg === null) return <pre>{code}</pre>
  // Mermaid sanitises its own output (securityLevel 'strict', the default),
  // and the diagram source is a file in this repo.
  return (
    <div
      className="not-prose my-4 flex justify-center overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: diagram.svg }}
    />
  )
}

/** The text of a hast node, for the source of a ```mermaid block. */
function textOf(node: unknown): string {
  if (typeof node !== 'object' || node === null) return ''
  if ('value' in node && typeof node.value === 'string') return node.value
  if ('children' in node && Array.isArray(node.children)) {
    return node.children.map(textOf).join('')
  }
  return ''
}

function isMermaidBlock(node: unknown): boolean {
  if (typeof node !== 'object' || node === null || !('children' in node)) return false
  const [code] = Array.isArray(node.children) ? (node.children as unknown[]) : []
  if (typeof code !== 'object' || code === null || !('properties' in code)) return false
  const { properties } = code as { properties: { className?: unknown } }
  return Array.isArray(properties.className) && properties.className.includes('language-mermaid')
}

function DocLinkElement({
  href,
  slug,
  children,
}: {
  href: string
  slug: string
  children: ReactNode
}) {
  const link = resolveDocLink(href, slug)
  if (link.kind === 'external') {
    return (
      <a href={link.href} target="_blank" rel="noreferrer">
        {children}
      </a>
    )
  }
  return link.slug === '' ? (
    <Link to="/docs" hash={link.hash}>
      {children}
    </Link>
  ) : (
    <Link to="/docs/$page" params={{ page: link.slug }} hash={link.hash}>
      {children}
    </Link>
  )
}

function components(slug: string): Components {
  return {
    a: ({ href, children }) => (
      <DocLinkElement href={href ?? ''} slug={slug}>
        {children}
      </DocLinkElement>
    ),
    pre: ({ node, children }) =>
      isMermaidBlock(node) ? <MermaidDiagram code={textOf(node).trim()} /> : <pre>{children}</pre>,
    // Wide tables scroll on their own instead of widening the page.
    table: ({ children }) => (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    ),
  }
}

function DocsNav({ current }: { current: string }) {
  return (
    <ul className="space-y-0.5 text-sm">
      {DOC_PAGES.map((p) => (
        <li key={p.file}>
          <Link
            to={p.slug === '' ? '/docs' : '/docs/$page'}
            params={p.slug === '' ? {} : { page: p.slug }}
            className={cn(
              'block rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
              p.slug === current && 'bg-accent font-medium text-foreground',
            )}
          >
            {p.slug === '' ? 'Overview' : p.title}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function DocsPage() {
  const { page: slug = '' } = useParams({ strict: false })
  const hash = useLocation({ select: (location) => location.hash })
  const page = docPage(slug)

  // Open at the linked heading, or at the top of a new page. Headings keep a
  // scroll margin for the shell's sticky header (index.css, .docs-prose).
  useEffect(() => {
    if (hash) document.getElementById(hash)?.scrollIntoView()
    else window.scrollTo({ top: 0 })
  }, [slug, hash])

  return (
    <section aria-label="Documentation" className="flex gap-6">
      <nav
        aria-label="Documentation Pages"
        // Below the shell's sticky 3.5-rem header.
        className="sticky top-20 hidden max-h-[calc(100vh-6rem)] w-60 shrink-0 self-start overflow-y-auto rounded-xl border bg-card p-3 lg:block"
      >
        <DocsNav current={slug} />
      </nav>

      <div className="min-w-0 flex-1 space-y-4">
        <details className="rounded-xl border bg-card p-3 lg:hidden">
          <summary className="cursor-pointer text-sm font-medium">All Pages</summary>
          <div className="mt-2">
            <DocsNav current={slug} />
          </div>
        </details>

        <article className="docs-prose prose prose-sm max-w-4xl rounded-xl border bg-card p-4 sm:p-8">
          {page ? (
            <Markdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeSlug, rehypeKatex]}
              components={components(slug)}
            >
              {page.markdown}
            </Markdown>
          ) : (
            <>
              <h1>Page Not Found</h1>
              <p>
                There is no documentation page called &ldquo;{slug}&rdquo;.{' '}
                <Link to="/docs">See all pages</Link>.
              </p>
            </>
          )}
        </article>
      </div>
    </section>
  )
}
