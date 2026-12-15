import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConsoleLogger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json: true }),
  });
  app.enableCors({
    origin: /^(http:\/\/localhost:4200|http:\/\/127\.0\.0\.1:4200)$/,
  });
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
