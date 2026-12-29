import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { RoomStatus } from '@prisma/client';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  number!: string;

  @IsInt()
  @Min(0)
  @Max(50)
  floor!: number;

  @IsInt()
  @IsPositive()
  roomTypeId!: number;

  @IsOptional()
  @IsEnum(RoomStatus)
  status?: RoomStatus;
}
