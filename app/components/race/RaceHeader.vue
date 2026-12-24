<script setup lang="ts">
/*
 * Race header (draft, docs/design-drafts/races.md): state tile in the portrait's place, office as
 * an eyebrow, the seat in the display face, seat pills, a year switch for the seat's races on
 * file, and Share. Same frame as the officeholder profile header.
 */
import type { RaceRecord } from '#shared/types/race'
import { districtLabel } from '~/utils/record'
import { raceEyebrow, raceTitle, raceYearPath } from '~/utils/race'

const props = defineProps<{
  record: RaceRecord
}>()

const race = computed(() => props.record.race)
const tileLabel = computed(() => districtLabel(race.value.state, race.value.district) ?? race.value.state.toUpperCase())
const incumbentRunning = computed(() => props.record.candidates.some(c => c.status === 'incumbent' && !c.withdrew_on))
const years = computed(() => (props.record.years.length ? props.record.years : [race.value.year]).slice(0, 4))

const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: raceTitle(race.value), url })
    else {
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), 2000)
    }
  } catch {
    // Dismissed share sheet or blocked clipboard: nothing to do.
  }
}
</script>

<template>
  <div class="grid grid-cols-[168px_minmax(0,1fr)] items-end gap-6 max-sm:grid-cols-[96px_minmax(0,1fr)] max-sm:gap-4 border-b border-default pt-7 pb-5">
    <RaceStateTile
      :state="race.state"
      :label="tileLabel"
    />
    <div class="grid min-w-0 gap-2.5">
      <div>
        <div class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          {{ raceEyebrow(race) }}
        </div>
        <h1 class="mt-1.5 font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
          {{ raceTitle(race) }}
        </h1>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <span class="status-pill">{{ incumbentRunning ? 'Incumbent running' : 'Open seat' }}</span>
          <span class="status-pill">{{ record.candidates.length }} {{ record.candidates.length === 1 ? 'candidate' : 'candidates' }} filed</span>
          <span
            v-if="race.election_type !== 'general'"
            class="status-pill capitalize"
          >{{ race.election_type }} election</span>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <UFieldGroup
          role="group"
          aria-label="Election year"
        >
          <UButton
            v-for="y in years"
            :key="y"
            :label="String(y)"
            :to="y === race.year ? undefined : raceYearPath(race, y)"
            :color="y === race.year ? 'primary' : 'neutral'"
            :variant="y === race.year ? 'solid' : 'outline'"
            :aria-pressed="y === race.year"
          />
        </UFieldGroup>
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-share-2'"
          color="neutral"
          variant="ghost"
          square
          :aria-label="copied ? 'Link copied' : 'Share'"
          :title="copied ? 'Link copied' : 'Share'"
          @click="share"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--pt-rule);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--pt-ink-2);
}
</style>
