<script setup lang="ts">
useSeoMeta({
  title: 'Methodology',
  description: 'How pac-track computes each amount, which filings it comes from, and how donors and records are matched.'
})

const contents = [
  { id: 'separate-amounts', label: 'Separate amounts' },
  { id: 'individuals', label: 'Individual contributions' },
  { id: 'donors', label: 'Donor names and matching' },
  { id: 'funded-by', label: 'Who funds a committee' },
  { id: 'outside-spending', label: 'Outside spending' },
  { id: 'records', label: 'People and their records' },
  { id: 'data-dates', label: 'Data dates and filing IDs' },
  { id: 'votes', label: 'Votes with party' },
  { id: 'positions', label: 'Positions, bill summaries and quotes' },
  { id: 'lobbying', label: 'Lobbying' },
  { id: 'arizona', label: 'Arizona' },
  { id: 'fec-data-use', label: 'Use of FEC data' },
  { id: 'license', label: 'Reusing this page' }
]

const amounts = [
  { name: 'From PACs', detail: 'Contributions from PACs and party committees directly to the campaign, from the FEC committee-to-candidate file (pas2). Refunds reduce the same PAC\'s total.' },
  { name: 'From individuals', detail: 'Itemized contributions from individuals, from the FEC individual contributions file (indiv).' },
  { name: 'Unitemized individual contributions', detail: 'The total the campaign reported for gifts too small to itemize, from its own report (FEC candidate summary file).' },
  { name: 'Via conduits', detail: 'Contributions earmarked through a conduit such as ActBlue or WinRed, counted once from the recipient\'s own report, with the conduit named. Memo entries are not counted.' },
  { name: 'Joint fundraising', detail: 'Money that reached the campaign through a joint fundraising committee: transfers in from the committee, and the campaign\'s share of each PAC\'s gift to it. A PAC gift routed this way is not counted as direct PAC money.' },
  { name: 'Self-funding', detail: 'The candidate\'s own contributions, loans and loan repayments, each as its own figure.' },
  { name: 'Coordinated party spending', detail: 'Spending by a party committee in coordination with the campaign.' },
  { name: 'From the candidate\'s other campaigns', detail: 'Money from the candidate\'s own other campaign committees, such as an earlier campaign or a campaign for another office. It moves within the candidate\'s campaigns, so it is not counted as PAC money, and those committees are not listed as donors.' },
  { name: 'Outside spending for and against', detail: 'Independent expenditures supporting or opposing the candidate, made by spenders other than the campaign.' }
]
</script>

