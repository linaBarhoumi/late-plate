import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { createCorsOriginPolicy } from './cors-origin-policy';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // En-têtes HTTP de sécurité. Quelques réglages pour que Swagger
  // (page /api/docs, en http sur localhost) continue de s'afficher.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'script-src': ["'self'", "'unsafe-inline'"],
          'style-src': ["'self'", 'https:', "'unsafe-inline'"],
          'img-src': ["'self'", 'data:', 'https:'],
          // Sinon le navigateur force https pour les fichiers de Swagger en local
          'upgrade-insecure-requests': null,
        },
      },
      // L'app mobile est une autre origine : elle doit pouvoir lire les réponses
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Production origins must be explicitly listed in CORS_ORIGIN, separated by commas.
  const allowCorsOrigin = createCorsOriginPolicy(process.env.CORS_ORIGIN);
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (
        error: Error | null,
        allowed?: boolean | string | RegExp | Array<string | RegExp>,
      ) => void,
    ) => callback(null, allowCorsOrigin(origin)),
  });

  const config = new DocumentBuilder()
    .setTitle('Late Plate API')
    .setDescription('API de la marketplace anti-gaspillage Late Plate')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
void bootstrap();
