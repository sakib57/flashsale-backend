import {
  Controller,
  Post,
  Body,
  ForbiddenException,
  UseGuards,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { WaitroomService } from 'src/waitroom/waitroom.service';
import { TenantRateLimitGuard } from 'src/common/guards/tenant-rate-limit.guard';

@Controller('orders')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly waitroomService: WaitroomService,
  ) {}

  //   Create order
  @Post()
  async create(
    @Body()
    body: {
      storeId: string;
      idempotencyKey: string;
      items: { variantId: string; quantity: number; price: number }[];
    },
  ) {
    return this.orderService.createOrder(body);
  }

  // Checkout with queue
  @Post('checkout')
  @UseGuards(TenantRateLimitGuard)
  async checkout(@Body() body: any) {
    const isFlashSale = await this.waitroomService.isFlashSaleActive(
      body.storeId,
    );
    if (isFlashSale) {
      if (!body.admissionToken) {
        throw new ForbiddenException(
          'Admission token required during flash sale',
        );
      }
      const valid = await this.waitroomService.verifyToken(
        body.storeId,
        body.admissionToken,
      );
      if (!valid)
        throw new ForbiddenException('Invalid or expired admission token');
    }

    const result = await this.orderService.checkout(body);
    if (isFlashSale && body.admissionToken) {
      await this.waitroomService.consumeToken(
        body.storeId,
        body.admissionToken,
      );
    }
    return result;
  }
}
