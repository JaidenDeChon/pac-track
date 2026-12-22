<script setup lang="ts">
/*
 * Overview cards (design draft): the two-line summary, the path to law (each step that was a
 * roll call opens that vote below), positions on the bill (In favor and Opposed boxes, as on
 * race cards), and resources.
 */
import type { BillPage } from '#shared/types/bill'
import { formatDate } from '~/utils/format'

const props = defineProps<{ bill: BillPage }>()
const emit = defineEmits<{ vote: [string] }>()

const summary = computed(() => props.bill.summary)
const cbo = computed(() => summary.value?.sources.find(s => s.kind === 'cbo_estimate') ?? null)
const doesSources = computed(() => summary.value?.sources.filter(s => s.kind !== 'cbo_estimate') ?? [])

const KIND_LABEL: Record<string, string> = {
  crs_summary: 'CRS',
  cbo_estimate: 'CBO',
  bill_text: 'Text',
  public_law: 'Law'
}

const links = computed(() => [
  { label: 'Bill on Congress.gov', url: props.bill.source_url, kind: 'Congress.gov' },
  ...props.bill.documents.map(d => ({ label: d.title, url: d.url, kind: KIND_LABEL[d.kind] ?? 'Source' })),
  ...props.bill.roll_calls.filter(r => r.passage).map(r => ({
    label: `${r.chamber === 'upper' ? 'Senate' : 'House'} roll call ${r.roll_number}`,
    url: r.source_url,
    kind: r.chamber === 'upper' ? 'Senate.gov' : 'House Clerk'
  }))
])

function scrollToVotes(key: string) {
  emit('vote', key)
  nextTick(() => document.getElementById('h-votes')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
}
</script>

<template>
  <div class="overview mt-6 grid gap-4">
    <section
      class="card wide"
      aria-labelledby="h-summary"
    >
      <h2
        id="h-summary"
        class="card-title"
      >
        <UIcon
          name="i-lucide-file-text"
          aria-hidden="true"
        />What it does
      </h2>
      <template v-if="summary">
        <p class="flex items-start gap-1 text-[17px] leading-snug">
          <span>{{ summary.does_line }}</span>
          <StampInfo
            label="About this summary line"
            note="Written from the sources below and approved through the same review as tags. It says what the bill would do, never why anyone voted for or against it."
            :stamps="doesSources.map(s => ({ label: s.title, asOf: s.published_on, source: null }))"
          />
        </p>
        <p
          v-if="summary.cost_line"
          class="mt-2 flex items-start gap-1 text-toned"
        >
          <span>{{ summary.cost_line }}</span>
          <StampInfo
            label="About the cost line"
            :note="cbo ? cbo.title : 'From the CBO cost estimate.'"
            :stamps="cbo ? [{ asOf: cbo.published_on, source: 'CBO cost estimate' }] : []"
            :link="cbo ? { label: 'CBO cost estimate', url: cbo.url } : undefined"
          />
        </p>
      </template>
      <p
        v-else
        class="text-sm text-muted"
      >
        No reviewed summary yet. <a
          :href="bill.source_url"
          target="_blank"
          rel="noopener"
          class="underline"
        >Read the bill text</a>.
      </p>
    </section>

    <section
      class="card"
      aria-labelledby="h-path"
    >
      <h2
        id="h-path"
        class="card-title"
      >
        <UIcon
          name="i-lucide-milestone"
          aria-hidden="true"
        />Path to law
      </h2>
      <ol class="grid gap-0 text-sm">
        <li
          v-for="(a, i) in bill.actions"
          :key="a.on + a.label"
          class="relative grid grid-cols-[14px_minmax(0,1fr)] gap-x-3 pb-3"
          :class="i === bill.actions.length - 1 ? '' : 'before:absolute before:top-[18px] before:bottom-0 before:left-1.5 before:w-0.5 before:bg-(--pt-rule)'"
        >
          <i
            class="mt-1 size-3.5 rounded-full border-2 border-(--pt-ink) bg-default"
            aria-hidden="true"
          />
          <div class="min-w-0">
            <div class="text-xs text-muted tabular-nums">
              {{ formatDate(a.on) }}
            </div>
            <button
              v-if="a.roll_call_key"
              type="button"
              class="cursor-pointer text-left underline"
              @click="scrollToVotes(a.roll_call_key)"
            >
              {{ a.label }}
            </button>
            <span v-else>{{ a.label }}</span>
          </div>
        </li>
      </ol>
    </section>

    <section
      class="card"
      aria-labelledby="h-positions"
    >
      <h2
        id="h-positions"
        class="card-title"
      >
        <UIcon
          name="i-lucide-scale"
          aria-hidden="true"
        />PAC positions on this bill
        <StampInfo
          label="About positions"
          note="PACs and groups with a documented position on this bill, each with its source, an archived copy and a review date. A tap on an avatar shows the PAC's position and what it gave members on each side of the vote."
        />
      </h2>
      <div class="grid grid-cols-2 gap-2">
        <div class="rounded-md bg-(--pt-success-tint) p-3">
          <div class="text-xs font-semibold">
            ✓ In favor
          </div>
          <div
            class="mt-2 text-lg text-muted"
            aria-label="None reviewed"
          >
            —
          </div>
        </div>
        <div class="rounded-md bg-(--pt-critical-tint) p-3">
          <div class="text-xs font-semibold">
            ✕ Opposed
          </div>
          <div
            class="mt-2 text-lg text-muted"
            aria-label="None reviewed"
          >
            —
          </div>
        </div>
      </div>
      <p class="mt-3 text-sm text-muted">
        No reviewed positions on this bill yet.
        <NuxtLink
          to="/suggest"
          class="underline"
        >Suggest one with a source</NuxtLink>.
      </p>
    </section>

    <section
      class="card wide"
      aria-labelledby="h-links"
    >
      <h2
        id="h-links"
        class="card-title"
      >
        <UIcon
          name="i-lucide-link"
          aria-hidden="true"
        />Resources
      </h2>
      <ul class="links grid gap-1">
        <li
          v-for="l in links"
          :key="l.url"
        >
          <a
            :href="l.url"
            target="_blank"
            rel="noopener"
            class="flex min-h-11 items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-sm no-underline hover:bg-elevated"
          >
            <span>{{ l.label }}</span>
            <span class="rounded-full border border-default px-2 text-xs whitespace-nowrap text-muted">{{ l.kind }}</span>
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.card.wide { grid-column: 1 / -1; }
.links { grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
@media (max-width: 900px) {
  .overview { grid-template-columns: minmax(0, 1fr); }
}
</style>
