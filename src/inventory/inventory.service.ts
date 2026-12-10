import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

@Injectable()
export class InventoryService {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  /**
   * Stock Reserve
   * @returns success ? reservationId : null
   */
  async reserve(
    storeId: string,
    variantId: string,
    quantity: number,
    ttlSeconds = 600,
  ): Promise<string | null> {
    const stockKey = `stock:${storeId}:${variantId}`;
    const reservationId = randomUUID();
    const reservationKey = `reservation:${reservationId}`;

    const result = await this.redis.reserveStock(
      stockKey,
      reservationKey,
      String(quantity),
      reservationId,
      String(ttlSeconds),
    );

    if (result === 1) {
      return reservationId;
    }
    return null;
  }

  async reserveWithIdempotency(
    storeId: string,
    variantId: string,
    quantity: number,
    idempotencyKey: string,
    ttlSeconds = 600,
  ): Promise<{
    status: 'ok' | 'duplicate' | 'insufficient';
    reservationId?: string;
  }> {
    const stockKey = `stock:${storeId}:${variantId}`;
    const reservationId = randomUUID();
    const reservationKey = `reservation:${reservationId}`;
    const idemKey = `idem:order:${storeId}:${idempotencyKey}`;

    const result = await this.redis.reserveStockIdempotent(
      stockKey,
      reservationKey,
      idemKey,
      String(quantity),
      reservationId,
      String(ttlSeconds),
    );

    if (result === 1) return { status: 'ok', reservationId };
    if (result === 2) return { status: 'duplicate' };
    return { status: 'insufficient' };
  }

  /**
   * Release reservation, return stock
   */
  async release(
    storeId: string,
    variantId: string,
    quantity: number,
    reservationId: string,
  ): Promise<void> {
    const stockKey = `stock:${storeId}:${variantId}`;
    const reservationKey = `reservation:${reservationId}`;

    // Reservationexist then release
    const exists = await this.redis.exists(reservationKey);
    if (exists) {
      await this.redis.incrby(stockKey, quantity);
      await this.redis.del(reservationKey);
    }
  }

  /**
   * Start stock
   */
  async initStock(
    storeId: string,
    variantId: string,
    quantity: number,
  ): Promise<void> {
    const stockKey = `stock:${storeId}:${variantId}`;
    await this.redis.set(stockKey, String(quantity));
  }

  /**
   * Check current stock
   */
  async getStock(storeId: string, variantId: string): Promise<number> {
    const stockKey = `stock:${storeId}:${variantId}`;
    const val = await this.redis.get(stockKey);
    return val ? parseInt(val, 10) : 0;
  }
}
