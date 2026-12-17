// Plain text with http(s) links (KB §12): the parts of a text, each either
// plain or a link. Used by LinkedText.

const URL_PATTERN = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g

export function splitLinks(text: string): { text: string; href?: string }[] {
  return text
    .split(URL_PATTERN)
    .filter((part) => part !== '')
    .map((part) => (/^https?:\/\//.test(part) ? { text: part, href: part } : { text: part }))
}
