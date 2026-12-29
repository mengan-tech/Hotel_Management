import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global() means every feature module can inject PrismaService
// without importing PrismaModule itself.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
