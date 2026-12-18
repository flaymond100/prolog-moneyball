/**
 * A web address name from a title: "Road Classics Ještěd" → "road-classics-jested".
 * Matches the `events.public_slug` check (lower-case letters, digits, single hyphens).
 */
export function slugify(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}
