import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';

describe('Public content routes', () => {
  let app: INestApplication;
  const quotes = [{ text: 'latest' }, { text: 'older' }];
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: AppService, useValue: {
        getQuoteHistory: () => quotes,
        getLatestQuote: () => quotes[0],
        getRecentSongs: () => [{ title: 'Song', artist: 'Artist', embed_url: '/media/song.mp3' }],
      } }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  it('returns both latest and older quotes', () => request(app.getHttpServer()).get('/quotes/history').expect(200).expect(quotes));
  it('keeps the latest-quote contract', () => request(app.getHttpServer()).get('/quote').expect(200).expect(quotes[0]));
  it('returns media URLs through song history', () => request(app.getHttpServer()).get('/songs/history').expect(200).expect([{ title: 'Song', artist: 'Artist', embed_url: '/media/song.mp3' }]));
});
