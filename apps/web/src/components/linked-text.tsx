import { Fragment } from 'react'
import { splitLinks } from '@/lib/links.ts'
import { cn } from '@/lib/utils.ts'

// Event descriptions and logistics are plain text (KB §12): line breaks are
// kept and http(s) links become clickable. Nothing else is interpreted, so no
// markup typed into the text can reach the page.

export function LinkedText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('text-sm break-words whitespace-pre-line', className)}>
      {splitLinks(text).map((part, i) =>
        part.href ? (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2"
          >
            {part.text}
          </a>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </p>
  )
}
