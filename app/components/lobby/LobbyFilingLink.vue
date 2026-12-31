<script setup lang="ts">
/* A filing ID that opens the report on lda.gov. */
import { ldaFilingUrl } from '~/utils/lobbying'

defineProps<{ uuid: string }>()
</script>

<template>
  <a
    :href="ldaFilingUrl(uuid)"
    target="_blank"
    rel="noopener"
    class="font-mono text-xs break-all underline"
  >{{ uuid }}</a>
</template>
