/**
 * AMSENDVIP — Kirim magic link verif Alight Motion Pro (apiii-xrina.my.id)
 * Langsung tembak /premium/am-send — TANPA antrian ACC owner
 * (beda sama .amsend lama yang nexadev + antrean .amacc).
 * Limit API ±10 request/24 jam per key — makanya premium + cooldown.
 * Alur: .amsendvip <email> → cek inbox → salin link alight-creative
 * dari email → .amverifvip <email> <link>
 * Konektor: axios → fallback curl (anti Cloudflare). env: XRINA_BASE, XRINA_KEY
 */

import axios from 'axios'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileP = promisify(execFile)
const API_BASE = process.env.XRINA_BASE || 'https://apiii-xrina.my.id'
const API_KEY = process.env.XRINA_KEY || 'rin_5e195992dbf9574945'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const TIMEOUT_MS = 45000

const pluginConfig = {
    name: 'amsendvip',
    alias: ['amsendv', 'sendamvip', 'ammagic'],
    category: 'tools',
    description: 'Kirim email magic link verifikasi Alight Motion Pro (langsung, tanpa ACC)',
    usage: '.amsendvip <email>',
    example: '.amsendvip emailkamu@gmail.com',
    isOwner: false,
    isPremium: true,
    isGroup: false,
    isPrivate: false,
    cooldown: 30,
    energi: 5,
    isEnabled: true
}

// ── API caller lapis dobel: axios → curl (anti Cloudflare) ──────────────
async function apiGet(path, params) {
    const url = new URL(`${API_BASE}${path}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
    let lastErr = null, stat = 0
    try {
        const res = await axios.get(url.toString(), {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            timeout: TIMEOUT_MS
        })
        return res.data
    } catch (e) {
        lastErr = e
        const body = e && e.response && e.response.data
        // API jawab pake JSON (mis. 429 Limit Habis) → oper langsung, jangan di-curl ulang
        if (body && typeof body === 'object' && body.message) return body
        stat = (e && e.response && e.response.status) || 0
        if (stat && stat !== 403 && stat !== 503) throw e
    }
    if (process.env.XRINA_NO_CURL === '1') {
        if (stat === 403 || stat === 503) throw new Error(`API keblokir Cloudflare dari server bot (HTTP ${stat})`)
        throw new Error(`API gak bisa dihubungin (${String((lastErr && (lastErr.code || lastErr.message)) || 'error').slice(0, 60)})`)
    }
    try {
        const args = ['-s', '-m', String(Math.round(TIMEOUT_MS / 1000)), '-A', UA, '-H', 'Accept: application/json', url.toString()]
        const { stdout } = await execFileP('curl', args, { timeout: TIMEOUT_MS + 5000, maxBuffer: 10 * 1024 * 1024 })
        try { return JSON.parse(stdout) } catch { return { __raw: stdout } }
    } catch (e2) {
        throw new Error(`API gak bisa dihubungin via axios maupun curl (${String((e2 && e2.message) || e2).slice(0, 60)})`)
    }
}

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

async function handler(m, { text, prefix }) {
    const email = (text || '').trim().split(/\s+/)[0] || ''
    const p = prefix || '.'

    if (!email || !RE_EMAIL.test(email)) {
        await m.react('❌')
        await m.reply(
            `Format: ${p}amsendvip <email>\n` +
            `Contoh: ${p}amsendvip emailkamu@gmail.com\n\n` +
            `Email harus aktif — link verifikasinya dikirim ke situ.`
        )
        return
    }

    await m.react('⏳')
    let d
    try {
        d = await apiGet('/premium/am-send', { email, apikey: API_KEY })
    } catch (e) {
        await m.react('❌')
        await m.reply(`❌ ${String((e && e.message) || e).slice(0, 150)}`)
        return
    }

    if (d && typeof d === 'object' && d.status === true) {
        await m.react('✅')
        await m.reply(
            `✅ Magic link AM Pro udah dikirim ke *${email}*.\n` +
            `Cek kotak masuk / SPAM.\n\n` +
            `Lanjutan: buka email → salin link yang mulai dari ` +
            `https://alight-creative.firebaseapp.com/... → kirim\n` +
            `${p}amverifvip ${email} <link-nya>`
        )
    } else if (d && typeof d === 'object' && d.status === false) {
        await m.react('❌')
        await m.reply(`❌ ${String(d.message || 'API nolak request').slice(0, 200)}`)
    } else {
        await m.react('❌')
        await m.reply('❌ Respon API gak dikenal (kemungkinan keblokir Cloudflare). Coba lagi nanti.')
    }
}

export { pluginConfig as config, handler }