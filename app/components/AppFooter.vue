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
    </nav>
    <span class="ms-auto">
      Text
      <NuxtLink
        to="/terms#t-content"
        class="text-toned underline"
      >CC BY 4.0</NuxtLink>
      · Code AGPL-3.0
    </span>
    <FecNotice class="basis-full text-xs" />
  </footer>
</template>
