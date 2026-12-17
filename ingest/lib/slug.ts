/** Lowercase ASCII words joined by hyphens: "José O'Neil Jr." -> "jose-oneil-jr". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Hands out unique slugs. Each record offers candidates from plainest to most
 * specific (name, name + state, ...); the first free one wins, and a number is
 * added if all are taken. Slugs already in use are never reassigned.
 */
export class SlugAllocator {
  private taken: Set<string>

  constructor(taken: Iterable<string> = []) {
    this.taken = new Set(taken)
  }

  take(candidates: string[]): string {
    const options = candidates.map(slugify).filter(Boolean)
    if (options.length === 0) throw new Error('No slug candidates')
    for (const slug of options) {
      if (!this.taken.has(slug)) return this.claim(slug)
    }
    const last = options[options.length - 1]!
    for (let n = 2; ; n++) {
      if (!this.taken.has(`${last}-${n}`)) return this.claim(`${last}-${n}`)
    }
  }

  private claim(slug: string): string {
    this.taken.add(slug)
    return slug
  }
}
