<script setup lang="ts">
const route = useRoute()
const title = computed(() => (route.params.path as string[]).join(' ').toUpperCase())
useSeoMeta({ title })
</script>

<template>
  <PageHeader
    :title="title"
    eyebrow="Bill"
  />
</template>
