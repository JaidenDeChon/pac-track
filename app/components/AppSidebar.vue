<script setup lang="ts">
/*
 * Sidebar: main nav, theme buttons, Settings and collapse. Under 960px it becomes a drawer.
 * The closed drawer stays rendered just off screen (inert), so the slide starts on the first frame; focus moves
 * into it only after the slide ends. Drawer and backdrop move together over 0.3s ease-in-out, instantly with
 * Reduce Motion. See docs/design/DESIGN.md, Page shell.
 */
const open = defineModel<boolean>('open', { default: false })
const collapsed = defineModel<boolean>('collapsed', { default: false })

const route = useRoute()
const colorMode = useColorMode()
const nav = useTemplateRef<HTMLElement>('nav')
const closeBtn = useTemplateRef<{ $el: HTMLElement }>('closeBtn')
const isDrawer = ref(false)

const themes = [
  { value: 'system', label: 'System theme', icon: 'i-lucide-monitor' },
  { value: 'light', label: 'Light theme', icon: 'i-lucide-sun' },
  { value: 'dark', label: 'Dark theme', icon: 'i-lucide-moon' }
] as const

function isCurrent(to: string) {
  return route.path === to || route.path.startsWith(`${to}/`)
}

function afterSlide(fn: () => void) {
  const el = nav.value
  if (!el) return
  let done = false
  const go = () => {
    if (done) return
    done = true
    el.removeEventListener('transitionend', go)
    fn()
  }
  el.addEventListener('transitionend', go)
  setTimeout(go, 360)
}

watch(open, (v) => {
  if (!isDrawer.value) return
  if (v) {
    afterSlide(() => {
      if (open.value) closeBtn.value?.$el.focus({ preventScroll: true })
    })
  } else {
    document.querySelector<HTMLElement>('.menu-btn')?.focus({ preventScroll: true })
  }
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) open.value = false
}

let mq: MediaQueryList | undefined
function syncDrawer() {
  isDrawer.value = !!mq?.matches
  if (!isDrawer.value) open.value = false
}
onMounted(() => {
  mq = window.matchMedia('(max-width: 959px)')
  mq.addEventListener('change', syncDrawer)
  syncDrawer()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  mq?.removeEventListener('change', syncDrawer)
  window.removeEventListener('keydown', onKey)
})

const inert = computed(() => isDrawer.value && !open.value)
</script>

<template>
  <nav
    id="side-nav"
    ref="nav"
    class="side-nav"
    :class="{ open, collapsed }"
    aria-label="Main"
    :inert="inert || undefined"
    :aria-hidden="inert || undefined"
  >
    <div class="drawer-head">
      <UButton
        ref="closeBtn"
        icon="i-lucide-x"
        color="neutral"
        variant="outline"
        square
        aria-label="Close menu"
        @click="open = false"
      />
      <AppMark />
    </div>

    <ul class="links">
      <li
        v-for="item in NAV_ITEMS"
        :key="item.to"
      >
        <NuxtLink
          :to="item.to"
          :title="item.label"
          :aria-current="isCurrent(item.to) ? 'page' : undefined"
          @click="open = false"
        >
          <UIcon
            :name="item.icon"
            class="size-[18px] shrink-0"
          />
          <span class="lbl">{{ item.label }}</span>
        </NuxtLink>
      </li>
    </ul>

    <div class="nav-foot">
      <div
        class="seg"
        role="group"
        aria-label="Theme"
      >
        <button
          v-for="t in themes"
          :key="t.value"
          type="button"
          :aria-pressed="colorMode.preference === t.value"
          :aria-label="t.label"
          :title="t.label"
          @click="colorMode.preference = t.value"
        >
          <UIcon
            :name="t.icon"
            class="size-4"
          />
        </button>
      </div>
      <NuxtLink
        to="/settings"
        class="foot-link"
        title="Settings"
        :aria-current="isCurrent('/settings') ? 'page' : undefined"
        @click="open = false"
      >
        <UIcon
          name="i-lucide-settings"
          class="size-[18px] shrink-0"
        />
        <span class="lbl">Settings</span>
      </NuxtLink>
      <button
        type="button"
        class="foot-link collapse"
        :aria-pressed="collapsed"
        :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        @click="collapsed = !collapsed"
      >
        <UIcon
          :name="collapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'"
          class="size-[18px] shrink-0"
        />
        <span class="lbl">Collapse</span>
      </button>
    </div>
  </nav>
  <div
    class="scrim"
    :class="{ open }"
    aria-hidden="true"
    @click="open = false"
  />
