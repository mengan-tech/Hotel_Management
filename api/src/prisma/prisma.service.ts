import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

// One PrismaClient instance for the whole app. Prisma connects on the first
// query, so a wrong DATABASE_URL shows up as P1001 on the request, not at boot.
@Injectable()
export class PrismaService extends PrismaClient {}
