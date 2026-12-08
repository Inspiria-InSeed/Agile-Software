import 'dotenv/config';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import {
  HttpExceptionFilter,
} from './common/filters/http-exception.filter';
import {
  isRegistrationEnabled,
} from './config/registration-activation.config';
import {
  isLoginEnabled,
  getLoginAllowedOrigins,
} from './config/login-activation.config';

async function bootstrap() {
  const registrationEnabled =
    isRegistrationEnabled();

  const loginEnabled =
    isLoginEnabled();

  const app = await NestFactory.create(
    AppModule.forRoot(),
  );

  app.setGlobalPrefix('api');

  app.enableShutdownHooks();

  if (loginEnabled) {
    app.enableCors({
      origin: getLoginAllowedOrigins(),
      credentials: true,
    });
  } else {
    app.enableCors({
      origin: (process.env.CORS_ORIGINS ?? '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    });
  }

  app.useGlobalFilters(
    new HttpExceptionFilter(),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerBuilder =
    new DocumentBuilder()
      .setTitle('Agile Software API')
      .setDescription(
        'API documentation for Agile Software',
      )
      .setVersion('1.0');

  if (loginEnabled) {
    swaggerBuilder.addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      'access-token',
    );
  }

  const swaggerDocument =
    SwaggerModule.createDocument(
      app,
      swaggerBuilder.build(),
    );

  SwaggerModule.setup(
    'api/docs',
    app,
    swaggerDocument,
  );

  const port = process.env.PORT ?? 3000;

  if (registrationEnabled || loginEnabled) {
    await app.listen(port, '127.0.0.1');
  } else {
    await app.listen(port);
  }
}

void bootstrap();