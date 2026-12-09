import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type SongDocument = Song & Document;

@Schema({ timestamps: true })
export class Song {
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) artist: string;
  @Prop({ default: '' })   embed_url: string;
}

export const SongSchema = SchemaFactory.createForClass(Song);
