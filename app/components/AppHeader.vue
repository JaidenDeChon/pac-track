<script setup lang="ts">
/*
 * Header: menu button (narrow screens), mark, and search.
 * Search results drop down from the field as the reader types (SearchResults); Enter opens the highlighted row,
 * or the home page with the query in the URL when no row is highlighted.
 * Once the page is scrolled, search hides and a search button takes its place. Hiding and showing never moves
 * the page: on wide screens the field fades in place; on narrow screens it sits on its own row outside the page
 * flow and slides up behind the bar. See docs/design/DESIGN.md, Page shell.
 */
import { placeHref, searchItems, type SearchItem } from '~/utils/searchItems'

const navOpen = defineModel<boolean>('navOpen', { default: false })

const head = useTemplateRef<HTMLElement>('head')
const input = useTemplateRef<{ inputRef: HTMLInputElement | null }>('input')
const scrolled = ref(false)
const searchOpen = ref(false)
const query = ref('')
const focused = ref(false)
const active = ref(-1)
const route = useRoute()

const { parsed, groups, place, placeError, pending, error } = useSearch(query)
const items = computed(() => searchItems(groups.value, place.value, query.value.trim()))
const idle = computed(() => parsed.value.kind === 'empty' || (parsed.value.kind === 'text' && parsed.value.text.length < 2))
const resultsOpen = computed(() => focused.value && !idle.value)
watch(items, () => {
  active.value = -1
})

function onScroll() {
  scrolled.value = window.scrollY > 80
  if (!scrolled.value) searchOpen.value = false
}

function openSearch() {
  searchOpen.value = true
  nextTick(() => input.value?.inputRef?.focus({ preventScroll: true }))
}

function onKey(e: KeyboardEvent) {
  const el = document.activeElement
  if (e.key === '/' && !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    e.preventDefault()
    openSearch()
  }
}

function onBlur() {
  focused.value = false
  if (scrolled.value && !query.value) searchOpen.value = false
}

function onFieldKey(e: KeyboardEvent) {
  const n = items.value.length
  if (e.key === 'ArrowDown' && n) {
    e.preventDefault()
    active.value = (active.value + 1) % n
  } else if (e.key === 'ArrowUp' && n) {
    e.preventDefault()
    active.value = active.value <= 0 ? n - 1 : active.value - 1
  } else if (e.key === 'Enter') {
    const q = query.value.trim()
    if (!q) return
    e.preventDefault()
    const item = items.value[active.value]
    go(item ? item.href : placeHref(q))
  } else if (e.key === 'Escape') {
    if (query.value) query.value = ''
    else input.value?.inputRef?.blur()
  }
}

function go(href: string) {
  focused.value = false
  input.value?.inputRef?.blur()
  navigateTo(href)
}

function onPick(item: SearchItem) {
  go(item.href)
}

// A new page clears the field, so the dropdown never shows results for the last page's query.
watch(() => route.fullPath, () => {
  query.value = ''
  active.value = -1
})

let ro: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
  onScroll()
  if (head.value) {
    ro = new ResizeObserver(() => document.documentElement.style.setProperty('--head-h', `${head.value!.offsetHeight}px`))
    ro.observe(head.value)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKey)
  ro?.disconnect()
})
</script>

<template>
  <header
    ref="head"
    class="site-head"
    :class="{ scrolled, 'search-open': searchOpen }"
  >
    <div class="bar">
      <UButton
        class="menu-btn"
        icon="i-lucide-menu"
        color="neutral"
        variant="outline"
        square
        aria-label="Menu"
        aria-controls="side-nav"
        :aria-expanded="navOpen"
        @click="navOpen = true"
      />
      <AppMark />
      <div
        class="search"
        role="search"
      >
        <UInput
          ref="input"
          v-model="query"
          type="search"
          icon="i-lucide-search"
          placeholder="Name, donor, bill, zip or address"
          aria-label="Search"
          autocomplete="off"
          size="lg"
          variant="soft"
          class="w-full"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="search-results"
          :aria-expanded="resultsOpen"
          :aria-activedescendant="resultsOpen && active >= 0 ? `search-results-${active}` : undefined"
          @focus="focused = true"
          @blur="onBlur"
          @keydown="onFieldKey"
        >
          <template #trailing>
            <UKbd
              value="/"
              class="kbd"
            />
          </template>
        </UInput>
        <div
          v-show="resultsOpen"
          id="search-results"
          role="listbox"
          aria-label="Search results"
          class="results"
        >
          <SearchResults
            id-prefix="search-results"
            :items="items"
            :active="active"
            :pending="pending"
            :error="error"
            :place-error="placeError"
            @pick="onPick"
          />
        </div>
      </div>
      <UButton
        class="search-btn"
        icon="i-lucide-search"
        color="neutral"
        variant="outline"
        square
        aria-label="Search"
        @click="openSearch"
      />
    </div>
  </header>
</template>

<style scoped>
.site-head { position: sticky; top: 0; z-index: 30; background: var(--pt-surface); border-bottom: 1px solid var(--pt-rule); }
.bar { display: flex; align-items: center; gap: 12px; padding: 10px max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left)); }
.menu-btn { display: none; }
.search { position: relative; flex: 1; max-width: 560px; margin-left: 24px; min-width: 0; }
.results { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 30; max-height: min(70vh, 520px); overflow: auto; padding: 6px; background: var(--pt-surface); border: 1px solid var(--pt-rule); border-radius: 10px; box-shadow: var(--pt-shadow); }
.search-btn { display: none; margin-left: auto; }
.scrolled:not(.search-open) .search-btn { display: inline-flex; }

/* Wide screens: the field fades in place. */
.search { transition: opacity var(--pt-duration-motion) ease, transform var(--pt-duration-motion) ease, visibility 0s; }
.scrolled:not(.search-open) .search { opacity: 0; visibility: hidden; transform: translateY(-6px); pointer-events: none; transition: opacity var(--pt-duration-motion) ease, transform var(--pt-duration-motion) ease, visibility 0s linear var(--pt-duration-motion); }

@media (max-width: 959px) {
  .menu-btn { display: inline-flex; }
}

/* Narrow screens: the search row hangs below the bar, out of flow; the layout reserves its height (--sr-h). */
@media (max-width: 640px) {
  .kbd { display: none; }
  .results { left: max(16px, env(safe-area-inset-left)); right: max(16px, env(safe-area-inset-right)); top: calc(100% - 2px); }
  .search { position: absolute; left: 0; right: 0; top: 100%; margin: 0; max-width: none; padding: 0 max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left)); background: var(--pt-surface); border-bottom: 1px solid var(--pt-rule); clip-path: inset(0 0 -100vh 0); transition: transform var(--pt-duration-motion) ease, clip-path var(--pt-duration-motion) ease, opacity var(--pt-duration-motion) ease, visibility 0s; }
  /* Slides up behind the bar: the clip moves down as fast as the row moves up, so it never covers the bar. */
  .scrolled:not(.search-open) .search { transform: translateY(-100%); clip-path: inset(100% 0 -100vh 0); }
}
</style>
