import { prepareWAMessageMedia, proto, downloadMediaMessage, downloadContentFromMessage } from 'ourin'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import config from '../../config.js'

const execFileAsync = promisify(execFile)
const FFMPEG_PATH = ffmpegInstaller.path
const runFfmpeg = (args) => execFileAsync(FFMPEG_PATH, args, { maxBuffer: 64 * 1024 * 1024 })

const pluginConfig = {
    name: 'caudiostiker',
    alias: ['caudiosticker', 'audiostiker', 'cstiker', 'audiosticker', 'stikeraudio', 'stickeraudio', 'figurinhasom', 'saudio'],
    category: 'sticker',
    description: 'Stiker bersuara maks 5 menit (foto + audio / video auto)',
    usage: '.caudiostiker (reply foto/video) atau .caudiostiker Pack|Author',
    example: '.caudiostiker Pack|Author',
    isOwner: false,
    isPremium: true,
    isGroup: false,
    isPrivate: false,
    cooldown: 15,
    energi: 10,
    isEnabled: true
}

// === CONFIG DURASI ===
const MAX_AUDIO_DURATION = 300 // 5 MENIT
const MAX_VIDEO_DURATION = 25 // video tetep 25 detik biar webp gak jebol
const SESSION_SECONDS = 300 // 5 MENIT
const SESSION_LABEL = '5 Menit'

if (!globalThis.__audioStickerSessions) globalThis.__audioStickerSessions = new Map()
const sessions = globalThis.__audioStickerSessions

// === TYPING ALA SHEENA TOTSUKI ===
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }
async function sheenaTyping(sock, chat, text = '') {
    try {
        // Gaya Sheena: ngetik - berhenti - ngetik lagi, kayak manusia
        const bursts = Math.random() < 0.5 ? 2 : 3
        for (let i = 0; i < bursts; i++) {
            await sock.sendPresenceUpdate('composing', chat)
            await new Promise(res => setTimeout(res, 600 + Math.random() * 900))
            await sock.sendPresenceUpdate('paused', chat)
            await new Promise(res => setTimeout(res, 200 + Math.random() * 400))
        }
        // Terakhir ngetik agak lama sesuai panjang teks
        await sock.sendPresenceUpdate('composing', chat)
        await new Promise(res => setTimeout(res, Math.min(800 + text.length * 12, 2500)))
        await sock.sendPresenceUpdate('paused', chat)
    } catch {}
}
async function sheenaThinking(sock, chat) {
    // Buat dipanggil pas proses berat, biar keliatan hidup
    try {
        await sock.sendPresenceUpdate('composing', chat)
        await new Promise(res => setTimeout(res, 1200 + Math.random() * 800))
    } catch {}
}

// === PATCH PROTO BIAR AUDIO NEMPEL DI STIKER ===
function patchProtoInstance(p) {
    const M = p?.Message
    if (!M || M.__audioStickerPatchedV3) return
    if (M.StickerMessage) {
        const prevStickerEncode = M.StickerMessage.encode
        M.StickerMessage.encode = function (message, writer) {
            const audio = message?.audioMessage
            if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) delete message.audioMessage
            const w = prevStickerEncode.call(this, message, writer)
            if (audio && M.AudioMessage) {
                message.audioMessage = audio
                M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim()
            }
            return w
        }
        if (typeof M.StickerMessage.fromObject === 'function') {
            const prev = M.StickerMessage.fromObject
            M.StickerMessage.fromObject = function (object) {
                const msg = prev.call(this, object)
                if (object?.audioMessage) msg.audioMessage = M.AudioMessage?.fromObject ? M.AudioMessage.fromObject(object.audioMessage) : object.audioMessage
                return msg
            }
        }
    }
    const prevMsgEncode = M.encode
    M.encode = function (message, writer) {
        const asm = message?.audioStickerMessage
        if (asm) {
            if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) delete message.stickerMessage
            if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) delete message.audioStickerMessage
        }
        const w = prevMsgEncode.call(this, message, writer)
        if (asm && M.FutureProofMessage) {
            message.audioStickerMessage = asm
            M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
        }
        return w
    }
    if (typeof M.fromObject === 'function') {
        const prev = M.fromObject
        M.fromObject = function (object) {
            const msg = prev.call(this, object)
            if (object?.audioStickerMessage) {
                const inner = object.audioStickerMessage.message || object.audioStickerMessage
                if (inner?.stickerMessage && object.audioStickerMessage.message?.stickerMessage?.audioMessage) {
                    inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage
                }
                msg.audioStickerMessage = { message: inner }
                delete msg.stickerMessage
                if (inner) Object.setPrototypeOf(msg, inner)
            }
            return msg
        }
    }
    M.__audioStickerPatchedV3 = true
}

