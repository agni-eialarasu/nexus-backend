import { Module } from '@nestjs/common';
import { RisksController } from './risks.controller';
import { IssuesController } from './issues.controller';
import { AssumptionsController } from './assumptions.controller';
import { DependenciesController } from './dependencies.controller';
import { RisksService } from './risks.service';
import { IssuesService } from './issues.service';
import { AssumptionsService } from './assumptions.service';
import { DependenciesService } from './dependencies.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { PpmProjectsModule } from '../ppm-projects/ppm-projects.module';

@Module({
  imports: [AuthModule, UsersModule, PpmProjectsModule],
  controllers: [
    RisksController,
    IssuesController,
    AssumptionsController,
    DependenciesController,
  ],
  providers: [
    RisksService,
    IssuesService,
    AssumptionsService,
    DependenciesService,
  ],
  exports: [
    RisksService,
    IssuesService,
    AssumptionsService,
    DependenciesService,
  ],
})
export class RaidModule {}
