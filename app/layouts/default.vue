<script setup lang="ts">
const navOpen = ref(false)
const collapsed = ref(false)
const route = useRoute()

watch(() => route.fullPath, () => {
  navOpen.value = false
})

onMounted(() => {
  try {
    collapsed.value = localStorage.getItem('pt-nav') === '1'
  } catch {
    // Storage unavailable: sidebar starts expanded.
  }
})
watch(collapsed, (v) => {
  try {
    localStorage.setItem('pt-nav', v ? '1' : '0')
  } catch {
    // See above.
  }
})
</script>

<template>
  <div>
    <AppHeader v-model:nav-open="navOpen" />
    <div
      class="shell"
      :class="{ collapsed }"
    >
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
.shell.collapsed { grid-template-columns: 64px minmax(0, 1fr); }
.content { min-width: 0; padding: 0 max(16px, min(40px, 3vw)) 48px; }
@media (max-width: 959px) {
  .shell, .shell.collapsed { grid-template-columns: minmax(0, 1fr); }
  .content { padding-inline: max(16px, env(safe-area-inset-left)) max(16px, env(safe-area-inset-right)); }
}
/* Space held for the search row, which sits outside the page flow on narrow screens. */
@media (max-width: 640px) {
  .shell { padding-top: 51px; }
}
</style>
