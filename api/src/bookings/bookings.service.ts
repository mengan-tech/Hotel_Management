import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma, RoomStatus } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { QueryBookingDto } from './dto/query-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';

// These statuses still hold their rooms for the booked dates.
const BLOCKING: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.CHECKED_IN,
];

// Which status may follow which. Anything else is a 409.
const ALLOWED: Record<BookingStatus, BookingStatus[]> = {
  PENDING: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  CONFIRMED: [
    BookingStatus.CHECKED_IN,
    BookingStatus.CANCELLED,
    BookingStatus.NO_SHOW,
  ],
  CHECKED_IN: [BookingStatus.CHECKED_OUT],
  CHECKED_OUT: [],
  CANCELLED: [],
  NO_SHOW: [],
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HOTEL_TIME_ZONE = 'Asia/Phnom_Penh';

// Today's date at the hotel, as "YYYY-MM-DD" (the server may run in another time zone).
const hotelToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TIME_ZONE }).format(
    new Date(),
  );

// A @db.Date value from Prisma -> "YYYY-MM-DD"
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

const isStaff = (user: AuthUser) => user.role !== 'GUEST';
const MAX_NIGHTS = 21;
const MAX_DAYS_AHEAD = 300;

type BookingWithRelations = Prisma.BookingGetPayload<{
  include: {
    items: { include: { roomType: true; room: true } };
    invoice: true;
  };
}>;

