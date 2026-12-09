import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Telegraf, Markup } from 'telegraf';
import { message } from 'telegraf/filters';
import { AppService } from './app.service';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

@Injectable()
export class TelegramService implements OnModuleInit {
  private bot: Telegraf | null = null;
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly appService: AppService,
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

      // Telegram menü komutlarını kaydet
      this.bot.telegram.setMyCommands([
        { command: 'start', description: 'Botu başlat ve menüyü gör' },
        { command: 'soz', description: 'Günün sözünü güncelle (/soz <metin>)' },
        { command: 'sarki', description: 'Günün şarkısını güncelle' },
        { command: 'urun', description: 'İstek listesine ürün ekle' },
        { command: 'liste', description: 'Tüm içerikleri gör ve yönet' },
      ]).catch(() => {});

      this.bot.launch().then(() => {
        this.logger.log('🤖 Telegram Bot aktif ve dinliyor! (@keromari_bot)');
      }).catch((err) => {
        this.logger.error('Telegram bot başlatılırken hata:', err);
      });
    } catch (e) {
      this.logger.error('Telegraf initialization hatası:', e);
    }
  }

  private isAdmin(ctx: any): boolean {
    const adminId = this.configService.get<string>('ADMIN_ID');
    if (!adminId || adminId.trim() === '') return true; // Admin boşsa herkese açık
    const fromId = String(ctx.from?.id);
    const fromUser = ctx.from?.username || '';
    const cleanAdmin = adminId.replace('@', '').trim();
    return fromId === cleanAdmin || fromUser === cleanAdmin;
  }

  // Spotify veya YouTube linklerini otomatik iframe embed linkine çevirir
  private formatEmbedUrl(url: string): string {
    if (!url) return '';
    const clean = url.trim();

    // Spotify track linki
    const spotifyMatch = clean.match(/open\.spotify\.com\/track\/([a-zA-Z0-9]+)/);
    if (spotifyMatch) {
      return `https://open.spotify.com/embed/track/${spotifyMatch[1]}`;
    }

    // YouTube watch linki
    const ytWatchMatch = clean.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]+)/);
    if (ytWatchMatch) {
      return `https://www.youtube.com/embed/${ytWatchMatch[1]}`;
    }

    // YouTube short linki (youtu.be)
    const ytShortMatch = clean.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
    if (ytShortMatch) {
      return `https://www.youtube.com/embed/${ytShortMatch[1]}`;
    }

    return clean;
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
        '_(Spotify veya YouTube linkini otomatik çalara dönüştürür)_\n\n' +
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
      return ctx.reply(`✅ *Günün Sözü Güncellendi!*\n\n💬 "${text}"\n\n_Web sitesinde hemen yayında._`, {
        parse_mode: 'Markdown',
      });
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
          '_(Link opsiyoneldir, Spotify veya YouTube yapıştırabilirsin)_',
          { parse_mode: 'Markdown' }
        );
      }

      let title = '';
      let artist = '';
      let embedUrl = '';

      if (raw.includes('|')) {
        const parts = raw.split('|').map((p) => p.trim());
        title = parts[0] || 'Şarkı';
        artist = parts[1] || 'Sanatçı';
        embedUrl = parts[2] ? this.formatEmbedUrl(parts[2]) : '';
      } else if (raw.includes(' - ')) {
        const parts = raw.split(' - ').map((p) => p.trim());
        title = parts[0] || 'Şarkı';
        artist = parts[1] || 'Sanatçı';
      } else {
        title = raw;
        artist = 'Bilinmeyen Sanatçı';
      }

      await this.appService.createSong({ title, artist, embed_url: embedUrl });
      return ctx.reply(
        `✅ *Günün Şarkısı Güncellendi!*\n\n` +
        `🎵 *Başlık:* ${title}\n` +
        `🎤 *Sanatçı:* ${artist}\n` +
        `${embedUrl ? `🔗 *Embed URL:* ${embedUrl}\n` : ''}\n` +
        `_Web sitesinde hemen yayında._`,
        { parse_mode: 'Markdown' }
      );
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
      return ctx.reply(
        `✨ *Günün Sözü Güncellendi!*\n\n💬 "${text}"\n\n_Web sitesinde şu an yayında! 🚀_`,
        { parse_mode: 'Markdown' }
      );
    });

    // ── MP3 SES DOSYASI ATILDIĞINDA GÜNÜN ŞARKISI YAP ─────────
    this.bot.on(message('audio'), async (ctx) => {
      if (!this.isAdmin(ctx)) return ctx.reply('🚫 Yetkisiz kullanıcı.');
      const audio = ctx.message.audio;
      const fileId = audio.file_id;
      const title = audio.title || audio.file_name?.replace(/\.[^/.]+$/, '') || 'Günün Şarkısı';
      const artist = audio.performer || 'Bilinmeyen Sanatçı';

      const waitMsg = await ctx.reply('⏳ *Şarkı indiriliyor ve web sitesine yükleniyor...*', { parse_mode: 'Markdown' });
      try {
        const fileLink = await ctx.telegram.getFileLink(fileId);
        const savePath = path.resolve(process.cwd(), '../kerorika_front/public/song.mp3');

        await new Promise((resolve, reject) => {
          https.get(fileLink.href, (res) => {
            const stream = fs.createWriteStream(savePath);
            res.pipe(stream);
            stream.on('finish', () => resolve(true));
            stream.on('error', reject);
          }).on('error', reject);
        });

        await this.appService.createSong({
          title,
          artist,
          embed_url: '/song.mp3',
        });

        await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
        return ctx.reply(
          `🎉 *Şarkı Başarıyla Yüklendi ve Güncellendi!*\n\n` +
          `🎵 *Başlık:* ${title}\n` +
          `🎤 *Sanatçı:* ${artist}\n` +
          `📻 *Format:* MP3\n\n` +
          `_Site açıldığında artık otomatik olarak çalacak! 🚀_`,
          { parse_mode: 'Markdown' }
        );
      } catch (err: any) {
        return ctx.reply('❌ Şarkı yüklenirken hata oluştu: ' + err.message);
      }
    });
  }
}
