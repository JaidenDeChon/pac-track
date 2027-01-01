<script setup lang="ts">
/*
 * One lobbying firm (design draft; notes in docs/design-drafts/lobbying.md): the clients it reported
 * for a quarter with its income from each, the issue areas it worked on, filings and sources.
 */
import type { LobbyFirmProfile } from '#shared/types/lobbying'
import type { LobbyFigure } from '~/components/lobby/LobbyFigures.vue'
import type { Column } from '~/components/record/DataTable.vue'
import { lobbyFirmFiles } from '~/utils/exports/lobbying'
import { amountStamp, filerName, issueAreaLabel, issueAreaName, lobbyAmountText, NO_AMOUNT_NOTE, quarterName, quarterShort } from '~/utils/lobbying'
import { compactUsd } from '~/utils/money'
import { lobbyFirmCard } from '~/utils/shareCards'

const { profile, setQuarter } = await useLobbyProfile<LobbyFirmProfile>('firm')

const name = computed(() => (profile.value ? filerName(profile.value.firm.name) : ''))
const changed = (kind: 'new' | 'ended') => profile.value?.clients.filter(c => c.change === kind).length ?? 0
const ISSUES_SHOWN = 10
const maxIssue = computed(() => Math.max(1, ...(profile.value?.issues ?? []).map(i => i.clients)))
const clients = (n: number) => `${n} ${n === 1 ? 'client' : 'clients'}`

const figures = computed<LobbyFigure[]>(() => {
  const p = profile.value
  if (!p) return []
  const stamps = [{ asOf: p.as_of, source: `LDA registrant ${p.firm.registrant_id}` }]
  return [
    {
      key: 'income', label: 'Lobbying income', value: p.income?.amount ? compactUsd(p.income.amount) : '—',
      title: `Lobbying income: ${lobbyAmountText(p.income?.amount ?? null)}`,
      note: `Income the firm reported from each client for lobbying, added across clients. ${NO_AMOUNT_NOTE}`, stamps: p.income ? [amountStamp(p.income)] : []
    },
    { key: 'clients', label: 'Clients', value: p.clients.length.toLocaleString('en-US'), title: 'Clients', note: 'Clients with a report from this firm for the quarter.', stamps },
    { key: 'new', label: 'New clients', value: String(changed('new')), title: 'New clients', note: 'Clients the firm registered during the quarter.', stamps },
    { key: 'ended', label: 'Ended', value: String(changed('ended')), title: 'Ended', note: 'Clients whose report for the quarter says the engagement ended.', stamps }
  ]
})
type Issue = LobbyFirmProfile['issues'][number]
const issueColumns: Column<Issue>[] = [
  { key: 'code', label: 'Issue area', sort: r => issueAreaName(r.code), text: r => issueAreaName(r.code) },
  { key: 'clients', label: 'Clients', numeric: true }
]

const outputs = usePageOutputs(() => profile.value
  ? {
      path: `/lobbying/firms/${profile.value.firm.slug}`,
      query: { quarter: profile.value.period.key },
      name: `lobbying-firm-${profile.value.firm.slug}`,
      card: lobbyFirmCard(profile.value),
      files: page => lobbyFirmFiles(page, profile.value!)
    }
  : null)

useSeoMeta({
  title: () => (profile.value ? `${name.value}: lobbying firm` : 'Lobbying firm'),
  description: () => profile.value ? `Clients ${name.value} reported lobbying for in the ${quarterName(profile.value.period)}, with its income from each.` : undefined
})
</script>

<template>
  <div v-if="profile && outputs">
    <LobbyHeader
      eyebrow="Lobbying · Firm"
      :name="name"
      :pills="[]"
      :note="`A firm that lobbies for clients. LDA registrant ${profile.firm.registrant_id}.`"
      :as-of="profile.as_of"
      :period="profile.period"
      :periods="profile.periods"
      :sample="profile.sample"
      :outputs="outputs"
      @quarter="setQuarter"
    />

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

    <LobbyEngagements
      id="h-clients"
      title="Clients"
      unit="client"
      note="Income the firm reported from each client for the quarter."
      :rows="profile.clients"
      :total="profile.income"
    />

    <section
      class="mt-10"
      aria-labelledby="h-areas"
    >
      <h2
        id="h-areas"
        class="sec-title"
      >
        Issue areas
        <StampInfo
          label="About issue areas"
          note="General issue areas on the firm's reports, with how many clients each was listed for. A client can have several, so the counts overlap."
          :stamps="[{ asOf: profile.as_of, source: `LDA quarterly reports, ${quarterShort(profile.period)}` }]"
        />
      </h2>
      <div class="card mt-4">
        <div class="mb-3 flex justify-end">
          <RecordTableDialog title="Issue areas">
            <RecordDataTable
              :columns="issueColumns"
              :rows="profile.issues"
              caption="Issue areas by number of clients"
              initial-sort="clients"
              :row-key="r => r.code"
            />
          </RecordTableDialog>
        </div>
        <ol class="grid gap-2 text-sm">
          <li
            v-for="i in profile.issues.slice(0, ISSUES_SHOWN)"
            :key="i.code"
            class="grid grid-cols-[minmax(0,14em)_minmax(0,1fr)_5em] items-center gap-3"
          >
            <span :title="issueAreaName(i.code)">{{ issueAreaLabel(i.code) }}</span>
            <span class="h-2.5 rounded-[3px] bg-elevated">
              <span
                class="block h-full rounded-[3px] bg-(--pt-chart-1)"
                :style="{ width: `${(i.clients / maxIssue) * 100}%` }"
              />
            </span>
            <span class="text-right text-xs whitespace-nowrap text-muted">{{ clients(i.clients) }}</span>
          </li>
        </ol>
        <p
          v-if="profile.issues.length > ISSUES_SHOWN"
          class="mt-3 text-xs text-muted"
        >
          {{ ISSUES_SHOWN }} of {{ profile.issues.length }} issue areas
        </p>
      </div>
    </section>

    <LobbyFilings
      :filings="profile.filings"
      lead="client"
    />
    <LobbySources
      :dates="[{ label: 'Newest report', asOf: profile.as_of }]"
      :sample="profile.sample"
    />
  </div>
</template>
