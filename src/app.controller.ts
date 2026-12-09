import { Controller, Get, Post, Body, Param, Put, Delete } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // ── Quote ──────────────────────────────────────────────────
  @Get('quote')
  getQuote() { return this.appService.getLatestQuote(); }

  @Get('quotes/history')
  getQuoteHistory() { return this.appService.getQuoteHistory(); }

  @Post('quote')
  createQuote(@Body() body: { text: string }) { return this.appService.createQuote(body.text); }

  @Put('quote/:id')
  updateQuote(@Param('id') id: string, @Body() body: { text: string }) { return this.appService.updateQuote(id, body.text); }

  // ── Song ───────────────────────────────────────────────────
  @Get('song')
  getSong() { return this.appService.getLatestSong(); }

  @Get('songs/history')
  getSongHistory() { return this.appService.getRecentSongs(3); }

  @Post('song')
  createSong(@Body() body: { title: string; artist: string; embed_url?: string }) { return this.appService.createSong(body); }

  @Put('song/:id')
  updateSong(@Param('id') id: string, @Body() body: { title?: string; artist?: string; embed_url?: string }) { return this.appService.updateSong(id, body); }

  // ── Wish Items ─────────────────────────────────────────────
  @Get('wish-items')
  getWishItems() { return this.appService.getWishItems(); }

  @Post('wish-items')
  createWishItem(@Body() body: { name: string; link: string; img_url?: string; sort_order?: number }) { return this.appService.createWishItem(body); }

  @Put('wish-items/:id')
  updateWishItem(@Param('id') id: string, @Body() body: any) { return this.appService.updateWishItem(id, body); }

  @Delete('wish-items/:id')
  deleteWishItem(@Param('id') id: string) { return this.appService.deleteWishItem(id); }
}
