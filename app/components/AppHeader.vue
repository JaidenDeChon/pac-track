<script setup lang="ts">
/*
 * Header: menu button (narrow screens), mark, and search.
 * Once the page is scrolled, search hides and a search button takes its place. Hiding and showing never moves
 * the page: on wide screens the field fades in place; on narrow screens it sits on its own row outside the page
 * flow and slides up behind the bar. See docs/design/DESIGN.md, Page shell.
 */
const navOpen = defineModel<boolean>('navOpen', { default: false })

const head = useTemplateRef<HTMLElement>('head')
const input = useTemplateRef<{ inputRef: HTMLInputElement | null }>('input')
const scrolled = ref(false)
const searchOpen = ref(false)
const query = ref('')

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
  if (scrolled.value && !query.value) searchOpen.value = false
}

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
          @blur="onBlur"
        >
          <template #trailing>
            <UKbd
              value="/"
              class="kbd"
            />
          </template>
        </UInput>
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
.search { flex: 1; max-width: 560px; margin-left: 24px; min-width: 0; }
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
  .search { position: absolute; left: 0; right: 0; top: 100%; margin: 0; max-width: none; padding: 0 max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left)); background: var(--pt-surface); border-bottom: 1px solid var(--pt-rule); clip-path: inset(0 0 -100vh 0); transition: transform var(--pt-duration-motion) ease, clip-path var(--pt-duration-motion) ease, opacity var(--pt-duration-motion) ease, visibility 0s; }
  /* Slides up behind the bar: the clip moves down as fast as the row moves up, so it never covers the bar. */
  .scrolled:not(.search-open) .search { transform: translateY(-100%); clip-path: inset(100% 0 -100vh 0); }
}
</style>