</template>

<style scoped>
.side-nav { position: sticky; top: var(--head-h, 61px); height: calc(100vh - var(--head-h, 61px)); overflow: auto; padding: 20px 12px; border-right: 1px solid var(--pt-rule); background: var(--pt-paper); display: flex; flex-direction: column; gap: 20px; }
.links { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.links a, .foot-link { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; background: none; border-radius: 8px; text-decoration: none; color: var(--pt-ink-2); font: 500 14px var(--font-sans); cursor: pointer; transition: background-color var(--pt-duration-fade), color var(--pt-duration-fade); }
.links a:hover, .foot-link:hover { background: var(--pt-surface-2); color: var(--pt-ink); }
.links a[aria-current="page"], .foot-link[aria-current="page"] { background: var(--pt-ink); color: var(--pt-paper); font-weight: 600; }
.foot-link { font-size: 13px; color: var(--pt-ink-3); }
.nav-foot { margin-top: auto; display: grid; gap: 6px; padding-top: 12px; border-top: 1px solid var(--pt-rule); }
.seg { display: flex; border: 1px solid var(--pt-rule); border-radius: 10px; overflow: hidden; background: var(--pt-surface-2); }
.seg button { flex: 1; display: grid; place-items: center; padding: 7px 0; border: 0; background: transparent; color: var(--pt-ink-2); cursor: pointer; transition: background-color var(--pt-duration-fade), color var(--pt-duration-fade); }
.seg button[aria-pressed="true"] { background: var(--pt-ink); color: var(--pt-paper); }
.drawer-head { display: none; }

.collapsed { padding-inline: 10px; }
.collapsed .lbl { display: none; }
.collapsed .links a, .collapsed .foot-link { justify-content: center; padding: 9px; }
.collapsed .seg { flex-direction: column; }
.collapsed .seg button { padding: 8px 0; }

.scrim { position: fixed; inset: 0; z-index: 40; background: rgba(13, 16, 21, 0.45); opacity: 0; visibility: hidden; will-change: opacity; }
.scrim.open { opacity: 1; visibility: visible; }

@media (max-width: 959px) {
  .side-nav, .side-nav.collapsed { position: fixed; z-index: 50; top: 0; left: 0; bottom: 0; height: auto; width: min(300px, 86vw); padding: env(safe-area-inset-top) 12px 20px max(12px, env(safe-area-inset-left)); background: var(--pt-surface); box-shadow: var(--pt-shadow); transform: translateX(calc(-100% - 40px)); will-change: transform; }
  .side-nav.open { transform: none; }
  .collapsed .lbl { display: inline; }
  .collapsed .links a, .collapsed .foot-link { justify-content: flex-start; padding: 8px 10px; }
  .collapsed .seg { flex-direction: row; }
  .collapse { display: none; }
  .drawer-head { display: flex; align-items: center; gap: 12px; min-height: calc(var(--head-h, 57px) - 1px); margin: 0 -12px 0 calc(-1 * max(12px, env(safe-area-inset-left))); padding-left: max(16px, env(safe-area-inset-left)); border-bottom: 1px solid var(--pt-rule); }
}
@media (max-width: 959px) and (prefers-reduced-motion: no-preference) {
  .side-nav { transition: transform var(--pt-duration-motion) ease-in-out; }
  .scrim { transition: opacity var(--pt-duration-motion) ease-in-out, visibility 0s linear var(--pt-duration-motion); }
  .scrim.open { transition: opacity var(--pt-duration-motion) ease-in-out, visibility 0s; }
}
@media (min-width: 960px) {
  .scrim { display: none; }
}
</style>
