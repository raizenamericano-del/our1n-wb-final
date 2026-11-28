import config from '../../config.js';
import { getDatabase } from '../../src/lib/ourin-database.js';

const pluginConfig = {
  name: 'gachapreset',
  alias: ['presetgacha', 'gacham'],
  category: 'tools',
  description: 'Gacha video TikTok acak dengan tautan preset Alight Motion',
  usage: '.gachapreset',
  example: '.gachapreset',
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 0,
  isEnabled: true,
};

const API_HOST = 'tiktok-scraper7.p.rapidapi.com';
const API_KEY = process.env.TIKTOK_COMMENTS_API_KEY || process.env.RAPIDAPI_KEY || "";
const API_BASE = 'https://tiktok-scraper7.p.rapidapi.com';
const FREE_DAILY_LIMIT = 10;
const URL_RE = /https?:\/\/[^\s<>"']+/gi;
const KEYWORDS = [
  'alight motion preset', 'preset am', 'preset jedag jedug',
  'alight motion xml', 'preset am viral', 'preset shake am',
  'preset velocity alight motion', 'preset am indonesia'
];

function dayKey() {
  // Reset harian mengikuti tanggal lokal Indonesia bagian barat.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function digits(value) { return String(value || '').split(':')[0].split('@')[0].replace(/\D/g, ''); }
function cleanUrl(value) { return String(value || '').replace(/[),.!?\]}]+$/g, ''); }
function isTikTokUrl(value) {
  try { return /(^|\.)tiktok\.com$/i.test(new URL(value).hostname); } catch { return false; }
}
function asArray(json) {
  const options = [json?.data?.videos, json?.data?.videos_list, json?.data?.items, json?.videos, json?.videos_list, json?.data?.data?.videos, json?.data?.item_list, json?.item_list, json?.data?.items_list, json?.results];
  return options.find(Array.isArray) || [];
}
function commentsArray(json) {
  const options = [json?.comments, json?.data?.comments, json?.data?.comment, json?.data?.comment_list, json?.data?.comments_list, json?.data?.data?.comments, json?.result?.comments, json?.result?.data?.comments, json?.result?.comment_list, json?.results];
  return options.find(Array.isArray) || [];
}
function commentText(c) { return String(c?.text ?? c?.comment ?? c?.content ?? c?.desc ?? ''); }
function commentAuthor(c) {
  const u = c?.user ?? c?.author ?? c?.user_info ?? c?.userInfo ?? {};
  return String(u?.unique_id ?? u?.uniqueId ?? u?.username ?? u?.nickname ?? u?.name ?? c?.username ?? c?.nickname ?? 'Pengguna TikTok');
}
function getVideoUrl(v) {
  const direct = v?.share_url ?? v?.shareUrl ?? v?.url ?? v?.web_url ?? v?.aweme_url ?? v?.video_url;
  if (direct && isTikTokUrl(direct)) return direct;
  const id = String(v?.video_id ?? v?.aweme_id ?? v?.id ?? v?.item_id ?? '');
  const author = v?.author?.unique_id ?? v?.author?.uniqueId ?? v?.author?.username ?? v?.author?.unique_id ?? v?.author?.nickname ?? v?.author?.name ?? v?.author_name ?? v?.username ?? v?.unique_id;
  if (/^\d{8,}$/.test(id) && author && /^[\w.]+$/.test(String(author))) return `https://www.tiktok.com/@${author}/video/${id}`;
  if (/^\d{8,}$/.test(id)) return `https://www.tiktok.com/@tiktok/video/${id}`;
  return '';
}
function getLinks(text) {
  return (String(text).match(URL_RE) || []).map(cleanUrl).filter((u) => /^https?:\/\//i.test(u));
}
function isPresetLink(link, comment) {
  return /alight|motion|preset|\bam\b|drive\.google|mediafire|mega\.nz|dropbox|terabox|capcut|s\.id|lynk\.id|linktr\.ee|beacons\.ai|catbox\.moe/i.test(`${link} ${comment}`);
}
async function apiGet(path, params) {
  if (!API_KEY) throw new Error('API key RapidAPI belum diatur. Atur TIKTOK_COMMENTS_API_KEY atau RAPIDAPI_KEY di environment bot.');
  const u = new URL(`${API_BASE}${path}`);
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  const response = await fetch(u, {
    method: 'GET',
    headers: { 'x-rapidapi-key': API_KEY, 'x-rapidapi-host': API_HOST, accept: 'application/json' },
    signal: AbortSignal.timeout(25000),
  });
  const raw = await response.text();
  let json;
  try { json = JSON.parse(raw); } catch { json = null; }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('API key tidak valid atau akses API RapidAPI belum aktif.');
    if (response.status === 429) throw new Error('Kuota/request RapidAPI sedang habis. Coba lagi nanti.');
    throw new Error(String(json?.message ?? json?.error ?? `HTTP ${response.status}`).slice(0, 160));
  }
  if (!json) throw new Error('API mengembalikan data yang bukan JSON.');
  return json;
}
async function getTikTokVideoFile(videoUrl) {
  // Resolve the TikTok post to a direct MP4 URL, then send it as media (not as a VT link).
  const endpoint = new URL('https://www.tikwm.com/api/');
  endpoint.searchParams.set('url', videoUrl);
  endpoint.searchParams.set('hd', '1');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      accept: 'application/json, text/plain, */*',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      origin: 'https://www.tikwm.com',
      referer: 'https://www.tikwm.com/',
      'user-agent': 'Mozilla/5.0',
    },
    signal: AbortSignal.timeout(30000),
  });
  const json = await response.json().catch(() => null);
  const data = json?.data;
  if (!response.ok || !data) throw new Error('Gagal mengambil file video TikTok. Coba gacha lagi nanti.');
  if (Number(data.duration) === 0 || Array.isArray(data.images)) {
    throw new Error('Video yang ditemukan berupa slide/foto, bukan video. Coba gacha lagi.');
  }
  const raw = data.hdplay || data.play;
  if (!raw) throw new Error('Link unduhan video tidak tersedia dari layanan downloader.');
  const direct = /^https?:\/\//i.test(raw) ? raw : `https://www.tikwm.com${raw}`;
  return { url: direct, title: String(data.title || '').trim() };
}

