import 'ioredis';

declare module 'ioredis' {
  interface RedisCommander<Context> {
    reserveStock(
      stockKey: string,
      reservationKey: string,
      quantity: string,
      reservationId: string,
      ttlSeconds: string,
    ): Promise<number>;
  }
}
