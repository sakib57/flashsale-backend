import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { WaitroomService } from 'src/waitroom/waitroom.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, OrderItem]), InventoryModule],
  controllers: [OrderController],
  providers: [OrderService, WaitroomService],
})
export class OrderModule {}
