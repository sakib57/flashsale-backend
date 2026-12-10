import { Controller, Post, Body } from '@nestjs/common';
import { OrderService } from './order.service';

@Controller('orders')
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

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
  async checkout(@Body() body: any) {
    return this.orderService.checkout(body);
  }
}
