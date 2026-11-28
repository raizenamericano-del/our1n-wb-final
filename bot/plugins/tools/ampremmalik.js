import axios from 'axios';

// ============================================================
// AM PREMIUM (amprem) — scrape https://maliksyukaberbagi.vercel.app
// Web = frontend proxy: browser POST /api/amprem {action,...},
// backend web-nya sendiri yang tembak API Alight Motion (Nexa).
// Jadi plugin ini TIDAK pakai API key owner sama sekali.
//
// Sumber logika (js/app.js web):
//  - POST /api/amprem { action:'send',   email }      -> kirim magic link
//  - POST /api/amprem { action:'verify', email, link } -> verifikasi premium
//  - Respons: { success, status, message, orderId? }
//  - Web abort 30s; upstream Nexa bisa lambat (tercatat 27s) -> timeout 45s
// ============================================================

const API_URL = 'https://maliksyukaberbagi.vercel.app/api/amprem';
const TIMEOUT = 45000;
// Regex email persis web (js/app.js)
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,}$/;

const pluginConfig = {
  name: "amprem",
  alias: ["ampremium"],
  category: "tools",
  description: "Aktifin Alight Motion Premium lewat server web (gratis, tanpa ACC owner): kirim magic link + verifikasi",
  usage: ".amprem <email> | .amprem verif <email>|<link>",
  example: ".amprem emailkamu@gmail.com",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 15,
  energi: 0,
  isEnabled: true,
};

function helpText(m) {
  const p = m.prefix || '.';
  return (
    `⚡ *AM PREMIUM — Aktifin Akun Alight Motion*\n\n` +
    `Cuma 2 langkah:\n\n` +
    `1️⃣ *Kirim magic link*\n` +
    `\`${p}amprem emailkamu@gmail.com\`\n\n` +
    `2️⃣ Cek inbox/spam email lu, copy *link verifikasi* dari Alight Motion, terus kirim:\n` +
    `\`${p}amprem verif emailkamu@gmail.com|link-verifikasi-dari-email\`\n\n` +
    `ℹ️ Gratis, langsung jalan tanpa ACC owner.\n` +
    `⚠️ Satu email = satu order. Link verifikasi didapat dari email yang dikirim di langkah 1.`
  );
}

async function callApi(payload) {
  const res = await axios.post(API_URL, payload, {
    headers: { 'content-type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    timeout: TIMEOUT,
    validateStatus: () => true,
  });
  // Web: const j = await r.json().catch(() => null); return j || { success:false, ... }
  const data = res?.data;
  if (data && typeof data === 'object') return data;
  return { success: false, message: 'Respons server tidak valid.' };
}

function failMessage(data) {
  const msg = String(data?.message || 'Terjadi kesalahan pada server.');
  if (/timeout/i.test(msg)) {
    return `❌ *GAGAL:* ${msg}\n\n⏳ Server web-nya lagi sibuk/timeout. Tunggu 1-2 menit terus coba lagi ya.`;
  }
  return `❌ *GAGAL:* ${msg}`;
}

async function handler(m, { sock, text }) {
  // Raw args: text (args only) -> fallback m.args
  let raw = (typeof text === 'string' ? text : '').trim();
  if (!raw && Array.isArray(m.args)) raw = m.args.join(' ').trim();
  // Kalau serializer ngasih full text (prefix+command), buang kata pertamanya
  const firstWord = raw.split(/\s+/)[0]?.toLowerCase();
  if (['amprem', 'ampremium'].includes(firstWord)) raw = raw.slice(firstWord.length).trim();

  if (!raw) return m.reply(helpText(m));

  const parts = raw.split(/\s+/);
  const sub = parts[0]?.toLowerCase();

  // ---- LANGKAH 2: verifikasi ----
  if (sub === 'verif' || sub === 'verify') {
    let rest = raw.slice(sub.length).trim();
    let email = '', link = '';
    if (rest.includes('|')) {
      const idx = rest.indexOf('|');
      email = rest.slice(0, idx).trim();
      link = rest.slice(idx + 1).trim();
    } else {
      // Fallback tanpa pipe: kata pertama email, sisanya link
      email = parts[1] || '';
      link = parts.slice(2).join(' ').trim();
    }

    if (!email || !EMAIL_RE.test(email)) {
      return m.reply(`⚠️ *Email-nya gak valid!*\n\nFormat:\n\`${m.prefix || '.'}amprem verif email|link-verif\`\n\nContoh:\n\`${m.prefix || '.'}amprem verif emailkamu@gmail.com|https://alight-creative.firebaseapp.com/...\``);
    }
    if (!link) {
      return m.reply(`⚠️ *Link verifikasinya belum ada!*\n\nLu harus copy link dari email Alight Motion dulu (langkah 1), terus tempel di sini.\n\nFormat:\n\`${m.prefix || '.'}amprem verif email|link-verif\``);
    }

    await m.react('🕐');
    try {
      const data = await callApi({ action: 'verify', email, link });
      if (data?.success) {
        // Hapus pesan user yang berisi link (privasi, sama kayak .amverif)
        try { if (m.key && sock) await sock.sendMessage(m.chat, { delete: m.key }); } catch {}
        await m.react('✅');
        return m.reply(
          `✨ *PREMIUM AKTIF!* ✨\n\n` +
          `📧 *Email:* ${email}\n` +
          (data.orderId ? `🆔 *Order:* ${data.orderId}\n` : '') +
          `💬 ${data.message || 'Akun berhasil dipremiumkan!'}\n\n` +
          `_Silakan buka aplikasi Alight Motion, login pake email tersebut._`
        );
      }
      await m.react('❌');
      return m.reply(failMessage(data));
    } catch (err) {
      await m.react('❌');
      return m.reply(`❌ *Gagal konek ke server:*\n${err?.message || err}\n\n_Coba lagi bentar lagi ya._`);
    }
  }

  // ---- LANGKAH 1: kirim magic link ----
  // .amprem send <email>  ATAU  .amprem <email>
  const email = (sub === 'send' ? raw.slice(4) : raw).trim();

  if (!email || !EMAIL_RE.test(email)) {
    return m.reply(
      `⚠️ *Format-nya gini:*\n\n` +
      `${helpText(m)}`
    );
  }

  await m.react('🕐');
  try {
    const data = await callApi({ action: 'send', email });
    if (data?.success) {
      await m.react('✅');
      return m.reply(
        `📩 *MAGIC LINK TERKIRIM* — Langkah 1/2 ✅\n\n` +
        `📧 *Email:* ${email}\n` +
        (data.orderId ? `🆔 *Order:* ${data.orderId}\n` : '') +
        `💬 ${data.message || 'Magic link berhasil dikirim.'}\n\n` +
        `➡️ *SEKARANG LANGKAH 2:*\n` +
        `Cek *inbox/spam* email lu, copy link verifikasi dari Alight Motion, terus kirim:\n` +
        `\`${m.prefix || '.'}amprem verif ${email}|link-verif-dari-email\``
      );
    }
    await m.react('❌');
    return m.reply(failMessage(data));
  } catch (err) {
    await m.react('❌');
    return m.reply(`❌ *Gagal konek ke server:*\n${err?.message || err}\n\n_Coba lagi bentar lagi ya._`);
  }
}

export { pluginConfig as config, handler };