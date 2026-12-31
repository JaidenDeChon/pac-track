<script setup lang="ts">
/*
 * What an organization lobbied on: each LDA issue area on the quarter's reports, with how many
 * reports list it and what the filers wrote. A report gives one amount for everything in it, so no
 * area has an amount.
 */
import type { LobbyOrgProfile } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatStamp } from '~/utils/format'
import { filerName, issueAreaLabel, issueAreaName, lobbySource } from '~/utils/lobbying'

const props = defineProps<{ profile: LobbyOrgProfile }>()

type Issue = LobbyOrgProfile['issues'][number]
const SHOWN = 12
const all = ref(false)
const shown = computed(() => all.value ? props.profile.issues : props.profile.issues.slice(0, SHOWN))
const reports = computed(() => (props.profile.own?.reports ?? 0) + props.profile.firms.length + props.profile.through.length)
const count = (n: number) => `${n} of ${reports.value} ${reports.value === 1 ? 'report' : 'reports'}`
const open = ref<string | null>(null)
watch(() => props.profile.period.key, () => (open.value = null))

const columns: Column<Issue>[] = [
  { key: 'code', label: 'Issue area', sort: r => issueAreaName(r.code), text: r => issueAreaName(r.code) },
  { key: 'reports', label: 'Reports', numeric: true },
  { key: 'own', label: 'On its own report', sort: r => Number(r.own), text: r => r.own ? 'Yes' : 'No' }
]
</script>

<template>
  <section
    v-if="profile.issues.length"
    class="mt-10"
    aria-labelledby="h-issues"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2
        id="h-issues"
        class="sec-title"
      >
        Issue areas
        <StampInfo
          label="About issue areas"
          :note="`The general issue areas filers chose from the LDA's list, and their own words for each. A report gives one amount for everything in it, so amounts are not shown by issue.${profile.organization.issues_complete ? '' : ' Its own report lists more areas than are loaded here.'}`"
          :stamps="[{ asOf: profile.as_of, source: `${reports} LDA quarterly reports` }]"
        />
      </h2>
      <RecordTableDialog title="Issue areas">
        <RecordDataTable
          :columns="columns"
          :rows="profile.issues"
          caption="Issue areas"
          initial-sort="reports"
          :row-key="r => r.code"
        />
      </RecordTableDialog>
    </div>
    <div class="mt-4 overflow-hidden rounded-md border border-default bg-default">
      <div
        v-for="(i, n) in shown"
        :key="i.code"
        :class="{ 'border-t border-default': n > 0 }"
      >
        <component
          :is="i.words.length ? 'button' : 'div'"
          :type="i.words.length ? 'button' : undefined"
          class="grid w-full grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-3 px-4 py-3 text-left text-sm"
          :class="i.words.length ? 'cursor-pointer transition-colors hover:bg-elevated' : ''"
          :aria-expanded="i.words.length ? open === i.code : undefined"
          @click="i.words.length && (open = open === i.code ? null : i.code)"
        >
          <span class="min-w-0">
            <b class="font-semibold">{{ issueAreaLabel(i.code) }}</b>
            <small
              v-if="issueAreaName(i.code).toLowerCase() !== issueAreaLabel(i.code).toLowerCase()"
              class="block text-xs text-muted"
            >{{ issueAreaName(i.code) }}</small>
          </span>
          <span class="text-xs whitespace-nowrap text-muted">{{ count(i.reports) }}</span>
          <UIcon
            v-if="i.words.length"
            name="i-lucide-chevron-down"
            class="size-4 text-muted transition-transform duration-(--pt-duration-motion)"
            :class="{ 'rotate-180': open === i.code }"
          />
          <span v-else />
        </component>
        <ul
          v-if="open === i.code"
          class="grid gap-3 px-4 pb-4 text-sm"
        >
          <li
            v-for="w in i.words"
            :key="w.filing_uuid"
          >
            <q class="text-toned">{{ w.words }}</q>
            <small
              class="mt-0.5 block text-xs text-muted"
              :title="formatStamp(w.posted_on, lobbySource(w.filing_uuid))"
            >{{ w.self ? 'Its own report' : filerName(w.filed_by) }}</small>
          </li>
        </ul>
      </div>
    </div>
    <UButton
      v-if="profile.issues.length > SHOWN"
      class="mt-3"
      color="neutral"
      variant="outline"
      size="sm"
      :label="all ? 'Show fewer' : `Show all ${profile.issues.length}`"
      :aria-expanded="all"
      @click="all = !all"
    />
  </section>
</template>
