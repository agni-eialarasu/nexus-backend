import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { IntegrationsConfigController } from './integrations-config.controller';
import { IntegrationsConfigService } from './integrations-config.service';

@Module({
  imports: [PrismaModule, ConfigModule],
  controllers: [IntegrationsConfigController],
  providers: [IntegrationsConfigService],
  exports: [IntegrationsConfigService],
})
export class IntegrationsConfigModule {}


