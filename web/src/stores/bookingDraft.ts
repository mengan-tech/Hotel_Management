import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { DraftItem } from '@/types'
import { LIMITS } from '@/utils/validation'

// The booking the guest is putting together before paying

const STORAGE_KEY = 'hms-booking-draft'

interface Draft {
  checkIn: string
  checkOut: string
  guests: number
  specialRequest: string
  items: DraftItem[]
}

const EMPTY: Draft = { checkIn: '', checkOut: '', guests: 1, specialRequest: '', items: [] }

// when refresh the data is still there because of sessionStorage.
function load(): Draft {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY, items: [] }
    const d = JSON.parse(raw) as Partial<Draft>
    return {
      checkIn: typeof d.checkIn === 'string' ? d.checkIn : '',
      checkOut: typeof d.checkOut === 'string' ? d.checkOut : '',
      guests: Number.isInteger(d.guests) && d.guests! > 0 ? d.guests! : 1,
      specialRequest: typeof d.specialRequest === 'string' ? d.specialRequest : '',
      items: Array.isArray(d.items)
        ? d.items.filter(
            (i) =>
              Number.isInteger(i?.roomTypeId) && Number.isInteger(i?.quantity) && i.quantity > 0,
          )
        : [],
    }
  } catch {
    return { ...EMPTY, items: [] }
  }
}

export const useBookingDraftStore = defineStore('bookingDraft', () => {
  const initial = load()
  const checkIn = ref(initial.checkIn)
  const checkOut = ref(initial.checkOut)
  const guests = ref(initial.guests)
  const specialRequest = ref(initial.specialRequest)
  const items = ref<DraftItem[]>(initial.items)

  const roomCount = computed(() => items.value.reduce((sum, i) => sum + i.quantity, 0))
  const isEmpty = computed(() => roomCount.value === 0)

  const quantityOf = (roomTypeId: number) =>
    items.value.find((i) => i.roomTypeId === roomTypeId)?.quantity ?? 0

  // Rooms of other types, to check the max rooms per booking
  const roomsExcept = (roomTypeId: number) => roomCount.value - quantityOf(roomTypeId)

  function setStay(stay: { checkIn: string; checkOut: string; guests: number }) {
    checkIn.value = stay.checkIn
    checkOut.value = stay.checkOut
    guests.value = stay.guests
  }

  // quantity 0 removes the room type
  function setQuantity(roomTypeId: number, quantity: number) {
    const max = LIMITS.maxRoomsPerBooking - roomsExcept(roomTypeId)
    const q = Math.max(0, Math.min(Math.floor(quantity), max))
    const rest = items.value.filter((i) => i.roomTypeId !== roomTypeId)
    const index = items.value.findIndex((i) => i.roomTypeId === roomTypeId)
    if (q === 0) {
      items.value = rest
    } else if (index === -1) {
      items.value = [...items.value, { roomTypeId, quantity: q }]
    } else {
      items.value = items.value.map((i) =>
        i.roomTypeId === roomTypeId ? { ...i, quantity: q } : i,
      )
    }
  }

  function clear() {
    checkIn.value = ''
    checkOut.value = ''
    guests.value = 1
    specialRequest.value = ''
    items.value = []
  }

  watch(
    [checkIn, checkOut, guests, specialRequest, items],
    () => {
      try {
        const draft: Draft = {
          checkIn: checkIn.value,
          checkOut: checkOut.value,
          guests: guests.value,
          specialRequest: specialRequest.value,
          items: items.value,
        }
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
      } catch {
        // storage full or blocked: the draft is kept in memory only
      }
    },
    { deep: true },
  )

  return {
    checkIn,
    checkOut,
    guests,
    specialRequest,
    items,
    roomCount,
    isEmpty,
    quantityOf,
    roomsExcept,
    setStay,
    setQuantity,
    clear,
  }
})
