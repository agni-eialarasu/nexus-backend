import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProjectsModule } from './projects/projects.module';
import { TasksModule } from './tasks/tasks.module';
import { JellyfishModule } from './integrations/jellyfish/jellyfish.module';
import { JiraModule } from './integrations/jira/jira.module';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { PortfoliosModule } from './portfolios/portfolios.module';
import { DashboardsModule } from './dashboards/dashboards.module';
import { FinancialsModule } from './financials/financials.module';
import { RaidModule } from './raid/raid.module';
import { RequestsModule } from './requests/requests.module';
import { OkrsModule } from './okrs/okrs.module';
import { ResourcesModule } from './resources/resources.module';
import { RoadmapsModule } from './roadmaps/roadmaps.module';
import { StrategiesModule } from './strategies/strategies.module';
import { WorkModule } from './work/work.module';
import { TimesheetsModule } from './timesheets/timesheets.module';
import { DiscussionsModule } from './discussions/discussions.module';
import { TemplatesModule } from './templates/templates.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PpmProjectsModule } from './ppm-projects/ppm-projects.module';
import { UsersModule } from './users/users.module';
import { IntegrationsConfigModule } from './integrations-config/integrations-config.module';
import { BeaconModule } from './beacon/beacon.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    AuthModule,
    ProjectsModule,
    TasksModule,
    JellyfishModule,
    JiraModule,
    PortfoliosModule,
    DashboardsModule,
    FinancialsModule,
    RaidModule,
    RequestsModule,
    OkrsModule,
    ResourcesModule,
    RoadmapsModule,
    StrategiesModule,
    WorkModule,
    TimesheetsModule,
    DiscussionsModule,
    TemplatesModule,
    NotificationsModule,
    PpmProjectsModule,
    UsersModule,
    IntegrationsConfigModule,
    BeaconModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
