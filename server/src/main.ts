import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

function validateProductionEnvironment() {
  if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
    const jwtSecret = process.env.JWT_SECRET;
    if (
      !jwtSecret ||
      jwtSecret.length < 32 ||
      jwtSecret.includes('YOUR_SECURE') ||
      jwtSecret.includes('your_super_secret') ||
      jwtSecret === 'secret'
    ) {
      throw new Error(
        'FATAL: In production/staging mode, JWT_SECRET must be configured with a secure key of at least 32 characters.',
      );
    }
    if (!process.env.DB_PASSWORD) {
      throw new Error(
        'FATAL: In production/staging mode, DB_PASSWORD environment variable must be configured.',
      );
    }
  }
}

async function bootstrap() {
  validateProductionEnvironment();

  const app = await NestFactory.create(AppModule);

  app.use(helmet());

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger documentation: disabled in production unless explicitly enabled via ENABLE_SWAGGER=true
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_SWAGGER === 'true'
  ) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Stock management api')
      .setDescription('API documentation for stock management PWA')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const allowedOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map((o) => o.trim())
    : ['http://localhost:5173'];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const port = process.env.PORT ?? 3000;

  await app.listen(port);

  console.log(`Server running at http://localhost:${port}/api`);
}
await bootstrap();
