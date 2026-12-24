<script setup lang="ts">
/*
 * The three lobbying tabs (maintainer's call, Dec 22, 2026): this bill, earlier versions under the
 * same name, and after it became law. Each tab has its own figures, never added across tabs. The
 * choice is in the URL (`lobby`) and shared by every lobbying section on the page.
 */
import type { LobbyingVersion } from '#shared/types/bill'
import { LOBBYING_TABS } from '~/utils/bill'

defineProps<{
  version: LobbyingVersion
  /** Filings per tab, shown as counts on the tabs. */
  counts: Record<LobbyingVersion, number>
  label: string
}>()
const emit = defineEmits<{ version: [LobbyingVersion] }>()
</script>

<template>
  <div
    class="mt-3 flex gap-1 overflow-x-auto border-b border-default"
    role="tablist"
    :aria-label="label"
  >
    <button
      v-for="t in LOBBYING_TABS"
      :key="t.key"
      type="button"
      role="tab"
      :aria-selected="t.key === version"
      class="-mb-px flex-none cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200"
      :class="t.key === version ? 'border-(--pt-ink) text-default' : 'border-transparent text-muted hover:text-default'"
      :title="t.note"
      @click="emit('version', t.key)"
    >
      {{ t.label }}
      <span class="ml-1 font-normal text-muted tabular-nums">{{ counts[t.key] }}</span>
    </button>
  </div>
</template>
