import axios from 'axios'
import { nexrayEditImage } from '../../src/lib/ourin-nexray.js'
import { uploadImage } from '../../src/lib/ourin-uploader.js'
import { f } from '../../src/lib/ourin-http.js'
import te from '../../src/lib/ourin-error.js'
const pluginConfig = {
    name: 'toghibli',
    alias: ['ghibli', 'ghiblistyle'],
    category: 'ai',
    description: 'Ubah gambar ke style Ghibli',
    usage: '.toghibli (reply gambar)',
    example: '.toghibli',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 30,
    energi: 2,
    isEnabled: true
}

async function handler(m, { sock }) {
    const isImage = m.isImage || (m.quoted && m.quoted.type === 'imageMessage')
    
    if (!isImage) {
        return m.reply(`🎨 *ɢʜɪʙʟɪ sᴛʏʟᴇ*\n\n> Kirim/reply gambar untuk diubah ke style Ghibli\n\n\`${m.prefix}toghibli\``)
    }
    
    m.react('🕕')
    
    try {
        let buffer
        if (m.quoted && m.quoted.isMedia) {
            buffer = await m.quoted.download()
        } else if (m.isMedia) {
            buffer = await m.download()
        }
        
        if (!buffer) {
            m.react('❌')
            return m.reply(`❌ Gagal mendownload gambar`)
        }
        
        let out = null
        try {
            const imageUrl = await uploadImage(buffer, 'image.jpg')
            const res = await f(`https://api-faa.my.id/faa/toghibli?url=${encodeURIComponent(imageUrl)}`, 'arrayBuffer')
            if (res) out = Buffer.from(res)
        } catch (e) {
            console.error('[Toghibli] sumber utama gagal:', e.message)
        }
        if (!out) {
            out = await nexrayEditImage(buffer, 'Transform this image into Studio Ghibli anime style: soft watercolor backgrounds, warm hand-painted look, gentle colors. Keep the original subjects and composition.')
        }
        
        m.react('✅')
        
        await sock.sendMedia(m.chat, out, null, m, {
            type: 'image',
        })
        
    } catch (error) {
        m.react('☢')
        m.reply(te(m.prefix, m.command, m.pushName))
    }
}

export { pluginConfig as config, handler }