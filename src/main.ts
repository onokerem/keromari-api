import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AudioStorageService } from './audio-storage.service';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

  const corsOriginsRaw = configService.get<string>('CORS_ORIGINS', 'http://localhost:3000');
  const allowedOrigins = corsOriginsRaw.split(',').map((origin) => origin.trim());

  app.enableCors({
    origin: allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  const storage = app.get(AudioStorageService);
  await storage.ensureDirectory();
  app.useStaticAssets(storage.directory, { prefix: '/media/' });
  app.enableShutdownHooks();

  const port = configService.get<number>('PORT', 3001);
  await app.listen(port);
  console.log(`🚀 Kerorika Backend http://localhost:${port} adresinde koşuyor!`);
}
bootstrap();
