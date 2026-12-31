<script setup lang="ts">
/*
 * The home page of a reader who saved a ZIP code: their senators and representative, each with their newest
 * votes and money. Until the page is running it is a skeleton: the prerendered file knows no ZIP code.
 */
import type { HomeShape } from '~/utils/homePlace'
import { homeView, MAX_CARDS } from '~/utils/homePlace'
import { countLabel } from '~/utils/searchItems'

const props = defineProps<{ ready: boolean }>()

/** Buttons in the picker's skeleton: "Not sure" and the two districts of most ZIP codes that have a picker. */
const SKELETON_DISTRICTS = 3

const { place: saved, recheck, pick, setShape } = useHomePlace()
const { data, error, refresh } = useLatestOfficials(saved)
const place = computed(() => props.ready ? saved.value : null)

const view = computed(() => place.value && data.value ? homeView(place.value, data.value) : null)
// Before the page is running, its own styles trim these to what the reader last saw (pages/index.vue).
const shape = computed<HomeShape>(() => place.value?.shape ?? { cards: MAX_CARDS, picker: true })
/** For screen readers: loading, then what shows, again after each pick or change of ZIP code. */
const announcement = computed(() => {
  if (error.value) return ''
  if (!view.value) return 'Loading your officials'
  return `Showing ${countLabel(view.value.cards.length, 'official')} for ZIP code ${place.value?.zip}`
})
const title = useTemplateRef<HTMLElement>('title')

onMounted(recheck)
watch(view, (v) => {
  const last = place.value?.shape
  if (!v || !last) return
  const next = { cards: v.cards.length, picker: v.options.length > 0 }
  if (next.cards !== last.cards || next.picker !== last.picker) setShape(next)
}, { immediate: true })

defineExpose({ focus: () => title.value?.focus() })
</script>

<template>
  <div>
    <div
      ref="title"
      tabindex="-1"
      class="outline-none"
    >
      <PageHeader
        title="Your officials"
        :eyebrow="place ? `ZIP code ${place.zip}` : 'ZIP code'"
      >
        <HomeZipMenu />
      </PageHeader>
    </div>

    <p
      role="status"
      class="sr-only"
    >
      {{ announcement }}
    </p>

    <div
      v-if="error"
      role="alert"
      class="flex flex-wrap items-center gap-3 text-sm"
    >
      <span class="flex items-center gap-2 text-error">
        <UIcon
          name="i-lucide-circle-alert"
          class="size-4 shrink-0"
        />
        Your officials could not be loaded.
      </span>
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        label="Try again"
        @click="() => refresh()"
      />
    </div>

    <template v-else-if="view && place">
      <HomeDistrictPicker
        v-if="view.options.length"
        class="mb-5"
        :zip="place.zip"
        :options="view.options"
        :states="view.states"
        :picked="view.picked"
        :as-of="place.seats_as_of"
        :source-url="place.seats_source_url"
        @pick="pick"
      />
      <TransitionGroup
        tag="ul"
        name="home-card"
        class="home-cards"
      >
        <li
          v-for="card in view.cards"
          :key="card.key"
        >
          <HomeOfficialCard
            v-if="card.kind === 'official'"
            class="h-full"
            :official="card.official"
            :office="card.office"
            :possible="card.possible"
          />
          <article
            v-else
            class="card h-full"
          >
            <h2 class="text-base font-semibold">
              {{ card.seat.office }}
            </h2>
            <p class="mt-2 text-sm text-toned">
              {{ card.seat.reason }}
            </p>
          </article>
        </li>
      </TransitionGroup>
      <p
        v-for="note in view.notes"
        :key="note"
        class="mt-4 max-w-2xl text-sm text-toned"
      >
        {{ note }}
      </p>
    </template>

    <div v-else>
      <div
        v-if="shape.picker"
        class="home-skeleton-picker mb-5"
        aria-hidden="true"
      >
        <div class="flex h-6 items-center">
          <USkeleton class="h-4 w-64" />
        </div>
        <div class="-mx-1.5 mt-1.5 flex gap-2 overflow-hidden p-1.5">
          <USkeleton
            v-for="n in SKELETON_DISTRICTS"
            :key="n"
            class="h-14 w-32 shrink-0 rounded-lg"
          />
        </div>
      </div>
      <ul
        class="home-cards home-skeleton-cards"
        aria-hidden="true"
      >
        <li
          v-for="n in shape.cards"
          :key="n"
        >
          <HomeOfficialCard class="h-full" />
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.home-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18.5rem), 1fr)); gap: 16px; }

/* Picking a district moves the cards that stay into place. */
.home-card-move { transition: transform var(--pt-duration-motion) ease-in-out; }
.home-card-enter-active { transition: opacity var(--pt-duration-motion) ease-in-out; }
.home-card-enter-from { opacity: 0; }
.home-card-leave-active { display: none; }
</style>
