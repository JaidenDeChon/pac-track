<script setup lang="ts">
/*
 * For a ZIP code in more than one House district: says so, and lets the reader pick theirs. Until they do,
 * every possible representative is shown. One row at any width, so the cards below keep their place.
 */
import type { DistrictOption } from '~/utils/homePlace'
import { shareLabel } from '~/utils/homePlace'
import { stateName } from '~/utils/states'
import { countLabel } from '~/utils/searchItems'

const props = defineProps<{
  zip: string
  options: DistrictOption[]
  states: string[]
  picked: string | null
  asOf: string | null
  sourceUrl: string | null
}>()
defineEmits<{ pick: [key: string | null] }>()

const choices = computed(() => [
  { key: null, label: 'Not sure', detail: `Show all ${props.options.length}` },
  ...props.options.map(o => ({ key: o.key, label: o.label, detail: shareLabel(o.land_share) }))
])
const inStates = computed(() => props.states.length > 1 ? ` in ${props.states.map(stateName).join(' and ')}` : '')
</script>

<template>
  <section aria-labelledby="district-title">
    <h2
      id="district-title"
      class="card-title mb-0"
    >
      {{ zip }} covers {{ countLabel(options.length, 'House district') }}{{ inStates }}
      <StampInfo
        label="About these districts"
        title="Districts in this ZIP code"
        note="A ZIP code can cross district lines. The share is of the ZIP code's land, not of its people. To find your district, search for your street address."
        :stamps="[{ asOf, source: 'Census Bureau ZIP code to district file' }]"
        :link="sourceUrl ? { label: 'Census Bureau files', url: sourceUrl } : undefined"
      />
    </h2>
    <div
      class="-mx-1.5 mt-1.5 flex gap-2 overflow-x-auto p-1.5"
      role="group"
      aria-label="Your district"
    >
      <UButton
        v-for="c in choices"
        :key="c.key ?? 'all'"
        :color="c.key === picked ? 'primary' : 'neutral'"
        :variant="c.key === picked ? 'solid' : 'outline'"
        :aria-pressed="c.key === picked"
        class="h-14 min-w-32 flex-none flex-col items-start justify-center gap-0.5 px-3"
        @click="$emit('pick', c.key)"
      >
        <span class="font-semibold">{{ c.label }}</span>
        <span class="text-xs font-normal">{{ c.detail }}</span>
      </UButton>
    </div>
  </section>
</template>
