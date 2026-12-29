import { describe, it, expect } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { toBooking, type ApiBooking } from '@/services/bookingService'
import { apiMessage } from '@/services/api'
import type { RoomType } from '@/types'

const deluxe = { id: 3, name: 'Deluxe Double', capacity: 2 } as RoomType

describe('toBooking (API shape -> page shape)', () => {
  it('takes the room of the first item and cuts dates to YYYY-MM-DD', () => {
    const api: ApiBooking = {
      id: 7,
      userId: 1,
      guestName: null,
      checkIn: '2027-03-10T00:00:00.000Z',
      checkOut: '2027-03-12T00:00:00.000Z',
      guests: 2,
      status: 'PENDING',
      specialRequest: null,
      totalUsd: 90,
      items: [
        {
          roomTypeId: 3,
          roomId: 9,
          roomType: deluxe,
          room: { id: 9, number: '204', floor: 2, roomTypeId: 3, status: 'AVAILABLE' },
        },
      ],
    }
    const b = toBooking(api)
    expect(b).toMatchObject({
      id: 7,
      roomTypeId: 3,
      roomId: 9,
      checkIn: '2027-03-10',
      checkOut: '2027-03-12',
    })
    expect(b.room?.number).toBe('204')
    expect(b.specialRequest).toBeUndefined()
  })
})

describe('apiMessage', () => {
  const fail = (data: unknown, status = 400) =>
    new AxiosError('x', 'ERR', undefined, undefined, {
      data,
      status,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
    })

  it('joins a list of validation messages', () => {
    expect(
      apiMessage(
        fail({ message: ['guests must not be greater than 10', 'checkIn must be a date'] }),
      ),
    ).toBe('guests must not be greater than 10 checkIn must be a date')
  })
  it('uses a single message', () => {
    expect(apiMessage(fail({ message: 'checkIn cannot be in the past' }))).toBe(
      'checkIn cannot be in the past',
    )
  })
  it('says the server is unreachable when there is no response', () => {
    expect(apiMessage(new AxiosError('Network Error'))).toContain("Couldn't reach the server")
  })
})
