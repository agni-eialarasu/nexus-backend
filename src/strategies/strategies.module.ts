import { Module } from '@nestjs/common';
import { StrategiesController } from './strategies.controller';
import { StrategicCategoriesController } from './strategic-categories.controller';
import { StrategiesService } from './strategies.service';
import { StrategicCategoriesService } from './strategic-categories.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [StrategiesController, StrategicCategoriesController],
  providers: [StrategiesService, StrategicCategoriesService],
  exports: [StrategiesService, StrategicCategoriesService],
})
export class StrategiesModule {}
