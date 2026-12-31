<script setup lang="ts">
/*
 * Lobbyists named on the quarter's reports, with the earlier government positions they disclosed.
 * Only what the report says about each: name, who filed, position. Those with a position come first.
 */
import type { LobbyLobbyist, LobbyOrgProfile } from '#shared/types/lobbying'
import type { Column } from '../record/DataTable.vue'
import { formatStamp } from '~/utils/format'
import { filerName, lobbyistName, lobbySource } from '~/utils/lobbying'

const props = defineProps<{ profile: LobbyOrgProfile }>()

const SHOWN = 6
const all = ref(false)
const withPosition = computed(() => props.profile.lobbyists.filter(l => l.position))
const shown = computed(() => all.value ? withPosition.value : withPosition.value.slice(0, SHOWN))
const filer = (l: LobbyLobbyist) => l.self ? 'Its own staff' : filerName(l.filed_by)

const columns: Column<LobbyLobbyist>[] = [
  { key: 'name', label: 'Lobbyist', text: r => lobbyistName(r.name) },
  { key: 'filed_by', label: 'Works for', text: filer },
  { key: 'position', label: 'Government positions disclosed', wide: true, text: r => r.position ?? '' }
]
</script>

<template>
  <section
    v-if="profile.lobbyists.length"
    class="mt-10"
    aria-labelledby="h-lobbyists"
  >
    <h2
      id="h-lobbyists"
      class="sec-title"
    >
      Lobbyists
      <StampInfo
        label="About lobbyists"
        note="People named as lobbyists on the quarter's reports. The law asks for government positions they held in the 20 years before they first lobbied for the client. Filers often list a position once, so it can come from an earlier report."
        :stamps="[{ asOf: profile.as_of, source: 'LDA quarterly reports' }]"
      />
    </h2>
    <div class="card mt-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm text-toned">
          <b class="font-semibold text-default">{{ profile.lobbyists.length }}</b> named, {{ withPosition.length }} with a government position disclosed
        </p>
        <RecordTableDialog title="Lobbyists">
          <RecordDataTable
            :columns="columns"
            :rows="profile.lobbyists"
            caption="Lobbyists"
            initial-sort="name"
            initial-dir="asc"
            :row-key="r => r.key"
          />
        </RecordTableDialog>
      </div>
      <ul
        v-if="shown.length"
        class="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-x-6 gap-y-3.5 text-sm"
      >
        <li
          v-for="l in shown"
          :key="l.key"
        >
          <b class="font-semibold">{{ lobbyistName(l.name) }}</b>
          <small class="block text-xs text-muted">{{ filer(l) }}</small>
          <span
            class="mt-0.5 block text-toned"
            :title="formatStamp(l.position_as_of!, lobbySource(l.position_filing!))"
          >{{ l.position }}</span>
        </li>
      </ul>
      <UButton
        v-if="withPosition.length > SHOWN"
        class="mt-4"
        color="neutral"
        variant="outline"
        size="sm"
        :label="all ? 'Show fewer' : `Show all ${withPosition.length} with a position`"
        :aria-expanded="all"
        @click="all = !all"
      />
    </div>
  </section>
</template>
