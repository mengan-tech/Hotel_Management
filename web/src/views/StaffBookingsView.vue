<script setup lang="ts">
import { onMounted, ref } from 'vue'
import StatePanel from '@/components/StatePanel.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { apiMessage } from '@/services/api'
import { bookingService } from '@/services/bookingService'
import type { Booking, BookingStatus } from '@/types'
import { formatDate, formatUsd, nightsBetween, plural } from '@/utils/format'

// Front desk (receptionist + manager): all bookings, with the next allowed actions.
// The router only lets staff open this page; the API checks the role again.

const bookings = ref<Booking[]>([])
const loading = ref(true)
const error = ref(false)
const filter = ref<BookingStatus | ''>('')
const busyId = ref<number | null>(null)
const actionError = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = false
  try {
    bookings.value = await bookingService.getAllBookings(filter.value || undefined)
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

// The same status rules as the API (bookings.service.ts, ALLOWED)
const ACTIONS: Partial<Record<BookingStatus, { label: string; to: BookingStatus }[]>> = {
  PENDING: [
    { label: 'Confirm', to: 'CONFIRMED' },
    { label: 'Cancel', to: 'CANCELLED' },
  ],
  CONFIRMED: [
    { label: 'Check in', to: 'CHECKED_IN' },
    { label: 'No-show', to: 'NO_SHOW' },
    { label: 'Cancel', to: 'CANCELLED' },
  ],
  CHECKED_IN: [{ label: 'Check out', to: 'CHECKED_OUT' }],
}

async function change(b: Booking, to: BookingStatus) {
  busyId.value = b.id
  actionError.value = null
  try {
    const updated = await bookingService.setStatus(b.id, to)
    bookings.value = bookings.value.map((x) => (x.id === b.id ? updated : x))
  } catch (e) {
    actionError.value = apiMessage(e) // e.g. 409 "Cannot change status from ..."
  } finally {
    busyId.value = null
  }
}

const code = (b: Booking) => `#HMS-${String(b.id).padStart(4, '0')}`
const who = (b: Booking) => b.guestName ?? (b.userId ? `Guest #${b.userId}` : 'Walk-in')
</script>

<template>
  <section class="mx-auto max-w-7xl px-4 py-10 sm:px-8">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold">Front desk</h1>
        <p class="mt-2 text-sm text-muted">All bookings. Confirm, check in and check out guests.</p>
      </div>
      <label class="text-sm">
        <span class="mb-1 block text-xs font-medium text-muted">Status</span>
        <select
          v-model="filter"
          class="rounded-lg border border-line bg-white px-3 py-2 text-sm"
          @change="load"
        >
          <option value="">All</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CHECKED_IN">Checked in</option>
          <option value="CHECKED_OUT">Checked out</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="NO_SHOW">No-show</option>
        </select>
      </label>
    </div>

    <p v-if="actionError" role="alert" class="mt-6 rounded-lg bg-red-50 p-3 text-sm text-danger">
      {{ actionError }}
    </p>

    <div class="mt-6">
      <div v-if="loading" class="flex flex-col gap-3" aria-hidden="true">
        <div v-for="n in 4" :key="n" class="h-16 animate-pulse rounded-xl bg-line" />
      </div>

      <StatePanel
        v-else-if="error"
        variant="error"
        title="Couldn't load bookings"
        message="The server didn't respond. Check your connection and try again."
        action-label="Try again"
        @action="load"
      />

      <StatePanel
        v-else-if="bookings.length === 0"
        variant="empty"
        title="No bookings"
        message="There are no bookings with this status."
      />

      <div v-else class="overflow-x-auto rounded-2xl border border-line bg-white">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-line text-xs text-muted uppercase">
            <tr>
              <th class="px-4 py-3">Booking</th>
              <th class="px-4 py-3">Guest</th>
              <th class="px-4 py-3">Room</th>
              <th class="px-4 py-3">Stay</th>
              <th class="px-4 py-3">Total</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in bookings" :key="b.id" class="border-b border-line last:border-0">
              <td class="px-4 py-3 text-muted">{{ code(b) }}</td>
              <td class="px-4 py-3">{{ who(b) }}</td>
              <td class="px-4 py-3">
                {{ b.roomType?.name ?? '—' }}
                <span v-if="b.room" class="text-muted">· {{ b.room.number }}</span>
              </td>
              <td class="px-4 py-3">
                {{ formatDate(b.checkIn) }} → {{ formatDate(b.checkOut) }}
                <span class="text-muted">
                  · {{ plural(nightsBetween(b.checkIn, b.checkOut), 'night') }}
                </span>
              </td>
              <td class="px-4 py-3">{{ formatUsd(b.totalUsd) }}</td>
              <td class="px-4 py-3"><StatusBadge :status="b.status" /></td>
              <td class="px-4 py-3">
                <div class="flex justify-end gap-2">
                  <button
                    v-for="a in ACTIONS[b.status] ?? []"
                    :key="a.to"
                    type="button"
                    class="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold hover:bg-surface disabled:opacity-50"
                    :class="a.to === 'CANCELLED' || a.to === 'NO_SHOW' ? 'text-danger' : 'text-ink'"
                    :disabled="busyId === b.id"
                    @click="change(b, a.to)"
                  >
                    {{ a.label }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
