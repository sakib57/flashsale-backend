import { Controller, Post, Get, Body, Query } from '@nestjs/common';
import { WaitroomService } from './waitroom.service';

@Controller('waitroom')
export class WaitroomController {
  constructor(private readonly waitroomService: WaitroomService) {}

  @Post('join')
  async join(@Body() body: { storeId: string; userId: string }) {
    return this.waitroomService.joinQueue(body.storeId, body.userId);
  }

  @Post('admit')
  async admit(@Body() body: { storeId: string; batchSize: number }) {
    const tokens = await this.waitroomService.admitBatch(
      body.storeId,
      body.batchSize,
    );
    return { admitted: tokens.length, tokens };
  }

  @Get('status')
  async status(@Query('storeId') storeId: string) {
    const redis = (this.waitroomService as any).redis;
    const size = await redis.zcard(`waitroom:${storeId}`);
    return { storeId, queueSize: size };
  }

  @Post('flashsale')
  async toggleFlashSale(@Body() body: { storeId: string; active: boolean }) {
    await this.waitroomService.setFlashSale(body.storeId, body.active);
    return { storeId: body.storeId, active: body.active };
  }
}
