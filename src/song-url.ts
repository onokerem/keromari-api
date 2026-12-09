export function normalizeSongUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid URL');
  const track = url.pathname.match(/^\/(?:embed\/)?track\/([a-zA-Z0-9]+)$/);
  if (url.hostname === 'open.spotify.com' && track) return `https://open.spotify.com/embed/track/${track[1]}`;
  const youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];
  const video = url.hostname === 'youtu.be' ? url.pathname.slice(1) : youtubeHosts.includes(url.hostname)
    ? url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})$/)?.[1] : null;
  if (video && /^[\w-]{11}$/.test(video)) return `https://www.youtube.com/embed/${video}`;
  if (/\.(mp3|m4a|ogg|oga|wav|aac|flac)$/i.test(url.pathname)) return url.href;
  throw new Error('Unsupported song link');
}
