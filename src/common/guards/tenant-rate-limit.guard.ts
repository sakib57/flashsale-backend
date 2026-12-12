import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class TenantRateLimitGuard implements CanActivate {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const storeId = req.headers['x-store-id'] || req.body?.storeId || 'unknown';

    const windowKey = `rl:${storeId}:${Math.floor(Date.now() / 60000)}`;
    const count = await this.redis.incr(windowKey);
    if (count === 1) await this.redis.expire(windowKey, 60);

    // 2000 req per tanent
    const LIMIT = 5;
    if (count > LIMIT) {
      throw new HttpException(
        { error: 'Tenant rate limit exceeded', storeId, limit: LIMIT },
        429,
      );
    }
    return true;
  }
}
