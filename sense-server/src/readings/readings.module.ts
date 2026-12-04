import { Module } from '@nestjs/common';
import { AnomalyEngineService } from './anomaly-engine.service';
import { IotOrJwtGuard } from './guards/iot-or-jwt.guard';
import { ReadingsController } from './readings.controller';
import { ReadingsService } from './readings.service';

@Module({
  controllers: [ReadingsController],
  providers: [ReadingsService, AnomalyEngineService, IotOrJwtGuard],
  exports: [ReadingsService, AnomalyEngineService],
})
export class ReadingsModule {}
