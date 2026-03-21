import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json } from 'express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptor/transfrom.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global prefix for all routes
  app.setGlobalPrefix('api');

  // Enable CORS
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  });

  // ============================================
  // WEBHOOK RAW BODY CONFIGURATION
  // Must come BEFORE global json() middleware
  // ============================================

  // Paystack webhook raw body capture
  app.use(
    '/api/webhooks/paystack',
    json({
      verify: (req: any, res: any, buf: Buffer) => {
        req.rawBody = buf;
      },
    }),
  );

  // Flutterwave webhook raw body capture
  app.use(
    '/api/webhooks/flutterwave',
    json({
      verify: (req: any, res: any, buf: Buffer) => {
        req.rawBody = buf;
      },
    }),
  );

  // Standard JSON parsing for all other routes
  app.use(json());

  // ============================================
  // GLOBAL CONFIGURATION
  // ============================================

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global response transformer
  app.useGlobalInterceptors(new TransformInterceptor());

  const port = process.env.PORT || 3000;
  await app.listen(port);

  console.log(`\n🚀 Application is running on: http://localhost:${port}/api`);
  console.log(`📊 Database: ${process.env.DATABASE_NAME}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV}`);
  console.log(`\n✅ Webhook endpoints configured:`);
  console.log(`   📥 Paystack: http://localhost:${port}/api/webhooks/paystack`);
  console.log(`   📥 Flutterwave: http://localhost:${port}/api/webhooks/flutterwave`);
}

bootstrap();
