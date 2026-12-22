<script setup lang="ts">
/* One issue on the issues index: rank, name, and what is on file for it. */
import { formatDate } from '~/utils/format'
import { issueCounts } from '~/utils/issue'

const props = defineProps<{
  slug: string
  name: string
  /** The official CRS name, shown under a reader's own name. */
  official?: string | null
  rank?: number | null
  tracked?: boolean
}>()

const counts = computed(() => issueCounts(props.slug))
</script>

<template>
  <NuxtLink
    :to="`/issues/${slug}`"
    class="card grid content-start gap-2 no-underline ring-(--pt-brass) transition-shadow duration-200 hover:ring-2"
    :class="tracked ? 'border-t-3 border-t-(--pt-ink)' : ''"
  >
    <div class="flex items-start justify-between gap-2">
      <span
        v-if="rank"
        class="font-mono text-xs text-muted"
      >{{ String(rank).padStart(2, '0') }}</span>
      <span
        v-if="tracked"
        class="inline-flex items-center gap-1 text-xs font-semibold"
      >
        <UIcon
          name="i-lucide-check"
          class="size-3.5"
          aria-hidden="true"
        />
        Your issue
      </span>
    </div>
    <div>
      <h3 class="font-heading text-lg leading-snug">
        {{ name }}
      </h3>
      <p
        v-if="official"
        class="text-xs text-muted"
      >
        Official name: {{ official }}
      </p>
    </div>
    <dl
      v-if="counts"
      class="grid gap-0.5 text-sm"
    >
      <div class="flex gap-1.5">
        <dt class="sr-only">
          Bills
        </dt>
        <dd><b class="font-semibold">{{ counts.bills }}</b> bills, {{ counts.voted }} with a floor vote</dd>
      </div>
      <div class="flex gap-1.5">
        <dt class="sr-only">
          Groups
        </dt>
        <dd><b class="font-semibold">{{ counts.groups }}</b> groups with positions</dd>
      </div>
      <div
        v-if="counts.checked"
        class="text-xs text-muted"
      >
        Positions checked {{ formatDate(counts.checked) }}
      </div>
    </dl>
    <p
      v-else
      class="text-sm text-muted"
    >
      No positions reviewed yet.
    </p>
  </NuxtLink>
</template>
