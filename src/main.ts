import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [process.env.RABBITMQ_URL || 'amqp://localhost:5672'],
      queue: 'order_queue',
      queueOptions: { durable: true },
      prefetchCount: 10,
      isGlobalPrefetchCount: true,
      noAck: false,
    },
  });
  await app.startAllMicroservices();
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Pod listening on port ${port}`);
}
bootstrap();
