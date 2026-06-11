import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

const IS_PROD = process.env.NODE_ENV === 'production';

function assertStrongSecrets() {
  const secret = process.env.JWT_ACCESS_SECRET;
  const weak = !secret || secret.includes('change-me') || secret.length < 16;
  if (weak && IS_PROD) {
    throw new Error('JWT_ACCESS_SECRET must be set to a strong random value in production');
  }
  if (weak) new Logger('Bootstrap').warn('JWT_ACCESS_SECRET is weak — fine for dev, never for prod');
}

async function bootstrap() {
  assertStrongSecrets();
  const app = await NestFactory.create(AppModule);
  app.use(helmet({ contentSecurityPolicy: IS_PROD ? undefined : false }));
  app.setGlobalPrefix('api', { exclude: ['health', 'graphql'] });
  app.enableCors({
    origin: process.env.WEB_ORIGIN?.split(',') ?? ['http://localhost:5173'],
    credentials: true,
  });
  // request validation is per-route via ZodPipe against @smart-assets/shared schemas

  if (!IS_PROD) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Smart Assets API')
      .setDescription('Fixed asset management & tracking')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
  new Logger('Bootstrap').log(`API on http://localhost:${port} — docs at /api/docs, GraphQL at /graphql`);
}
bootstrap();
