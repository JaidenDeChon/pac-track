import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FOOTER_LINKS, NAV_ITEMS } from '../app/utils/nav'

const app = new URL('../app/', import.meta.url)

/** Routes of the pages with a fixed address, from app/pages. Pages with a [param] are linked from their lists. */
const fixedRoutes = readdirSync(new URL('pages/', app), { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.vue') && !file.includes('['))
  .map(file => `/${file.replace(/\.vue$/, '').replace(/(^|\/)index$/, '')}`)

/** Links written into the parts of the shell every page shows. */
const shellLinks = ['AppMark', 'AppSidebar', 'AppFooter'].flatMap((name) => {
  const source = readFileSync(new URL(`components/${name}.vue`, app), 'utf8')
  return [...source.matchAll(/(?:\sto="|REPORT = ')(\/[a-z-]*)["']/g)].map(m => m[1])
})

describe('page links', () => {
  it('links every fixed page from the sidebar, the footer or the logo', () => {
    const linked = new Set([...NAV_ITEMS, ...FOOTER_LINKS].map(l => l.to).concat(shellLinks))
    expect(fixedRoutes).toContain('/')
    expect(fixedRoutes.filter(route => !linked.has(route))).toEqual([])
  })

  it('links only to pages that exist', () => {
    const routes = new Set(fixedRoutes)
    expect([...NAV_ITEMS, ...FOOTER_LINKS].map(l => l.to).filter(to => !routes.has(to))).toEqual([])
  })
})
