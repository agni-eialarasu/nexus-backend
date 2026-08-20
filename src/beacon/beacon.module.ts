import { Module } from '@nestjs/common';
import { BeaconController } from './beacon.controller';
import { BeaconService } from './beacon.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [BeaconController],
  providers: [BeaconService],
  exports: [BeaconService],
})
export class BeaconModule {}
