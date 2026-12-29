<script setup lang="ts">
/*
 * One organization's lobbying (design draft; notes in docs/design-drafts/lobbying.md): header with
 * the quarter, figures, both amounts by quarter, firms hired, issue areas, bills named and offices
 * contacted, lobbyists, contributions it reported, filings and sources. Every amount is a whole
 * report's, with its date and filing in the ⓘ, and the kinds of money are never added.
 */
import type { LobbyOrgProfile } from '#shared/types/lobbying'
import type { LobbyFigure } from '~/components/lobby/LobbyFigures.vue'
import { lobbyOrganizationFiles } from '~/utils/exports/lobbying'
import { formatUsd } from '~/utils/format'
import { amountStamp, filerName, lobbyAmountText, lobbySource, NO_AMOUNT_NOTE, quarterName, quarterShort } from '~/utils/lobbying'
import { compactUsd } from '~/utils/money'
import { lobbyOrganizationCard } from '~/utils/shareCards'

const { profile, setQuarter } = await useLobbyProfile<LobbyOrgProfile>('organization')

const firmCount = computed(() => profile.value?.firms.length ?? 0)
const plural = (n: number, noun: string) => `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`

const figures = computed<LobbyFigure[]>(() => {
  const p = profile.value
  if (!p) return []
  const out: LobbyFigure[] = [
    {
      key: 'own', label: 'Own expenses', value: p.own ? (p.own.amount === null ? '—' : compactUsd(p.own.amount)) : '—',
      sub: p.own?.replaced ? `Amended from ${lobbyAmountText(p.own.replaced.amount)}` : p.own?.amount === null ? 'No amount given' : undefined,
      title: `Own expenses: ${p.own ? lobbyAmountText(p.own.amount) : 'no report of its own'}`,
      note: 'Total lobbying expenses on the organization\'s own quarterly report. It can include what the organization paid firms, so it is never added to the next figure.',
      stamps: p.own
        ? [amountStamp(p.own), ...(p.own.replaced ? [{ label: `Replaced report (${lobbyAmountText(p.own.replaced.amount)})`, asOf: p.own.replaced.as_of, source: lobbySource(p.own.replaced.filing_uuid) }] : [])]
        : []
    },
    {
      key: 'firms', label: 'Paid to firms', value: p.firms_paid?.amount ? compactUsd(p.firms_paid.amount) : '—',
      sub: firmCount.value ? plural(firmCount.value, 'firm') : undefined,
      title: `Paid to firms: ${p.firms_paid ? lobbyAmountText(p.firms_paid.amount) : 'no firms on file'}`,
      note: `Income lobbying firms reported from this organization, added across firms. ${NO_AMOUNT_NOTE}`,
      stamps: p.firms_paid ? [amountStamp(p.firms_paid)] : []
    },
    {
      key: 'issues', label: 'Issue areas', value: `${p.issues.length}${p.organization.issues_complete ? '' : '+'}`,
      title: 'Issue areas', note: 'Different general issue areas listed on the quarter\'s reports.',
      stamps: [{ asOf: p.as_of, source: 'LDA quarterly reports' }]
    }
  ]
  if (p.lobbyists.length) {
    out.push({
      key: 'lobbyists', label: 'Lobbyists', value: p.lobbyists.length.toLocaleString('en-US'),
      sub: `${p.lobbyists.filter(l => l.self).length} on its own staff`,
      title: 'Lobbyists', note: 'People named as lobbyists on the quarter\'s reports, its own and the firms\'.',
      stamps: [{ asOf: p.as_of, source: 'LDA quarterly reports' }]
    })
  }
  return out
})

const note = computed(() => {
  const p = profile.value
  if (!p) return ''
  const names = p.names.map(filerName)
  return `${names.length === 1 ? 'Name as filed' : `${names.length} names as filed`}: ${names.join('; ')}.${p.organization.registrant_id ? ` LDA registrant ${p.organization.registrant_id}.` : ''}`
})
const dates = computed(() => {
  const p = profile.value
  if (!p) return []
  return [
    p.own && { label: 'Its own report', asOf: p.own.as_of },
    p.firms_paid && { label: 'Firms\' reports', asOf: p.firms_paid.as_of },
    p.contributions && { label: 'Contribution report', asOf: p.contributions.as_of }
  ].filter(d => !!d)
})

const outputs = usePageOutputs(() => profile.value
  ? {
      path: `/lobbying/${profile.value.organization.slug}`,
      query: { quarter: profile.value.period.key },
      name: `lobbying-${profile.value.organization.slug}`,
      card: lobbyOrganizationCard(profile.value),
      files: page => lobbyOrganizationFiles(page, profile.value!)
    }
  : null)

useSeoMeta({
  title: () => (profile.value ? `${profile.value.organization.name}: lobbying` : 'Lobbying'),
  description: () => profile.value
    ? `Lobbying reported for ${profile.value.organization.name}, ${quarterName(profile.value.period)}: ${profile.value.own?.amount ? `${formatUsd(profile.value.own.amount)} in its own expenses, ` : ''}firms hired, issue areas and filings.`
    : undefined
})
</script>

<template>
  <div v-if="profile && outputs">
    <LobbyHeader
      eyebrow="Lobbying · Organization"
      :name="profile.organization.name"
      :pills="profile.organization.state ? [profile.organization.state] : []"
      :note="note"
      :as-of="profile.as_of"
      :period="profile.period"
      :periods="profile.periods"
      :sample="profile.sample"
      :outputs="outputs"
      @quarter="setQuarter"
    >
      <template #pills>
        <NuxtLink
          v-if="profile.organization.pac?.slug"
          :to="`/donors/${profile.organization.pac.slug}`"
          class="inline-flex items-center gap-1 rounded-full border border-default px-2 py-0.5 text-xs font-medium text-toned no-underline transition-colors hover:bg-elevated"
        >
          <UIcon
            name="i-lucide-database"
            class="size-3"
          />Its PAC's donor page
        </NuxtLink>
      </template>
    </LobbyHeader>

    <section
      class="mt-8"
      aria-labelledby="h-figs"
    >
      <h2
        id="h-figs"
        class="sec-title mb-3"
      >
        Lobbying, {{ quarterShort(profile.period) }}
      </h2>
      <LobbyFigures :figures="figures" />
    </section>

    <LobbyQuarters
      :profile="profile"
      @quarter="setQuarter"
    />
    <LobbyEngagements
      id="h-firms"
      title="Firms hired"
      unit="firm"
      note="Income each firm reported from this organization for the quarter, on the firm's own report."
      :rows="profile.firms"
      :total="profile.firms_paid"
      :through="profile.through"
    />
    <LobbyIssues :profile="profile" />
    <LobbyTargets :profile="profile" />
    <LobbyLobbyists :profile="profile" />
    <LobbyContributions :profile="profile" />
    <LobbyFilings
      :filings="profile.filings"
      lead="filed_by"
    />
    <LobbySources
      :dates="dates"
      :sample="profile.sample"
      :contribution-report="profile.contributions?.filing_uuid"
    />
  </div>
</template>
