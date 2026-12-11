import { Inject, Injectable, ForbiddenException } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

@Injectable()
export class WaitroomService {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async joinQueue(
    storeId: string,
    userId: string,
  ): Promise<{ position: number; token?: string }> {
    const queueKey = `waitroom:${storeId}`;
    const score = Date.now();

    await this.redis.zadd(queueKey, 'NX', score, userId);

    const position = await this.redis.zrank(queueKey, userId);
    return { position: position ?? -1 };
  }

  async admitBatch(
    storeId: string,
    batchSize: number,
    tokenTtlSeconds = 120,
  ): Promise<string[]> {
    const queueKey = `waitroom:${storeId}`;
    const users = await this.redis.zrange(queueKey, 0, batchSize - 1);
    if (users.length === 0) return [];

    const admitted: string[] = [];
    for (const userId of users) {
      const token = randomUUID();
      await this.redis.set(
        `admission:${storeId}:${token}`,
        userId,
        'EX',
        tokenTtlSeconds,
      );
      admitted.push(token);
      await this.redis.zrem(queueKey, userId);
    }
    return admitted;
  }

  // verify token before checkout
  async verifyToken(storeId: string, token: string): Promise<boolean> {
    const userId = await this.redis.get(`admission:${storeId}:${token}`);
    return !!userId;
  }

  // (one-time use)
  async consumeToken(storeId: string, token: string): Promise<void> {
    await this.redis.del(`admission:${storeId}:${token}`);
  }

  async setFlashSale(storeId: string, active: boolean) {
    if (active) await this.redis.set(`flashsale:${storeId}`, '1');
    else await this.redis.del(`flashsale:${storeId}`);
  }

  async isFlashSaleActive(storeId: string): Promise<boolean> {
    return (await this.redis.exists(`flashsale:${storeId}`)) === 1;
  }
}
