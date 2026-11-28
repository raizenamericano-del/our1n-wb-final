import fs from 'fs'

const GAME_DIR = new URL('../../assets/allgame/', import.meta.url)
const MAX_BYTES = 700 * 1024
const cache = new Map()

const prettify = name => name
    .replace(/\.html?$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())

function readGame(file) {
    const full = new URL(file, GAME_DIR)
    const { mtimeMs } = fs.statSync(full)
    const hit = cache.get(file)
    if (hit && hit.mtimeMs === mtimeMs) return hit

    const html = fs.readFileSync(full, 'utf8')
    const title = html.match(/<!--\s*tab:\s*(.+?)\s*-->/i)?.[1] || prettify(file)
    const entry = { file, title, html, mtimeMs }
    cache.set(file, entry)
    return entry
}

function loadGames(filter) {
    if (!fs.existsSync(GAME_DIR)) return []
    const games = fs.readdirSync(GAME_DIR)
        .filter(f => /\.html?$/i.test(f))
        .sort()
        .map(readGame)

    if (!filter) return games
    const key = filter.toLowerCase().replace(/[^a-z0-9]/g, '')
    return games.filter(g => g.file.toLowerCase().replace(/[^a-z0-9]/g, '').includes(key))
}

const pluginConfig = {
    name: 'gamehub',
    alias: ['hubgame', 'gamehtml'],
    category: 'game',
    description: 'Game center dari file HTML di assets/allgame, tiap file jadi satu tab',
    usage: '.gamehub [nama]',
    example: '.gamehub streetfighter',
    cooldown: 5,
    isEnabled: true
}

async function handler(m, { sock, args, prefix, command, config }) {
    const games = loadGames(args[0])

    if (!games.length) {
        return m.reply(args[0]
            ? `Game "${args[0]}" tidak ditemukan di assets/allgame.`
            : 'Belum ada file .html di assets/allgame.')
    }

    const size = games.reduce((a, g) => a + Buffer.byteLength(g.html), 0)
    if (games.length > 1 && size > MAX_BYTES) {
        const list = games.map(g => `◈ ${prefix}${command} ${g.file.replace(/\.html?$/i, '')}`).join('\n')
        return m.reply(`Total game terlalu besar untuk satu pesan, pilih salah satu:\n\n${list}`)
    }

    await m.react('⏳')

    try {
        const botName = config?.bot?.name || 'Fikzz'

        const data = {
            response_id: 'FikzzGameHub',
            sections: [{
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title: `${botName} Game`,
                        is_in_progress: true
                    }
                }
            }],
            embedded_screens: [{
                title: botName,
                content: [{
                    __typename: 'FOAIDNixelButtonSheets',
                    tabs: games.map((g, i) => ({
                        id: `tab_${i}`,
                        tab_header: g.title,
                        sections: [{
                            __typename: 'GenAIUnifiedResponseSection',
                            view_model: {
                                __typename: 'GenAISingleLayoutViewModel',
                                primitive: {
                                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                                    payload: g.html,
                                    url: 'https://example.com',
                                    trusted_sources: ['example.com']
                                }
                            }
                        }],
                        step_entries: []
                    }))
                }]
            }]
        }

        await sock.relayMessage(m.chat, {
            messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2,
                botMetadata: {
                    messageDisclaimerText: '',
                    richResponseSourcesMetadata: {}
                }
            },
            botForwardedMessage: {
                message: {
                    richResponseMessage: {
                        messageType: 1,
                        unifiedResponse: {
                            data: Buffer.from(JSON.stringify(data)).toString('base64')
                        },
                        contextInfo: {
                            forwardingScore: 1,
                            isForwarded: true,
                            forwardedAiBotMessageInfo: { botJid: '0@bot' },
                            forwardOrigin: 4
                        }
                    }
                }
            }
        }, {})

        await m.react('🎮')
    } catch (e) {
        console.error('GameHub Error:', e)
        await m.react('❌')
        await m.reply(`Gagal: ${e.message}`)
    }
}

export { pluginConfig as config, handler }