import { api, apiStatus } from './api'
import type { Booking, BookingStatus, CreateBookingInput, Paginated, Room, RoomType } from '@/types'

/** Thrown when no room of the type is free (the API answers 409 Conflict). */
export class NoRoomAvailableError extends Error {
  constructor() {
    super('No room of this type is free for these dates')
    this.name = 'NoRoomAvailableError'
  }
}

// ---------- What the API really sends ----------
// One booking can hold several rooms ("items"), and dates are full ISO strings.
export interface ApiBooking {
  id: number
  userId: number | null
  guestName: string | null
  checkIn: string // "2026-12-24T00:00:00.000Z"
  checkOut: string
  guests: number
  status: BookingStatus
  specialRequest: string | null
  totalUsd: number
  items: { roomTypeId: number; roomId: number | null; roomType: RoomType; room: Room | null }[]
}

// ---------- ...turned into the shape our pages already use ----------
// Our UI books ONE room, so the first item is the room of the booking.
// This is the only place that knows the API's shape: if the API changes, only this changes.
export function toBooking(api: ApiBooking): Booking {
  const item = api.items[0]
  return {
    id: api.id,
    userId: api.userId,
    guestName: api.guestName ?? undefined,
    roomTypeId: item?.roomTypeId ?? 0,
    roomId: item?.roomId ?? null,
    checkIn: api.checkIn.slice(0, 10), // "YYYY-MM-DD"
    checkOut: api.checkOut.slice(0, 10),
    guests: api.guests,
    status: api.status,
    specialRequest: api.specialRequest ?? undefined,
    totalUsd: api.totalUsd,
    roomType: item?.roomType,
    room: item?.room ?? undefined,
  }
}

export const bookingService = {
  /** A guest gets only their OWN bookings: the server decides from the login cookie. */
  async getMyBookings(): Promise<Booking[]> {
    const { data } = await api.get<Paginated<ApiBooking>>('/bookings', { params: { limit: 100 } })
    return data.data.map(toBooking)
  },

  /** Staff only: every booking, optionally one status. */
  async getAllBookings(status?: BookingStatus): Promise<Booking[]> {
    const { data } = await api.get<Paginated<ApiBooking>>('/bookings', {
      params: { limit: 100, status },
    })
    return data.data.map(toBooking)
  },

  /** No userId and no price: the API takes the guest from the cookie and calculates the total. */
  async createBooking(input: CreateBookingInput): Promise<Booking> {
    try {
      const { data } = await api.post<ApiBooking>('/bookings', {
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        guests: input.guests,
        specialRequest: input.specialRequest,
        items: input.items.map((i) => ({ roomTypeId: i.roomTypeId, quantity: i.quantity })),
      })
      return toBooking(data)
    } catch (e) {
      if (apiStatus(e) === 409) throw new NoRoomAvailableError()
      throw e
    }
  },

  async cancelBooking(id: number): Promise<Booking> {
    return bookingService.setStatus(id, 'CANCELLED')
  },

  /** PATCH /bookings/:id { status } (the API refuses changes that are not allowed: 403/409). */
  async setStatus(id: number, status: BookingStatus): Promise<Booking> {
    const { data } = await api.patch<ApiBooking>(`/bookings/${id}`, { status })
    return toBooking(data)
  },
}
