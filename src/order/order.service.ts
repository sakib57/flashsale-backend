import { Injectable, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { InventoryService } from '../inventory/inventory.service';
import { ClientProxy } from '@nestjs/microservices';

interface CreateOrderInput {
  storeId: string;
  idempotencyKey: string;
  items: { variantId: string; quantity: number; price: number }[];
}

@Injectable()
export class OrderService {
  constructor(
    @InjectRepository(Order) private orderRepo: Repository<Order>,
    @InjectRepository(OrderItem) private orderItemRepo: Repository<OrderItem>,
    private inventoryService: InventoryService,
    private dataSource: DataSource,
    @Inject('ORDER_QUEUE') private orderQueue: ClientProxy,
  ) {}

  async createOrder(input: CreateOrderInput) {
    // 1. Idempotency Check
    const existing = await this.orderRepo.findOne({
      where: { idempotencyKey: input.idempotencyKey },
      relations: ['items'],
    });
    if (existing) {
      return { order: existing, duplicated: true };
    }

    // 2. Reserve inventory for each item
    const reservations: {
      variantId: string;
      quantity: number;
      reservationId: string;
    }[] = [];
    try {
      for (const item of input.items) {
        const reservationId = await this.inventoryService.reserve(
          input.storeId,
          item.variantId,
          item.quantity,
        );
        if (!reservationId) {
          throw new BadRequestException(
            `Insufficient stock for ${item.variantId}`,
          );
        }
        reservations.push({
          variantId: item.variantId,
          quantity: item.quantity,
          reservationId,
        });
      }

      // 3. Order with order-items store using transection
      const total = input.items.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0,
      );
      const order = await this.dataSource.transaction(async (manager) => {
        const newOrder = manager.create(Order, {
          storeId: input.storeId,
          idempotencyKey: input.idempotencyKey,
          status: 'pending',
          total,
        });
        const saved = await manager.save(newOrder);

        const items = input.items.map((i) =>
          manager.create(OrderItem, {
            storeId: input.storeId,
            orderId: saved.id,
            variantId: i.variantId,
            quantity: i.quantity,
            price: i.price,
          }),
        );
        await manager.save(items);
        return { ...saved, items };
      });

      return { order, duplicated: false };
    } catch (err) {
      // 4. Release reservation if fails
      for (const r of reservations) {
        await this.inventoryService.release(
          input.storeId,
          r.variantId,
          r.quantity,
          r.reservationId,
        );
      }
      throw err;
    }
  }

  async checkout(input: CreateOrderInput) {
    const existing = await this.orderRepo.findOne({
      where: { idempotencyKey: input.idempotencyKey },
      relations: ['items'],
    });
    if (existing) return { order: existing, duplicated: true };

    const reservations = [];
    try {
      for (const item of input.items) {
        const key = `${input.idempotencyKey}:${item.variantId}`;
        const r = await this.inventoryService.reserveWithIdempotency(
          input.storeId,
          item.variantId,
          item.quantity,
          key,
        );

        if (r.status === 'duplicate') {
          return { duplicated: true, message: 'Order already being processed' };
        }
        if (r.status === 'insufficient') {
          throw new BadRequestException(
            `Insufficient stock for ${item.variantId}`,
          );
        }
        reservations.push({ ...item, reservationId: r.reservationId! });
      }

      const total = input.items.reduce((s, i) => s + i.price * i.quantity, 0);
      this.orderQueue.emit('order.created', {
        storeId: input.storeId,
        idempotencyKey: input.idempotencyKey,
        items: input.items,
        reservations,
        total,
      });

      return { status: 'pending', message: 'Order queued for processing' };
    } catch (err) {
      for (const r of reservations) {
        await this.inventoryService.release(
          input.storeId,
          r.variantId,
          r.quantity,
          r.reservationId,
        );
      }
      throw err;
    }
  }

  async persistOrder(data: any) {
    // Idempotency check
    const existing = await this.orderRepo.findOne({
      where: { idempotencyKey: data.idempotencyKey },
    });
    if (existing) return existing;

    return this.dataSource.transaction(async (manager) => {
      const order = manager.create(Order, {
        storeId: data.storeId,
        idempotencyKey: data.idempotencyKey,
        status: 'pending',
        total: data.total,
      });
      const saved = await manager.save(order);
      const items = data.items.map((i: any) =>
        manager.create(OrderItem, {
          storeId: data.storeId,
          orderId: saved.id,
          variantId: i.variantId,
          quantity: i.quantity,
          price: i.price,
        }),
      );
      await manager.save(items);
      return saved;
    });
  }
}
