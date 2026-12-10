import { Global, Module } from '@nestjs/common';
import Redis from 'ioredis';
import * as fs from 'fs';
import * as path from 'path';

const reserveStockLua = fs.readFileSync(
  path.join(__dirname, 'scripts', 'reserve-stock.lua'),
  'utf-8',
);

const reserveStockIdempotentLua = fs.readFileSync(
  path.join(__dirname, 'scripts', 'reserve-stock-idempotent.lua'),
  'utf-8',
);

@Global()
@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        const client = new Redis(
          process.env.REDIS_URL || 'redis://localhost:6379',
        );

        client.defineCommand('reserveStock', {
          numberOfKeys: 2,
          lua: reserveStockLua,
        });

        client.defineCommand('reserveStockIdempotent', {
          numberOfKeys: 3,
          lua: reserveStockIdempotentLua,
        });

        return client;
      },
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule {}
