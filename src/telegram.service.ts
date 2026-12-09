import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Telegraf, Markup } from 'telegraf';
import { message } from 'telegraf/filters';
import { AppService } from './app.service';
import { AudioStorageService } from './audio-storage.service';
import { normalizeSongUrl } from './song-url';

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private bot: Telegraf | null = null;
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly appService: AppService,
    private readonly audioStorage: AudioStorageService,
  ) {}

  onModuleInit() {
    const token = this.configService.get<string>('TELEGRAM_TOKEN');
    if (!token) {
      this.logger.warn('⚠️ TELEGRAM_TOKEN bulunamadı, bot başlatılmadı.');
      return;
    }

    try {
      this.bot = new Telegraf(token);
      this.setupHandlers();
      this.bot.catch(async (_error, ctx) => {
        this.logger.error('Telegram command failed.');
        await ctx.reply('İşlem tamamlanamadı. Biraz sonra tekrar dene.').catch(() => {});
      });

      // Telegram menü komutlarını kaydet
      this.bot.telegram.setMyCommands([
        { command: 'start', description: 'Botu başlat ve menüyü gör' },
        { command: 'soz', description: 'Günün sözünü güncelle (/soz <metin>)' },
        { command: 'sarki', description: 'Günün şarkısını güncelle' },
        { command: 'urun', description: 'İstek listesine ürün ekle' },
        { command: 'liste', description: 'Tüm içerikleri gör ve yönet' },
      ]).catch(() => {});

      this.bot.launch(() => {
        this.logger.log('🤖 Telegram Bot aktif ve dinliyor! (@keromari_bot)');
      }).catch(() => {
        this.logger.error('Telegram bot başlatılamadı. Token ve polling durumunu kontrol et.');
      });
    } catch (e) {
      this.logger.error('Telegram bot başlatılamadı.');
    }
  }

  onModuleDestroy() {
    try { this.bot?.stop('Application shutdown'); } catch { /* not running */ }
  }

  private isAdmin(ctx: any): boolean {
    const adminId = this.configService.get<string>('ADMIN_ID');
    if (!adminId || adminId.trim() === '') return true;
    const fromId = String(ctx.from?.id);
    const fromUser = ctx.from?.username || '';
    const cleanAdmin = adminId.replace('@', '').trim();
    return fromId === cleanAdmin || fromUser.toLowerCase() === cleanAdmin.toLowerCase();
  }

  // Spotify veya YouTube linklerini otomatik iframe embed linkine çevirir
  private formatEmbedUrl(url: string): string {
    return normalizeSongUrl(url);
  }

  private setupHandlers() {
    if (!this.bot) return;

    // ── /start & /yardim ─────────────────────────────────────
    const sendWelcome = async (ctx: any) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Sen polis misin? Buraya giremezsin.');

      return ctx.reply(
        '👋 *KEROMARI Yönetim Paneline Hoş Geldin Kankam!*\n\n' +
        '⚡ *Nasıl Kullanılır?*\n\n' +
        '💬 *Günün Sözü:*\n' +
        'Bota direkt herhangi bir metin yazıp göndermen yeterli! Anında günün sözü olur. (Veya `/soz <metin>`)\n\n' +
        '🎵 *Günün Şarkısı:*\n' +
        '`/sarki Başlık | Sanatçı | Link`\n' +
        '_(Örnek: /sarki Boşver | Duman | https://open.spotify.com/track/...)_\n' +
        'Doğrudan MP3 dosyası da gönderebilirsin; sitenin oynatıcısı çalar.\n\n' +
        '🛒 *İstek Listesi (Wishlist):*\n' +
        '`/urun Ürün Adı | Satın Alma Linki | Resim Linki`\n' +
        '_(Örnek: /urun Kask | https://trendyol.com/... | https://resim.jpg)_\n\n' +
        '📋 *Mevcut Durum & Silme:*\n' +
        '`/liste` yazarak yayındaki sözü, şarkıyı ve ürünleri butonlarla görebilirsin.',
        { parse_mode: 'Markdown' }
      );
    };

    this.bot.start(sendWelcome);
    this.bot.command('help', sendWelcome);
    this.bot.command('yardim', sendWelcome);

    // ── /soz ─────────────────────────────────────────────────
    this.bot.command('soz', async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const text = ctx.message.text.replace(/^\/soz(@\w+)?/i, '').trim();
      if (!text) {
        return ctx.reply('💡 Kullanım: `/soz Her gün yeni bir başlangıçtır`', { parse_mode: 'Markdown' });
      }

      await this.appService.createQuote(text);
      return ctx.reply(`✅ Söz eklendi:\n\n${text}`);
    });

    // ── /sarki ───────────────────────────────────────────────
    this.bot.command('sarki', async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      let raw = ctx.message.text.replace(/^\/sarki(@\w+)?/i, '').trim();

      if (!raw) {
        return ctx.reply(
          '🎵 *Günün Şarkısını Güncelleme:*\n\n' +
          'Format: `/sarki Şarkı Adı | Sanatçı | Link`\n\n' +
          'Örnek: `/sarki Dursun Zaman | Manga | https://open.spotify.com/track/...`\n' +
          'MP3 bağlantısı ekle veya bota ses dosyası gönder. Spotify ve YouTube da desteklenir.',
          { parse_mode: 'Markdown' }
        );
      }

      const parts = raw.split('|').map(part => part.trim());
      if (parts.length !== 3 || !parts.every(Boolean)) {
        return ctx.reply('Kullanım: /sarki Başlık | Sanatçı | https://site.com/sarki.mp3\nYa da şarkıyı ses dosyası olarak gönder.');
      }
      const [title, artist, rawUrl] = parts;
      let embedUrl: string;
      try { embedUrl = this.formatEmbedUrl(rawUrl); }
      catch { return ctx.reply('Geçerli bir HTTPS ses dosyası, Spotify veya YouTube bağlantısı gönder.'); }

      await this.appService.createSong({ title, artist, embed_url: embedUrl });
      return ctx.reply(`✅ Şarkı güncellendi: ${title} — ${artist}`);
    });

    // ── /urun & /istek ───────────────────────────────────────
    const handleAddProduct = async (ctx: any) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const raw = ctx.message.text.replace(/^\/(urun|istek)(@\w+)?/i, '').trim();

      if (!raw || !raw.includes('|')) {
        return ctx.reply(
          '🛒 *İstek Listesine Ürün Ekleme:*\n\n' +
          'Format: `/urun İsim | Satın Alma Linki | Resim Linki`\n\n' +
          'Örnek:\n`/urun AirPods Pro | https://apple.com/tr | https://resim.com/foto.jpg`\n\n' +
          '_(Resim linki opsiyoneldir)_',
          { parse_mode: 'Markdown' }
        );
      }

      const parts = raw.split('|').map((p) => p.trim());
      const name = parts[0];
      const link = parts[1] || 'https://';
      const img_url = parts[2] || '';

      const items = await this.appService.getWishItems();
      const created = await this.appService.createWishItem({
        name,
        link,
        img_url,
        sort_order: items.length + 1,
      });

      return ctx.reply(
        `✅ *Ürün İstek Listesine Eklendi!*\n\n` +
        `📦 *İsim:* ${name}\n` +
        `🔗 *Link:* ${link}\n` +
        `${img_url ? `🖼 *Resim:* [Görüntüle](${img_url})\n` : ''}\n` +
        `_Silmek için: /sil ${(created as any)._id}_`,
        { parse_mode: 'Markdown' }
      );
    };

    this.bot.command('urun', handleAddProduct);
    this.bot.command('istek', handleAddProduct);

    // ── /sil ─────────────────────────────────────────────────
    this.bot.command('sil', async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const id = ctx.message.text.replace(/^\/sil(@\w+)?/i, '').trim();
      if (!id) return ctx.reply('💡 Kullanım: `/sil <ürün_id>` (ID\'leri görmek için `/liste`)', { parse_mode: 'Markdown' });

      try {
        const deleted = await this.appService.deleteWishItem(id);
        if (deleted) return ctx.reply(`🗑 Ürün silindi: *${deleted.name}*`, { parse_mode: 'Markdown' });
        return ctx.reply('⚠️ Bu ID ile eşleşen bir ürün bulunamadı.');
      } catch (e) {
        return ctx.reply('❌ Geçersiz ID formatı.');
      }
    });

    // ── /liste ───────────────────────────────────────────────
    this.bot.command('liste', async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const quote = await this.appService.getLatestQuote();
      const song = await this.appService.getLatestSong();
      const items = await this.appService.getWishItems();

      const quoteText = quote?.text ? `"${quote.text}"` : '_Henüz girilmedi_';
      const songInfo = song ? `${song.title} — ${song.artist}` : '_Henüz girilmedi_';

      let messageText =
        `📋 *KEROMARI GÜNCEL İÇERİKLER*\n\n` +
        `💬 *Günün Sözü:*\n${quoteText}\n\n` +
        `🎵 *Günün Şarkısı:*\n${songInfo}\n\n` +
        `🛒 *İstek Listesi (${items.length} ürün):*\n`;

      if (!items.length) {
        messageText += '_Liste henüz boş._';
        return ctx.reply(messageText, { parse_mode: 'Markdown' });
      }

      // Her ürün için inline sil butonu
      const buttons = items.map((item: any) => [
        Markup.button.callback(`🗑 Sil: ${item.name.substring(0, 24)}`, `del_${item._id}`),
      ]);

      items.forEach((u: any, idx: number) => {
        messageText += `${idx + 1}. *${u.name}*\n   🔗 ${u.link}\n`;
      });

      return ctx.reply(messageText, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons),
      });
    });

    // ── Inline Butondan Silme Callback ──────────────────────
    this.bot.action(/^del_(.+)$/, async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.answerCbQuery('🚫 Yetkisiz.');
      const id = ctx.match[1];
      try {
        const deleted = await this.appService.deleteWishItem(id);
        if (deleted) {
          await ctx.answerCbQuery(`"${deleted.name}" silindi!`);
          return ctx.reply(`🗑 *${deleted.name}* istek listesinden kaldırıldı.`, { parse_mode: 'Markdown' });
        }
        return ctx.answerCbQuery('Ürün bulunamadı.');
      } catch (e) {
        return ctx.answerCbQuery('Hata oluştu.');
      }
    });

    // ── DİREKT YAZI GİRİLDİĞİNDE GÜNÜN SÖZÜ YAP ─────────────
    this.bot.on(message('text'), async (ctx) => {
      if (!this.isAdmin(ctx)) return;
      const text = ctx.message.text.trim();

      // Eğer bir komutsa yukarıdaki command handler'lara bırak
      if (text.startsWith('/')) return;

      // Düz yazı girildi -> Günün Sözü yap
      await this.appService.createQuote(text);
      return ctx.reply(`✅ Söz eklendi:\n\n${text}`);
    });

    // ── MP3 SES DOSYASI ATILDIĞINDA GÜNÜN ŞARKISI YAP ─────────
    const handleAudio = async (ctx: any) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const audio = ctx.message.audio || ctx.message.document;
      if (audio.file_size > 20 * 1024 * 1024) return ctx.reply('20 MB altındaki bir ses dosyası gönder.');
      const extensions: Record<string, string> = { 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/ogg': '.ogg', 'audio/flac': '.flac', 'audio/wav': '.wav' };
      const filename = audio.file_name || `song${extensions[audio.mime_type] || '.mp3'}`;
      if (!/\.(mp3|m4a|ogg|oga|flac|wav|aac)$/i.test(filename)) return ctx.reply('MP3, M4A, OGG veya WAV biçiminde bir ses dosyası gönder.');
      const fileId = audio.file_id;
      const title = audio.title || audio.file_name?.replace(/\.[^/.]+$/, '') || 'Günün Şarkısı';
      const artist = audio.performer || 'Bilinmeyen Sanatçı';

      const waitMsg = await ctx.reply('⏳ *Şarkı indiriliyor ve web sitesine yükleniyor...*', { parse_mode: 'Markdown' });
      try {
        const fileLink = await ctx.telegram.getFileLink(fileId);
        const mediaUrl = await this.audioStorage.saveFromUrl(fileLink.href, filename);

        await this.appService.createSong({
          title,
          artist,
          embed_url: mediaUrl,
        });

        await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
        return ctx.reply(`🎵 Şarkı yüklendi: ${title} — ${artist}`);
      } catch (err: any) {
        this.logger.error('Telegram audio upload failed.');
        return ctx.reply('Şarkı yüklenemedi. 20 MB altındaki bir ses dosyasıyla tekrar dene.');
      }
    };
    this.bot.on(message('audio'), handleAudio);
    this.bot.on(message('document'), handleAudio);
  }
}
