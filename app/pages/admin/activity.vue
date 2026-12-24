<script setup lang="ts">
/** Every decision made by an admin. */
import type { AdminActivity } from '#shared/types/admin'

const { rows, total, loading, failed, load } = useAdminList<AdminActivity>('activity')
const kinds = Object.entries(QUEUE_LABELS).map(([value, label]) => ({ value, label }))
</script>

<template>
  <div>
    <AdminListControls
      :filters="[{ key: 'kind', label: 'All queues', items: kinds }]"
      default-sort="new"
      :total="total"
      :loading="loading"
      :noun="['decision', 'decisions']"
    />
    <AdminList
      :rows="rows"
      :total="total"
      :loading="loading"
      :failed="failed"
      :row-key="a => `${a.queue}-${a.id}`"
      empty="No decisions yet."
      @more="load(true)"
      @retry="load()"
    >
      <template #all>
        <AdminActivityTable
          v-if="rows.length"
          :rows="rows"
        />
      </template>
    </AdminList>
  </div>
</template>
