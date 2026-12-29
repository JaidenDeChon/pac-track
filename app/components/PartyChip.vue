<script setup lang="ts">
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  party: string | null | undefined
  /** The letter alone, with the party's name for screen readers. */
  short?: boolean
}>()

const info = computed(() => partyInfo(props.party))
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full text-xs font-semibold"
    :class="[info.cls, short ? '' : 'bg-(--party-tint) py-0.5 pr-2 pl-0.5']"
    :title="short ? info.name : undefined"
  >
    <b
      class="inline-grid size-[18px] place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
      aria-hidden="true"
    >{{ info.letter }}</b>
    <span :class="short ? 'sr-only' : ''">{{ info.name }}</span>
  </span>
</template>
