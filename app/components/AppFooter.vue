<script setup lang="ts">
const REPORT = '/report'
const route = useRoute()
/** Opens the form with the page the reader is on filled in. */
const reportLink = computed(() => (route.path === REPORT ? REPORT : { path: REPORT, query: { page: route.fullPath } }))
</script>

<template>
  <footer class="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-default pt-5 text-[13px] text-muted">
    <nav
      aria-label="About the data"
      class="flex flex-wrap gap-x-5 gap-y-2"
    >
      <NuxtLink
        v-for="link in FOOTER_LINKS"
        :key="link.to"
        :to="link.to"
        class="text-toned underline"
      >
        {{ link.label }}
      </NuxtLink>
      <NuxtLink
        :to="reportLink"
        class="text-toned underline"
      >
        Report an error
      </NuxtLink>
    </nav>
    <span class="ms-auto">
      Text
      <NuxtLink
        :to="SITE_CONTENT_LICENSE_PATH"
        class="text-toned underline"
      >CC BY 4.0</NuxtLink>
      · Code AGPL-3.0
    </span>
    <FecNotice class="basis-full text-xs" />
  </footer>
</template>
