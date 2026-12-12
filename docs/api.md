# Hotel Management API

Base URL: `http://localhost:3000` · Interactive docs: `/api/docs` · Stack: NestJS 11 + Prisma 6 + PostgreSQL 16.

Written before the code (guideline Appendix B). Auth arrives in M3, so the "Who" column shows the rule that will be enforced then; in M2 every endpoint is open.

## Endpoints

| Method | Path | Who (M3) | Request body | Success | Errors |
|---|---|---|---|---|---|
| GET | /room-types?page=1&limit=10&search= | anyone | – | 200 `{data, meta}` | 400 |
| GET | /room-types/available?checkIn&checkOut&guests | anyone | – | 200 `(RoomType & {freeRooms})[]` | 400 |
| GET | /room-types/:id | anyone | – | 200 RoomType | 400, 404 |
| POST | /room-types | MANAGER | `{name, description, bed, sizeM2, capacity, priceUsd, priceKhr, features[], photos[]}` | 201 RoomType | 400, 401, 403, 409 |
| PATCH | /room-types/:id | MANAGER | partial of POST + `{active}` | 200 RoomType | 400, 401, 403, 404 |
| DELETE | /room-types/:id | MANAGER | – | 204 (deactivates: `active=false`) | 401, 403, 404 |
| GET | /rooms?page&limit&roomTypeId&status | anyone | – | 200 `{data, meta}` | 400 |
| GET | /rooms/:id | anyone | – | 200 Room + roomType | 400, 404 |
| POST | /rooms | MANAGER | `{number, floor, roomTypeId, status?}` | 201 Room | 400, 404, 409 |
| PATCH | /rooms/:id | MANAGER, RECEPTIONIST (status only) | partial of POST | 200 Room | 400, 404, 409 |
| DELETE | /rooms/:id | MANAGER | – | 204 | 404, 409 (room has booking history) |
| GET | /bookings?page&limit&userId&status | owner, staff | – | 200 `{data, meta}` (items + roomType + room + invoice) | 400 |
| GET | /bookings/:id | owner, staff | – | 200 Booking | 400, 404 |
| POST | /bookings | GUEST (own), RECEPTIONIST (walk-in) | `{userId? guestName? guestPhone?, checkIn, checkOut, guests, specialRequest?, items:[{roomTypeId, quantity}]}` | 201 Booking | 400, 404, 409 |
| PATCH | /bookings/:id | owner: cancel / request; staff: transitions | `{status?, specialRequest?}` | 200 Booking | 400, 403, 404, 409 |
| DELETE | /bookings/:id | owner (PENDING/CANCELLED only) | – | 204 | 403, 404, 409 (has invoice) |
| GET | /users?page&limit&role&search | staff | – | 200 `{data, meta}` (never `passwordHash`) | 400 |
| GET | /users/:id | self, staff | – | 200 User | 400, 404 |

## Error format

Every error, from every endpoint, uses Nest's shape:

```json
{ "statusCode": 400, "message": ["capacity must not be less than 1"], "error": "Bad Request" }
```

`message` is a string for business errors and an array for validation errors. Prisma errors are mapped by `PrismaExceptionFilter`: `P2002` (unique violation) → 409, `P2025` (missing record) → 404, `P2003` (foreign key) → 409.

## Success format for lists

```json
{ "data": [ { "id": 1 } ], "meta": { "page": 1, "limit": 10, "total": 57 } }
```

Defaults: `page=1`, `limit=10`, maximum `limit=100`.

## Booking status machine

```
PENDING     -> CONFIRMED | CANCELLED
CONFIRMED   -> CHECKED_IN | CANCELLED | NO_SHOW
CHECKED_IN  -> CHECKED_OUT
CHECKED_OUT -> (final)
CANCELLED   -> (final)
NO_SHOW     -> (final)
```

Any other transition returns 409. `CONFIRMED`, `PENDING` and `CHECKED_IN` hold their rooms for the booked dates; `CANCELLED`, `CHECKED_OUT` and `NO_SHOW` free them.

## Business rules enforced server-side

- `checkOut` must be after `checkIn`; a stay is at most 21 nights; a booking can be made at most 300 days ahead.
- A booking is either for a registered user (`userId`) or a walk-in (`guestName` + `guestPhone`), never both.
- Totals are computed by the server from database prices and stored per booking line (`BookedRoom.priceUsd` / `priceKhr`) as a snapshot.
- A room cannot be double-booked: an overlapping blocking booking for the same physical room makes the request fail with 409.
- Room types are deactivated, not deleted; rooms with booking history cannot be deleted.