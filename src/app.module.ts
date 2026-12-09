import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AudioStorageService } from './audio-storage.service';
import { TelegramService } from './telegram.service';
import { Quote, QuoteSchema } from './schemas/quote.schema';
import { Song, SongSchema } from './schemas/song.schema';
import { WishItem, WishItemSchema } from './schemas/wish-item.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('THROTTLE_TTL', 60000),
          limit: config.get<number>('THROTTLE_LIMIT', 60),
        },
      ],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('MONGODB_URI', 'mongodb://localhost:27017/kerorika'),
      }),
    }),
    MongooseModule.forFeature([
      { name: Quote.name,    schema: QuoteSchema },
      { name: Song.name,     schema: SongSchema },
      { name: WishItem.name, schema: WishItemSchema },
    ]),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    TelegramService,
    AudioStorageService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
