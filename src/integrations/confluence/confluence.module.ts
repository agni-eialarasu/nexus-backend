import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfluenceService } from './confluence.service';
import { ConfluenceController } from './confluence.controller';

@Module({
  imports: [HttpModule],
  controllers: [ConfluenceController],
  providers: [ConfluenceService],
  exports: [ConfluenceService],
})
export class ConfluenceModule {}
