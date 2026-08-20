import { Module } from '@nestjs/common';
import { ResourceAssignmentsController } from './resource-assignments.controller';
import { CapacityPlansController } from './capacity-plans.controller';
import { ResourceAssignmentsService } from './resource-assignments.service';
import { CapacityPlansService } from './capacity-plans.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { PpmProjectsModule } from '../ppm-projects/ppm-projects.module';

@Module({
  imports: [AuthModule, UsersModule, PpmProjectsModule],
  controllers: [ResourceAssignmentsController, CapacityPlansController],
  providers: [ResourceAssignmentsService, CapacityPlansService],
  exports: [ResourceAssignmentsService, CapacityPlansService],
})
export class ResourcesModule {}
