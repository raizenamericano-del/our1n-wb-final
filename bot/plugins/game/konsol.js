import fs from 'fs'
import MB from '../../src/lib/MB.js'

const { AIRich } = MB

const HTML_PATH = new URL('../../assets/konsol/fikzz-station.html', import.meta.url)
let cache = null
const loadHtml = () => (cache ??= fs.readFileSync(HTML_PATH, 'utf8'))

const pluginConfig = {
    name: 'konsol',
    alias: ['console', 'gameboy', 'gamestation', 'station', 'arcade', 'ps'],
    category: 'game',
    description: 'Fikzz Station: konsol game portable gaya pixel (Snake, Pong, Tetris, Breakout, Star Raid, Flap, Dino Run)',
    usage: '.konsol',
    example: '.konsol',
    isOwner: false,
    isPremium: false,
    cooldown: 5,
    energi: 0,
    isEnabled: true
}

async function handler(m, { sock, config }) {
    await m.react('⏳')
    const botName = config?.bot?.name || 'Fikzz Station'

    try {
        const rich = new AIRich(sock)
            .setTitle('🎮 Fikzz Station')
            .setFooter(botName)

        await rich.send(m.chat, { quoted: m })
        await new Promise(r => setTimeout(r, 400))

        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: loadHtml()
                }
            }
        })

        await rich.sendEdit()
        await m.react('🎮')
    } catch (error) {
        console.error('Konsol Plugin Error:', error)
        await m.reply('❌ *GAGAL*\n\n> ' + error.message)
    }
}

export { pluginConfig as config, handler }
