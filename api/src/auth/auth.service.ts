import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_FIELDS } from '../users/users.service';
import type { JwtPayload } from './auth-user';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const BCRYPT_ROUNDS = 10;

// Used when the email does not exist, so bcrypt still runs and a wrong email
// takes as long as a wrong password. Otherwise the response time would tell
// an attacker which emails have an account.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** Creates a GUEST account and logs it in. Staff accounts are created by the manager. */
  async register(dto: RegisterDto) {
    const taken = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (taken) throw new ConflictException('This email is already registered');

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: 'GUEST', // never taken from the request: nobody can register as MANAGER
      },
      select: PUBLIC_FIELDS, // the hash never leaves the server
    });

    return { user, token: await this.signToken(user.id, user.role) };
  }

  /** Same error for "no such email" and "wrong password". */
  async login(dto: LoginDto) {
    const found = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    const passwordOk = await bcrypt.compare(
      dto.password,
      found?.passwordHash ?? DUMMY_HASH,
    );

    if (!found || !passwordOk) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user = {
      id: found.id,
      name: found.name,
      email: found.email,
      phone: found.phone,
      role: found.role,
      createdAt: found.createdAt,
    };
    return { user, token: await this.signToken(found.id, found.role) };
  }

  /** The logged-in user, read fresh from the database. */
  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_FIELDS,
    });
    if (!user) throw new UnauthorizedException('Please log in'); // account was deleted
    return user;
  }

  private signToken(id: number, role: JwtPayload['role']) {
    const payload: JwtPayload = { sub: id, role };
    return this.jwt.signAsync(payload);
  }
}
