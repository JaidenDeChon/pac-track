<script setup lang="ts">
/*
 * Official record page (locked design, Dec 18; DESIGN.md, Official record page): profile header,
 * quick facts, top PACs and resources, figures strip, money donuts, PAC contributors, money by state,
 * individual donors, and sources. Every number carries its data date and filing in its ⓘ.
 */
import { CURRENT_CYCLE } from '#shared/utils/period'
import { periodName } from '~/utils/exports/common'
import { officialFiles } from '~/utils/exports/official'
import { officialCard } from '~/utils/shareCards'
import { currentTerm, isoToday, jurisdictionLabel, latestTerm, officeLabel } from '~/utils/record'

const { record, cycle, setCycle } = await useOfficialRecord()

const jurisdiction = ref<string | null>(null)
const money = computed(() => {
  const list = record.value?.money ?? []
  return list.find(m => m.jurisdiction === jurisdiction.value) ?? list[0] ?? null
})
watch(() => record.value?.person.slug, () => (jurisdiction.value = null))

const today = isoToday()
const homeState = computed(() => {
  const r = record.value
  if (!r) return null
  return (currentTerm(r.terms, today) ?? latestTerm(r.terms))?.state ?? r.candidacies[0]?.state ?? null
})

const pacs = useTemplateRef<{ showBand: (key: string) => void }>('pacs')
const periodLabel = computed(() => (cycle.value === null ? 'career' : String(cycle.value)))

const outputs = usePageOutputs(() => record.value && {
  path: `/officials/${record.value.person.slug}`,
  query: { cycle: periodName(cycle.value) },
  name: record.value.person.slug,
  card: officialCard(record.value, today),
  files: page => officialFiles(page, record.value!, money.value)
})

useSeoMeta({
  title: () => record.value?.person.full_name ?? 'Record',
  description: () => {
    const r = record.value
    if (!r) return undefined
    const t = currentTerm(r.terms, today) ?? latestTerm(r.terms)
    return `${r.person.full_name}${t ? `, ${officeLabel(t)}` : ''}: campaign money by source, with FEC filing IDs and data dates.`
  }
})
</script>

<template>
  <div v-if="record && outputs">
    <RecordHeader
      :record="record"
      :cycle="cycle"
      tab="record"
      :outputs="outputs"
      @cycle="setCycle"
    />

    <RecordOverview
      :record="record"
      :money="money"
      @all-pacs="pacs?.showBand('all')"
    />

    <section
      class="mt-10"
      aria-labelledby="h-figs"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="h-figs"
          class="sec-title"
        >
          Campaign money, {{ cycle === null ? 'career' : cycle }}
        </h2>
        <UFieldGroup
          v-if="record.money.length > 1"
          size="sm"
          role="group"
          aria-label="Whose filings"
        >
          <UButton
            v-for="m in record.money"
            :key="m.jurisdiction"
            :label="jurisdictionLabel(m.jurisdiction)"
            :color="money?.jurisdiction === m.jurisdiction ? 'primary' : 'neutral'"
            :variant="money?.jurisdiction === m.jurisdiction ? 'solid' : 'outline'"
            :aria-pressed="money?.jurisdiction === m.jurisdiction"
            @click="jurisdiction = m.jurisdiction"
          />
        </UFieldGroup>
      </div>
      <RecordFiguresStrip
        v-if="money"
        :totals="money.totals"
        :jurisdiction="money.jurisdiction"
      />
      <div
        v-else
        class="card text-sm text-toned"
      >
        No campaign finance filings on file for {{ periodLabel }}.
        <UButton
          v-if="cycle !== null"
          variant="link"
          color="neutral"
          class="px-1 underline"
          label="Show career"
          @click="setCycle(null)"
        />
        <UButton
          v-else-if="cycle !== CURRENT_CYCLE"
          variant="link"
          color="neutral"
          class="px-1 underline"
          :label="`Show ${CURRENT_CYCLE}`"
          @click="setCycle(CURRENT_CYCLE)"
        />
      </div>
    </section>

    <template v-if="money">
      <RecordMoneyAtAGlance
        :record="record"
        :money="money"
      />
      <RecordPacContributors
        ref="pacs"
        :money="money"
      />
      <RecordMoneyByState
        :money="money"
        :home="homeState"
      />
      <RecordIndividualDonors :money="money" />
    </template>

    <RecordSources
      :record="record"
      :money="money"
    />
  </div>
</template>
