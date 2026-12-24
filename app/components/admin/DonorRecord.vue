<script setup lang="ts">
/** One donor record of a pair, as filed, with what it gave. Each kind of money is its own line. */
import type { AdminDonorRecord } from '#shared/types/admin'
import { signedUsd } from '~/utils/money'
import { titleCaseName } from '~/utils/record'

const props = defineProps<{ record: AdminDonorRecord }>()

const place = computed(() => [props.record.city ? titleCaseName(props.record.city) : null, props.record.state?.toUpperCase()].filter(Boolean).join(', '))
const job = computed(() => [props.record.occupation, props.record.employer].filter(Boolean).map(s => titleCaseName(s!)).join(', '))
const others = computed(() => [...new Set(props.record.aliases.map(a => a.name))].filter(n => n !== props.record.name))
const giving = computed(() => {
  const g = props.record.giving
  if (!g) return []
  return [
    { label: 'Direct', amount: g.direct, count: g.direct_count },
    { label: 'Via conduits', amount: g.earmarked, count: g.earmarked_count },
    { label: 'Joint fundraising', amount: g.jfc, count: g.jfc_count }
  ].filter(k => k.count > 0)
})
</script>

<template>
  <section class="rounded-md bg-muted p-3">
    <h3 class="font-semibold">
      {{ titleCaseName(record.name) }}
    </h3>
    <p class="text-toned">
      {{ place || 'No place on file' }}
    </p>
    <p class="text-toned">
      {{ job || 'No employer on file' }}
    </p>
    <p
      v-if="others.length"
      class="mt-1 text-xs text-muted"
    >
      Also filed as {{ others.map(titleCaseName).join('; ') }}
    </p>
    <dl
      v-if="record.giving"
      class="mt-2 border-t border-default pt-2"
    >
      <div
        v-for="k in giving"
        :key="k.label"
        class="flex justify-between gap-3"
      >
        <dt class="text-toned">
          {{ k.label }}
        </dt>
        <dd>{{ signedUsd(k.amount) }} <span class="text-muted">in {{ k.count.toLocaleString('en-US') }} {{ k.count === 1 ? 'gift' : 'gifts' }}</span></dd>
      </div>
      <div class="mt-1 flex items-center justify-between gap-3 text-xs text-muted">
        <span>{{ record.giving.recipients.toLocaleString('en-US') }} {{ record.giving.recipients === 1 ? 'recipient' : 'recipients' }}<template v-if="record.giving.last_on">, last gift {{ formatDay(record.giving.last_on) }}</template></span>
        <StampInfo
          :label="`About ${titleCaseName(record.name)}'s gifts`"
          note="Each kind of money on its own, for every cycle on file."
          :stamps="[{ asOf: record.giving.as_of, source: `Latest filing ${record.giving.filing_id}` }]"
        />
      </div>
    </dl>
  </section>
</template>
