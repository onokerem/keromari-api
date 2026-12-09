import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Quote, QuoteDocument } from './schemas/quote.schema';
import { Song, SongDocument } from './schemas/song.schema';
import { WishItem, WishItemDocument } from './schemas/wish-item.schema';

@Injectable()
export class AppService {
  constructor(
    @InjectModel(Quote.name)    private quoteModel:    Model<QuoteDocument>,
    @InjectModel(Song.name)     private songModel:     Model<SongDocument>,
    @InjectModel(WishItem.name) private wishItemModel: Model<WishItemDocument>,
  ) {}

  // ── Quote ──────────────────────────────────────────────────
  async getLatestQuote() {
    return this.quoteModel.findOne().sort({ createdAt: -1 }).lean();
  }
  async getQuoteHistory() {
    return this.quoteModel.find().sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  }
  async createQuote(text: string) {
    return this.quoteModel.create({ text });
  }
  async updateQuote(id: string, text: string) {
    return this.quoteModel.findByIdAndUpdate(id, { text }, { new: true });
  }

  // ── Song ───────────────────────────────────────────────────
  async getLatestSong() {
    return this.songModel.findOne().sort({ createdAt: -1 }).lean();
  }
  async getRecentSongs(limit = 3) {
    return this.songModel.find().sort({ createdAt: -1 }).limit(limit).lean();
  }
  async createSong(data: { title: string; artist: string; embed_url?: string }) {
    return this.songModel.create(data);
  }
  async updateSong(id: string, data: any) {
    return this.songModel.findByIdAndUpdate(id, data, { new: true });
  }

  // ── Wish Items ─────────────────────────────────────────────
  async getWishItems() {
    return this.wishItemModel.find().sort({ sort_order: 1 }).lean();
  }
  async createWishItem(data: { name: string; link: string; img_url?: string; sort_order?: number }) {
    return this.wishItemModel.create(data);
  }
  async updateWishItem(id: string, data: any) {
    return this.wishItemModel.findByIdAndUpdate(id, data, { new: true });
  }
  async deleteWishItem(id: string) {
    return this.wishItemModel.findByIdAndDelete(id);
  }
}
