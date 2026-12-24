<script setup lang="ts">
// DRAFT for the maintainer's review. Not legal advice. Remove the draft alert
// and the noindex below once the text is approved.
useSeoMeta({
  title: 'Terms of use',
  robots: 'noindex'
})
</script>

<template>
  <div class="max-w-3xl leading-relaxed">
    <PageHeader title="Terms of use" />

    <UAlert
      color="warning"
      variant="soft"
      icon="i-lucide-file-pen-line"
      title="Draft"
      description="These terms are a draft and are not in effect."
    />

    <section
      aria-labelledby="t-service"
      class="mt-8"
    >
      <h2
        id="t-service"
        class="font-heading text-xl"
      >
        The service
      </h2>
      <p class="mt-3">
        pac-track presents public records about money in US politics: campaign finance filings from the Federal Election Commission and the Arizona Secretary of State, bills and votes from Congress, and lobbying filings from lda.gov. Reading the site requires no account.
      </p>
    </section>

    <section
      aria-labelledby="t-fec"
      class="mt-10"
    >
      <h2
        id="t-fec"
        class="font-heading text-xl"
      >
        Use of contributor information
      </h2>
      <FecNotice class="mt-3" />
      <p class="mt-3">
        By using pac-track, you agree not to use contributor names or addresses shown on the site, in downloads or in feeds to solicit contributions or for commercial purposes.
      </p>
    </section>

    <section
      aria-labelledby="t-accuracy"
      class="mt-10"
    >
      <h2
        id="t-accuracy"
        class="font-heading text-xl"
      >
        Accuracy
      </h2>
      <p class="mt-3">
        Figures are shown as filers reported them, processed as described on the
        <NuxtLink
          to="/methodology"
          class="underline"
        >Methodology</NuxtLink>
        page, with the date and source filing of each. Filings can contain errors and can be amended after pac-track loads them. The site is provided as is, without warranty of any kind. Check the source filing before relying on a figure. Errors can be reported as described on the
        <NuxtLink
          to="/corrections"
          class="underline"
        >Corrections</NuxtLink>
        page.
      </p>
    </section>

    <section
      aria-labelledby="t-suggestions"
      class="mt-10"
    >
      <h2
        id="t-suggestions"
        class="font-heading text-xl"
      >
        Suggestions and reports
      </h2>
      <p class="mt-3">
        When you send a suggestion or report, you allow pac-track to use its contents to review and correct the site. Reviewers decide what is published. Do not include personal information about yourself or others beyond what the report needs.
      </p>
    </section>

    <section
      aria-labelledby="t-logos"
      class="mt-10"
    >
      <h2
        id="t-logos"
        class="font-heading text-xl"
      >
        Names and logos
      </h2>
      <p class="mt-3">
        Committee logos, where shown, are taken from the committee's own site to identify it. A committee can ask for its logo to be removed through the
        <NuxtLink
          to="/suggest?kind=logo"
          class="underline"
        >suggestion form</NuxtLink>.
      </p>
    </section>

    <section
      id="t-content"
      aria-labelledby="t-content-h"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="t-content-h"
        class="font-heading text-xl"
      >
        Site content
      </h2>
      <p class="mt-3">
        The text that pac-track writes, including the Methodology, Coverage, Corrections, Terms and Privacy pages and summaries written for the site, is licensed under
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          class="underline"
          target="_blank"
          rel="license noopener"
        >Creative Commons Attribution 4.0 (CC BY 4.0)</a>. You may copy and adapt it if you credit pac-track and link to the page you used.
      </p>
      <p class="mt-3">
        Data from the Federal Election Commission, the Arizona Secretary of State, Congress, lda.gov and other government sources is public record and is not covered by this license. The limits on contributor information above still apply to it.
      </p>
    </section>

    <section
      aria-labelledby="t-code"
      class="mt-10"
    >
      <h2
        id="t-code"
        class="font-heading text-xl"
      >
        Source code
      </h2>
      <p class="mt-3">
        pac-track's source code is published under the
        <a
          href="https://github.com/JaidenDeChon/pac-track/blob/main/LICENSE"
          class="underline"
          target="_blank"
          rel="noopener"
        >GNU Affero General Public License v3.0</a>.
      </p>
    </section>

    <section
      aria-labelledby="t-changes"
      class="mt-10"
    >
      <h2
        id="t-changes"
        class="font-heading text-xl"
      >
        Changes to these terms
      </h2>
      <p class="mt-3">
        Changes to these terms are posted on this page with the date they take effect.
      </p>
    </section>
  </div>
</template>
