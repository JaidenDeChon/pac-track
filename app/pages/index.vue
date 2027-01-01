<script setup lang="ts">
/*
 * Home: search and ZIP or address lookup. The query lives in the URL (?q=), so a lookup is a shareable link.
 * For a reader who saved a ZIP code, the page opens with their own officials instead (HomeOfficials).
 *
 * The page is prerendered, so everyone gets the same file; results load in the browser. The file holds both
 * views. HOME_BOOT_SCRIPT marks the reader's one before anything is drawn, the styles below hide the other,
 * and once the page is running (`ready`) only the reader's view is left.
 */
import { HOME_BOOT_SCRIPT } from '~/utils/homePlace'
import { countLabel, searchItems } from '~/utils/searchItems'
import { formatDate } from '~/utils/format'
import { officeLabel, partyChip, personHref, raceHref, raceLabel, seatLabel, STATE_NAMES } from '#shared/utils/search'

useSeoMeta({ title: 'Who funds whom in US politics', titleTemplate: 'pac-track' })
useHead({ script: [{ innerHTML: HOME_BOOT_SCRIPT }] })

const route = useRoute()
const router = useRouter()

// The prerendered file has no query and no saved ZIP code, so both are read once it is running.
const ready = usePageReady()
const q = computed(() => (ready.value && typeof route.query.q === 'string' ? route.query.q : ''))
const field = ref('')
watch(q, (v) => {
  field.value = v
}, { immediate: true })

const { parsed, groups, place, placeError, pending, error } = useSearch(q, { limit: 10, delay: 0 })
const items = computed(() => searchItems(groups.value, null, q.value))

const { place: homePlace } = useHomePlace()
const showsOfficials = computed(() => !ready.value || Boolean(homePlace.value && !q.value))
const showsSearch = computed(() => !ready.value || !showsOfficials.value)
const officials = useTemplateRef<{ focus: () => void }>('officials')
const zipForm = useTemplateRef<{ focus: () => void }>('zipForm')

// Saving or removing the ZIP code swaps the view, so focus moves to the start of the new one.
watch(() => Boolean(homePlace.value), (saved) => {
  if (saved) officials.value?.focus()
  else zipForm.value?.focus()
}, { flush: 'post' })

const isPlace = computed(() => parsed.value.kind === 'zip' || parsed.value.kind === 'address')

function submit() {
  const v = field.value.trim()
  router.replace({ query: v ? { q: v } : {} })
}

const stateName = (s: string) => STATE_NAMES[s] ?? s.toUpperCase()
const pct = (share: number) => `${Math.round(share * 100)}%`
</script>

