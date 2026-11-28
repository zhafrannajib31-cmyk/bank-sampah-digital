import { Module } from '@nestjs/common';
import { OfftakerController } from './offtaker.controller';
import { OfftakerService } from './offtaker.service';

@Module({
  controllers: [OfftakerController],
  providers: [OfftakerService],
  exports: [OfftakerService],
})
export class OfftakerModule {}
