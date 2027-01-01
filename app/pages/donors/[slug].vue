<script setup lang="ts">
/*
 * Donor page for a committee (draft for review; DESIGN.md, Donor page; notes in
 * docs/design-drafts/donors.md): profile header, figures strip, money at a glance, giving over time,
 * top recipients, money by state, funded by, and sources. Every number carries its data date and
 * filing in its ⓘ. Positions (bills, with how recipients voted) join once confirmed tags and roll-call
 * votes are loaded, as on the record page.
 */
import { CURRENT_CYCLE, periodName } from '#shared/utils/period'
import { NAMED_DONORS_NOTE } from '~/utils/exports/common'
import { donorFiles } from '~/utils/exports/donor'
import { donorFeed } from '~/utils/feeds'
import { titleCaseName } from '~/utils/record'
import { donorCard } from '~/utils/shareCards'

const { profile, cycle, setCycle } = await useDonorProfile()
const { funding, loading: fundingLoading } = await useDonorFunding(() => profile.value?.committee.slug ?? '', () => cycle.value)
const periodLabel = computed(() => periodName(cycle.value))
const empty = computed(() => {
  const t = profile.value?.totals
  return !t || (!t.direct_as_of && !t.outside_as_of && !t.jfc_as_of)
})

const outputs = usePageOutputs(() => profile.value && {
  path: `/donors/${profile.value.committee.slug}`,
  query: { cycle: periodLabel.value },
  name: profile.value.committee.slug,
  card: donorCard(profile.value),
  files: page => donorFiles(page, profile.value!, funding.value),
  feed: donorFeed(profile.value.committee.slug, titleCaseName(profile.value.committee.name))
})
const namesDonors = computed(() => funding.value?.lists.some(l => l.giver === 'individual' && l.rows.length > 0) ?? false)

useSeoMeta({
  title: () => (profile.value ? titleCaseName(profile.value.committee.name) : 'Donor'),
  description: () => profile.value
    ? `${titleCaseName(profile.value.committee.name)}: contributions to candidates and outside spending, with FEC filing IDs and data dates.`
    : undefined
})
</script>

<template>
  <div v-if="profile && outputs">
    <DonorHeader
      :profile="profile"
      :cycle="cycle"
      :outputs="outputs"
      :download-note="namesDonors ? NAMED_DONORS_NOTE : undefined"
      @cycle="setCycle"
    />

    <section
      class="mt-8"
      aria-labelledby="h-figs"
    >
      <h2
        id="h-figs"
        class="sec-title mb-3"
      >
        Money, {{ periodLabel }}
      </h2>
      <div
        v-if="empty"
        class="card text-sm text-toned"
      >
        No contributions to candidates or outside spending on file for {{ periodLabel }}.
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
      <DonorFigures
        v-else
        :profile="profile"
      />
    </section>

    <template v-if="!empty">
      <DonorAtAGlance :profile="profile" />
      <DonorOverTime :profile="profile" />
      <DonorRecipients :profile="profile" />
      <DonorByState :profile="profile" />
    </template>
    <DonorFundedBy
      :committee="profile.committee"
      :funding="funding"
      :loading="fundingLoading"
      :cycle="cycle"
    />

    <DonorSources
      :profile="profile"
      :funding="funding"
    />
  </div>
</template>
