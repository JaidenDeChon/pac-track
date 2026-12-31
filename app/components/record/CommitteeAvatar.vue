<script setup lang="ts">
/* Inverse initials tile for a committee or donor (DESIGN.md, PAC avatars). Logos come later, from the PAC's own site. */
import { initialsOf } from '~/utils/record'

defineProps<{
  name: string
  size?: 'sm' | 'md'
}>()
</script>

<template>
  <span
    class="inline-grid flex-none place-items-center rounded-full bg-inverted font-semibold tracking-[0.02em] text-inverted"
    :class="size === 'sm' ? 'size-7 text-[10px]' : 'size-9 text-xs'"
    aria-hidden="true"
  >{{ initialsOf(name) }}</span>
</template>
