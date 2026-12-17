<script setup lang="ts">
const route = useRoute()
const title = computed(() => `${String(route.params.office)} · ${String(route.params.year)}`)
useSeoMeta({ title })
</script>

<template>
  <PageHeader
    :title="title"
    eyebrow="Race"
  />
</template>
