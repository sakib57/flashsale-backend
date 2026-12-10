import { Module } from '@nestjs/common';
import { WaitroomService } from './waitroom.service';
import { WaitroomController } from './waitroom.controller';

@Module({
  providers: [WaitroomService],
  controllers: [WaitroomController]
})
export class WaitroomModule {}
