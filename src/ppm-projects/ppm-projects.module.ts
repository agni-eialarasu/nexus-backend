import { Module } from '@nestjs/common';
import { PpmProjectsController } from './ppm-projects.controller';
import { PpmProjectsService } from './ppm-projects.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [PpmProjectsController],
  providers: [PpmProjectsService],
  exports: [PpmProjectsService],
})
export class PpmProjectsModule {}


