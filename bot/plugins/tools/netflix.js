import axios from 'axios'

const pluginConfig = {
    name: 'netflix',
    alias: ['nftoken', 'netflixtoken', 'nf'],
    category: 'downloader',
    description: 'Generate akun Netflix premium random menggunakan NFToken',
    usage: '.netflix',
    example: '.netflix',
    isOwner: false,
    isPremium: true,
    isGroup: false,
    isPrivate: false,
    cooldown: 15,
    energi: 2,
    isEnabled: true
}

class NFTokenGenerator {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || 'https://nftoken.zone.id';
    this.timeout = options.timeout || 30000;
    this.headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
      'Referer': `${this.baseUrl}/`,
      'Accept': 'application/json',
      ...options.headers
    };
  }

  async fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);
    try {
      const response = await fetch(url, {
        ...options,
        headers: { ...this.headers, ...options.headers },
        signal: controller.signal
      });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async generate() {
    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}/api/auto-generate`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`HTTP ${response.status}: ${text}`);
      }
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Server mengembalikan success=false');
      }
      if (!data.token) {
        throw new Error('Token tidak ditemukan dalam response');
      }
      return this.formatResult(data);
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(`Timeout: Request melebihi ${this.timeout}ms`);
      }
      throw error;
    }
  }

  formatResult(data) {
    return {
      success: true,
      token: data.token,
      expiry: data.expiry || 'Tidak diketahui',
      type: data.type || 'cookie',
      profile: {
        country: data.profile?.country || 'Tidak diketahui',
        plan: data.profile?.plan || 'Tidak diketahui'
      },
      links: {
        pc: data.links?.pc || `https://netflix.com/?nftoken=${encodeURIComponent(data.token)}`,
        android: data.links?.android || `https://netflix.com/unsupported?nftoken=${encodeURIComponent(data.token)}`,
        tv: data.links?.tv || `https://netflix.com/tv2?nftoken=${encodeURIComponent(data.token)}`
      },
      generatedAt: new Date().toISOString()
    };
  }

  formatForCopy(result) {
    const lines = [
      '🎬 *Netflix Premium (Anya)*',
      '==================',
      `⏰ *Expired:* ${result.expiry}`,
      `🌍 *Country:* ${result.profile.country}`,
      `📦 *Plan:* ${result.profile.plan}`,
      '',
      '🔗 *LINKS:*',
      `🖥️ *PC:* ${result.links.pc}`,
      `📱 *Android:* ${result.links.android}`,
      `📺 *TV:* ${result.links.tv}`,
      '',
      `🔑 *Token:* \`${result.token}\``
    ];
    return lines.join('\n');
  }
}

async function handler(m) {
  try {
    await m.reply('✨ *Sedang men-generate akun Netflix premium, sabar sebentar ya sayang...* 🤍')

    const generator = new NFTokenGenerator({ timeout: 30000 })
    const result = await generator.generate()

    if (!result || !result.success) {
      return m.reply('❌ Gagal men-generate akun Netflix, coba beberapa saat lagi ya!')
    }

    const caption = generator.formatForCopy(result)
    await m.reply(caption)

  } catch (error) {
    console.error('Netflix Plugin Error:', error)
    await m.reply('❌ *Terjadi kesalahan saat mengambil akun Netflix.*\n\n> ' + (error.message || error))
  }
}

export { pluginConfig as config, handler }