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
      class="-mx-1 mt-2 flex gap-2 overflow-x-auto p-1"
      role="group"
      aria-label="Your district"
    >
      <button
        type="button"
        class="home-district"
        :class="{ on: !picked }"
        :aria-pressed="!picked"
        @click="$emit('pick', null)"
      >
        <span class="font-semibold">Not sure</span>
        <span class="text-xs text-toned">Show all {{ options.length }}</span>
      </button>
      <button
        v-for="o in options"
        :key="o.key"
        type="button"
        class="home-district"
        :class="{ on: o.key === picked }"
        :aria-pressed="o.key === picked"
        @click="$emit('pick', o.key)"
      >
        <span class="font-semibold">{{ o.label }}</span>
        <span class="text-xs text-toned">{{ shareLabel(o.land_share) }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.home-district {
  display: grid;
  flex: none;
  gap: 2px;
  min-width: 8rem;
  padding: 8px 12px;
  border: 1px solid var(--pt-rule);
  border-radius: 10px;
  background: var(--pt-surface);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--pt-duration-fade), border-color var(--pt-duration-fade);
}
.home-district:hover, .home-district.on { background: var(--pt-surface-2); }
.home-district.on { border-color: var(--pt-ink); }
</style>
