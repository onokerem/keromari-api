import { ConfigService } from '@nestjs/config';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { AudioStorageService } from './audio-storage.service';

describe('Audio storage', () => {
  let directory: string;
  let service: AudioStorageService;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'keromari-audio-'));
    service = new AudioStorageService({ get: () => directory } as unknown as ConfigService);
  });
  afterEach(async () => { jest.restoreAllMocks(); await rm(directory, { recursive: true, force: true }); });

  it('keeps each upload separately, including its actual extension', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(async () => new Response('audio-bytes'));
    const first = await service.saveFromUrl('https://api.telegram.org/file/redacted', 'first.m4a');
    const second = await service.saveFromUrl('https://api.telegram.org/file/redacted', 'second.m4a');
    expect(first).not.toBe(second);
    expect(first).toMatch(/^\/media\/[a-f0-9-]+\.m4a$/);
    expect(await readFile(join(directory, basename(first)), 'utf8')).toBe('audio-bytes');
    expect(await readdir(directory)).toHaveLength(2);
  });

  it('does not leave files when Telegram returns an error or an empty body', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('error', { status: 404 })).mockResolvedValueOnce(new Response(''));
    await expect(service.saveFromUrl('https://example.com/a', 'a.mp3')).rejects.toThrow('Audio download failed');
    await expect(service.saveFromUrl('https://example.com/a', 'a.mp3')).rejects.toThrow('Audio download failed');
    expect(await readdir(directory)).toEqual([]);
  });

  it('rejects an oversized response before storing it', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('too large', { headers: { 'content-length': String(21 * 1024 * 1024) } }));
    await expect(service.saveFromUrl('https://example.com/a', 'a.mp3')).rejects.toThrow();
    expect(await readdir(directory)).toEqual([]);
  });

  it('removes partial files if a chunked stream exceeds the limit', async () => {
    const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(21 * 1024 * 1024)); controller.close(); } });
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(stream));
    await expect(service.saveFromUrl('https://example.com/a', 'a.mp3')).rejects.toThrow();
    expect(await readdir(directory)).toEqual([]);
  });
});