function getQuota(db, sender) {
  const all = db.setting('gachapresetDailyUsage') || {};
  const today = dayKey();
  const entry = all[sender];
  return { all, today, used: entry?.day === today ? Number(entry.used || 0) : 0 };
}
function isPrivileged(sender) {
  try { return Boolean(config.isOwner?.(sender) || config.isPremium?.(sender)); } catch { return false; }
}

async function handler(m, { sock } = {}) {
  const db = getDatabase();
  const sender = digits(m.sender || m.key?.participant || m.participant);
  if (!sender) return m.reply('⚠️ Nomor pengirim tidak bisa dikenali, jadi limit tidak dapat diperiksa.');
  const privileged = isPrivileged(sender);
  const quota = getQuota(db, sender);
  if (!privileged && quota.used >= FREE_DAILY_LIMIT) {
    return m.reply(`⛔ *Limit Gacha Preset Habis*\n\nJatah free kamu ${FREE_DAILY_LIMIT}/${FREE_DAILY_LIMIT} kali hari ini. Limit reset besok (WIB).\n💎 Premium dan owner tidak terkena limit harian.`);
  }

  if (typeof m.react === 'function') await m.react('🎲').catch(() => {});
  try {
    const keyword = KEYWORDS[Math.floor(Math.random() * KEYWORDS.length)];
    const searchJson = await apiGet('/feed/search', { keywords: keyword, count: 10, region: 'ID' });
    const videos = asArray(searchJson).map((v) => ({ raw: v, url: getVideoUrl(v) })).filter((v) => v.url && isTikTokUrl(v.url));
    if (!videos.length) throw new Error('API tidak mengembalikan video publik yang bisa dibuka. Coba lagi nanti.');

    // Shuffle list so each call picks a random candidate, and try up to 3 videos.
    for (let i = videos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [videos[i], videos[j]] = [videos[j], videos[i]];
    }
    let chosen = null;
    let links = [];
    let commentsChecked = 0;
    let lastError = null;
    for (const candidate of videos.slice(0, 3)) {
      try {
        const commentJson = await apiGet('/comment/list', { url: candidate.url, count: 50 });
        const comments = commentsArray(commentJson);
        commentsChecked += comments.length;
        const found = [];
        const seen = new Set();
        for (const c of comments) {
          const body = commentText(c);
          const author = commentAuthor(c);
          for (const link of getLinks(body)) {
            if (seen.has(link) || !isPresetLink(link, body)) continue;
            seen.add(link);
            found.push({ link, author, comment: body });
          }
        }
        if (found.length) { chosen = candidate; links = found; break; }
      } catch (e) { lastError = e; }
    }
    if (!chosen || !links.length) {
      if (lastError && commentsChecked === 0) throw lastError;
      return m.reply('🎲 *GACHA PRESET — BELUM BERUNTUNG*\n\nBelum ada preset yang cocok kali ini. Jatah harian tidak dipotong. Coba lagi sebentar ya!');
    }

    // Download/resolve the TikTok video before charging quota, then send it directly as a video.
    const videoFile = await getTikTokVideoFile(chosen.url);
    const displayed = links.slice(0, 5).map((x, i) => `╭─「 *PRESET ${i + 1}* 」\n│ 🔗 ${x.link}\n╰──────────────`).join('\n');
    const nextUsed = quota.used + 1;
    const remaining = privileged ? '∞ (tanpa limit)' : `${Math.max(0, FREE_DAILY_LIMIT - nextUsed)}/${FREE_DAILY_LIMIT}`;
    const caption = `╭━━━「 🎲 *GACHA PRESET* 」━━━╮\n│ 🎉 *GACHA BERHASIL!*\n│ 📊 Sisa limit hari ini: ${remaining}\n╰━━━━━━━━━━━━━━━━━━━━━━━━╯\n\n✨ *Link preset AM:*\n${displayed}${links.length > 5 ? `\n\n_Menampilkan 5 dari ${links.length} link._` : ''}`;
    if (!sock?.sendMessage || !m.chat) throw new Error('Fitur kirim video tidak tersedia pada koneksi bot ini.');
    await sock.sendMessage(m.chat, { video: { url: videoFile.url }, caption }, { quoted: m });
    if (!privileged) {
      const latest = getQuota(db, sender);
      const all = { ...latest.all };
      all[sender] = { day: latest.today, used: latest.used + 1 };
      db.setting('gachapresetDailyUsage', all);
    }
    if (typeof m.react === 'function') await m.react('✨').catch(() => {});
    return;
  } catch (e) {
    if (typeof m.react === 'function') await m.react('⚠️').catch(() => {});
    return m.reply(`⚠️ *Gacha Preset gagal*\n\n${String(e?.message || 'Terjadi kesalahan API.').slice(0, 220)}\n\nJatah harian tidak dipotong karena proses gagal.`);
  }
}

export { pluginConfig as config, handler };
