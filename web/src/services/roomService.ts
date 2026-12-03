import { api } from './api'
import type { AvailabilityQuery, Booking, BookingStatus, Room, RoomType } from '@/types'

// Booking with status like these block the room for the requested dates, so we cannot assign it to another booking.
const BLOCKING: BookingStatus[] = ['PENDING', 'CONFIRMED', 'CHECKED_IN']


// load all rooms and bookings from the database
async function loadRoomsAndBookings(): Promise<{ rooms: Room[]; bookings: Booking[] }> {
  const [rooms, bookings] = await Promise.all([
    api.get<Room[]>('/rooms').then((r) => r.data),
    api.get<Booking[]>('/bookings').then((r) => r.data),
  ])
  return { rooms, bookings }
}


// when loads all the bookings and rooms, this check filter that take booking_status only pending, confirmed and checked_in only
function roomIsFree(room: Room, bookings: Booking[], q: AvailabilityQuery): boolean {
  // check dates overlap
  const overlaps = (b: Booking) => b.checkIn < q.checkOut && b.checkOut > q.checkIn
  return (
    room.status !== 'MAINTENANCE' &&
    !bookings.some((b) => b.roomId === room.id && BLOCKING.includes(b.status) && overlaps(b))
  )
}

export const roomService = {
  async getRoomTypes(): Promise<RoomType[]> {
    const { data } = await api.get<RoomType[]>('/roomTypes')
    return data
  },

  async getRoomType(id: number): Promise<RoomType> {
    const { data } = await api.get<RoomType>(`/roomTypes/${id}`)
    return data
  },


  // find all room types that have at least one free room for the requested dates and number of guests
  async searchAvailable(q: AvailabilityQuery): Promise<RoomType[]> {
    const [types, { rooms, bookings }] = await Promise.all([
      roomService.getRoomTypes(),
      loadRoomsAndBookings(),
    ])
    return types.filter(
      (type) =>
        type.capacity >= q.guests &&
        rooms.some((room) => room.roomTypeId === type.id && roomIsFree(room, bookings, q)),
    )
  },

  // pick a specific room
  async findFreeRoom(roomTypeId: number, q: AvailabilityQuery): Promise<Room | null> {
    const { rooms, bookings } = await loadRoomsAndBookings()
    return rooms.find((r) => r.roomTypeId === roomTypeId && roomIsFree(r, bookings, q)) ?? null
  },
}
