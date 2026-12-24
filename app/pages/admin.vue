<script setup lang="ts">
/*
 * Admin pages (docs/design/DESIGN.md, Admin pages). This frame holds the sign-in form and, once signed in,
 * the tabs and the page asked for. It carries no data itself: every list comes from /api/admin, which
 * checks the account on each request.
 */
useSeoMeta({ title: 'Admin', robots: 'noindex, nofollow' })

const route = useRoute()
const { admin, state, overview, check, signOut, loadOverview } = useAdmin()

onMounted(check)
watch(state, (s) => {
  if (s === 'in') loadOverview().catch(() => undefined)
}, { immediate: true })

const isCurrent = (to: string) => route.path.replace(/\/$/, '') === to
</script>

<template>
  <div>
    <AdminSignIn v-if="state === 'out'" />

    <div
      v-else-if="state === 'error'"
      class="mt-7 rounded-md border border-default bg-default px-4 py-7 text-center"
      role="alert"
    >
      <p>The admin pages could not be loaded.</p>
      <UButton
        label="Try again"
        color="neutral"
        variant="outline"
        class="mt-3"
        @click="check"
      />
    </div>

    <template v-else-if="state === 'in'">
      <PageHeader
        title="Review desk"
        eyebrow="Admin"
      >
        <div class="flex items-center gap-3 text-sm">
          <span class="text-toned">{{ admin?.display_name }} · {{ plainLabel(admin?.role ?? '') }}</span>
          <UButton
            label="Sign out"
            icon="i-lucide-log-out"
            color="neutral"
            variant="outline"
            @click="signOut"
          />
        </div>
      </PageHeader>

      <nav
        aria-label="Admin"
        class="relative mb-5 overflow-x-auto border-b border-default"
      >
        <ul class="flex gap-5">
          <li
            v-for="tab in ADMIN_TABS"
            :key="tab.key"
          >
            <NuxtLink
              :to="tab.to"
              :aria-current="isCurrent(tab.to) ? 'page' : undefined"
              class="flex items-center gap-1.5 border-b-2 border-transparent py-2.5 text-sm font-medium whitespace-nowrap text-toned transition-colors hover:text-default aria-[current=page]:border-inverted aria-[current=page]:font-semibold aria-[current=page]:text-default"
            >
              {{ tab.label }}
              <span
                v-if="tabCount(overview, tab.key)"
                class="rounded-full bg-elevated px-1.5 py-0.5 text-xs font-semibold text-default"
              >{{ tabCount(overview, tab.key).toLocaleString('en-US') }}<span class="sr-only"> waiting</span></span>
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <NuxtPage />
    </template>
  </div>
</template>
