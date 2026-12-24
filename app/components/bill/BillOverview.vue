<script setup lang="ts">
/*
 * Overview cards (design draft): the CRS summary as published, positions on the bill (In favor
 * and Opposed boxes, as on race cards), and resources. The path to law is its own timeline section.
 */
import type { BillPage } from '#shared/types/bill'
import { parseSummaryHtml, splitSummary } from '~/utils/bill'
import { formatDate } from '~/utils/format'

const props = defineProps<{ bill: BillPage }>()

const summary = computed(() => props.bill.summary)
const blocks = computed(() => splitSummary(summary.value ? parseSummaryHtml(summary.value.text_html) : []))
const showAll = ref(false)
const cbo = computed(() => props.bill.documents.find(d => d.kind === 'cbo_estimate') ?? null)

const KIND_LABEL: Record<string, string> = {
  crs_report: 'CRS',
  cbo_estimate: 'CBO',
  bill_text: 'Text',
  public_law: 'Law'
}

const links = computed(() => [
  { label: 'Bill on Congress.gov', url: props.bill.source_url, kind: 'Congress.gov' },
  ...(summary.value ? [{ label: `CRS summary, ${summary.value.version} version`, url: summary.value.url, kind: 'CRS' }] : []),
  ...props.bill.documents.map(d => ({ label: d.title, url: d.url, kind: KIND_LABEL[d.kind] ?? 'Source' })),
  ...props.bill.roll_calls.filter(r => r.passage).map(r => ({
    label: `${r.chamber === 'upper' ? 'Senate' : 'House'} roll call ${r.roll_number}`,
    url: r.source_url,
    kind: r.chamber === 'upper' ? 'Senate.gov' : 'House Clerk'
  }))
])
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
        <p class="mb-2 flex items-center gap-1 text-xs text-muted">
          <span>Congressional Research Service summary, {{ summary.version }} version, {{ formatDate(summary.action_on) }}</span>
          <StampInfo
            label="About this summary"
            note="The Congressional Research Service's summary of this bill, shown as Congress.gov publishes it. pac-track writes no summary of its own."
            :stamps="[{ label: `${summary.version} version`, asOf: summary.as_of, source: `Congress.gov summary ${summary.version_code}` }]"
            :link="{ label: 'Summary on Congress.gov', url: summary.url }"
          />
        </p>
        <div class="space-y-2 leading-relaxed">
          <template
            v-for="(block, i) in [...blocks.preview, ...(showAll ? blocks.rest : [])]"
            :key="i"
          >
            <p
              v-if="block.kind === 'heading'"
              class="font-semibold"
            >
              {{ block.text }}
            </p>
            <ul
              v-else-if="block.kind === 'list'"
              class="list-disc space-y-1 pl-5"
            >
              <li
                v-for="(item, j) in block.items"
                :key="j"
              >
                {{ item }}
              </li>
            </ul>
            <p v-else>
              {{ block.text }}
            </p>
          </template>
        </div>
        <UButton
          v-if="blocks.rest.length"
          class="mt-2"
          size="sm"
          variant="link"
          :aria-expanded="showAll"
          :label="showAll ? 'Show less' : 'Show the full summary, section by section'"
          @click="showAll = !showAll"
        />
        <p
          v-if="cbo"
          class="mt-3 text-sm text-toned"
        >
          Cost: <a
            :href="cbo.url"
            target="_blank"
            rel="noopener"
            class="underline"
          >{{ cbo.title }}</a><span v-if="cbo.published_on">, {{ formatDate(cbo.published_on) }}</span>.
        </p>
      </template>
      <p
        v-else
        class="text-sm text-muted"
      >
        The Congressional Research Service has not published a summary of this bill yet. <a
          :href="bill.source_url"
          target="_blank"
          rel="noopener"
          class="underline"
        >Read the bill text</a>.
      </p>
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
          note="PACs and groups that state a position on this bill in a source, each with the source, an archived copy and the date it was last checked. A position appears only when an automatic check finds it stated in the source, and is checked again at least every 30 days. A tap on an avatar shows the PAC's position and what it gave members on each side of the vote."
        />
      </h2>
      <div class="grid grid-cols-2 gap-2">
        <div class="rounded-md bg-(--pt-success-tint) p-3">
          <div class="text-xs font-semibold">
            ✓ In favor
          </div>
          <div
            class="mt-2 text-lg text-muted"
            aria-label="None found"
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
            aria-label="None found"
          >
            —
          </div>
        </div>
      </div>
      <p class="mt-3 text-sm text-muted">
        No positions found in sources for this bill yet.
      </p>
    </section>

    <section
      class="card"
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