<template>
  <div class="max-w-3xl leading-relaxed">
    <PageHeader title="Methodology" />

    <p>
      How each amount on pac-track is computed and where it comes from. Each figure on the site has an ⓘ with its data date and source filing.
    </p>

    <nav
      aria-labelledby="m-contents"
      class="mt-6 rounded-md border border-default bg-surface px-4 py-3"
    >
      <h2
        id="m-contents"
        class="text-sm font-semibold"
      >
        On this page
      </h2>
      <ul class="mt-1.5 columns-1 text-sm sm:columns-2">
        <li
          v-for="c in contents"
          :key="c.id"
          class="py-0.5"
        >
          <a
            :href="`#${c.id}`"
            class="underline"
          >{{ c.label }}</a>
        </li>
      </ul>
    </nav>

    <section
      id="separate-amounts"
      aria-labelledby="h-separate-amounts"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-separate-amounts"
        class="font-heading text-xl"
      >
        Separate amounts
      </h2>
      <p class="mt-3">
        Money reaches a campaign through several channels, and each channel is reported on a different part of the filings. pac-track shows each channel as its own amount and never adds them into one total: some money appears in more than one channel, and outside spending is not money the campaign receives.
      </p>
      <dl class="mt-4 space-y-3">
        <div
          v-for="a in amounts"
          :key="a.name"
        >
          <dt class="font-semibold">
            {{ a.name }}
          </dt>
          <dd class="text-toned">
            {{ a.detail }}
          </dd>
        </div>
      </dl>
      <p class="mt-4">
        Amounts are shown for 2026 and for an official's career. When a donor's refunds to a recipient are larger than its gifts in a cycle, the net is shown as a negative amount, so rows add up to the totals.
      </p>
      <p class="mt-3">
        The officials directory has no "share of receipts from PACs" column. A campaign's total receipts include conduit earmarks, so that share would mix separate amounts.
      </p>
    </section>

    <section
      id="individuals"
      aria-labelledby="h-individuals"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-individuals"
        class="font-heading text-xl"
      >
        Individual contributions
      </h2>
      <p class="mt-3">
        Campaigns itemize a person's contributions, with name, address, employer and occupation, once they total more than $200 in a cycle. Smaller gifts are reported as one total with no names.
      </p>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li><strong>From individuals</strong> counts itemized money only, from the FEC individual contributions file.</li>
        <li><strong>Unitemized</strong> money is the total from the campaign's own report, shown as its own figure and never added to the itemized total.</li>
        <li>FEC filings have no industry field. Employer and occupation are shown as the donor reported them, and individual money is grouped by reported employer.</li>
      </ul>
    </section>

    <section
      id="donors"
      aria-labelledby="h-donors"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-donors"
        class="font-heading text-xl"
      >
        Donor names and matching
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>An individual donor is named only when they gave $1,000 or more to one recipient in a cycle. Below that, their money is counted in employer and state totals without their name.</li>
        <li>PACs and party committees are always named.</li>
        <li>Records with the same normalized name and ZIP code are treated as one donor. A separate matching step scores other records with the same last name in the same state on first name, city, employer, occupation and recipients. Records that score 0.90 or more out of 1 are shown as one donor. The rest stay separate, so one person can appear as more than one donor.</li>
        <li>
          A match that joins two different people can be reported through the
          <NuxtLink
            to="/report"
            class="underline"
          >error report form</NuxtLink>.
        </li>
      </ul>
    </section>

    <section
      id="funded-by"
      aria-labelledby="h-funded-by"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-funded-by"
        class="font-heading text-xl"
      >
        Who funds a committee
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>"Funded by" on a PAC or party committee's page comes from the money that committee reported receiving, in the FEC's bulk files. A House or Senate campaign's receipts are on the candidate's page.</li>
        <li>Contributions, contributions through conduits and transfers in are separate amounts. Refunds reduce the same donor's gifts.</li>
        <li>Individuals are named when they gave the committee $1,000 or more in a cycle. Everyone else is counted by reported employer.</li>
        <li>The 50 largest donors of each kind are listed. The totals count all of them.</li>
        <li>When a filing names a PAC without its FEC ID, the PAC is linked only if no other committee has the same name.</li>
        <li>"Total receipts reported" is the committee's own figure. It can be larger than the itemized amounts, because it includes small gifts, loans, and entries the FEC has not coded for its bulk files yet.</li>
      </ul>
    </section>

    <section
      id="outside-spending"
      aria-labelledby="h-outside-spending"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-outside-spending"
        class="font-heading text-xl"
      >
        Outside spending
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Independent expenditures come from the FEC's 24- and 48-hour reports and from Schedule E of regular reports.</li>
        <li>A notice restated on a regular report is counted once, as the regular-report entry. An amended report replaces the report it amends.</li>
        <li>Spending supporting a candidate and spending opposing them are separate amounts.</li>
        <li>Spenders that are not in the FEC committee master file are left out.</li>
      </ul>
    </section>

    <section
      id="records"
      aria-labelledby="h-records"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-records"
        class="font-heading text-xl"
      >
        People and their records
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Officeholders and candidates are each labeled incumbent, challenger or former.</li>
        <li>A former member who files under a new FEC candidate ID is joined to their record, by rule or from a hand-checked list.</li>
        <li>When a link between a filing and a person is in doubt, the link is kept and the doubt is shown on the person's page under "Records in doubt", with the filing, for as long as the filings leave it open. A doubt is recorded when an FEC filing lists the other major party than the person's other records, and for hand-checked links based on a name, committee and address only.</li>
        <li>A special election has its own race. A House special election held in an even year appears in the regular race, because the FEC files do not separate the two.</li>
        <li>A candidate's ballot status is left blank when it is not known.</li>
      </ul>
    </section>

    <section
      id="data-dates"
      aria-labelledby="h-data-dates"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-data-dates"
        class="font-heading text-xl"
      >
        Data dates and filing IDs
      </h2>
      <p class="mt-3">
        Every amount carries the date of its data and the ID of the filing it comes from, in the amount's ⓘ. Sources are loaded nightly. When a filer amends a report, the amendment replaces the original at the next load. Expected update times for each source are on the
        <NuxtLink
          to="/coverage"
          class="underline"
        >Coverage</NuxtLink>
        page.
      </p>
    </section>

    <section
      id="votes"
      aria-labelledby="h-votes"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-votes"
        class="font-heading text-xl"
      >
        Votes with party
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>The share of an official's roll-call votes cast with the majority of their party, from House and Senate roll calls. Only yea and nay votes count.</li>
        <li>A roll call is skipped for a party that splits evenly or has fewer than two members voting.</li>
        <li>Independents are compared with the party they caucus with. Their share carries an asterisk naming that party.</li>
        <li>Independents with no caucus, and challengers, show a dash.</li>
      </ul>
    </section>

    <section
      id="positions"
      aria-labelledby="h-positions"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-positions"
        class="font-heading text-xl"
      >
        Positions and bill summaries
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>A position states that a person or group supports or opposes a bill or policy, with a link to the source and an archived copy. A position appears only when an automatic check finds it stated in the source, and is checked again at least every 30 days.</li>
        <li>Federal bill summaries are written by the Congressional Research Service and shown as published. Cost estimates are the Congressional Budget Office's.</li>
        <li>State bill summaries are written by the legislature's nonpartisan staff and shown as published. A state bill with no such summary shows a note and a link to the bill text instead.</li>
      </ul>
    </section>

    <section
      id="lobbying"
      aria-labelledby="h-lobbying"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-lobbying"
        class="font-heading text-xl"
      >
        Lobbying
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Lobbying filings come from lda.gov. LD-2 income, LD-2 expenses and LD-203 contributions are separate amounts.</li>
        <li>When a registrant, client or lobbyist files more than one report for the same year, period and kind, the latest filing is the one shown.</li>
      </ul>
    </section>

    <section
      id="arizona"
      aria-labelledby="h-arizona"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-arizona"
        class="font-heading text-xl"
      >
        Arizona
      </h2>
      <ul class="mt-3 list-disc space-y-1.5 ps-5">
        <li>Arizona money comes from See The Money, published by the Arizona Secretary of State. It is its own jurisdiction in every table and is never added to federal money.</li>
        <li>Individual, PAC and party contributions are counted. Refunds count as negative amounts of the same kind. Contributions reported as a lump sum of "$100 or less" have no names and are not counted.</li>
        <li>Arizona donors follow the federal rules: individuals are named at $1,000 or more to one recipient in a cycle, and PACs and parties are always named.</li>
        <li>Arizona transactions have no filing ID. Each is credited to the first public report its committee filed with a period ending on or after the transaction date, and linked to that report.</li>
      </ul>
    </section>

    <section
      id="fec-data-use"
      aria-labelledby="h-fec-data-use"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-fec-data-use"
        class="font-heading text-xl"
      >
        Use of FEC data
      </h2>
      <FecNotice class="mt-3" />
      <p class="mt-3">
        pac-track does not use contributor information for solicitation or commercial purposes, including email digests. Committees may add fictitious contributor names to their reports to detect misuse. pac-track shows names as filed.
      </p>
    </section>

    <section
      id="license"
      aria-labelledby="h-license"
      class="mt-10 scroll-mt-24"
    >
      <h2
        id="h-license"
        class="font-heading text-xl"
      >
        Reusing this page
      </h2>
      <p class="mt-3">
        The text of this page is licensed under
        <a
          :href="CC_BY_URL"
          class="underline"
          target="_blank"
          rel="license noopener"
        >Creative Commons Attribution 4.0 (CC BY 4.0)</a>. Data from the FEC, the Arizona Secretary of State, Congress and lda.gov is public record and is not covered by this license. See
        <NuxtLink
          :to="SITE_CONTENT_LICENSE_PATH"
          class="underline"
        >Terms</NuxtLink>.
      </p>
    </section>
  </div>
</template>
