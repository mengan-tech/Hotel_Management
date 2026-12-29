import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

type Raw = { value: unknown };
const trim = ({ value }: Raw) =>
  typeof value === 'string' ? value.trim() : value;
const lowerTrim = ({ value }: Raw) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const digitsOnly = ({ value }: Raw) =>
  typeof value === 'string' ? value.replace(/[\s-]/g, '') : value;

export class RegisterDto {
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @Transform(lowerTrim) // "Mengan@Example.com " and "mengan@example.com" are the same account
  @IsEmail()
  @MaxLength(120)
  email!: string;

  @Transform(digitsOnly) // "012 345 678" -> "012345678"
  @Matches(/^0\d{8,9}$/, { message: 'phone must look like 012 345 678' })
  phone!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt only uses the first 72 bytes of a password
  password!: string;
}
