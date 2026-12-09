import { normalizeSongUrl } from './song-url';
describe('Song links', () => {
  it('keeps direct audio and its signed query', () => {
    expect(normalizeSongUrl('https://example.com/a.mp3?signature=abc')).toBe('https://example.com/a.mp3?signature=abc');
  });
  it('normalizes actual Spotify and YouTube share links', () => {
    expect(normalizeSongUrl('https://open.spotify.com/track/abc123?si=1')).toBe('https://open.spotify.com/embed/track/abc123');
    expect(normalizeSongUrl('https://youtu.be/CB46rQ1Feuc')).toBe('https://www.youtube.com/embed/CB46rQ1Feuc');
  });
  it.each(['javascript:alert(1)', 'https://youtube.com.evil.com/watch?v=CB46rQ1Feuc', 'http://example.com/a.mp3', 'https://example.com/page'])('rejects an unplayable link: %s', url => {
    expect(() => normalizeSongUrl(url)).toThrow();
  });
});
