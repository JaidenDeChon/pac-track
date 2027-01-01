<script setup lang="ts">
/* Compare button in a profile header: opens the compare page with this person or donor as the first side. */
import { compareQueryToRoute, DEFAULT_COMPARE_QUERY, type CompareType } from '#shared/utils/compare'
import { cycleParam } from '#shared/utils/period'

const props = defineProps<{
  type: CompareType
  slug: string
  cycle: number | null
}>()

const to = computed(() => ({
  path: '/compare',
  query: { ...compareQueryToRoute({ ...DEFAULT_COMPARE_QUERY, type: props.type, a: props.slug }), cycle: cycleParam(props.cycle) }
}))
</script>

<template>
  <UButton
    icon="i-lucide-columns-2"
    color="neutral"
    variant="ghost"
    square
    aria-label="Compare"
    title="Compare"
    :to="to"
  />
</template>
