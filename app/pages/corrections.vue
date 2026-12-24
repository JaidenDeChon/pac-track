<script setup lang="ts">
useSeoMeta({
  title: 'Corrections',
  description: 'How to report an error on pac-track and how corrections are made and recorded.'
})

const kinds = [
  {
    name: 'An error in a filing',
    detail: 'pac-track shows filings as the filer submitted them. A filer corrects a report by filing an amendment, which replaces the original at pac-track\'s next nightly load. Report it anyway: a reviewer checks whether the error is in the filing or in how pac-track read it.'
  },
  {
    name: 'An error in how pac-track computed or matched something',
    detail: 'A wrong total, a donor match that joins two different people, or a filing linked to the wrong person. The fix is made in the data or the code, and code changes are public in the project\'s change history.'
  },
  {
    name: 'A position, bill summary or quote',
    detail: 'The item is checked against its source again. Every change is added to the item\'s history with its date and the reviewer\'s name. Items taken down are marked retired and stay in the history.'
  },
  {
    name: 'A record under review',
    detail: 'Links between a filing and a person that may be wrong are listed on the person\'s page under "Records under review" until a reviewer confirms each one. A filing found to belong to someone else stays listed, with that finding, until its money is separated.'
  }
]
</script>

<template>
  <div class="max-w-3xl leading-relaxed">
    <PageHeader title="Corrections" />

    <section
      aria-labelledby="h-report"
      class="mt-2"
    >
      <h2
        id="h-report"
        class="font-heading text-xl"
      >
        Report an error
      </h2>
      <p class="mt-3">
        Use the
        <NuxtLink
          to="/suggest"
          class="underline"
        >suggestion form</NuxtLink>
        and choose to report an error. Include:
      </p>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>The page where the error appears.</li>
        <li>What is wrong.</li>
        <li>A link to a source that shows the correct information, such as a filing on fec.gov.</li>
      </ul>
      <p class="mt-3">
        An email address is optional. It is used only to follow up on the report and is never shown on the site. No account is needed.
      </p>
    </section>

    <section
      aria-labelledby="h-review"
      class="mt-10"
    >
      <h2
        id="h-review"
        class="font-heading text-xl"
      >
        How reports are handled
      </h2>
      <p class="mt-3">
        A reviewer reads every report and checks it against the source. Each report is marked accepted, declined or duplicate.
      </p>
      <dl class="mt-4 space-y-3">
        <div
          v-for="k in kinds"
          :key="k.name"
        >
          <dt class="font-semibold">
            {{ k.name }}
          </dt>
          <dd class="text-toned">
            {{ k.detail }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      aria-labelledby="h-officials"
      class="mt-10"
    >
      <h2
        id="h-officials"
        class="font-heading text-xl"
      >
        Officials and campaigns
      </h2>
      <p class="mt-3">
        Officials and campaigns can respond to a position, summary or quote through the same form. Responses go to the maintainer first and are reviewed the same way as any other report.
      </p>
    </section>

    <section
      aria-labelledby="h-log"
      class="mt-10"
    >
      <h2
        id="h-log"
        class="font-heading text-xl"
      >
        Where corrections are recorded
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Positions, bill summaries and quotes: in each item's history on the site.</li>
        <li>Data from filings: amended filings replace the originals, and every amount shows the filing it comes from.</li>
        <li>
          Changes to how amounts are computed: in the
          <a
            href="https://github.com/JaidenDeChon/pac-track/commits/main"
            class="underline"
            target="_blank"
            rel="noopener"
          >project's change history</a>.
        </li>
      </ul>
    </section>
  </div>
</template>