const INCLUDE = {
  items: { include: { roomType: true, room: true } },
  invoice: true,
} as const;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryBookingDto, user: AuthUser) {
    const { page, limit, status } = query;
    // A guest only ever sees their own bookings, whatever ?userId= says.
    const userId = isStaff(user) ? query.userId : user.id;
    const where: Prisma.BookingWhereInput = {
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: { checkIn: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: INCLUDE,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toJson(row)),
      meta: { page, limit, total },
    };
  }

  async findOne(id: number, user: AuthUser) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!booking) throw new NotFoundException(`No booking ${id}`);
    this.checkOwner(booking, user);
    return this.toJson(booking);
  }

  async create(body: CreateBookingDto, user: AuthUser) {
    // IDOR fix: a guest books for THEMSELVES. The user id comes from the login
    // cookie, never from the request body (otherwise "userId": 2 books for someone else).
    if (
      !isStaff(user) &&
      (body.userId ?? body.guestName ?? body.guestPhone) !== undefined
    ) {
      throw new BadRequestException(
        'Guests book for themselves: do not send userId, guestName or guestPhone',
      );
    }
    const dto: CreateBookingDto = isStaff(user)
      ? body
      : { ...body, userId: user.id };

    const { checkIn, checkOut, nights } = this.checkDates(dto);
    await this.checkGuest(dto);

    const booking = await this.prisma.$transaction(async (tx) => {
      const lines: {
        roomId: number;
        roomTypeId: number;
        priceUsd: number;
        priceKhr: number;
      }[] = [];
      let capacity = 0; // how many guests the chosen rooms can hold

      for (const item of dto.items) {
        const roomType = await tx.roomType.findUnique({
          where: { id: item.roomTypeId },
        });
        if (!roomType)
          throw new NotFoundException(`No room type ${item.roomTypeId}`);
        if (!roomType.active) {
          throw new ConflictException(
            `Room type ${item.roomTypeId} is not bookable`,
          );
        }

        capacity += roomType.capacity * item.quantity;

        const rooms = await this.pickFreeRooms(
          tx,
          roomType.id,
          item.quantity,
          checkIn,
          checkOut,
        );
        for (const room of rooms) {
          lines.push({
            roomId: room.id,
            roomTypeId: roomType.id,
            priceUsd: Number(roomType.priceUsd),
            priceKhr: Number(roomType.priceKhr),
          });
        }
      }

      if (dto.guests > capacity) {
        throw new BadRequestException(
          `${dto.guests} guests do not fit: these rooms hold at most ${capacity}`,
        );
      }

      const perNightUsd = lines.reduce((sum, line) => sum + line.priceUsd, 0);
      const perNightKhr = lines.reduce((sum, line) => sum + line.priceKhr, 0);

      return tx.booking.create({
        data: {
          userId: dto.userId ?? null,
          guestName: dto.guestName ?? null,
          guestPhone: dto.guestPhone ?? null,
          checkIn,
          checkOut,
          guests: dto.guests,
          specialRequest: dto.specialRequest ?? null,
          status: BookingStatus.PENDING,
          totalUsd: this.money(perNightUsd * nights),
          totalKhr: this.money(perNightKhr * nights),
          items: { create: lines },
        },
        include: INCLUDE,
      });
    });

    return this.toJson(booking);
  }

  async update(id: number, dto: UpdateBookingDto, user: AuthUser) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!booking) throw new NotFoundException(`No booking ${id}`);
    this.checkOwner(booking, user);

    // A guest may only cancel (or edit the special request), and only before the check-in date.
    if (!isStaff(user)) {
      if (dto.status !== undefined && dto.status !== BookingStatus.CANCELLED) {
        throw new ForbiddenException('Guests can only cancel a booking');
      }
      if (dateOnly(booking.checkIn) <= hotelToday()) {
        throw new ConflictException(
          'A booking can only be changed before the check-in date',
        );
      }
    }

    const statusChanged =
      dto.status !== undefined && dto.status !== booking.status;
    if (statusChanged && !ALLOWED[booking.status].includes(dto.status!)) {
      throw new ConflictException(
        `Cannot change status from ${booking.status} to ${dto.status}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id },
        data: {
          status: dto.status ?? undefined,
          specialRequest: dto.specialRequest ?? undefined,
        },
        include: INCLUDE,
      });

      // The front desk moves the physical rooms along with the booking.
      const roomIds = booking.items
        .map((item) => item.roomId)
        .filter((roomId): roomId is number => roomId !== null);

      if (statusChanged && roomIds.length > 0) {
        if (dto.status === BookingStatus.CHECKED_IN) {
          await tx.room.updateMany({
            where: { id: { in: roomIds } },
            data: { status: RoomStatus.OCCUPIED },
          });
        } else if (dto.status === BookingStatus.CHECKED_OUT) {
          await tx.room.updateMany({
            where: { id: { in: roomIds } },
            data: { status: RoomStatus.CLEANING },
          });
        } else if (dto.status === BookingStatus.CANCELLED) {
          await tx.room.updateMany({
            where: { id: { in: roomIds }, status: RoomStatus.OCCUPIED },
            data: { status: RoomStatus.AVAILABLE },
          });
        }
      }

      return result;
    });

    return this.toJson(updated);
  }

  // Only managers reach this (@Roles('MANAGER') in the controller), so no user check here.
  async remove(id: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: { invoice: true },
    });
    if (!booking) throw new NotFoundException(`No booking ${id}`);

    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.CANCELLED
    ) {
      throw new ConflictException(
        `Booking ${id} is ${booking.status} and cannot be deleted`,
      );
    }
    if (booking.invoice) {
      throw new ConflictException(
        `Booking ${id} has an invoice and cannot be deleted`,
      );
    }

    await this.prisma.booking.delete({ where: { id } });
  }

  // Ownership check: staff may see every booking, a guest only their own.
  // (403 rather than 404 to match docs/api.md; 404 would also hide that the id exists.)
  private checkOwner(booking: { userId: number | null }, user: AuthUser) {
    if (!isStaff(user) && booking.userId !== user.id) {
      throw new ForbiddenException('This is not your booking');
    }
  }

  // Rooms of this type that are not in maintenance and not held by another booking.
  private async pickFreeRooms(
    tx: Prisma.TransactionClient,
    roomTypeId: number,
    quantity: number,
    checkIn: Date,
    checkOut: Date,
  ) {
    const rooms = await tx.room.findMany({
      where: { roomTypeId, status: { not: RoomStatus.MAINTENANCE } },
      orderBy: { id: 'asc' },
    });
    if (rooms.length === 0)
      throw new ConflictException(`No rooms of type ${roomTypeId}`);

    const takenRows = await tx.bookedRoom.findMany({
      where: {
        roomId: { in: rooms.map((room) => room.id) },
        booking: {
          status: { in: BLOCKING },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
        },
      },
      select: { roomId: true },
    });

    const taken = new Set(takenRows.map((row) => row.roomId));
    const free = rooms.filter((room) => !taken.has(room.id));

    if (free.length < quantity) {
      throw new ConflictException(
        `Not enough free rooms of type ${roomTypeId} for these dates`,
      );
    }

    return free.slice(0, quantity);
  }

  private checkDates(dto: CreateBookingDto) {
    const checkIn = new Date(dto.checkIn);
    const checkOut = new Date(dto.checkOut);
    if (dto.checkIn.slice(0, 10) < hotelToday()) {
      throw new BadRequestException('checkIn cannot be in the past');
    }
    if (checkIn >= checkOut)
      throw new BadRequestException('checkOut must be after checkIn');

    const nights = Math.round(
      (checkOut.getTime() - checkIn.getTime()) / MS_PER_DAY,
    );
    if (nights > MAX_NIGHTS) {
      throw new BadRequestException(
        `A stay can be at most ${MAX_NIGHTS} nights`,
      );
    }

    const furthest = new Date();
    furthest.setUTCDate(furthest.getUTCDate() + MAX_DAYS_AHEAD);
    if (checkIn > furthest) {
      throw new BadRequestException(
        `A booking can be made at most ${MAX_DAYS_AHEAD} days ahead`,
      );
    }

    return { checkIn, checkOut, nights };
  }

  private async checkGuest(dto: CreateBookingDto) {
    const walkIn = Boolean(dto.guestName && dto.guestPhone);
    if (dto.userId && walkIn) {
      throw new BadRequestException(
        'Send either userId or guestName and guestPhone, not both',
      );
    }
    if (!dto.userId && !walkIn) {
      throw new BadRequestException(
        'Send either userId or guestName and guestPhone',
      );
    }

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: dto.userId },
      });
      if (!user) throw new NotFoundException(`No user ${dto.userId}`);
    }
  }

  private money(value: number) {
    return Math.round(value * 100) / 100;
  }

  // Prisma returns money as Decimal; JSON should carry numbers.
  private toJson(booking: BookingWithRelations) {
    return {
      ...booking,
      totalUsd: Number(booking.totalUsd),
      totalKhr: Number(booking.totalKhr),
      items: booking.items.map((item) => ({
        ...item,
        priceUsd: Number(item.priceUsd),
        priceKhr: Number(item.priceKhr),
        roomType: {
          ...item.roomType,
          priceUsd: Number(item.roomType.priceUsd),
          priceKhr: Number(item.roomType.priceKhr),
        },
      })),
      invoice: booking.invoice
        ? {
            ...booking.invoice,
            roomTotal: Number(booking.invoice.roomTotal),
            extrasTotal: Number(booking.invoice.extrasTotal),
            total: Number(booking.invoice.total),
          }
        : null,
    };
  }
}
