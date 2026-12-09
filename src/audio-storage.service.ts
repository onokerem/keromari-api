import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { resolve, extname } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

@Injectable()
export class AudioStorageService {
  readonly directory: string;
  private readonly maxBytes = 20 * 1024 * 1024;

  constructor(config: ConfigService) {
    this.directory = resolve(config.get<string>('UPLOADS_DIR') || './uploads');
  }

  async ensureDirectory() { await mkdir(this.directory, { recursive: true }); }

  async saveFromUrl(url: string, originalName: string): Promise<string> {
    if (new URL(url).protocol !== 'https:') throw new Error('HTTPS required');
    const extension = extname(originalName).toLowerCase();
    if (!['.mp3', '.m4a', '.ogg', '.oga', '.wav', '.aac', '.flac'].includes(extension)) throw new Error('Unsupported audio type');
    await this.ensureDirectory();
    const name = `${randomUUID()}${extension}`;
    const target = resolve(this.directory, name);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!response.ok || !response.body) throw new Error('Download failed');
      if (Number(response.headers.get('content-length')) > this.maxBytes) {
        await response.body.cancel();
        throw new Error('Audio too large');
      }
      let bytes = 0;
      const limit = new Transform({
        transform: (chunk, _encoding, callback) => {
          bytes += chunk.length;
          callback(bytes > this.maxBytes ? new Error('Audio too large') : null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(response.body as never), limit, createWriteStream(target, { flags: 'wx' }));
      if (!bytes) throw new Error('Empty audio');
      return `/media/${name}`;
    } catch {
      await rm(target, { force: true });
      throw new Error('Audio download failed');
    }
  }
}
