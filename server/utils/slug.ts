/** A name in a page's address: lower-case words and numbers joined by hyphens. */
export const SLUG_PATTERN = '[a-z0-9]+(?:-[a-z0-9]+)*'

const MAX_SLUG_LENGTH = 160
const WHOLE_SLUG = new RegExp(`^${SLUG_PATTERN}$`)

export const isSlug = (text: string) => text.length <= MAX_SLUG_LENGTH && WHOLE_SLUG.test(text)
