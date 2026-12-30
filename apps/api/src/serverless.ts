
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { isProduction } from './common/env';
import { configureApp } from './setup';

let bootstrapPromise: Promise<any> | undefined;

async function bootstrap() {
  const app = configureApp(
    await NestFactory.create<NestExpressApplication>(AppModule),
  );

  const config = app.get(ConfigService);

  if (isProduction(config)) {
    app.set(
      'trust proxy',
      Number(config.get('TRUST_PROXY_HOPS') || 1),
    );
  }

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Rently API')
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );

  SwaggerModule.setup('api/docs', app, document);

  await app.init();
console.log('[NEST ROUTES]', app
  .getHttpAdapter()
  .getInstance()
  .router?.stack
  ?.filter((layer: any) => layer.route)
  .map((layer: any) => ({
    path: layer.route.path,
    methods: layer.route.methods,
  })),
);


console.log(
  '[REGISTERED ROUTES]',
  app.getHttpAdapter().getInstance()._router?.stack
    ?.filter((layer: any) => layer.route)
    .map((layer: any) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    })),
);

  new Logger('Rently').log('NestJS serverless application initialized');

  return app.getHttpAdapter().getInstance();
}

export default async function handler(req: any, res: any) {
  bootstrapPromise ??= bootstrap();

  try {
    const expressApp = await bootstrapPromise;
    return expressApp(req, res);
  } catch (error) {
    bootstrapPromise = undefined;
    throw error;
  }
}
