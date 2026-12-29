export type Role = 'GUEST' | 'RECEPTIONIST' | 'MANAGER'

export type RoomStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE'

export type BookingStatus =
  'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW'

export interface User {
  id: number
  name: string
  email: string
  phone: string
  role: Role
}

export interface RoomType {
  id: number
  name: string
  description: string
  bed: string
  sizeM2: number
  capacity: number
  priceUsd: number
  priceKhr: number
  features: string[]
  photos: string[]
}

/** GET /room-types/available: a room type plus how many of its rooms are free for the dates. */
export interface AvailableRoomType extends RoomType {
  freeRooms: number
}

export interface Room {
  id: number
  number: string
  floor: number
  roomTypeId: number
  status: RoomStatus
}

export interface Booking {
  id: number
  userId: number | null // null for a walk-in booking made at the front desk
  guestName?: string // walk-in only
  roomTypeId: number
  roomId: number | null
  checkIn: string
  checkOut: string
  guests: number
  status: BookingStatus
  specialRequest?: string
  totalUsd: number
  roomType?: RoomType
  room?: Room
}

export interface AvailabilityQuery {
  checkIn: string
  checkOut: string
  guests: number
}

/** One line of a booking: how many rooms of one room type. */
export interface DraftItem {
  roomTypeId: number
  quantity: number
}

// What the browser sends. No userId and no price: the API takes the guest
// from the login cookie and calculates the total from database prices.
// One booking can hold several room types, each with a quantity.
export interface CreateBookingInput {
  items: DraftItem[]
  checkIn: string
  checkOut: string
  guests: number
  specialRequest?: string
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  name: string
  email: string
  phone: string
  password: string
}

/** A list answer from the API: GET /room-types, /bookings ... */
export interface Paginated<T> {
  data: T[]
  meta: { page: number; limit: number; total: number }
}
