import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { CreateRoomTypeDto } from './dto/create-room-type.dto';
import { QueryRoomTypeDto } from './dto/query-room-type.dto';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto';

// Statuses that still hold a room for their dates. CANCELLED and NO_SHOW do not.
const BLOCKING: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.CHECKED_IN,
];

type MoneyFields = { priceUsd: Prisma.Decimal; priceKhr: Prisma.Decimal };

@Injectable()
export class RoomTypesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryRoomTypeDto) {
    const { page, limit, search } = query;
    const where: Prisma.RoomTypeWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};

    const [rows, total] = await Promise.all([
      this.prisma.roomType.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.roomType.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toJson(row)),
      meta: { page, limit, total },
    };
  }

  async findOne(id: number) {
    const roomType = await this.prisma.roomType.findUnique({ where: { id } });
    if (!roomType) throw new NotFoundException(`No room type ${id}`);
    return this.toJson(roomType);
  }

  async create(dto: CreateRoomTypeDto) {
    const created = await this.prisma.roomType.create({ data: dto });
    return this.toJson(created);
  }

  async update(id: number, dto: UpdateRoomTypeDto) {
    await this.findOne(id);
    const updated = await this.prisma.roomType.update({
      where: { id },
      data: dto,
    });
    return this.toJson(updated);
  }

  // Room types are never deleted: bookings point at them, so they are deactivated.
  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.roomType.update({
      where: { id },
      data: { active: false },
    });
  }

  async findAvailable(query: AvailabilityQueryDto) {
    const checkIn = new Date(query.checkIn);
    const checkOut = new Date(query.checkOut);
    if (checkIn >= checkOut) {
      throw new BadRequestException('checkOut must be after checkIn');
    }

    const [types, blockingItems] = await Promise.all([
      this.prisma.roomType.findMany({
        where: { active: true },
        orderBy: { id: 'asc' },
        include: { rooms: { select: { id: true, status: true } } },
      }),
      this.prisma.bookedRoom.findMany({
        where: {
          roomId: { not: null },
          booking: {
            status: { in: BLOCKING },
            checkIn: { lt: checkOut },
            checkOut: { gt: checkIn },
          },
        },
        select: { roomId: true },
      }),
    ]);

    const taken = new Set(blockingItems.map((item) => item.roomId as number));

    const available = types
      .map(({ rooms, ...type }) => ({
        ...this.toJson(type as MoneyFields & typeof type),
        freeRooms: rooms.filter(
          (room) => room.status !== 'MAINTENANCE' && !taken.has(room.id),
        ).length,
      }))
      .filter((type) => type.freeRooms > 0);

    // The search only makes sense if the free rooms can host this many guests.
    const capacity = available.reduce(
      (sum, type) => sum + type.capacity * type.freeRooms,
      0,
    );
    return capacity >= query.guests ? available : [];
  }

  // Prisma returns money as Decimal; the frontend types expect numbers.
  private toJson<T extends MoneyFields>(row: T) {
    return {
      ...row,
      priceUsd: Number(row.priceUsd),
      priceKhr: Number(row.priceKhr),
    };
  }
}
