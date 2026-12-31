<script setup lang="ts">
import { partyInfo } from '~/utils/record'

const props = defineProps<{
  party: string | null | undefined
}>()

const info = computed(() => partyInfo(props.party))
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full bg-(--party-tint) py-0.5 pr-2 pl-0.5 text-xs font-semibold"
    :class="info.cls"
  >
    <b
      class="inline-grid size-[18px] place-items-center rounded-full bg-(--party) text-[11px] text-(--pt-surface)"
      aria-hidden="true"
    >{{ info.letter }}</b>
    {{ info.name }}
  </span>
</template>
