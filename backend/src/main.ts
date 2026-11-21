import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
  });

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
