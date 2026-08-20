import { Module } from '@nestjs/common';
import { ObjectivesController } from './objectives.controller';
import { KeyResultsController } from './key-results.controller';
import { ObjectivesService } from './objectives.service';
import { KeyResultsService } from './key-results.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [ObjectivesController, KeyResultsController],
  providers: [ObjectivesService, KeyResultsService],
  exports: [ObjectivesService, KeyResultsService],
})
export class OkrsModule {}
