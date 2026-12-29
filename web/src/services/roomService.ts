import { api } from './api'
import type { AvailabilityQuery, AvailableRoomType, Paginated, RoomType } from '@/types'

export const roomService = {
  /** GET /room-types (the API pages its lists; 100 is its maximum page size). */
  async getRoomTypes(): Promise<RoomType[]> {
    const { data } = await api.get<Paginated<RoomType>>('/room-types', {
      params: { limit: 100 },
    })
    return data.data
  },

  async getRoomType(id: number): Promise<RoomType> {
    const { data } = await api.get<RoomType>(`/room-types/${id}`)
    return data
  },

  /**
   * Room types with at least one room free for EVERY night, with how many are free.
   * The SERVER checks availability (GET /room-types/available).
   *
   * The API counts the capacity of all free rooms together, because one booking
   * can mix several rooms: it returns [] when they cannot host the whole group.
   */
  async searchAvailable(q: AvailabilityQuery): Promise<AvailableRoomType[]> {
    // Send ONLY these 3 fields: the API rejects unknown ones (forbidNonWhitelisted -> 400)
    const params = { checkIn: q.checkIn, checkOut: q.checkOut, guests: q.guests }
    const { data } = await api.get<AvailableRoomType[]>('/room-types/available', { params })
    return data
  },

  /**
   * Free rooms per room type for these dates: roomTypeId -> count (checkout page).
   * Asks with 1 guest so the API returns every free room; whether the chosen
   * rooms fit the group is checked separately (validateRooms).
   */
  async countFreeRooms(q: Pick<AvailabilityQuery, 'checkIn' | 'checkOut'>): Promise<Map<number, number>> {
    const types = await roomService.searchAvailable({ ...q, guests: 1 })
    return new Map(types.map((type) => [type.id, type.freeRooms]))
  },

  /**
   * Is one room of this type free for these dates, and big enough for the group?
   * (live check in the booking card, which books ONE room)
   */
  async isAvailable(roomTypeId: number, q: AvailabilityQuery): Promise<boolean> {
    const types = await roomService.searchAvailable(q)
    return types.some((type) => type.id === roomTypeId && type.capacity >= q.guests)
  },
}
