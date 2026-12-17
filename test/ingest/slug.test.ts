import { describe, expect, it } from 'vitest'
import { SlugAllocator, slugify } from '../../ingest/lib/slug.ts'

describe('slugify', () => {
  it('folds accents, drops apostrophes and joins words with hyphens', () => {
    expect(slugify('José O\'Neil, Jr.')).toBe('jose-oneil-jr')
    expect(slugify('  HALLMARK CARDS, INC. PAC (HALLPAC) ')).toBe('hallmark-cards-inc-pac-hallpac')
  })
})

describe('SlugAllocator', () => {
  it('takes the first free candidate and never reuses a slug', () => {
    const slugs = new SlugAllocator(['john-smith'])
    expect(slugs.take(['John Smith', 'John Smith az'])).toBe('john-smith-az')
    expect(slugs.take(['John Smith', 'John Smith az'])).toBe('john-smith-az-2')
    expect(slugs.take(['Jane Doe'])).toBe('jane-doe')
  })

  it('rejects empty candidates', () => {
    expect(() => new SlugAllocator().take(['', '!!'])).toThrow()
  })
})
