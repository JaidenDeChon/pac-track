<script setup lang="ts">
/* Follow button and its dialog: the address of the page's RSS feed, to add to a feed reader. No account is needed. */
import type { PageFeed } from '~/utils/feeds'

const props = defineProps<{ feed: PageFeed }>()

const siteUrl = useSiteUrl()
const address = computed(() => new URL(props.feed.path, siteUrl).href)
</script>

<template>
  <UModal
    title="Follow with RSS"
    description="Add this address to a feed reader to see what is new. No account needed."
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <UButton
      icon="i-lucide-rss"
      color="neutral"
      variant="ghost"
      square
      aria-label="Follow with RSS"
      title="Follow with RSS"
    />
    <template #body>
      <CopyField
        label="Feed address"
        :text="address"
      >
        <UButton
          :to="feed.path"
          target="_blank"
          external
          icon="i-lucide-external-link"
          label="Open the feed"
          color="neutral"
          variant="outline"
        />
      </CopyField>
      <p class="mt-4 text-sm text-muted">
        {{ feed.about }} Data loads once a night, so new entries show up the next day at the earliest.
      </p>
    </template>
  </UModal>
</template>
