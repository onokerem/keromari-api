-- Supabase'de SQL Editor'a yapıştır ve çalıştır

-- Günün sözü
create table if not exists quote (
  id      serial primary key,
  text    text        not null,
  updated_at timestamptz default now()
);

-- Günün şarkısı
create table if not exists song (
  id         serial primary key,
  title      text        not null,
  artist     text        not null,
  embed_url  text        not null,  -- spotify/youtube embed url
  updated_at timestamptz default now()
);

-- İstek listesi
create table if not exists wish_items (
  id         serial primary key,
  name       text        not null,
  link       text        not null,
  img_url    text        default '',
  sort_order int         default 0,
  created_at timestamptz default now()
);

-- İlk veri (başlangıç için)
insert into quote (text) values
  ('aslanlar kendi hikayelerini yazmadıkça avcıların hikayesini dinlemek zorunda kalırlar')
on conflict do nothing;

insert into song (title, artist, embed_url) values
  ('şarkı adı', 'sanatçı', 'https://open.spotify.com/embed/track/TRACK_ID')
on conflict do nothing;

-- RLS: herkese okuma izni, yazma sadece service key ile
alter table quote      enable row level security;
alter table song       enable row level security;
alter table wish_items enable row level security;

create policy "public read quote"      on quote      for select using (true);
create policy "public read song"       on song       for select using (true);
create policy "public read wish_items" on wish_items for select using (true);
