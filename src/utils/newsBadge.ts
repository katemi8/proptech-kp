const BADGE_PREFIX = /^\[\[badge:(announcement|urgent|event)\]\]\n?/

/** Текст новости для сохранения (без типа). */
export function encodeNewsBody(text: string): string {
  return text
}

/** Снимает устаревший префикс типа из тела новости. */
export function parseNewsBody(raw: string): { text: string } {
  const match = raw.match(BADGE_PREFIX)
  if (!match) return { text: raw }
  return { text: raw.slice(match[0].length) }
}