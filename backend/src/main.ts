
import 'dotenv/config';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { isRegistrationEnabled } from './config/registration-activation.config';

async function bootstrap() {
  const registrationEnabled =
    isRegistrationEnabled();

  const app = await NestFactory.create(
    AppModule.forRoot(),
  );

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  });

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

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Agile Software API')
    .setDescription(
      'API documentation for Agile Software',
    )
    .setVersion('1.0')
    .build();

  const swaggerDocument =
    SwaggerModule.createDocument(
      app,
      swaggerConfig,
    );

  SwaggerModule.setup(
    'api/docs',
    app,
    swaggerDocument,
  );

  const port = process.env.PORT ?? 3000;

  // Restrict development registration to the local machine.
  if (registrationEnabled) {
    await app.listen(port, '127.0.0.1');
  } else {
    await app.listen(port);
  }
}

void bootstrap();
