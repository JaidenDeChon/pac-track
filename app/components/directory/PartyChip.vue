<script setup lang="ts">
/** Party letter in the party color, with the party name for assistive tech and on hover. */
const props = defineProps<{
  party: string | null
  group: 'dem' | 'rep' | 'oth'
}>()

const label = computed(() => partyLabel(props.party))
</script>

<template>
  <span
    :class="`p-${group}`"
    class="inline-grid size-5 place-items-center rounded-full bg-(--party) text-[11px] font-bold text-inverted"
    :title="label.name"
  >
    <span aria-hidden="true">{{ label.letter }}</span>
    <span class="sr-only">{{ label.name }}</span>
  </span>
</template>
