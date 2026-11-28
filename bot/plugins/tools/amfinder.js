import axios from 'axios';

const BASE = 'https://amfinder.web.id';

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/event-stream, application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
    'Referer': `${BASE}/`,
    'Origin': BASE,
};

async function findPreset(videoUrl) {
    if (!videoUrl) throw new Error('url wajib diisi');

    const bat = 100;
    const chg = 1;
    const url = `${BASE}/api/find?url=${encodeURIComponent(videoUrl)}&bat=${bat}&chg=${chg}`;

    const res = await axios.get(url, {
        headers: HEADERS,
        responseType: 'stream',
        timeout: 60000,
        validateStatus: () => true,
    });

    if (res.status !== 200) {
        throw new Error(`HTTP ${res.status}`);
    }

    return new Promise((resolve, reject) => {
        let buffer = '';
        let finished = false;

        res.data.on('data', (chunk) => {
            buffer += chunk.toString('utf8');

            const events = buffer.split('\n\n');
            buffer = events.pop();

            for (const evt of events) {
                const lines = evt.split('\n');
                let eventType = 'message';
                let dataLines = [];

                for (const line of lines) {
                    if (line.startsWith('event:')) {
                        eventType = line.slice(6).trim();
                    } else if (line.startsWith('data:')) {
                        dataLines.push(line.slice(5).trim());
                    }
                }

                const rawData = dataLines.join('\n');
                if (!rawData) continue;

                if (eventType === 'result') {
                    try {
                        const parsed = JSON.parse(rawData);
                        finished = true;
                        res.data.destroy();
                        resolve(normalize(parsed, videoUrl));
                        return;
                    } catch (e) {
                        finished = true;
                        reject(new Error('Gagal parse result: ' + e.message));
                        return;
                    }
                }

                if (eventType === 'error') {
                    try {
                        const parsed = JSON.parse(rawData);
                        finished = true;
                        res.data.destroy();
                        reject(new Error(parsed.message || 'Server error'));
                        return;
                    } catch {}
                }
            }
        });

        res.data.on('error', (err) => {
            if (!finished) {
                finished = true;
                reject(new Error(err.message || 'Stream error'));
            }
        });

        res.data.on('end', () => {
            if (!finished) {
                finished = true;
                reject(new Error('Stream closed sebelum ada result'));
            }
        });

        setTimeout(() => {
            if (!finished) {
                finished = true;
                res.data.destroy();
                reject(new Error('Timeout'));
            }
        }, 60000);
    });
}

function normalize(raw, videoUrl) {
    if (raw.ok === false) {
        return {
            status: false,
            url: videoUrl,
            error: raw.error || 'the scraper could not process this link',
        };
    }

    const presetLinks = (raw.presetLinks || []).map((p) => ({
        preset: p.preset || p.link || p.url || null,
        name: p.name || p.title || null,
        source: p.source || null,
        author: p.author || null,
    }));

    return {
        status: true,
        url: videoUrl,
        video: raw.video || null,
        author: raw.author || raw.creator || null,
        title: raw.title || null,
        totalPresets: presetLinks.length,
        presetLinks,
    };
}

const pluginConfig = {
    name: 'amfinder',
    alias: ['am', 'ampreset', 'findpreset'],
    category: 'downloader',
    description: 'Mencari tautan preset Alight Motion (AM) dari video TikTok/Reels',
    usage: '.amfinder <url>',
    example: '.amfinder https://vt.tiktok.com/xxxxxx/',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 1,
    isEnabled: true
};

async function handler(m, { sock, text, args }) {
    try {
        const query = text || (args && args[0]);
        if (!query) {
            return await m.reply(`❌ *Format Salah!*\n\n> Contoh penggunaan:\n> \`${pluginConfig.example}\``);
        }

        await m.reply('🔍 *Sedang mencari preset Alight Motion, mohon tunggu sebentar...*');

        const result = await findPreset(query);

        if (!result.status || !result.presetLinks || result.presetLinks.length === 0) {
            return await m.reply(`❌ *Tidak Ditemukan*\n\n> ${result.error || 'Preset Alight Motion tidak ditemukan untuk tautan tersebut.'}`);
        }

        let caption = `✨ *AM PRESET FINDER* ✨\n\n`;
        if (result.title) caption += `📌 *Judul:* ${result.title}\n`;
        if (result.author) caption += `👤 *Kreator:* ${result.author}\n`;
        caption += `📦 *Total Preset:* ${result.totalPresets}\n\n`;

        result.presetLinks.forEach((p, idx) => {
            caption += `*${idx + 1}. ${p.name || 'Preset ' + (idx + 1)}*\n`;
            if (p.author) caption += `   • Author: ${p.author}\n`;
            if (p.source) caption += `   • Platform: ${p.source}\n`;
            caption += `   • Link: ${p.preset}\n\n`;
        });

        await m.reply(caption.trim());

    } catch (error) {
        console.error('AMFinder Plugin Error:', error);
        await m.reply('❌ *GAGAL*\n\n> ' + error.message);
    }
}

export { pluginConfig as config, handler };