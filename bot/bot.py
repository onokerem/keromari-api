import os, re
from dotenv import load_dotenv
from supabase import create_client
from telegram import Update
from telegram.ext import ApplicationBuilder, CommandHandler, ContextTypes

load_dotenv()

BOT_TOKEN  = os.environ["BOT_TOKEN"]
ADMIN_ID   = os.environ["ADMIN_ID"]          # @kullanici_adi veya numara
supa       = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])


# ── Yetki kontrolü ───────────────────────────────────────────
def is_admin(update: Update) -> bool:
    user = update.effective_user
    return str(user.id) == str(ADMIN_ID) or user.username == str(ADMIN_ID).lstrip("@")


def deny(update: Update):
    return update.message.reply_text("🚫 Sen polis misin? Buraya giremezsin.")


# ── /start ───────────────────────────────────────────────────
async def start(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update):
        return await deny(update)
    await update.message.reply_text(
        "👋 Hoş geldin kanka.\n\n"
        "Komutlar:\n"
        "/soz <metin>              — günün sözünü güncelle\n"
        "/sarki <başlık> | <sanatçı> | <embed_url> — şarkı güncelle\n"
        "/urun <isim> | <link> | <resim_url>        — ürün ekle\n"
        "/sil <id>                 — ürün sil\n"
        "/liste                   — mevcut içerikleri gör\n"
    )


# ── /soz ─────────────────────────────────────────────────────
async def soz(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update): return await deny(update)
    text = " ".join(ctx.args).strip()
    if not text:
        return await update.message.reply_text("Kullanım: /soz <metin>")

    supa.table("quote").delete().neq("id", 0).execute()
    supa.table("quote").insert({"text": text}).execute()
    await update.message.reply_text(f'✅ Günün sözü güncellendi:\n\n"{text}"')


# ── /sarki ───────────────────────────────────────────────────
async def sarki(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update): return await deny(update)
    raw = update.message.text.split(" ", 1)[-1].strip()
    parts = [p.strip() for p in raw.split("|")]
    if len(parts) < 3:
        return await update.message.reply_text(
            "Kullanım: /sarki Başlık | Sanatçı | embed_url\n\n"
            "Spotify embed: https://open.spotify.com/embed/track/TRACK_ID\n"
            "YouTube embed: https://www.youtube.com/embed/VIDEO_ID"
        )
    title, artist, embed_url = parts[0], parts[1], parts[2]
    supa.table("song").delete().neq("id", 0).execute()
    supa.table("song").insert({"title": title, "artist": artist, "embed_url": embed_url}).execute()
    await update.message.reply_text(f"✅ Şarkı güncellendi: {title} — {artist}")


# ── /urun ────────────────────────────────────────────────────
async def urun(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update): return await deny(update)
    raw = update.message.text.split(" ", 1)[-1].strip()
    parts = [p.strip() for p in raw.split("|")]
    if len(parts) < 2:
        return await update.message.reply_text(
            "Kullanım: /urun İsim | https://link.com | https://resim.jpg (resim opsiyonel)"
        )
    name     = parts[0]
    link     = parts[1]
    img_url  = parts[2] if len(parts) > 2 else ""

    count = supa.table("wish_items").select("id", count="exact").execute().count or 0
    supa.table("wish_items").insert({
        "name": name, "link": link, "img_url": img_url, "sort_order": count
    }).execute()
    await update.message.reply_text(f"✅ Ürün eklendi: {name}")


# ── /sil ─────────────────────────────────────────────────────
async def sil(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update): return await deny(update)
    if not ctx.args:
        return await update.message.reply_text("Kullanım: /sil <id>  (id'yi /liste'den öğren)")
    try:
        item_id = int(ctx.args[0])
    except ValueError:
        return await update.message.reply_text("Geçerli bir id gir.")

    res = supa.table("wish_items").delete().eq("id", item_id).execute()
    if res.data:
        await update.message.reply_text(f"🗑 Ürün #{item_id} silindi.")
    else:
        await update.message.reply_text("Böyle bir ürün bulunamadı.")


# ── /liste ───────────────────────────────────────────────────
async def liste(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update): return await deny(update)

    q    = supa.table("quote").select("text").limit(1).execute()
    s    = supa.table("song").select("title,artist").limit(1).execute()
    urns = supa.table("wish_items").select("id,name").order("sort_order").execute()

    quote_text  = q.data[0]["text"]   if q.data  else "—"
    song_info   = f'{s.data[0]["title"]} — {s.data[0]["artist"]}' if s.data else "—"
    urun_lines  = "\n".join(f'  #{u["id"]} {u["name"]}' for u in urns.data) or "  (boş)"

    await update.message.reply_text(
        f"📋 Mevcut içerikler:\n\n"
        f"💬 Söz:\n  {quote_text}\n\n"
        f"🎵 Şarkı:\n  {song_info}\n\n"
        f"🛒 Ürünler:\n{urun_lines}"
    )


# ── Main ─────────────────────────────────────────────────────
def main():
    app = ApplicationBuilder().token(BOT_TOKEN).build()
    app.add_handler(CommandHandler("start",  start))
    app.add_handler(CommandHandler("soz",    soz))
    app.add_handler(CommandHandler("sarki",  sarki))
    app.add_handler(CommandHandler("urun",   urun))
    app.add_handler(CommandHandler("sil",    sil))
    app.add_handler(CommandHandler("liste",  liste))
    print("Bot çalışıyor...")
    app.run_polling()


if __name__ == "__main__":
    main()
