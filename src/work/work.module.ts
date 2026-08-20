import { Module } from '@nestjs/common';
import { WorkItemsController } from './work-items.controller';
import { KanbanCardsController } from './kanban-cards.controller';
import { WorkItemsService } from './work-items.service';
import { KanbanCardsService } from './kanban-cards.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { PpmProjectsModule } from '../ppm-projects/ppm-projects.module';

@Module({
  imports: [AuthModule, UsersModule, PpmProjectsModule],
  controllers: [WorkItemsController, KanbanCardsController],
  providers: [WorkItemsService, KanbanCardsService],
  exports: [WorkItemsService, KanbanCardsService],
})
export class WorkModule {}
