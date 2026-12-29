<script setup lang="ts">
/*
 * Share button and its dialog: the page's share card, as link previews show it, with the link to copy and the
 * picture to save. Phones and browsers with a share sheet of their own get a button for it too. A second tab has
 * the code that shows the card on another site.
 */
import type { PageOutputs } from '~/composables/usePageOutputs'
import { CARD_SIZE } from '~/utils/shareCards'

const props = defineProps<{
  /** What is being shared, e.g. the person's name. */
  title: string
  card: PageOutputs['card']
  embed: PageOutputs['embed']
}>()

const TABS = [
  { label: 'Link and card', value: 'card', slot: 'card' as const },
  { label: 'Embed', value: 'embed', slot: 'embed' as const }
]

const toast = useToast()
const open = ref(false)
const tab = ref<'card' | 'embed'>('card')
const { copied, copy } = useCopy()
const picture = ref<'loading' | 'ready' | 'failed'>('loading')
const hasShareSheet = ref(false)
onMounted(() => (hasShareSheet.value = 'share' in navigator))
watch([open, () => props.card.image], () => (picture.value = 'loading'))

/** The page as the reader sees it, with the period or quarter spelled out so it opens the same for everyone. */
function pageLink() {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(props.card.query)) url.searchParams.set(key, value)
  return url.href
}

async function saveImage() {
  try {
    downloadBlob(await $fetch<Blob>(props.card.image, { responseType: 'blob' }), downloadName('png', props.title, ...Object.values(props.card.query)))
  } catch {
    toast.add({ title: 'The picture could not be saved', description: 'Try again in a moment.', color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function openShareSheet() {
  try {
    await navigator.share({ title: props.title, url: pageLink() })
  } catch {
    // The reader closed the share sheet.
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Share"
    description="Links to this page show this card. Other sites can embed it."
    :ui="{ content: 'sm:max-w-2xl', footer: 'flex-wrap' }"
  >
    <UButton
      icon="i-lucide-share-2"
      color="neutral"
      variant="ghost"
      square
      aria-label="Share"
      title="Share"
    />
    <template #body>
      <UTabs
        v-model="tab"
        :items="TABS"
        color="neutral"
        :ui="{ content: 'pt-3', trigger: 'data-[state=inactive]:text-toned' }"
      >
<<<<<<< HEAD
        <template #card>
          <div
            class="relative overflow-hidden rounded-md border border-default bg-elevated"
            :style="{ aspectRatio: `${CARD_SIZE.width} / ${CARD_SIZE.height}` }"
            :aria-busy="picture === 'loading'"
          >
            <USkeleton
              v-if="picture === 'loading'"
              class="absolute inset-0 rounded-none"
            />
            <p
              v-if="picture === 'failed'"
              class="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted"
              role="alert"
            >
              The card could not be drawn. The link still works.
            </p>
            <img
              v-else
              :src="card.image"
              :alt="card.alt"
              :width="CARD_SIZE.width"
              :height="CARD_SIZE.height"
              class="block h-auto w-full transition-opacity"
              :class="picture === 'ready' ? 'opacity-100' : 'opacity-0'"
              @load="picture = 'ready'"
              @error="picture = 'failed'"
            >
          </div>
        </template>
        <template #embed>
          <EmbedPanel :embed="embed" />
        </template>
      </UTabs>
=======
        <USkeleton
          v-if="picture === 'loading'"
          class="absolute inset-0 rounded-none"
        />
        <p
          v-if="picture === 'failed'"
          class="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted"
          role="alert"
        >
          The card could not be drawn. The link still works.
        </p>
        <img
          v-else
          :src="card.image"
          :alt="card.alt"
          :width="CARD_SIZE.width"
          :height="CARD_SIZE.height"
          class="block h-auto w-full transition-opacity duration-(--pt-duration-fade) motion-reduce:transition-none"
          :class="picture === 'ready' ? 'opacity-100' : 'opacity-0'"
          @load="picture = 'ready'"
          @error="picture = 'failed'"
        >
      </div>
>>>>>>> claude/csv-share-cards
    </template>
    <template
      v-if="tab === 'card'"
      #footer
    >
      <UButton
        :icon="copied ? 'i-lucide-check' : 'i-lucide-link'"
        :label="copied ? 'Link copied' : 'Copy link'"
        @click="copy(pageLink(), 'Copy it from the address bar.')"
      />
      <UButton
        icon="i-lucide-image-down"
        label="Save image"
        color="neutral"
        variant="outline"
        :disabled="picture === 'failed'"
        @click="saveImage"
      />
      <UButton
        v-if="hasShareSheet"
        icon="i-lucide-share"
        label="More ways to share"
        color="neutral"
        variant="outline"
        @click="openShareSheet"
      />
      <span
        class="sr-only"
        role="status"
      >{{ copied ? 'Link copied' : '' }}</span>
    </template>
  </UModal>
</template>
