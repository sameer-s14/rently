import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { isProduction } from './common/env';
import { configureApp } from './setup';

async function main() {
  const app = configureApp(await NestFactory.create<NestExpressApplication>(AppModule));
  const config = app.get(ConfigService);
  app.enableShutdownHooks();
  // One proxy hop in production, so rate limits see the visitor and not the load balancer.
  if (isProduction(config)) app.set('trust proxy', 1);
  const doc = new DocumentBuilder().setTitle('Rently API').setVersion('1.0').addBearerAuth()
    .setDescription('Rental marketplace API. Sign in with `POST /api/auth/demo` or `/api/auth/login`, then use **Authorize** with the returned `accessToken`. Errors look like `{ statusCode, message, code? }`, where `message` is a list for validation errors. All payments, deposits, identity checks and signatures are simulated.').build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, doc));
  const port = Number(config.get('PORT'));
  await app.listen(port);
  new Logger('Rently').log(`API http://localhost:${port}/api   Docs http://localhost:${port}/api/docs`);
}
void main();
