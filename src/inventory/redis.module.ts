import { Global, Module } from '@nestjs/common';
import Redis from 'ioredis';
import * as fs from 'fs';
import * as path from 'path';

const reserveStockLua = fs.readFileSync(
  path.join(__dirname, 'scripts', 'reserve-stock.lua'),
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

        return client;
      },
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule {}
