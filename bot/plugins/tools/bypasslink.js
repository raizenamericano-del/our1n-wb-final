import fetch from 'node-fetch';

const pluginConfig = {
    name: 'bypasslink',
    alias: ['bypass', 'shortlinkbypass', 'safelinkbypass'],
    category: 'tools',
    description: 'Lewati tautan iklan dan shortlink (Safelink, Ouou, Shorturl, dll) secara otomatis',
    usage: '.bypasslink <url>',
    example: '.bypasslink https://ouo.io/xxxx',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 5,
    energi: 1,
    isEnabled: true
};

async function handler(m, commandContext) {
    let conn = commandContext?.sock || commandContext?.conn;
    let text = commandContext?.text;
    let usedPrefix = commandContext?.usedPrefix || '.';
    let command = commandContext?.command || 'bypasslink';

    if (!text || !text.trim()) {
        return await m.reply(`🔓 *SHORTLINK BYPASS*\n\nLewati tautan iklan dan shortlink (Safelink, Ouou, Shorturl, dll), *Sayang*!\n\n*Contoh:*\n\`${usedPrefix + command} https://ouo.io/xxxx\``);
    }

    try {
        await conn.sendMessage(m.chat, { react: { text: "⏳", key: m.key } });

        let url = text.trim();
        
        // Auto-fix jika user lupa menuliskan https:// atau http:// di depannya
        if (!/^https?:\/\//i.test(url)) {
            url = 'https://' + url;
        }

        let apiKey = global.apikey?.jereapi || '';
        let baseUrl = global.web || '';
        let apiUrl = `${baseUrl}/api/tools/bypasslink?apikey=${apiKey}`;

        let res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });

        let json = await res.json();
        if (!json.status) throw new Error(json.error || json.detail || "Gagal melakukan bypass pada link tersebut.");

        let data = json.result || {};
        let caption = `🔓 *BYPASS LINK BERHASIL* 🔓\n\n`;
        caption += `🔗 *Original URL:*\n${data.original_url || url}\n\n`;
        caption += `🎯 *Bypassed URL:*\n\`${data.bypassed_url || '-'}\`\n\n`;
        caption += `🌐 *Platform:* ${data.platform || 'Unknown'}\n\n`;
        caption += `✨ *Request by:* ${m.pushName || 'User'}\n> *Anna Yamada MD*`;

        await m.reply(caption);
        await conn.sendMessage(m.chat, { react: { text: "✅", key: m.key } });

    } catch (error) {
        console.error('Bypass Link Error:', error);
        await conn.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
        await m.reply(`❌ *Bypass Gagal, Sayang*\n\n> Error: ${error.message}`);
    }
}

export { pluginConfig as config, handler };