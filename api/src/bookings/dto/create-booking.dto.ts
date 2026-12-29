import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateBookingItemDto } from './create-booking-item.dto';

export class CreateBookingDto {
  // Either a registered guest...
  @IsOptional()
  @IsInt()
  @IsPositive()
  userId?: number;

  // ...or a walk-in taken at the front desk.
  @IsOptional()
  @IsString()
  @MaxLength(80)
  guestName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  guestPhone?: string;

  @IsDateString()
  checkIn!: string;

  @IsDateString()
  checkOut!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  guests!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  specialRequest?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateBookingItemDto)
  items!: CreateBookingItemDto[];
}
