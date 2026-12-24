<script setup lang="ts">
/*
 * Bill header (design draft): a square ink tile with the bill number in place of a portrait,
 * the kind of bill and Congress as the eyebrow, the short title in the display face, the full
 * title, and status pills. Same frame as the record and donor page headers.
 */
import type { BillPage } from '#shared/types/bill'
import { formatDate } from '~/utils/format'
import { billEyebrow, STATUS_LABEL } from '~/utils/bill'

const props = defineProps<{ bill: BillPage }>()

const prefix = computed(() => props.bill.label.split(' ')[0])
const name = computed(() => props.bill.short_title ?? props.bill.label)

const copied = ref(false)
async function share() {
  const url = window.location.href
  try {
    if (navigator.share) await navigator.share({ title: `${props.bill.label}, ${name.value}`, url })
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
  <div class="grid grid-cols-[168px_minmax(0,1fr)] items-end gap-6 border-b border-default pt-7 pb-5 max-sm:grid-cols-[96px_minmax(0,1fr)] max-sm:gap-4">
    <div
      class="grid aspect-square w-full place-items-center rounded-md bg-inverted text-inverted"
      role="img"
      :aria-label="bill.label"
    >
      <span class="text-center leading-none">
        <span class="block text-sm font-semibold tracking-[0.08em] uppercase opacity-75">{{ prefix }}</span>
        <span class="mt-1 block font-display text-[clamp(30px,4.5vw,46px)]">{{ bill.number }}</span>
      </span>
    </div>
    <div class="grid min-w-0 gap-2.5">
      <div>
        <div class="flex items-center gap-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          {{ billEyebrow(bill) }} · {{ bill.label }}
          <StampInfo
            label="About this bill"
            :title="bill.title"
            :note="bill.related_numbers.length ? `Earlier bills under the same name: ${bill.related_numbers.join(', ')}.` : undefined"
            :stamps="[{ asOf: bill.as_of, source: 'Congress.gov' }]"
            :link="{ label: 'Bill on Congress.gov', url: bill.source_url }"
          />
        </div>
        <h1 class="mt-1.5 font-display text-[clamp(32px,5vw,48px)] leading-[1.08] font-normal">
          {{ name }}
        </h1>
        <p
          v-if="bill.short_title"
          class="mt-1 text-sm text-toned"
        >
          {{ bill.title }}
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <span class="status-pill">{{ STATUS_LABEL[bill.status] }}</span>
          <span
            v-if="bill.public_law"
            class="status-pill"
          >{{ bill.public_law }}</span>
          <span class="status-pill">Introduced {{ formatDate(bill.introduced_on) }}</span>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="flex flex-wrap items-center gap-1.5 text-sm text-toned">
          Sponsor
          <NuxtLink
            v-if="bill.sponsor.slug"
            :to="`/officials/${bill.sponsor.slug}`"
            class="font-semibold underline"
          >{{ bill.sponsor.name }}</NuxtLink>
          <b
            v-else
            class="font-semibold text-default"
          >{{ bill.sponsor.name }}</b>
          <PartyChip :party="bill.sponsor.party" />
          <span>{{ bill.sponsor.state }}</span>
        </p>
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