<template>
  <div>
    <div
      v-if="showsSearch"
      :class="{ 'home-booting-search': !ready }"
    >
      <PageHeader title="Who funds whom in US politics" />

      <form
        role="search"
        aria-label="Search by name, ZIP code or address"
        class="flex max-w-2xl gap-2"
        @submit.prevent="submit"
      >
        <UInput
          v-model="field"
          type="search"
          icon="i-lucide-search"
          placeholder="Name, donor, bill, zip or address"
          aria-label="Search, or enter a ZIP code or address"
          autocomplete="off"
          size="xl"
          class="flex-1"
        />
        <UButton
          type="submit"
          size="xl"
          label="Search"
        />
      </form>

      <section
        v-if="!q"
        class="home-zip-entry card mt-8 max-w-2xl"
        aria-labelledby="zip-title"
      >
        <h2
          id="zip-title"
          class="text-xl font-heading"
        >
          Your officials
        </h2>
        <p class="mt-1 mb-4 text-sm text-toned">
          Enter your ZIP code to open this page with your senators and representative, and their newest votes and money.
        </p>
        <HomeZipForm ref="zipForm" />
      </section>

      <section
        v-if="isPlace"
        aria-labelledby="place-title"
        class="mt-8 max-w-3xl"
      >
        <div class="flex items-center gap-2">
          <h2
            id="place-title"
            class="text-xl font-heading"
          >
            Races for {{ place?.label ?? q }}
          </h2>
          <UPopover v-if="place?.found">
            <UButton
              icon="i-lucide-info"
              color="neutral"
              variant="ghost"
              size="xs"
              square
              aria-label="Where these districts come from"
            />
            <template #content>
              <div class="max-w-xs p-3 text-sm">
                <p>
                  Districts matched with the
                  <a
                    :href="place?.source_url"
                    target="_blank"
                    rel="noopener"
                    class="underline"
                  >{{ place?.source }}</a>.
                </p>
                <p class="mt-1.5 font-mono text-xs text-ink-3">
                  As of {{ place ? formatDate(place.as_of) : '' }}
                </p>
              </div>
            </template>
          </UPopover>
        </div>

        <p
          v-if="placeError"
          class="mt-3 flex items-center gap-2 text-sm text-error"
        >
          <UIcon
            name="i-lucide-circle-alert"
            class="size-4 shrink-0"
          />
          {{ placeError }}
        </p>
        <p
          v-else-if="pending && !place"
          class="mt-3 text-sm text-ink-3"
          role="status"
        >
          Looking up districts…
        </p>
        <p
          v-else-if="place && !place.found"
          class="mt-3 text-sm text-ink-3"
        >
          {{ place.kind === 'zip' ? 'No districts on file for this ZIP code. Try a street address.' : 'No districts found for this address. Check the spelling, or try a ZIP code.' }}
        </p>

        <template v-if="place?.found">
          <p
            v-if="place.districts.length"
            class="mt-2 text-sm text-ink-2"
          >
            <template v-if="place.shares.length > 1">
              Spans {{ countLabel(place.shares.length, 'district') }}:
              <span
                v-for="(s, i) in place.shares"
                :key="`${s.state}-${s.district}`"
              >{{ i ? ', ' : '' }}{{ seatLabel(s.state, s.district) }} ({{ pct(s.land_share) }} of its land)</span>
            </template>
            <template v-else>
              {{ place.districts.map(d => seatLabel(d.state, d.district)).join(', ') }}
            </template>
          </p>

          <h3 class="mt-6 text-sm font-semibold tracking-[0.08em] text-ink-3 uppercase">
            In office
          </h3>
          <ul class="mt-2 divide-y divide-rule">
            <li
              v-for="o in place.officials"
              :key="o.slug"
              class="flex items-center gap-3 py-2.5"
            >
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-(--party-tint) text-xs font-bold"
                :class="partyChip(o.party).cls"
                aria-hidden="true"
              >{{ partyChip(o.party).letter }}</span>
              <div class="min-w-0">
                <NuxtLink
                  :to="personHref(o.slug)"
                  class="font-medium text-ink underline"
                >
                  {{ o.name }}
                </NuxtLink>
                <div class="text-xs text-ink-3">
                  {{ officeLabel(o) }} · {{ partyChip(o.party).name }}
                </div>
              </div>
            </li>
            <li
              v-if="!place.officials.length"
              class="py-2.5 text-sm text-ink-3"
            >
              No officials on file for these districts.
            </li>
          </ul>
          <p
            v-for="s in place.states_without_district"
            :key="s"
            class="mt-2 text-sm text-ink-3"
          >
            {{ stateName(s) }} has new House districts. The representative for this place shows here once the new map is on file.
          </p>

          <h3 class="mt-6 text-sm font-semibold tracking-[0.08em] text-ink-3 uppercase">
            {{ place.cycle }} races
          </h3>
          <ul class="mt-2 divide-y divide-rule">
            <li
              v-for="r in place.races"
              :key="`${r.state}-${r.office_slug}-${r.year}`"
              class="flex items-center justify-between gap-3 py-2.5"
            >
              <NuxtLink
                :to="raceHref(r)"
                class="font-medium text-ink underline"
              >
                {{ raceLabel(r) }}
              </NuxtLink>
              <span class="text-xs whitespace-nowrap text-ink-3">{{ countLabel(r.candidates, 'candidate') }}</span>
            </li>
            <li
              v-if="!place.races.length && !place.unmapped_states.length && !place.states_without_district.length"
              class="py-2.5 text-sm text-ink-3"
            >
              No {{ place.cycle }} races on file for these districts.
            </li>
          </ul>
          <p
            v-for="s in [...place.states_without_district, ...place.unmapped_states]"
            :key="s"
            class="mt-2 text-sm text-ink-3"
          >
            {{ stateName(s) }}'s {{ place.cycle }} House races are matched to this place once the district map for that election is on file.
          </p>
        </template>
      </section>

      <section
        v-if="parsed.kind === 'text'"
        aria-label="Search results"
        class="mt-8 max-w-3xl"
      >
        <SearchResults
          id-prefix="home-results"
          :items="items"
          :pending="pending"
          :error="error"
          :idle="parsed.text.length < 2"
          :as-options="false"
        />
      </section>
    </div>

    <HomeOfficials
      v-if="showsOfficials"
      ref="officials"
      :ready="ready"
      :class="{ 'home-booting-officials': !ready }"
    />
  </div>
</template>

<style>
/* Only until the page is running: the view the script in the head marked, as the reader last saw it. */
html:not([data-home='officials']) .home-booting-officials,
html[data-home='officials'] .home-booting-search,
html[data-home='results'] .home-booting-search .home-zip-entry,
html[data-home-picker='false'] .home-booting-officials .home-skeleton-picker,
html[data-home-cards='1'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 2),
html[data-home-cards='2'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 3),
html[data-home-cards='3'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 4),
html[data-home-cards='4'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 5),
html[data-home-cards='5'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 6),
html[data-home-cards='6'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 7),
html[data-home-cards='7'] .home-booting-officials .home-skeleton-cards > :nth-child(n + 8) {
  display: none;
}
</style>
