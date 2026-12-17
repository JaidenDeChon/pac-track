<script setup lang="ts">
const route = useRoute()
const title = computed(() => String(route.params.slug))
useSeoMeta({ title })
</script>

<template>
  <PageHeader
    :title="title"
    eyebrow="Record"
  />
</template>
