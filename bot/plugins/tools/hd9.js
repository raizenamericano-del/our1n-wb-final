import axios from 'axios';
import FormData from 'form-data';

const config = {
  name: "hd9",
  alias: ["remini9", "enhance2", "upscale2"],
  category: "tools",
  description: "Enhance gambar jadi HD v2 via AlwaysCodex AI (Scale 2x - 6x)",
  usage: ".hd9 [scale] (reply gambar)",
  example: ".hd9 4",
  cooldown: 15,
  energi: 1,
  isEnabled: true,
};

// Helper Uploader khusus Uguu
async function uploadToUguu(buffer) {
  try {
    const form = new FormData();
    form.append('files[]', buffer, { filename: 'image.jpg', contentType: 'image/jpeg' });

    const res = await axios.post('https://uguu.se/upload.php', form, {
      headers: form.getHeaders(),
      timeout: 15000
    });

    if (res.data && res.data.success && res.data.files && res.data.files[0]) {
      return res.data.files[0].url;
    }
  } catch (e) {
    console.error('[UPLOADER UGUU ERROR]', e.message);
  }
  return null;
}

async function handler(m, { sock, text }) {
  const img = m.isImage || (m.quoted && m.quoted.type === "imageMessage");

  if (!img) {
    return m.reply(
      `*🪁 HD IMAGE V2 (CUSTOM SCALE)*\n\n` +
      `> Reply gambar lalu ketik perintah dengan ukuran pilihanmu:\n\n` +
      `• \`${m.prefix}hd9 2\` (Upscale 2x - Cepat & Aman)\n` +
      `• \`${m.prefix}hd9 4\` (Upscale 4x - Tajam)\n` +
      `• \`${m.prefix}hd9 6\` (Upscale 6x - Ultra HD)\n\n` +
      `_Catatan: Jika hanya mengetik \`${m.prefix}hd9\` tanpa angka, otomatis menggunakan Scale 2._`
    );
  }

  // Ambil angka pilihan user dari teks
  let scale = parseInt(text.trim()) || 2;
  
  // Validasi: Hanya izinkan angka 2, 4, atau 6
  if (![2, 4, 6].includes(scale)) scale = 2;

  m.react("🕕");

  try {
    let b = m.quoted?.isMedia ? await m.quoted.download() : await m.download();

    if (!b || !Buffer.isBuffer(b)) {
      throw new Error("Gagal mengunduh media dari WhatsApp.");
    }

    // 1. Upload buffer gambar ke Uguu.se
    const imageUrl = await uploadToUguu(b);
    if (!imageUrl) {
      throw new Error("Gagal mengunggah gambar ke server Uguu.");
    }

    // 2. Tembak ke API AlwaysCodex ai-enhancev2 sesuai scale pilihan user
    const targetApi = `https://api.alwayscodex.my.id/api/imagehd/ai-enhancev2?url=${encodeURIComponent(imageUrl)}&size=${scale}`;

    const res = await axios.get(targetApi, {
      responseType: 'arraybuffer',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      timeout: 60000
    });

    const enhancedBuffer = Buffer.from(res.data);

    await sock.sendMessage(
      m.chat,
      {
        image: enhancedBuffer,
        caption: `✅ *BERHASIL*\n\n> Gambar telah berhasil di-upscale dengan ukuran *${scale}x* via AlwaysCodex AI v2.`,
      },
      { quoted: m }
    );

    m.react("✅");
  } catch (err) {
    console.error("[HD9 Error]", err);
    m.react("❌");
    m.reply(`Maaf, terjadi kesalahan saat memproses gambar: ${err.message}`);
  }
}

export { config, handler };