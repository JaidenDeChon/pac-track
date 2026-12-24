<script setup lang="ts">
/*
 * Header of a lobbying page: ink tile with initials (as on donor pages), what the filer is, its name
 * in the display face, pills, the quarter the page shows, and Share.
 */
import type { LobbyPeriod, LobbySample } from '#shared/types/lobbying'
import { quarterMonths, quarterName } from '~/utils/lobbying'
import { initialsOf } from '~/utils/record'

const props = defineProps<{
  eyebrow: string
  name: string
  pills: string[]
  note: string
  link?: { label: string, url: string }
  asOf: string
  period: LobbyPeriod
  periods: LobbyPeriod[]
  sample: LobbySample | null
}>()
const emit = defineEmits<{ quarter: [string] }>()

const items = computed(() => props.periods.toReversed().map(p => ({ label: quarterName(p), value: p.key })))

const COPIED_MS = 2000
const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: props.name, url })
    else {
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), COPIED_MS)
    }
  } catch {
    // Dismissed share sheet or blocked clipboard: nothing to do.
  }
}
</script>

<!-- Classes from this file's scoped <style>, which the Tailwind class check cannot see. -->
<!-- eslint-disable better-tailwindcss/no-unknown-classes -->
<template>
  <div class="lobby-hero grid items-end gap-6 border-b border-default pt-7 pb-5">
    <div
      class="grid aspect-square w-full place-items-center rounded-md bg-inverted"
      role="img"
      :aria-label="`Initials of ${name}; no logo on file`"
    >
      <span class="font-display text-[clamp(36px,5.5vw,58px)] text-inverted">{{ initialsOf(name) }}</span>
    </div>
    <div class="grid min-w-0 gap-2.5">
      <div>
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{{ eyebrow }}</span>
          <StampInfo
            :label="`About ${name}`"
            :title="name"
            :note="note"
            :stamps="[{ asOf, source: 'lda.gov' }]"
            :link="link"
          />
        </div>
        <h1 class="mt-1.5 font-display text-[clamp(28px,4.6vw,44px)] leading-[1.08] font-normal text-balance">
          {{ name }}
        </h1>
        <div
          v-if="pills.length || $slots.pills"
          class="mt-2 flex flex-wrap items-center gap-1.5"
        >
          <span
            v-for="p in pills"
            :key="p"
            class="status-pill"
          >{{ p }}</span>
          <slot name="pills" />
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <USelect
            v-if="items.length > 1"
            :model-value="period.key"
            :items="items"
            aria-label="Quarter"
            icon="i-lucide-calendar"
            class="w-56 sm:w-48"
            @update:model-value="v => emit('quarter', String(v))"
          />
          <b
            v-else
            class="font-semibold"
          >{{ quarterName(period) }}</b>
          <span class="text-muted">{{ quarterMonths(period) }}</span>
          <StampInfo
            v-if="sample"
            label="About this sample"
            :title="sample.label"
            :note="sample.note"
          />
        </div>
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
.lobby-hero { grid-template-columns: 148px minmax(0, 1fr); }
@media (max-width: 640px) {
  .lobby-hero { grid-template-columns: 88px minmax(0, 1fr); gap: 16px; }
}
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
