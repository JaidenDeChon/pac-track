<script setup lang="ts">
import { formatDate } from '~/utils/format'
import { suggestLink } from '~/utils/suggest'
import { doubtSourceUrl, openDoubts, type LinkDoubt } from '~/utils/linkDoubts'

const props = defineProps<{
  doubts: LinkDoubt[]
}>()

const route = useRoute()
const shown = computed(() => openDoubts(props.doubts))
</script>

<template>
  <section
    v-if="shown.length"
    aria-labelledby="link-doubts-title"
    class="mt-4 rounded-md border border-warning bg-warning-tint px-4 py-3 text-sm"
  >
    <h2
      id="link-doubts-title"
      class="font-semibold"
    >
      Records under review
    </h2>
    <ul class="mt-1.5 space-y-1.5">
      <li
        v-for="d in shown"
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
      :to="suggestLink('wrong_person', route.fullPath)"
      class="mt-2 inline-block text-toned underline"
    >
      Report a problem with these records
    </NuxtLink>
  </section>
</template>
