<script setup lang="ts">
const NAV_KEY = 'pt-nav'
const COLLAPSED = '1'
const navOpen = ref(false)
const collapsed = ref(false)
const route = useRoute()

watch(() => route.fullPath, () => {
  navOpen.value = false
})

/*
 * The server never has the saved choice, so it draws the sidebar open. This runs in the head, before the page is
 * first painted, so a reader who collapsed it never sees it open and then shrink. The styles follow data-nav.
 */
useHead({
  script: [{
    key: 'nav-collapsed',
    tagPosition: 'head',
    innerHTML: `try{if(localStorage.getItem('${NAV_KEY}')==='${COLLAPSED}')document.documentElement.dataset.nav='collapsed'}catch{}`
  }]
})
onMounted(() => {
  try {
    collapsed.value = localStorage.getItem(NAV_KEY) === COLLAPSED
  } catch {
    // Storage unavailable: sidebar starts open.
  }
})
watch(collapsed, (v) => {
  document.documentElement.dataset.nav = v ? 'collapsed' : 'open'
  try {
    localStorage.setItem(NAV_KEY, v ? COLLAPSED : '0')
  } catch {
    // The choice lasts until the next full page load.
  }
})
</script>

<template>
  <div>
    <AppHeader v-model:nav-open="navOpen" />
    <div class="shell">
      <AppSidebar
        v-model:open="navOpen"
        v-model:collapsed="collapsed"
      />
      <main class="content">
        <slot />
        <AppFooter />
      </main>
    </div>
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 240px minmax(0, 1fr); align-items: start; }
.content { min-width: 0; padding: 0 max(16px, min(40px, 3vw)) 48px; }
@media (min-width: 960px) {
  html[data-nav="collapsed"] .shell { grid-template-columns: 64px minmax(0, 1fr); }
}
@media (max-width: 959px) {
  .shell { grid-template-columns: minmax(0, 1fr); }
  .content { padding-inline: max(16px, env(safe-area-inset-left)) max(16px, env(safe-area-inset-right)); }
}
/* Space held for the search row, which sits outside the page flow on narrow screens. */
@media (max-width: 640px) {
  .shell { padding-top: 51px; }
}
</style>
