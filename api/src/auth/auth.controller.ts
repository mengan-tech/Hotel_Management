import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  AUTH_COOKIE,
  authCookieOptions,
  clearCookieOptions,
} from './auth.constants';
import type { AuthUser } from './auth-user';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

// At most 5 tries per minute per IP on register/login -> then 429 Too Many Requests.
const LIMIT = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // POST /auth/register -> 201 user, and the guest is logged in right away
  @Post('register')
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle(LIMIT)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, token } = await this.auth.register(dto);
    res.cookie(AUTH_COOKIE, token, authCookieOptions());
    return user;
  }

  // POST /auth/login -> 200 user + Set-Cookie (the token is NOT in the JSON body)
  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle(LIMIT)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, token } = await this.auth.login(dto);
    res.cookie(AUTH_COOKIE, token, authCookieOptions());
    return user;
  }

  // POST /auth/logout -> 204, the browser deletes the cookie
  // Public so an expired session can still clear its cookie.
  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE, clearCookieOptions());
  }

  // GET /auth/me -> 200 user, or 401 if not logged in
  // Vue calls this on start-up, because it cannot read the httpOnly cookie itself.
  // Protected by the global AuthGuard (not @Public()).
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
