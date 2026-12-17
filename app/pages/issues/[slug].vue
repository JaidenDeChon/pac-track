<script setup lang="ts">
const route = useRoute()
const title = computed(() => ISSUES.find(i => i.slug === route.params.slug)?.name ?? String(route.params.slug))
useSeoMeta({ title })
</script>

<template>
  <PageHeader
    :title="title"
    eyebrow="Issue"
  />
</template>
