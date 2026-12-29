<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import BaseInput from '@/components/BaseInput.vue'
import StatePanel from '@/components/StatePanel.vue'
import { NoRoomAvailableError, bookingService } from '@/services/bookingService'
import { roomService } from '@/services/roomService'
import { useAuthStore } from '@/stores/auth'
import { useBookingDraftStore } from '@/stores/bookingDraft'
import type { RoomType } from '@/types'
import {
  addDays,
  formatDate,
  formatKhr,
  formatUsd,
  nightsBetween,
  plural,
  todayISO,
} from '@/utils/format'
import { LIMITS, hasErrors, validateRooms, validateStay } from '@/utils/validation'

const auth = useAuthStore()
const draft = useBookingDraftStore()
const router = useRouter()
const today = todayISO()

// Room types: names, prices and capacity for the lines of the draft
const roomTypes = ref<RoomType[]>([])
const loading = ref(true)
const loadError = ref(false)

async function load() {
  loading.value = true
  loadError.value = false
  try {
    roomTypes.value = await roomService.getRoomTypes()
    // drop room types that no longer exist
    for (const item of draft.items) {
      if (!roomTypes.value.some((t) => t.id === item.roomTypeId))
        draft.setQuantity(item.roomTypeId, 0)
    }
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

const lines = computed(() =>
  draft.items.flatMap((item) => {
    const type = roomTypes.value.find((t) => t.id === item.roomTypeId)
    return type ? [{ ...item, type }] : []
  }),
)

// Stay
const stay = computed(() => ({
  checkIn: draft.checkIn,
  checkOut: draft.checkOut,
  guests: draft.guests,
}))
const stayErrors = computed(() => validateStay(stay.value))
const stayValid = computed(() => !hasErrors(stayErrors.value))
const nights = computed(() => (stayValid.value ? nightsBetween(draft.checkIn, draft.checkOut) : 0))

// Rooms
const roomsError = computed(() =>
  validateRooms(
    lines.value.map((l) => ({ quantity: l.quantity, capacity: l.type.capacity })),
    draft.guests,
  ),
)
const requestError = computed(() =>
  draft.specialRequest.length > LIMITS.maxRequestLength
    ? `At most ${LIMITS.maxRequestLength} characters.`
    : undefined,
)

// Availability of every line for the current dates
const freeByType = ref<Map<number, number> | null>(null)
const availability = ref<'idle' | 'checking' | 'ready' | 'error'>('idle')
let lastCheck = 0
async function checkAvailability() {
  if (!stayValid.value) {
    availability.value = 'idle'
    return
  }
  const checkId = ++lastCheck
  availability.value = 'checking'
  try {
    const counts = await roomService.countFreeRooms(stay.value)
    if (checkId !== lastCheck) return
    freeByType.value = counts
    availability.value = 'ready'
  } catch {
    if (checkId === lastCheck) availability.value = 'error'
  }
}
watch(() => [draft.checkIn, draft.checkOut], checkAvailability, { immediate: true })

const freeOf = (roomTypeId: number) => freeByType.value?.get(roomTypeId) ?? 0
const shortTypes = computed(() =>
  availability.value === 'ready'
    ? lines.value.filter((l) => freeOf(l.roomTypeId) < l.quantity).map((l) => l.roomTypeId)
    : [],
)

// Totals
const totalUsd = computed(
  () => lines.value.reduce((sum, l) => sum + l.type.priceUsd * l.quantity, 0) * nights.value,
)
const totalKhr = computed(
  () => lines.value.reduce((sum, l) => sum + l.type.priceKhr * l.quantity, 0) * nights.value,
)

// Submit
const submitted = ref(false)
const submitting = ref(false)
const submitError = ref<string | null>(null)
const shownStay = computed(() => (submitted.value ? stayErrors.value : {}))

const canSubmit = computed(
  () =>
    stayValid.value &&
    !roomsError.value &&
    !requestError.value &&
    availability.value === 'ready' &&
    shortTypes.value.length === 0,
)

async function onSubmit() {
  submitted.value = true
  submitError.value = null
  if (!canSubmit.value || !auth.user || submitting.value) return

  submitting.value = true
  try {
    // No userId: the API takes the guest from the login cookie (and rejects a userId from a guest).
    const booking = await bookingService.createBooking({
      checkIn: draft.checkIn,
      checkOut: draft.checkOut,
      guests: draft.guests,
      specialRequest: draft.specialRequest.trim() || undefined,
      items: lines.value.map((l) => ({ roomTypeId: l.roomTypeId, quantity: l.quantity })),
    })
    draft.clear()
    router.replace({ name: 'my-bookings', query: { created: String(booking.id) } })
  } catch (e) {
    if (e instanceof NoRoomAvailableError) {
      submitError.value =
        'Sorry, some rooms were just booked by someone else. Check the rooms marked below.'
      await checkAvailability()
    } else {
      submitError.value = "Couldn't complete the booking. Check your connection and try again."
    }
  } finally {
    submitting.value = false
  }
}

const searchLink = computed(() =>
  stayValid.value
    ? {
        name: 'home',
        query: { checkIn: draft.checkIn, checkOut: draft.checkOut, guests: String(draft.guests) },
      }
    : { name: 'rooms' },
)
</script>

<template>
  <section class="mx-auto max-w-7xl px-4 py-10 sm:px-8">
    <nav class="mb-4 text-sm text-muted" aria-label="Breadcrumb">
      <RouterLink :to="searchLink" class="hover:text-ink">Rooms</RouterLink>
      <span class="mx-2">/</span>
      <span class="text-ink">Review &amp; book</span>
    </nav>
    <h1 class="text-3xl font-bold">Review &amp; book</h1>
    <p class="mt-2 text-sm text-muted">Check your stay and rooms, then confirm your booking.</p>

    <!-- Loading -->
    <div v-if="loading" class="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]" aria-hidden="true">
      <div class="flex flex-col gap-4">
        <div v-for="n in 3" :key="n" class="h-40 animate-pulse rounded-2xl bg-line" />
      </div>
      <div class="h-80 animate-pulse rounded-2xl bg-line" />
    </div>

    <!-- Error -->
    <StatePanel
      v-else-if="loadError"
      class="mt-8"
      variant="error"
      title="Couldn't load your booking"
      message="The server didn't respond. Check your connection and try again."
      action-label="Try again"
      @action="load"
    />

    <!-- Empty draft -->
    <StatePanel
      v-else-if="lines.length === 0"
      class="mt-8"
      variant="empty"
      title="Your booking is empty"
      message="Choose your dates and add one or more rooms, then come back here to book."
      action-label="Find a room"
      @action="router.push(searchLink)"
    />

    <!-- Data -->
    <form
      v-else
      class="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_380px]"
      novalidate
      @submit.prevent="onSubmit"
    >
      <div class="flex flex-col gap-6">
        <!-- 1. Stay -->
        <fieldset class="rounded-2xl border border-line bg-white p-6" :disabled="submitting">
          <legend class="px-1 font-semibold">1. Your stay</legend>
          <div class="grid gap-3 sm:grid-cols-3">
            <BaseInput
              id="pay-checkIn"
              v-model="draft.checkIn"
              label="Check-in"
              type="date"
              :min="today"
              :max="addDays(today, LIMITS.maxDaysAhead)"
              :error="shownStay.checkIn"
            />
            <BaseInput
              id="pay-checkOut"
              v-model="draft.checkOut"
              label="Check-out"
              type="date"
              :min="draft.checkIn ? addDays(draft.checkIn, 1) : today"
              :error="shownStay.checkOut"
            />
            <div>
              <label for="pay-guests" class="mb-1 block text-xs font-medium text-muted">
                Guests
              </label>
              <select
                id="pay-guests"
                v-model.number="draft.guests"
                class="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100"
              >
                <option v-for="n in LIMITS.maxGuests" :key="n" :value="n">
                  {{ plural(n, 'guest') }}
                </option>
              </select>
            </div>
          </div>
          <div class="mt-3">
            <label for="pay-request" class="mb-1 block text-xs font-medium text-muted">
              Special request (optional)
            </label>
            <textarea
              id="pay-request"
              v-model="draft.specialRequest"
              rows="2"
              placeholder="e.g. Late arrival around 22:00, rooms next to each other"
              class="w-full resize-none rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2"
              :class="
                requestError
                  ? 'border-danger bg-red-50 focus:ring-red-200'
                  : 'border-line bg-surface focus:border-primary focus:ring-blue-100'
              "
            />
            <p class="mt-1 text-xs" :class="requestError ? 'text-danger' : 'text-muted'">
              {{ requestError ?? `${draft.specialRequest.length}/${LIMITS.maxRequestLength}` }}
            </p>
          </div>
        </fieldset>

        <!-- 2. Rooms -->
        <fieldset class="rounded-2xl border border-line bg-white p-6" :disabled="submitting">
          <legend class="px-1 font-semibold">2. Rooms</legend>
          <ul class="flex flex-col divide-y divide-line">
            <li
              v-for="line in lines"
              :key="line.roomTypeId"
              class="flex flex-wrap items-center gap-4 py-3 first:pt-0"
            >
              <img
                v-if="line.type.photos[0]"
                :src="line.type.photos[0]"
                :alt="line.type.name"
                class="h-14 w-20 rounded-lg object-cover"
              />
              <div v-else class="h-14 w-20 rounded-lg bg-linear-to-br from-sky-100 to-indigo-200" />
              <div class="min-w-40 flex-1">
                <p class="font-semibold">{{ line.type.name }}</p>
                <p class="text-xs text-muted">
                  {{ formatUsd(line.type.priceUsd) }} / night · up to
                  {{ plural(line.type.capacity, 'guest') }} per room
                </p>
                <p
                  v-if="shortTypes.includes(line.roomTypeId)"
                  class="mt-1 text-xs font-medium text-danger"
                >
                  Only {{ plural(freeOf(line.roomTypeId), 'room') }} free for these dates.
                </p>
              </div>
              <div
                class="flex items-center gap-2"
                role="group"
                :aria-label="`Rooms of ${line.type.name}`"
              >
                <button
                  type="button"
                  class="grid size-8 place-items-center rounded-lg border border-line hover:bg-surface"
                  :aria-label="`One less ${line.type.name}`"
                  @click="draft.setQuantity(line.roomTypeId, line.quantity - 1)"
                >
                  −
                </button>
                <span class="w-6 text-center text-sm font-semibold">{{ line.quantity }}</span>
                <button
                  type="button"
                  class="grid size-8 place-items-center rounded-lg border border-line hover:bg-surface disabled:opacity-40"
                  :aria-label="`One more ${line.type.name}`"
                  :disabled="
                    draft.roomCount >= LIMITS.maxRoomsPerBooking ||
                    (availability === 'ready' && line.quantity >= freeOf(line.roomTypeId))
                  "
                  @click="draft.setQuantity(line.roomTypeId, line.quantity + 1)"
                >
                  +
                </button>
              </div>
              <p class="w-20 text-right text-sm font-semibold">
                {{ nights ? formatUsd(line.type.priceUsd * line.quantity * nights) : '—' }}
              </p>
            </li>
          </ul>
          <p v-if="roomsError" role="alert" class="mt-3 text-sm text-danger">{{ roomsError }}</p>
          <p v-if="availability === 'checking'" class="mt-3 text-xs text-muted">
            Checking availability…
          </p>
          <p v-else-if="availability === 'error'" class="mt-3 text-xs text-danger">
            Couldn't check availability.
            <button type="button" class="font-semibold underline" @click="checkAvailability">
              Try again
            </button>
          </p>
          <RouterLink
            :to="searchLink"
            class="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
          >
            + Add another room type
          </RouterLink>
        </fieldset>
      </div>

      <!-- Summary -->
      <aside
        class="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-24"
      >
        <h2 class="font-semibold">Booking summary</h2>
        <p class="text-sm text-muted">
          <template v-if="stayValid">
            {{ formatDate(draft.checkIn) }} → {{ formatDate(draft.checkOut) }} ·
            {{ plural(nights, 'night') }}
          </template>
          <template v-else>Choose valid dates</template>
          · {{ plural(draft.guests, 'guest') }}
        </p>

        <ul class="flex flex-col gap-2 border-y border-line py-4 text-sm">
          <li v-for="line in lines" :key="line.roomTypeId" class="flex justify-between gap-3">
            <span class="text-muted">{{ line.quantity }} × {{ line.type.name }}</span>
            <span>{{ nights ? formatUsd(line.type.priceUsd * line.quantity * nights) : '—' }}</span>
          </li>
          <li class="flex justify-between gap-3">
            <span class="text-muted">Extras (added at the desk)</span>
            <span>$0</span>
          </li>
        </ul>

        <div class="flex items-start justify-between">
          <span class="font-semibold">Total</span>
          <div class="text-right">
            <p class="text-xl font-bold">{{ nights ? formatUsd(totalUsd) : '—' }}</p>
            <p v-if="nights" class="text-xs text-muted">{{ formatKhr(totalKhr) }}</p>
          </div>
        </div>

        <p v-if="submitError" role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
          {{ submitError }}
        </p>
        <p
          v-else-if="submitted && !canSubmit"
          role="alert"
          class="rounded-lg bg-red-50 p-3 text-sm text-danger"
        >
          Fix the fields marked in red first.
        </p>

        <button
          type="submit"
          class="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="submitting || availability === 'checking'"
        >
          {{ submitting ? 'Booking…' : 'Confirm booking' }}
        </button>

        <p class="text-xs text-muted">
          Your booking stays <strong>Pending</strong> until the hotel confirms it. You pay at the
          front desk. Free cancellation until the day before check-in.
        </p>
      </aside>
    </form>
  </section>
</template>
