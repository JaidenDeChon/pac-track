<script setup lang="ts">
import { formatDate } from '~/utils/format'
import { doubtSourceUrl, type LinkDoubt } from '~/utils/linkDoubts'

defineProps<{
  doubts: LinkDoubt[]
}>()

const route = useRoute()
</script>

<template>
  <section
    v-if="doubts.length"
    aria-labelledby="link-doubts-title"
    class="mt-4 rounded-md border border-warning bg-warning-tint px-4 py-3 text-sm"
  >
    <h2
      id="link-doubts-title"
      class="font-semibold"
    >
      Records in doubt
    </h2>
    <ul class="mt-1.5 space-y-1.5">
      <li
        v-for="d in doubts"
        :key="`${d.value}-${d.reason}`"
      >
        {{ d.note }}
        <a
          v-if="doubtSourceUrl(d)"
          :href="doubtSourceUrl(d)!"
          class="text-toned underline"
          target="_blank"
          rel="noopener"
        >View filing</a>
        <span class="text-muted"> · As of {{ formatDate(d.as_of) }}</span>
      </li>
    </ul>
    <NuxtLink
      :to="{ path: '/report', query: { page: route.fullPath } }"
      class="mt-2 inline-block text-toned underline"
    >
      Report a problem with these records
    </NuxtLink>
  </section>
</template>
