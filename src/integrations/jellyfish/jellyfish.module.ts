import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { JellyfishService } from './jellyfish.service';

@Module({
  imports: [HttpModule],
  providers: [JellyfishService],
  exports: [JellyfishService],
})
export class JellyfishModule {}
