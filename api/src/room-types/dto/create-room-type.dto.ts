import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRoomTypeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  bed!: string;

  @IsInt()
  @Min(1)
  sizeM2!: number;

  @IsInt()
  @Min(1)
  @Max(20)
  capacity!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  priceUsd!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  priceKhr!: number;

  @IsArray()
  @IsString({ each: true })
  features!: string[];

  @IsArray()
  @IsString({ each: true })
  photos!: string[];
}
