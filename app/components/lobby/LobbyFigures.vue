<script setup lang="ts">
/* Figures strip for a lobbying page: each figure on its own, never added together, with its stamp. */
import type { Stamp } from '../StampInfo.vue'

export interface LobbyFigure {
  key: string
  label: string
  value: string
  /** Second line, e.g. "Amended from $6,580,000". */
  sub?: string
  title: string
  note: string
  stamps: Stamp[]
}

defineProps<{ figures: LobbyFigure[] }>()
</script>

<template>
  <dl class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-px overflow-hidden rounded-md border border-default bg-(--pt-rule)">
    <div
      v-for="f in figures"
      :key="f.key"
      class="min-w-0 bg-default px-4 pt-3 pb-3.5"
    >
      <dt class="flex items-center gap-1 text-xs text-muted">
        {{ f.label }}
        <StampInfo
          :label="`About ${f.label}`"
          :title="f.title"
          :note="f.note"
          :stamps="f.stamps"
        />
      </dt>
      <dd class="mt-1 text-[22px] font-semibold tracking-[-0.01em] whitespace-nowrap">
        {{ f.value }}
      </dd>
      <dd
        v-if="f.sub"
        class="text-xs text-muted"
      >
        {{ f.sub }}
      </dd>
    </div>
  </dl>
</template>
