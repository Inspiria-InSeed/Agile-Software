/**
 * FILE GUIDE
 * Application entry point. Creates the NestJS server, enables cookies, CORS, validation,
 * error handling and Swagger, then starts listening. Authentication and registration flags
 * control the local or explicitly opted-in HTTPS demo listener.
 */

import 'dotenv/config';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { mountDemoFrontend } from './demo-frontend';
import cookieParser from 'cookie-parser';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter, } from './common/filters/http-exception.filter';
import { isRegistrationEnabled, } from './config/registration-activation.config';
import {
  isLoginEnabled,
  isPublicDemoEnabled,
  getLoginAllowedOrigins,
} from './config/login-activation.config';
import { getTrustedDemoProxies } from './config/demo-proxy.config';

// Build the application and configure the global HTTP pipeline before starting the server.
async function bootstrap() {
  const registrationEnabled = isRegistrationEnabled();
  const loginEnabled = isLoginEnabled();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot());
  if (isPublicDemoEnabled() && process.env.SERVE_AGILE_FRONTEND === 'true') {
    mountDemoFrontend(app, resolve(__dirname, '../../../frontend/Agile-software/dist'));
  }
  app.setGlobalPrefix('api');
  const trustedProxies = getTrustedDemoProxies();
  if (trustedProxies.length) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustedProxies);
  }
  // Parse the Cookie header into request.cookies, so the
  // refresh and logout endpoints can read refresh_token.
  app.use(cookieParser());
  app.enableShutdownHooks();
  if (loginEnabled || registrationEnabled) {
    app.enableCors({
      origin: getLoginAllowedOrigins(),
      credentials: true,
    });
  }
  else {
    app.enableCors({
      origin: (process.env.CORS_ORIGINS ?? '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    });
  }
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  const swaggerBuilder = new DocumentBuilder()
    .setTitle('Agile Software API')
    .setDescription('API documentation for Agile Software')
    .setVersion('1.0');
  if (loginEnabled) {
    swaggerBuilder.addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    }, 'access-token');
  }
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerBuilder.build());
  // Swagger remains local during an opt-in public demo.
  if (!isPublicDemoEnabled()) SwaggerModule.setup('api/docs', app, swaggerDocument);
  const port = process.env.PORT ?? 3000;
  if (isPublicDemoEnabled()) {
    // A private service behind the operator's TLS reverse proxy.
    await app.listen(port, '0.0.0.0');
  }
  else if (registrationEnabled || loginEnabled) {
    await app.listen(port, '127.0.0.1');
  }
  else {
    await app.listen(port);
  }
}

void bootstrap();
