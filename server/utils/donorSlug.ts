import type { H3Event } from 'h3'

const MAX_SLUG_LENGTH = 160

/** The committee slug (or FEC committee ID) in a donor route. Answers 404 for anything that cannot be one. */
export function donorSlug(event: H3Event): string {
  const slug = getRouterParam(event, 'slug') ?? ''
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/i.test(slug) || slug.length > MAX_SLUG_LENGTH) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  return slug
}
