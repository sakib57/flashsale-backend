import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { OrderService } from './order.service';

@Controller()
export class OrderWorker {
  constructor(private readonly orderService: OrderService) {}

  @MessagePattern('order.created')
  async handleOrderCreated(@Payload() data: any) {
    await this.orderService.persistOrder(data);
    console.log('Order persisted:', data.idempotencyKey);
  }
}
