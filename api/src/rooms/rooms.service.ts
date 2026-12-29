import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { QueryRoomDto } from './dto/query-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryRoomDto) {
    const { page, limit, roomTypeId, status } = query;
    const where: Prisma.RoomWhereInput = {
      ...(roomTypeId ? { roomTypeId } : {}),
      ...(status ? { status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        orderBy: { number: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.room.count({ where }),
    ]);

    return { data: rows, meta: { page, limit, total } };
  }

  async findOne(id: number) {
    const room = await this.prisma.room.findUnique({
      where: { id },
      include: { roomType: true },
    });
    if (!room) throw new NotFoundException(`No room ${id}`);

    return {
      ...room,
      roomType: {
        ...room.roomType,
        priceUsd: Number(room.roomType.priceUsd),
        priceKhr: Number(room.roomType.priceKhr),
      },
    };
  }

  async create(dto: CreateRoomDto) {
    await this.requireRoomType(dto.roomTypeId);

    // A duplicate room number is caught by the unique index and becomes a 409
    // through PrismaExceptionFilter (P2002).
    return this.prisma.room.create({ data: dto });
  }

  async update(id: number, dto: UpdateRoomDto) {
    await this.requireRoom(id);
    if (dto.roomTypeId) await this.requireRoomType(dto.roomTypeId);

    return this.prisma.room.update({ where: { id }, data: dto });
  }

  // A room with booking history is kept for the record; only unused rooms are deleted.
  async remove(id: number) {
    await this.requireRoom(id);

    const history = await this.prisma.bookedRoom.count({
      where: { roomId: id },
    });
    if (history > 0) {
      throw new ConflictException(
        `Room ${id} has booking history and cannot be deleted`,
      );
    }

    await this.prisma.room.delete({ where: { id } });
  }

  private async requireRoom(id: number) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException(`No room ${id}`);
    return room;
  }

  private async requireRoomType(roomTypeId: number) {
    const roomType = await this.prisma.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!roomType) throw new NotFoundException(`No room type ${roomTypeId}`);
    return roomType;
  }
}
