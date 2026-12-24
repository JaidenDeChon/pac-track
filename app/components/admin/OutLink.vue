<script setup lang="ts">
/** A link given by a reader or a source: to a page here, or to another site. Plain text when it is neither. */
const props = defineProps<{
  url: string
  label?: string
}>()

const href = computed(() => webUrl(props.url))
</script>

<template>
  <NuxtLink
    v-if="isSitePath(url)"
    :to="url"
    class="wrap-anywhere text-toned underline"
  >
    {{ label ?? url }}
  </NuxtLink>
  <a
    v-else-if="href"
    :href="href"
    target="_blank"
    rel="noopener noreferrer nofollow"
    class="wrap-anywhere text-toned underline"
  >{{ label ?? url }}</a>
  <span
    v-else
    class="wrap-anywhere"
  >{{ label ?? url }}</span>
</template>
