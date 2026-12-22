<script setup lang="ts">
/*
 * Issues index (docs/design-drafts/issues.md): the reader's issues first, then the 12 v1 lenses in
 * Pew rank order, the next tier under "More issues", and a way to suggest another issue.
 */
import type { Issue } from '~/utils/issues'
import { ISSUES, MORE_ISSUES, officialName } from '~/utils/issues'

const { settings } = useSettings()
const mine = computed(() => settings.value.issues.map(s => ISSUES.find(i => i.slug === s)).filter(i => !!i))
const rankOf = (slug: string) => ISSUES.findIndex(i => i.slug === slug) + 1
const { ownName, displayName } = useIssueNames()
/** The official name, shown under the card's name only when the reader renamed the issue. */
const officialUnder = (i: Issue) => (ownName(i.slug) ? officialName(i) : null)

useSeoMeta({
  title: 'Issues',
  description: 'Bills by issue, the groups with documented positions on them, and the money those groups\' PACs gave, with sources.'
})
</script>

<template>
  <div>
    <PageHeader title="Issues" />
    <p class="max-w-3xl text-sm text-toned">
      Each issue lists its bills, the groups with a documented position on them, and what those groups' PACs gave to candidates.
      The first twelve are in the order of Pew Research Center's 2026 surveys of what Americans rate a very big problem.
    </p>

    <section
      class="mt-8"
      aria-labelledby="h-mine"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="h-mine"
          class="sec-title"
        >
          Your issues
        </h2>
        <UButton
          to="/settings"
          icon="i-lucide-sliders-horizontal"
          color="neutral"
          variant="outline"
          size="sm"
          label="Change issues"
        />
      </div>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3">
        <IssueCard
          v-for="i in mine"
          :key="i.slug"
          :slug="i.slug"
          :name="displayName(i)"
          :official="officialUnder(i)"
          :rank="rankOf(i.slug)"
          tracked
        />
      </div>
    </section>

    <section
      class="mt-10"
      aria-labelledby="h-all"
    >
      <h2
        id="h-all"
        class="sec-title mb-3"
      >
        All issues
      </h2>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3">
        <IssueCard
          v-for="(i, n) in ISSUES"
          :key="i.slug"
          :slug="i.slug"
          :name="displayName(i)"
          :official="officialUnder(i)"
          :rank="n + 1"
          :tracked="settings.issues.includes(i.slug)"
        />
      </div>
    </section>

    <section
      class="mt-10"
      aria-labelledby="h-more"
    >
      <h2
        id="h-more"
        class="sec-title mb-3"
      >
        More issues
      </h2>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3">
        <IssueCard
          v-for="i in MORE_ISSUES"
          :key="i.slug"
          :slug="i.slug"
          :name="displayName(i)"
          :official="officialUnder(i)"
        />
        <NuxtLink
          to="/suggest"
          class="card grid content-start gap-2 border-dashed no-underline"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-5 text-muted"
            aria-hidden="true"
          />
          <h3 class="font-heading text-lg leading-snug">
            Suggest an issue
          </h3>
          <p class="text-sm text-toned">
            Name a topic and link a group's stated position on a bill in it. Suggestions are reviewed, and may be merged with similar topics, before they appear for everyone.
          </p>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
