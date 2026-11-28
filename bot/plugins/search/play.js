import axios from "axios";
import yts from "yt-search";
import ytdl, { fallbackToMp3Buffer } from "../../src/scraper/ytdl.js";

const pluginConfig = {
  name: "play",
  alias: ["playaudio"],
  category: "search",
  description: "Putar musik dari YouTube",
  usage: ".play <query>",
  example: ".play komang",
  cooldown: 15,
  energi: 1,
  isEnabled: true,
};

function formatViews(n) {
  return Number(n || 0).toLocaleString("en-US");
}

async function getAudioDownload(url) {
  try {
    const { data } = await axios.get(
      `https://my.izuka-api.xyz/api/downloader/ytmp3?url=${encodeURIComponent(url)}`,
      { timeout: 60000 },
    );
    const download = data?.result?.download_url;
    const title = data?.result?.title;
    if (download) {
      return { download, title };
    }
  } catch {}

  const fallback = await ytdl(url, "mp3");
  if (fallback?.status && fallback?.dl) {
    return { download: fallback.dl, title: fallback.title, isFallback: true };
  }

  throw new Error(fallback?.mess || "Gagal mendapatkan audio download URL");
}

async function handler(m, { sock }) {
  const query = m.text?.trim();
  if (!query)
    return m.reply(`🎵 *ᴘʟᴀʏ*\n\n> Contoh:\n\`${m.prefix}play komang\``);

  m.react("🕐");

  try {
    const search = await yts(query);
    if (!search.videos.length) throw new Error("Video tidak ditemukan");
    const video = search.videos[0];

    const info = [
      `ׄ  ┈ ׅ  *${video.title}*`,
      `      ╌─ׅ──ׄ──────ׅ──ׄ╌`,
      ` ׅ ᳔  ׄ ֵങ ׅ *Views* ꠩ ${formatViews(video.views)}`,
      ` ׅ ᳔  ׄ ֵങ ׅ *Channel* ꠩ ${video.author.name}`,
      ` ׅ ᳔  ׄ ֵങ ׅ *Durasi* ꠩ ${video.duration.timestamp}`,
      `> ׅ ⓘ ׄ *Link* ─ ${video.url}`,
    ].join("\n");

    await sock.sendPreview(
      m.chat,
      {
        caption: info,
        url: video.url,
        title: video.title,
        description: "YouTube Video",
        image: video.thumbnail,
        previewType: 1,
      },
      { quoted: m },
    );

    const result = await getAudioDownload(video.url);
    const fileName = `${video.title}.mp3`;

    if (result.isFallback) {
      const mp3Buffer = await fallbackToMp3Buffer(result.download);
      await sock.sendMessage(
        m.chat,
        {
          audio: mp3Buffer,
          mimetype: "audio/mpeg",
          ptt: false,
          fileName,
        },
        { quoted: m },
      );
    } else {
      await sock.sendMedia(m.chat, result.download, null, m, {
        type: "audio",
        mimetype: "audio/mpeg",
        ptt: false,
        fileName,
      });
    }

    m.react("✅");
  } catch (err) {
    console.error("[Play]", err);
    m.react("😹");
    m.reply(
      `Error, gausah spam taik`,
    );
  }
}

export { pluginConfig as config, handler };