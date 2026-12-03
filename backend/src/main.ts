import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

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

  // Origines autorisées : localhost en développement, les origines de l'app
  // mobile (Capacitor / Ionic), et celles listées dans CORS_ORIGIN
  // (séparées par des virgules) pour la production.
  const extraOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.enableCors({
    origin: [
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
      'http://localhost',
      'https://localhost',
      'capacitor://localhost',
      'ionic://localhost',
      ...extraOrigins,
    ],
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