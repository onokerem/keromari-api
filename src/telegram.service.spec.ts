import { ConfigService } from '@nestjs/config';
import { AppService } from './app.service';
import { AudioStorageService } from './audio-storage.service';
import { TelegramService } from './telegram.service';

describe('Telegram audio upload', () => {
  const make = () => {
    const app = { createSong: jest.fn().mockResolvedValue({}) };
    const storage = { saveFromUrl: jest.fn().mockResolvedValue('/media/new-song.m4a') };
    const service = new TelegramService({ get: () => '123' } as unknown as ConfigService, app as unknown as AppService, storage as unknown as AudioStorageService);
    const handlers: Array<(ctx: any) => Promise<any>> = [];
    (service as any).bot = { start: jest.fn(), command: jest.fn(), action: jest.fn(), on: (_filter: any, handler: any) => handlers.push(handler) };
    (service as any).setupHandlers();
    const ctx = {
      from: { id: 123 }, chat: { id: 123 },
      message: { audio: { file_id: 'test-file', file_name: 'a.m4a', title: 'Song_with_underscores', performer: 'Artist' } },
      reply: jest.fn().mockResolvedValue({ message_id: 7 }),
      telegram: { getFileLink: jest.fn().mockResolvedValue(new URL('https://api.telegram.org/file/private-token/a.m4a')), deleteMessage: jest.fn().mockResolvedValue(true) },
    };
    return { app, storage, ctx, upload: handlers.at(-1)! };
  };

  it('stores audio in the API and saves its unique media URL', async () => {
    const { app, storage, ctx, upload } = make();
    await upload(ctx);
    expect(storage.saveFromUrl).toHaveBeenCalledWith('https://api.telegram.org/file/private-token/a.m4a', 'a.m4a');
    expect(app.createSong).toHaveBeenCalledWith({ title: 'Song_with_underscores', artist: 'Artist', embed_url: '/media/new-song.m4a' });
    expect(ctx.reply.mock.calls.at(-1)).toEqual(['🎵 Şarkı yüklendi: Song_with_underscores — Artist']);
  });

  it('preserves the currently published song when downloading fails', async () => {
    const { app, storage, ctx, upload } = make();
    storage.saveFromUrl.mockRejectedValue(new Error('private-token'));
    await upload(ctx);
    expect(app.createSong).not.toHaveBeenCalled();
    expect(JSON.stringify(ctx.reply.mock.calls)).not.toContain('private-token');
  });

  it('honors a configured admin before downloading a file', async () => {
    const { storage, ctx, upload } = make();
    ctx.from.id = 456;
    await upload(ctx);
    expect(storage.saveFromUrl).not.toHaveBeenCalled();
  });
});