async function ensurePatched() {
    patchProtoInstance(proto)
    try {
        const mod = await import('ourin')
        if (mod?.proto) patchProtoInstance(mod.proto)
        if (mod?.default?.proto) patchProtoInstance(mod.default.proto)
    } catch {}
}

function getSessionKey(m) { return `${m.chat}:${m.sender}` }
function clearUserSession(key) {
    const ex = sessions.get(key)
    if (ex?.timer) clearTimeout(ex.timer)
    sessions.delete(key)
}
function unwrapMessageContainer(raw) {
    let cur = raw
    for (let i = 0; i < 6 && cur; i++) {
        const next = cur.ephemeralMessage?.message || cur.viewOnceMessageV2?.message || cur.viewOnceMessageV2Extension?.message || cur.viewOnceMessage?.message || cur.documentWithCaptionMessage?.message || cur.editedMessage?.message
        if (!next) break
        cur = next
    }
    return cur || {}
}
// Deteksi media: pakai flag bawaan sc (isVideo/isImage/isSticker/isAudio) + fallback ke mimetype/mtype
function detectMediaInfo(node) {
    if (!node) return { kind: null, mime: '', seconds: 0, mediaObj: null, dlType: null }
    const container = unwrapMessageContainer(node.message || node.fakeObj?.message || {})
    const mtype = node.mtype || node.type || Object.keys(container).find(k => /imageMessage|videoMessage|stickerMessage|audioMessage|documentMessage/i.test(k)) || ''
    const directMsg = node.msg && typeof node.msg === 'object' && (node.msg.mediaKey || node.msg.url || node.msg.directPath || node.msg.mimetype) ? node.msg : null
    const mediaObj = directMsg || container[mtype] || container.videoMessage || container.imageMessage || container.stickerMessage || container.audioMessage || container.documentMessage || (node.mediaKey || node.url || node.directPath ? node : null)
    const mime = String(node.mimetype || mediaObj?.mimetype || '').toLowerCase()
    const seconds = Number(mediaObj?.seconds || node.seconds || node.msg?.seconds || 0)
    if (/video/i.test(mime) || /videoMessage/i.test(mtype) || node.isVideo === true) return { kind: 'video', mime: mime || 'video/mp4', seconds, mediaObj, dlType: /documentMessage/i.test(mtype) ? 'document' : 'video' }
    if (/webp/i.test(mime) || /stickerMessage/i.test(mtype) || node.isSticker === true) return { kind: 'webp', mime: 'image/webp', seconds, isAnimated: Boolean(mediaObj?.isAnimated), mediaObj, dlType: 'sticker' }
    if (/image/i.test(mime) || /imageMessage/i.test(mtype) || node.isImage === true) return { kind: 'image', mime: mime || 'image/jpeg', seconds: 0, mediaObj, dlType: /documentMessage/i.test(mtype) ? 'document' : 'image' }
    if (/audio|ogg|opus|mpeg|mp3|wav|m4a|aac/i.test(mime) || /audioMessage/i.test(mtype) || node.isAudio === true) return { kind: 'audio', mime: mime || 'audio/mpeg', seconds, mediaObj, dlType: /documentMessage/i.test(mtype) ? 'document' : 'audio' }
    return { kind: null, mime: '', seconds: 0, mediaObj: null, dlType: null }
}
async function downloadBuffer(node, info, client) {
    if (!node) return null
    // 1) cara bawaan sc: m.download() / m.quoted.download()
    if (typeof node.download === 'function') {
        try { const buf = await node.download(); if (buf?.length) return buf } catch {}
    }
    // 2) download langsung dari objek media
    if (info?.mediaObj && info?.dlType && (info.mediaObj.mediaKey || info.mediaObj.directPath || info.mediaObj.url)) {
        try {
            const stream = await downloadContentFromMessage(info.mediaObj, info.dlType)
            const chunks = []
            for await (const chunk of stream) chunks.push(chunk)
            const buf = Buffer.concat(chunks)
            if (buf.length) return buf
        } catch {}
    }
    // 3) fallback downloadMediaMessage
    if (node.fakeObj?.message || node.message) {
        try {
            const msgObj = node.fakeObj?.message ? node.fakeObj : node
            const buf = await downloadMediaMessage(msgObj, 'buffer', {}, { logger: { info: () => {}, error: () => {}, warn: () => {} }, reuploadRequest: client?.updateMediaMessage })
            if (buf?.length) return buf
        } catch {}
    }
    return null
}
function buildExifPayload(packname, author) {
    const json = { 'sticker-pack-id': 'com.sheena.audiosticker', 'sticker-pack-name': String(packname ?? ''), 'sticker-pack-publisher': String(author ?? ''), emojis: ['🔊'] }
    const exifAttr = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8')
    const exif = Buffer.concat([exifAttr, jsonBuff])
    exif.writeUIntLE(jsonBuff.length, 14, 4)
    return exif
}
function injectExifRiffFallback(webpBuffer, exifData) {
    if (!Buffer.isBuffer(webpBuffer) || webpBuffer.length < 16 || webpBuffer.toString('ascii', 0, 4) !== 'RIFF' || webpBuffer.toString('ascii', 8, 12) !== 'WEBP') return webpBuffer
    const chunks = []
    let offset = 12, hasVp8x = false, isAnim = false
    while (offset + 8 <= webpBuffer.length) {
        const id = webpBuffer.toString('ascii', offset, offset + 4)
        const size = webpBuffer.readUInt32LE(offset + 4)
        const padded = size + (size % 2)
        const end = Math.min(webpBuffer.length, offset + 8 + padded)
        const rawChunk = Buffer.from(webpBuffer.subarray(offset, end))
        if (id === 'VP8X') hasVp8x = true
        if (id === 'ANIM' || id === 'ANMF') isAnim = true
        if (id !== 'EXIF') chunks.push({ id, rawChunk })
        offset = end
    }
    if (!hasVp8x) {
        const vp8x = Buffer.alloc(18)
        vp8x.write('VP8X', 0, 4, 'ascii'); vp8x.writeUInt32LE(10, 4); vp8x[8] = 0x18
        vp8x.writeUIntLE(511, 12, 3); vp8x.writeUIntLE(511, 15, 3)
        chunks.unshift({ id: 'VP8X', rawChunk: vp8x })
    } else {
        const e = chunks.find(c => c.id === 'VP8X')
        if (e && e.rawChunk.length >= 18) { e.rawChunk[8] |= 0x08; if (isAnim) e.rawChunk[8] |= 0x02 }
    }
    const padByte = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
    const exifHeader = Buffer.alloc(8); exifHeader.write('EXIF', 0, 4, 'ascii'); exifHeader.writeUInt32LE(exifData.length, 4)
    chunks.push({ id: 'EXIF', rawChunk: Buffer.concat([exifHeader, exifData, padByte]) })
    const body = Buffer.concat(chunks.map(c => c.rawChunk))
    const header = Buffer.alloc(12); header.write('RIFF', 0, 4, 'ascii'); header.writeUInt32LE(body.length + 4, 4); header.write('WEBP', 8, 4, 'ascii')
    return Buffer.concat([header, body])
}
async function addStickerExif(webpBuffer, packname, author) {
    const exifData = buildExifPayload(packname, author)
    try {
        const webpMod = await import('node-webpmux')
        const WebpImage = webpMod.default?.Image || webpMod.Image || webpMod.default
        if (WebpImage) { const img = new WebpImage(); await img.load(webpBuffer); img.exif = exifData; return await img.save(null) }
    } catch {}
    return injectExifRiffFallback(webpBuffer, exifData)
}
function isWebpAnimated(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 22) return false
    if (buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0) return true
    return buf.includes(Buffer.from('ANIM'))
}
async function videoBufferToAnimatedWebp(buffer) {
    const tmpId = randomBytes(6).toString('hex')
    const inPath = path.join(os.tmpdir(), `as_vid_${tmpId}.mp4`)
    const outPath = path.join(os.tmpdir(), `as_out_${tmpId}.webp`)
    const encodeAttempt = async (fps, qv) => {
        await runFfmpeg(['-y', '-i', inPath, '-t', String(MAX_VIDEO_DURATION), '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`, '-c:v', 'libwebp', '-lossless', '0', '-compression_level', '6', '-q:v', String(qv), '-loop', '0', '-preset', 'picture', '-an', '-vsync', '0', outPath])
        return await fs.readFile(outPath)
    }
    try {
        await fs.writeFile(inPath, buffer)
        let webp = null
        for (const [fps, qv] of [[10, 50], [8, 36], [6, 24], [5, 16]]) {
            webp = await encodeAttempt(fps, qv)
            if (webp.length <= 880 * 1024) break
        }
        return webp
    } finally { await fs.unlink(inPath).catch(() => {}); await fs.unlink(outPath).catch(() => {}) }
}
async function imageBufferToWebp(buffer) {
    try {
        const sharp = (await import('sharp')).default
        return await sharp(buffer, { animated: true }).rotate().resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82 }).toBuffer()
    } catch {
        const tmpId = randomBytes(6).toString('hex')
        const inPath = path.join(os.tmpdir(), `as_img_${tmpId}.jpg`)
        const outPath = path.join(os.tmpdir(), `as_img_out_${tmpId}.webp`)
        try {
            await fs.writeFile(inPath, buffer)
            await runFfmpeg(['-y', '-i', inPath, '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', '80', '-an', outPath])
            return await fs.readFile(outPath)
        } finally { await fs.unlink(inPath).catch(() => {}); await fs.unlink(outPath).catch(() => {}) }
    }
}
async function buildStickerWithExif(buffer, kind, packname, author) {
    let rawWebp = buffer
    if (kind === 'video') rawWebp = await videoBufferToAnimatedWebp(buffer)
    else if (kind === 'image') rawWebp = await imageBufferToWebp(buffer)
    return await addStickerExif(rawWebp, packname, author)
}
function parseFfmpegDuration(stderrText) {
    const matches = [...String(stderrText || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
    if (!matches.length) return 0
    const last = matches[matches.length - 1]
    return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
}
function generateWaveform(seedBuf, length = 64) {
    const wf = Buffer.alloc(length)
    for (let i = 0; i < length; i++) { const b = seedBuf?.length ? seedBuf[(i * 19 + 7) % seedBuf.length] : i * 11; wf[i] = 18 + (b % 76) }
    return wf
}
async function convertToOggOpus(buffer, ext = 'mp3') {
    const tmpId = randomBytes(6).toString('hex')
    const inPath = path.join(os.tmpdir(), `ptt_in_${tmpId}.${ext}`)
    const outPath = path.join(os.tmpdir(), `ptt_out_${tmpId}.ogg`)
    try {
        await fs.writeFile(inPath, buffer)
        // 5 menit pake 24k biar gak jebol size, tetep jernih buat voice/lagu
        const { stderr } = await runFfmpeg(['-y', '-i', inPath, '-vn', '-map', '0:a:0', '-t', String(MAX_AUDIO_DURATION), '-af', 'aresample=48000:async=1:first_pts=0', '-c:a', 'libopus', '-b:a', '24k', '-vbr', 'on', '-compression_level', '10', '-ac', '1', '-ar', '48000', '-application', 'audio', '-avoid_negative_ts', 'make_zero', '-f', 'ogg', outPath])
        const oggBuffer = await fs.readFile(outPath)
        if (!oggBuffer || oggBuffer.length < 200) throw new Error('Jalur audio kosong atau terlalu pendek.')
        return { oggBuffer, realSeconds: parseFfmpegDuration(stderr) }
    } finally { await fs.unlink(inPath).catch(() => {}); await fs.unlink(outPath).catch(() => {}) }
}
async function buildAudioMessageFromBuffer(client, buffer, ext, fallbackSeconds = 0) {
    const { oggBuffer, realSeconds } = await convertToOggOpus(buffer, ext)
    const { audioMessage } = await prepareWAMessageMedia({ audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { upload: client.waUploadToServer })
    const chosenSec = realSeconds > 0 ? realSeconds : fallbackSeconds > 0 ? fallbackSeconds : 5
    audioMessage.seconds = Math.max(1, Math.min(MAX_AUDIO_DURATION, Math.round(chosenSec)))
    audioMessage.ptt = true
    audioMessage.mimetype = 'audio/ogg; codecs=opus'
    if (!audioMessage.waveform?.length) audioMessage.waveform = generateWaveform(oggBuffer)
    return audioMessage
}
async function sendCombinedAudioSticker(client, chat, stickerBuffer, isAnimated, audioMsg) {
    await ensurePatched()
    const prepared = await prepareWAMessageMedia({ sticker: stickerBuffer, isAnimated }, { upload: client.waUploadToServer })
    prepared.stickerMessage.isAnimated = Boolean(isAnimated)
    prepared.stickerMessage.audioMessage = audioMsg
    const payload = { __proto__: prepared, audioStickerMessage: { message: prepared }, messageContextInfo: { messageSecret: randomBytes(32) } }
    await client.relayMessage(chat, payload, {})
}

async function startStickerSession({ m, sock, stickerBuffer, isAnimated, packname, author, prefix, command }) {
    const key = getSessionKey(m)
    clearUserSession(key)
    const timer = setTimeout(() => {
        if (sessions.has(key)) {
            sessions.delete(key)
            sock.sendMessage(m.chat, { text: `⏰ *SESI AUDIO STICKER BERAKHIR*\n> _${pick(['Ehh, kelamaan nih...', 'Sheena udah nungguin loh~', 'Yahh, waktunya abis...'])} Waktu tunggu ${SESSION_LABEL} telah habis. Silakan kirim ulang foto jika ingin membuat Audio Sticker._` }, { quoted: m }).catch(() => {})
        }
    }, SESSION_SECONDS * 1000)
    sessions.set(key, { stickerBuffer, isAnimated, packname, author, expiresAt: Date.now() + SESSION_SECONDS * 1000, processing: false, timer })
    await sheenaTyping(sock, m.chat, 'Sesi audio sticker aktif')
    return m.reply(
        `✦ *SESI AUDIO STICKER AKTIF* ✦\n` +
        `> _${pick(['Yayy, fotonya udah Sheena simpen!', 'Oke oke, udah Sheena pegang nih fotonya~', 'Ehehe, fotonya lucu, Sheena simpen dulu yaa~'])}_\n\n` +
        `╭─「 *DETAIL SESI* 」\n` +
        `│ ◦ *Pack* : *${packname}*\n` +
        `│ ◦ *Author* : *${author}*\n` +
        `│ ◦ *Tipe* : \`${isAnimated ? 'Animated GIF' : 'Static Image'}\`\n` +
        `│ ◦ *Durasi Audio Maks* : \`${MAX_AUDIO_DURATION} Detik / 5 Menit\`\n` +
        `│ ◦ *Estimasi Waktu* : \`${SESSION_LABEL}\`\n` +
        `╰───────────────\n\n` +
        `╭─「 *LANGKAH SELANJUTNYA* 」\n` +
        `│ 1. Kirim *Audio MP3 / Voice Note / Video* langsung ke chat ini\n` +
        `│ 2. Atau *Reply Audio / Voice Note / Video* dengan \`${prefix}${command}\`\n` +
        `│ 3. Ketik \`${prefix}${command} batal\` untuk membatalkan\n` +
        `╰───────────────`
    )
}

async function consumeSessionWithAudio(m, sock, session, audioNode, audioInfo) {
    const key = getSessionKey(m)
    session.processing = true
    await sock.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})
    await sheenaThinking(sock, m.chat)
    try {
        const audioBuf = await downloadBuffer(audioNode, audioInfo, sock)
        if (!audioBuf?.length) throw new Error('Gagal mengunduh file audio/video.')
        const ext = audioInfo.kind === 'video' ? 'mp4' : /ogg|opus/i.test(audioInfo.mime) ? 'ogg' : /mp4|m4a|aac/i.test(audioInfo.mime) ? 'm4a' : 'mp3'
        const audioMsg = await buildAudioMessageFromBuffer(sock, audioBuf, ext, audioInfo.seconds)
        await sendCombinedAudioSticker(sock, m.chat, session.stickerBuffer, session.isAnimated, audioMsg)
        clearUserSession(key)
        await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
    } catch (err) {
        session.processing = false
        console.error('[AUDIOSTICKER SESSION ERROR]', err)
        await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
        await m.reply(`❌ ${pick(['Ehh gagal nih...', 'Huuu, Sheena gagal...', 'Yahh error...'])} Gagal menggabungkan suara ke stiker: ${err?.message || String(err)}`)
    }
}

async function handler(m, { sock }) {
    const prefix = m.prefix || '.'
    const command = m.command || 'caudiostiker'
    // di sc ini m.text sudah berisi argumen saja (tanpa prefix+command)
    const rawText = String(m.text || '').trim()
    const key = getSessionKey(m)
    const activeSession = sessions.get(key)

    if (/^(batal|cancel|stop)$/i.test(rawText)) {
        if (!activeSession) return m.reply('⚠️ Tidak ada sesi Audio Sticker yang sedang aktif.')
        clearUserSession(key)
        await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
        return m.reply('✅ Oke oke, sesinya Sheena batalin yaa~')
    }

    const ownInfo = detectMediaInfo(m)
    const quoted = m.quoted
    const quotedInfo = detectMediaInfo(quoted)
    const hasOwnVisual = ['video', 'image', 'webp'].includes(ownInfo.kind)
    const hasQuotedVisual = ['video', 'image', 'webp'].includes(quotedInfo.kind)
    const hasOwnAudio = ownInfo.kind === 'audio'
    const hasQuotedAudio = quotedInfo.kind === 'audio'

    if (activeSession && !activeSession.processing && (hasOwnAudio || hasQuotedAudio) && !hasOwnVisual) {
        return await consumeSessionWithAudio(m, sock, activeSession, hasOwnAudio ? m : quoted, hasOwnAudio ? ownInfo : quotedInfo)
    }

    if (!hasOwnVisual && !hasQuotedVisual && !hasOwnAudio && !hasQuotedAudio) {
        if (activeSession) {
            const remSec = Math.max(1, Math.ceil((activeSession.expiresAt - Date.now()) / 1000))
            const remMin = (remSec / 60).toFixed(1)
            await sheenaTyping(sock, m.chat, 'Sesi masih aktif')
            return m.reply(`⏳ *SESI MASIH AKTIF (${remMin} MENIT LAGI)*\n\nSilakan kirim *Audio MP3 / Voice Note* atau reply sebuah audio dengan \`${prefix}${command}\`.\nKetik \`${prefix}${command} batal\` untuk membatalkan sesi.`)
        }
        await sheenaTyping(sock, m.chat, 'Cara pakainya...')
        return m.reply(
            `✦ *AUDIO STICKER GENERATOR* ✦\n` +
            `> _${pick(['Mau bikin stiker yang bisa bunyi? Sini Sheena bantuin~', 'Ehehe, stiker bersuara? Bisa dong, Sheena yang buatin~'])}_\n\n` +
            `╭─「 *CARA PAKAI (VERSI FOTO)* 」\n` +
            `│ 1. Kirim/Reply *Foto* dengan \`${prefix}${command}\`\n` +
            `│ 2. Bot akan membuka sesi selama *${SESSION_LABEL}*\n` +
            `│ 3. Kirim/Reply *Audio MP3 / Voice Note* (maks 5 Menit)!\n` +
            `╰───────────────\n\n` +
            `╭─「 *CARA PAKAI (VERSI VIDEO)* 」\n` +
            `│ ◦ Kirim/Reply *Video (maks ${MAX_VIDEO_DURATION} detik)* dengan \`${prefix}${command}\`\n` +
            `│   _(Otomatis jadi stiker GIF bergerak + suara video)_\n` +
            `│ ◦ Custom Pack: \`${prefix}${command} PackName|Author\`\n` +
            `╰───────────────`
        )
    }

    if (!hasOwnVisual && !hasQuotedVisual && (hasOwnAudio || hasQuotedAudio)) {
        await sheenaTyping(sock, m.chat, 'Foto belum dipilih')
        return m.reply(`⚠️ *EHH FOTO / STIKER BELUM DIPILIH* 🥺\n\nSilakan kirim atau reply *Foto / Stiker* terlebih dahulu dengan perintah \`${prefix}${command}\`, lalu Sheena kasih waktu *${SESSION_LABEL}* buat kamu bales audio ini yaa~`)
    }

    await sock.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})
    try {
        await ensurePatched()
        const [customPack, customAuth] = rawText.includes('|') ? rawText.split('|').map(s => s.trim()) : [rawText, '']
        const packname = customPack || config.sticker?.packname || config.bot?.name || 'Ourin-AI'
        const author = customAuth || config.sticker?.author || config.owner?.name || m.pushName || 'Sticker'
        const visualNode = hasOwnVisual ? m : quoted
        const visualInfo = hasOwnVisual ? ownInfo : quotedInfo
        const isVideo = visualInfo.kind === 'video'
        if (isVideo && (visualInfo.seconds || 0) > MAX_VIDEO_DURATION) {
            await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
            return m.reply(`⚠️ Huuu, video-nya kepanjangan >_<\nMaksimal *${MAX_VIDEO_DURATION} detik* aja yaa buat jadi Audio Sticker.`)
        }
        await sheenaTyping(sock, m.chat, 'Oke, Sheena proses stikernya yaa~')
        const visualData = await downloadBuffer(visualNode, visualInfo, sock)
        if (!visualData?.length) throw new Error('Gagal mengunduh media foto/video.')
        const stickerBuffer = await buildStickerWithExif(visualData, visualInfo.kind, packname, author)
        const isAnimated = isVideo || isWebpAnimated(stickerBuffer)

        if (hasOwnVisual && hasQuotedAudio) {
            const audioBuf = await downloadBuffer(quoted, quotedInfo, sock)
            if (!audioBuf?.length) throw new Error('Gagal mengunduh audio yang di-reply.')
            const ext = /ogg|opus/i.test(quotedInfo.mime) ? 'ogg' : /mp4|m4a|aac/i.test(quotedInfo.mime) ? 'm4a' : 'mp3'
            const audioMsg = await buildAudioMessageFromBuffer(sock, audioBuf, ext, quotedInfo.seconds)
            await sendCombinedAudioSticker(sock, m.chat, stickerBuffer, isAnimated, audioMsg)
            clearUserSession(key)
            await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
            return
        }
        if (isVideo) {
            try {
                const audioMsg = await buildAudioMessageFromBuffer(sock, visualData, 'mp4', visualInfo.seconds)
                await sendCombinedAudioSticker(sock, m.chat, stickerBuffer, true, audioMsg)
                clearUserSession(key)
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
                return
            } catch {
                return await startStickerSession({ m, sock, stickerBuffer, isAnimated: true, packname, author, prefix, command })
            }
        }
        return await startStickerSession({ m, sock, stickerBuffer, isAnimated, packname, author, prefix, command })
    } catch (e) {
        console.error('[AUDIOSTICKER ERROR]', e)
        await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
        await m.reply(`❌ Huuu gagal nih... ${e?.message || String(e)}`)
    }
}

// Pengganti handler.before: di sc ini hook pesan non-command pakai export "*AnswerHandler"
// Dipanggil untuk tiap pesan; return true kalau pesan sudah diproses.
async function caudiostikerAnswerHandler(m, sock) {
    if (!m || m.fromMe || m.isCommand) return false
    const key = getSessionKey(m)
    const session = sessions.get(key)
    if (!session || session.processing) return false
    if (Date.now() > session.expiresAt) { clearUserSession(key); return false }
    const bodyText = String(m.body || m.text || '').trim()
    const ownInfo = detectMediaInfo(m)
    const quotedInfo = detectMediaInfo(m.quoted)
    const isDirectAudio = ownInfo.kind === 'audio'
    const isReplyToAudio = !bodyText && quotedInfo.kind === 'audio'
    if (!isDirectAudio && !isReplyToAudio) return false
    await consumeSessionWithAudio(m, sock, session, isDirectAudio ? m : m.quoted, isDirectAudio ? ownInfo : quotedInfo)
    return true
}

export { pluginConfig as config, handler, caudiostikerAnswerHandler }
