import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type WishItemDocument = WishItem & Document;

@Schema({ timestamps: true })
export class WishItem {
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) link: string;
  @Prop({ default: '' })    img_url: string;
  @Prop({ default: 0 })     sort_order: number;
}

export const WishItemSchema = SchemaFactory.createForClass(WishItem);
