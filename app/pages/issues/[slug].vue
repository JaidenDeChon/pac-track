<script setup lang="ts">
/*
 * Issue page (docs/design-drafts/issues.md): header, figures, bills as slides with positions and money
 * next to votes, money from groups with positions, outside spending, positions on file, sources.
 * FIXTURE: reads app/utils/issue-fixtures until tags and roll calls load from the database.
 */
import { CURRENT_CYCLE, parseCycle } from '#shared/utils/period'
import { ALL_ISSUES } from '~/utils/issues'
import { issuePage } from '~/utils/issue'

const route = useRoute()
const { settings } = useSettings()
const { displayName } = useIssueNames()
const slug = computed(() => String(route.params.slug))
const issue = computed(() => ALL_ISSUES.find(i => i.slug === slug.value))
if (!issue.value) throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })

const page = computed(() => issuePage(slug.value))
const cycle = computed<number | null>(() => {
  if (route.query.cycle !== undefined) return parseCycle(route.query.cycle)
  return settings.value.period === 'career' ? null : CURRENT_CYCLE
})
const moneyShown = computed(() => page.value && cycle.value === page.value.cycle)

function setCycle(next: number | null) {
  return navigateTo({ query: { ...route.query, cycle: next === null ? 'career' : String(next) } }, { replace: true })
}

useSeoMeta({
  title: () => (issue.value ? displayName(issue.value) : 'Issue'),
  description: () => `${issue.value ? displayName(issue.value) : ''}: bills, groups with documented positions, and money from their PACs, with sources.`
})
</script>

<template>
  <div v-if="issue">
    <IssueHeader
      :issue="issue"
      :scope="page?.scope"
      :scope-source="page?.scopeSource"
      :cycle="cycle"
      @cycle="setCycle"
    />

    <template v-if="page">
      <IssueFigures
        v-if="moneyShown"
        :page="page"
      />
      <IssueBills
        :page="page"
        :money="!!moneyShown"
      />
      <template v-if="moneyShown">
        <IssueMoney :page="page" />
        <IssueOutside :page="page" />
      </template>
      <div
        v-else
        class="card mt-10 text-sm text-toned"
      >
        No money figures on file for {{ cycle === null ? 'career' : cycle }}.
        <UButton
          variant="link"
          color="neutral"
          class="px-1 underline"
          :label="`Show ${page.cycle}`"
          @click="setCycle(page.cycle)"
        />
      </div>
      <IssuePositions :page="page" />
      <IssueSources :page="page" />
    </template>

    <div
      v-else
      class="card mt-4 grid justify-items-start gap-3 text-sm"
    >
      <p>No positions on bills in this issue have been reviewed yet. Bills appear here once a group's position on one of them is approved, with its source.</p>
      <UButton
        to="/suggest"
        icon="i-lucide-message-square-plus"
        color="neutral"
        variant="outline"
        size="sm"
        label="Suggest a position"
      />
    </div>
  </div>
</template>
