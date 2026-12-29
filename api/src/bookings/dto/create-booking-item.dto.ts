import { IsInt, IsPositive, Max } from 'class-validator';

export class CreateBookingItemDto {
  @IsInt()
  @IsPositive()
  roomTypeId!: number;

  @IsInt()
  @IsPositive()
  @Max(5)
  quantity!: number;
}
