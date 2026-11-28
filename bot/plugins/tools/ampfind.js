/**
 * ╭──────────────────────────────────────╮
 * │      AM PRESET FINDER — OurinDeluxe   │
 * ├──────────────────────────────────────┤
 * │ Sumber  : scrape web ampresetv2.netlify.app
 * │           ("AM Preset Finder" — cari link preset
 * │            Alight Motion dari link video TikTok)
 * │           (pindahan domain dari ampencaripresetv2 — lama udah mati/503)
 * │ Adaptasi: plugin GetoDeluxe (ourin-md)
 * │ Scan    : deskripsi video, bio kreator, link-in-bio,
 * │           komentar & balasan (via SSE /api/find situs)
 * │ Fallback: scan langsung tikwm.com (video + 50 komentar)
 * │ Output  : link preset XML/5MB + judul, ukuran, sumber
 * ╰──────────────────────────────────────╯
 *
 * Cara kerja situs aslinya (hasil bedah bundle JS):
 * - Path utama  : EventSource GET /api/find?url=<tiktok> di situs.
 *                 Backend-nya scan 5 tahap (resolve url → data video →
 *                 profil+bio link → komentar → telusuri & resolve link)
 *                 lalu kirim event "result" berisi JSON final.
 * - Fallback    : kalau SSE mati, situs scan sendiri via tikwm.com
 *                 (api/?url= + api/comment/list?url=&count=50).
 * - Plugin ini nurunin dua-duanya: SSE dulu (hasil terlengkap,
 *   termasuk verifikasi ukuran file), gagal → fallback tikwm.
 * - Bedah bundle v2 (Okt 2026): /api/find & /api/search gak berubah
 *   (event log/result/done sama). TAPI mode cari sekarang gak lagi
 *   ngisi presetLinks langsung — backend cuma nandain isPreset +
 *   presetType (5MB/XML) per video. Jadi formatter cari di plugin
 *   ini nampilin 2 bagian: video yang ke-deteksi link langsung
 *   (dari snippet) + daftar kandidat video preset buat di-scan
 *   1-1 via .ampfind <link> (alur sama kayak tombol "Pilih Preset"
 *   di situs nya).
 * - Event "candidates" (v2, hasil bedah ulang 14 Okt): buat mode
 *   cari, backend sering cuma kirim event candidates (items +
 *   cursor + hasMore) lalu tutup stream TANPA result/done — situs
 *   makai candidates sebagai hasil utama. Plugin: stash candidates,
 *   prioritas tetap result/done kalau dateng, kalau stream berakhir
 *   (end/error/timeout) tanpa result → pakai candidates sebagai hasil.
 * - Tambahan v2: backend bisa kirim event SSE "error" (mis. scraper
 *   server nya mati) — plugin nangkep event itu, langsung fallback
 *   tikwm / tampilin pesan error server, gak nunggu stream mati.
 *
 * Catatan status: situs ini layanan publik gratis (tanpa key).
 * Kalau suatu saat situsnya mati total, fallback tikwm masih
 * ngerjain scan versi ringan (deskripsi + komentar, tanpa bio).
 */

import axios from 'axios'

// ============================================================
// CONFIG
// ============================================================

const FINDER_BASE = process.env.AMPFIND_BASE || 'https://ampresetv2.netlify.app'
const SSE_TIMEOUT_MS = Math.max(20000, Number(process.env.AMPFIND_TIMEOUT_MS) || 150000)
const TIKWM_TIMEOUT_MS = 30000
const MAX_LINKS_TAMPIL = 15
const MAX_OTHER_TAMPIL = 5
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const pluginConfig = {
    name: 'ampfind',
    alias: ['caripreset', 'findpreset', 'presetfind', 'ampencari'],
    category: 'tools',
    description: 'Cari link preset Alight Motion (XML/5MB) dari TikTok — scan video/link, atau cari by kata kunci & kreator',
    usage: '.ampfind <link tiktok> • cari <kata kunci> • creator @handle • lagi',
    example: '.ampfind cari preset xml sakura',
    isOwner: false,
    isPremium: false,
    isGroup: false,
    isPrivate: false,
    cooldown: 10,
    energi: 1,
    isEnabled: true
}

// ============================================================
// DETEKTOR LINK — port dari logika situs (fungsi dC & fC bundle)
// ============================================================

// Regex URL longgar ala situs: domain apa aja + path (stop di emoji/spasi)
const RE_URL = /(?:https?:\/\/)?(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,6}(?::\d+)?(?:\/[^\s<>"'()[\]{}\p{Extended_Pictographic}]*)?/gu
const RE_WA = /(?:https?:\/\/)?(whatsapp\.com\/channel\/[a-zA-Z0-9_-]+|chat\.whatsapp\.com\/[a-zA-Z0-9_-]+)/gi
const RE_TG = /(?:https?:\/\/)?(t\.me\/[a-zA-Z0-9_]+|telegram\.me\/[a-zA-Z0-9_]+)/gi
const RE_KONTEKS_PRESET = /(?:preset\s*am|alight\s*motion|preset\s*5mb|preset\s*xml|link\s*di\s*bio|minta\s*preset|preset|alight|xml|5mb)/i

const SHORTENER = ['s.id', 'bit.ly', 'cutt.ly', 'lynk.id', 'desty.page', 'linktr.ee', 'biolinky.co', 'msha.ke', 'snipfeed.co', 'beacons.ai', 'tinyurl.com', 'is.gd']

const potongUrl = (s) => s.replace(/[.,!?:;)"'\]>]+$/, '')

/**
 * Deteksi link preset dalam teks. Return array {type,title,url,detail,byAuthor,source}
 * Urutan cek sama kayak situs: alight motion → cloud storage → shortener/bio-link.
 */
function detectPresetLinks(teks, detail, byAuthor) {
    if (!teks) return []
    const hasil = [], uniq = new Set()
    let m
    RE_URL.lastIndex = 0
    while ((m = RE_URL.exec(teks)) !== null) {
        let raw = m[0]
        let s = potongUrl(raw)
        if (!/^https?:\/\//i.test(s)) s = 'https://' + s
        let u
        try { u = new URL(s) } catch { continue }
        const host = u.hostname.toLowerCase().replace(/^www\./, '')
        const path = u.pathname
        const low = s.toLowerCase()
        if (uniq.has(low)) continue

        // 1) Link Alight Motion langsung
        const isAM = host === 'alight.link' || host === 'am.link' ||
            (host === 'alightcreative.com' && path.includes('/am/share/'))
        if (isAM) {
            uniq.add(low)
            const xml = /xml/i.test(teks)
            hasil.push({ type: xml ? 'xml' : '5mb', title: xml ? 'Preset Alight Motion XML File' : 'Preset 5MB Alight Motion', url: s, detail, byAuthor, source: 'text' })
            continue
        }
        // 2) Cloud storage
        const isDrive = host === 'drive.google.com' && (path.includes('/file/d/') || path.includes('/drive/folders/') || low.includes('id='))
        const isMf = host === 'mediafire.com' && (path.includes('/file/') || path.includes('/download/'))
        const isMega = host === 'mega.nz' && (path.includes('/file/') || path.includes('/folder/') || low.includes('#'))
        const isDb = host === 'dropbox.com' && path.includes('/s/')
        if (isDrive || isMf || isMega || isDb) {
            uniq.add(low)
            hasil.push({ type: 'xml', title: isMf ? 'Preset File MediaFire XML (9:16)' : isDrive ? 'Preset File Google Drive XML (9:16)' : 'Preset File Cloud Storage XML (9:16)', url: s, detail, byAuthor, source: 'text' })
            continue
        }
        // 3) Shortener / bio-link (harus ada konteks preset di teks, ala situs)
        if (SHORTENER.includes(host) && (path.length > 1 || RE_KONTEKS_PRESET.test(teks))) {
            uniq.add(low)
            hasil.push({ type: 'link', title: `Tautan Preset Kreator (${host})`, url: s, detail, byAuthor, source: 'text' })
        }
    }
    return hasil
}

/** Deteksi link WA channel/grup + Telegram (bonus, bukan preset) */
function detectShareLinks(teks) {
    const out = [], uniq = new Set()
    let m
    RE_WA.lastIndex = 0
    while ((m = RE_WA.exec(teks || '')) !== null) {
        let s = potongUrl(m[0]); if (!s.startsWith('http')) s = 'https://' + s
        if (!uniq.has(s)) { uniq.add(s); out.push(s) }
    }
    RE_TG.lastIndex = 0
    while ((m = RE_TG.exec(teks || '')) !== null) {
        let s = potongUrl(m[0]); if (!s.startsWith('http')) s = 'https://' + s
        if (!uniq.has(s)) { uniq.add(s); out.push(s) }
    }
    return out
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// ============================================================
// PATH A — SSE /api/find di situs (aliran event: log → result)
// ============================================================

/**
 * Buka GET SSE ke situs finder, parse event manual dari stream axios.
 * Resolve { result } kalau event "result" datang.
 * Reject kalau stream berakhir / watchdog nyala tanpa result.
 * onLog dipanggil untuk tiap event log (buat info opsional).
 */
function scanViaSSE(videoUrl, onLog) {
    return new Promise((resolve, reject) => {
        let gotResult = false
        // Watchdog internal: kalau situs gak selesai dalam batas waktu → cancel → fallback
        const ac = new AbortController()
        const wd = setTimeout(() => ac.abort(), SSE_TIMEOUT_MS)
        const selesai = (fn, v) => { if (!gotResult) { clearTimeout(wd); fn(v) } }
        axios.get(`${FINDER_BASE}/api/find?url=${encodeURIComponent(videoUrl)}`, {
            responseType: 'stream',
            timeout: SSE_TIMEOUT_MS,
            headers: { 'Accept': 'text/event-stream', 'User-Agent': UA },
            signal: ac.signal
        }).then(res => {
            let buf = '', cur = null
            const flush = async (ev, data) => {
                if (ev === 'log') {
                    let t = data
                    try { if (t.startsWith('"')) t = JSON.parse(t) } catch { }
                    if (typeof onLog === 'function') onLog(t)
                } else if (ev === 'error' && !gotResult) {
                    // v2: backend kirim event error kalau scraper nya mati
                    // (mis. {"message":"scraper berhenti dengan kode 1"}) —
                    // langsung reject biar fallback tikwm jalan cepat.
                    gotResult = true
                    clearTimeout(wd)
                    try { res.data.destroy() } catch { }
                    let msg = data
                    try { const j = JSON.parse(data); msg = (j && (j.message || j.error)) || data } catch { }
                    reject(new Error(String(msg).slice(0, 150)))
                } else if (ev === 'result' && !gotResult) {
                    gotResult = true
                    clearTimeout(wd)
                    try { res.data.destroy() } catch { }
                    try { resolve(JSON.parse(data)) }
                    catch { reject(new Error('Respon result situs gak bisa dibaca')) }
                }
            }
            res.data.on('data', (chunk) => {
                buf += chunk.toString()
                let idx
                while ((idx = buf.indexOf('\n')) >= 0) {
                    const line = buf.slice(0, idx).replace(/\r$/, '')
                    buf = buf.slice(idx + 1)
                    if (line === '') {
                        if (cur) { flush(cur.event, cur.data); cur = null }
                        continue
                    }
                    if (line.startsWith(':')) continue
                    if (line.startsWith('event:')) cur = { event: line.slice(6).trim(), data: '' }
                    else if (line.startsWith('data:')) { if (cur) cur.data += (cur.data ? '\n' : '') + line.slice(5).trimStart() }
                }
            })
            res.data.on('end', () => selesai(reject, new Error('SSE selesai tanpa result')))
            res.data.on('error', (e) => selesai(reject, e))
        }).catch(e => {
            selesai(reject, ac.signal.aborted ? new Error(`Timeout: situs finder gak selesai dalam ${Math.round(SSE_TIMEOUT_MS / 1000)} detik`) : e)
        })
    })
}

// ============================================================
// PATH B — fallback scan langsung via tikwm.com (port pC situs)
// ============================================================

async function scanViaTikwm(videoUrl) {
    const out = {
        ok: true, found: false, author: '@kreator', videoUrl,
        presetLinks: [], otherLinks: [], via: 'tikwm',
        scanned: { description: true, bio: false, bioLinkPage: false, comments: 0, replies: 0 },
        commentsStatus: 'failed'
    }
    const h = { headers: { 'User-Agent': UA, 'Accept': 'application/json' } }

    const r1 = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(videoUrl)}`, { ...h, timeout: TIKWM_TIMEOUT_MS })
    if (!(r1.data && r1.data.code === 0 && r1.data.data)) throw new Error('tikwm: gagal ambil data video')
    const d = r1.data.data
    const author = d.author || {}
    const desc = d.title || ''
    out.author = author.unique_id ? `@${author.unique_id}` : '@kreator'
    out.presetLinks = detectPresetLinks(desc, 'Ditemukan di deskripsi video', true)
    out.otherLinks = detectShareLinks(desc)

    await sleep(1200)
    try {
        const r2 = await axios.get(`https://www.tikwm.com/api/comment/list?url=${encodeURIComponent(videoUrl)}&count=50`, { ...h, timeout: TIKWM_TIMEOUT_MS })
        if (r2.data && r2.data.code === 0 && r2.data.data && Array.isArray(r2.data.data.comments)) {
            const cs = r2.data.data.comments
            out.scanned.comments = cs.length
            out.commentsStatus = 'success'
            for (const c of cs) {
                const teks = c.text || ''
                const isAuthor = c.user && c.user.unique_id === author.unique_id
                out.presetLinks.push(...detectPresetLinks(
                    teks,
                    isAuthor ? 'Ditemukan di komentar tersemat kreator' : `Komentar dari @${(c.user && c.user.unique_id) || 'user'}`,
                    isAuthor
                ))
                out.otherLinks.push(...detectShareLinks(teks))
            }
        } else if (/limit/i.test((r2.data && r2.data.msg) || '')) {
            out.commentsStatus = 'rate_limited'
        }
    } catch { out.commentsStatus = 'failed' }

    // dedupe ala situs
    out.presetLinks = [...new Map(out.presetLinks.map(x => [x.url.toLowerCase(), x])).values()]
    out.otherLinks = [...new Set(out.otherLinks)]
    out.found = out.presetLinks.length > 0
    return out
}

// ============================================================
// FORMAT OUTPUT
// ============================================================

const labelTipe = (t) => t === 'xml' ? 'XML' : t === '5mb' ? '5MB' : 'LINK'
const stripProto = (u) => String(u).replace(/^https?:\/\//, '').replace(/^www\./, '')
// Item otherLinks/shareLinks bisa string ATAU object {url, source|kind} —
// backend situs ganti format sepihak (v2 ke-typo TypeError "u.replace is not a function")
const linkDari = (u) => {
    if (typeof u === 'string') return u
    if (u && typeof u === 'object' && typeof u.url === 'string') return u.url
    return ''
}

function fmtScanStats(r) {
    const s = r.scanned || r.checked || {}
    const bagian = []
    bagian.push(`deskripsi ${s.description ? '✓' : '✗'}`)
    bagian.push(`bio ${s.bio ? '✓' : '✗'}`)
    if (typeof s.bioLinkPage === 'boolean') bagian.push(`biolink ${s.bioLinkPage ? '✓' : '✗'}`)
    if (typeof s.comments === 'number') bagian.push(`komentar ${s.comments}`)
    if (typeof s.replies === 'number' && s.replies > 0) bagian.push(`balasan ${s.replies}`)
    return bagian.join(' • ')
}

function fmtResult(r) {
    const fallback = r.via === 'tikwm'
    const garis = []
    garis.push(`🔎 *AM PRESET FINDER*${fallback ? ' _via tikwm_' : ''}`)
    garis.push('')
    if (r.found && Array.isArray(r.presetLinks) && r.presetLinks.length > 0) {
        garis.push(`✅ *PRESET KETEMU!* — ${r.author || '@kreator'}`)
        garis.push('')
        r.presetLinks.slice(0, MAX_LINKS_TAMPIL).forEach((p, i) => {
            const meta = [`📦 ${labelTipe(p.type)}`]
            if (p.size) meta.push(p.size)
            if (p.ratio) meta.push(p.ratio)
            garis.push(`${i + 1}. *${p.title || 'Preset Alight Motion'}*`)
            garis.push(`   ${meta.join(' • ')} ${p.verified === false ? '⚠️' : p.source === 'comment' || p.detail ? '✅' : ''}`.trimEnd())
            if (p.detail) garis.push(`   📍 ${p.detail}${p.byAuthor ? ' • dari kreator' : ''}`)
            garis.push(`   ⬇️ ${p.url}`)
            garis.push('')
        })
        const sisa = r.presetLinks.length - MAX_LINKS_TAMPIL
        if (sisa > 0) garis.push(`_+${sisa} link lagi gak ditampilin biar gak spam._`)
    } else {
        garis.push(`❌ *PRESET GAK KETEMU* — ${r.author || '@kreator'}`)
        garis.push('')
        garis.push(r.message || 'Link preset (5mb/xml) gak ditemukan di video ini.')
        garis.push('')
    }
    garis.push(`📊 Scan: ${fmtScanStats(r)}`)
    if (fallback && r.commentsStatus === 'rate_limited') garis.push('⚠️ Komentar kena rate limit, mungkin ada preset yang kelewat.')
    if (fallback) garis.push('ℹ️ Fallback tikwm: bio & balasan komentar gak ikut ke-scan.')
    // otherLinks (string|object) + shareLinks (field baru backend, WA/TG) → gabung & dedupe
    const gabung = [...(Array.isArray(r.otherLinks) ? r.otherLinks : []), ...(Array.isArray(r.shareLinks) ? r.shareLinks : [])]
        .map(linkDari).filter(Boolean)
    const lain = [...new Set(gabung)].slice(0, MAX_OTHER_TAMPIL)
    if (lain.length) {
        garis.push('')
        garis.push(`🔗 Link lain (${lain.length}):`)
        lain.forEach(u => garis.push(`• ${stripProto(u)}`))
    }
    return garis.join('\n')
}

// ============================================================
// SEARCH — /api/search (mode keyword | creator), hasil per-video
// udah di-scan full sama backend situs (presetLinks + verified)
// ============================================================

const sesiCari = new Map() // chatId -> { q, mode, cursor, hasMore, ts }
const SESI_TTL = 30 * 60 * 1000
const MAX_VIDEO_TAMPIL = 8
const MAX_LINK_PER_VIDEO = 4

function searchViaSSE(q, mode, cursor, onLog) {
    return new Promise((resolve, reject) => {
        let gotResult = false
        // v2: backend cari kadang cuma kirim event "candidates" (items + cursor +
        // hasMore) lalu tutup stream TANPA event result/done (contoh nyata: query
        // lagu "tabola bale" — log [1/3] → log [3/3] → candidates → end).
        // Situs nya makai candidates sebagai hasil utama — plugin nurut:
        // stash dulu, kalau sampai stream berakhir/error tanpa result → pakai stash.
        let kandidat = null
        const ac = new AbortController()
        const wd = setTimeout(() => ac.abort(), SSE_TIMEOUT_MS)
        const selesai = (fn, v) => { if (!gotResult) { clearTimeout(wd); fn(v) } }
        const terimaKandidat = () => {
            gotResult = true
            clearTimeout(wd)
            resolve({
                ok: true,
                videos: kandidat.items,
                cursor: typeof kandidat.cursor === 'number' ? kandidat.cursor : undefined,
                hasMore: kandidat.hasMore === true,
                fromCache: kandidat.fromCache === true,
                viaCandidates: true
            })
        }
        axios.get(`${FINDER_BASE}/api/search?q=${encodeURIComponent(q)}&cursor=${Number(cursor) || 0}&mode=${mode}`, {
            responseType: 'stream',
            timeout: SSE_TIMEOUT_MS,
            headers: { 'Accept': 'text/event-stream', 'User-Agent': UA },
            signal: ac.signal
        }).then(res => {
            let buf = '', cur = null
            const flush = (ev, data) => {
                if (ev === 'log') {
                    let t = data
                    try { if (t.startsWith('"')) t = JSON.parse(t) } catch { }
                    if (typeof onLog === 'function') onLog(t)
                } else if (ev === 'candidates' && !gotResult) {
                    // v2: hasil antara/final mode cari — {items, cursor, hasMore, fromCache}
                    try { const j = JSON.parse(data); if (j && Array.isArray(j.items) && j.items.length > 0) kandidat = j } catch { }
                } else if (ev === 'error' && !gotResult) {
                    // v2: event error dari backend carian (scraper mati dll).
                    // Kalau kandidat udah ke-stash → anggap hasil (ala situs);
                    // kalau belum → reject biar pesan error kebaca user.
                    if (kandidat) { try { res.data.destroy() } catch { } terimaKandidat(); return }
                    gotResult = true
                    clearTimeout(wd)
                    try { res.data.destroy() } catch { }
                    let msg = data
                    try { const j = JSON.parse(data); msg = (j && (j.message || j.error)) || data } catch { }
                    reject(new Error(String(msg).slice(0, 150)))
                } else if ((ev === 'result' || ev === 'done') && !gotResult) {
                    gotResult = true
                    clearTimeout(wd)
                    try { res.data.destroy() } catch { }
                    try { resolve(JSON.parse(data)) }
                    catch { reject(new Error('Respon hasil carian gak bisa dibaca')) }
                }
            }
            res.data.on('data', (chunk) => {
                buf += chunk.toString()
                let idx
                while ((idx = buf.indexOf('\n')) >= 0) {
                    const line = buf.slice(0, idx).replace(/\r$/, '')
                    buf = buf.slice(idx + 1)
                    if (line === '') {
                        if (cur) { flush(cur.event, cur.data); cur = null }
                        continue
                    }
                    if (line.startsWith(':')) continue
                    if (line.startsWith('event:')) cur = { event: line.slice(6).trim(), data: '' }
                    else if (line.startsWith('data:')) { if (cur) cur.data += (cur.data ? '\n' : '') + line.slice(5).trimStart() }
                }
            })
            res.data.on('end', () => {
                if (!gotResult && kandidat) { terimaKandidat(); return }
                selesai(reject, new Error('SSE selesai tanpa hasil'))
            })
            res.data.on('error', (e) => {
                if (!gotResult && kandidat) { terimaKandidat(); return }
                selesai(reject, e)
            })
        }).catch(e => {
            if (!gotResult && kandidat) { terimaKandidat(); return }
            selesai(reject, ac.signal.aborted ? new Error(`Timeout: situs finder gak selesai dalam ${Math.round(SSE_TIMEOUT_MS / 1000)} detik`) : e)
        })
    })
}

const potongTeks = (s, n) => {
    if (!s) return ''
    const t = String(s).replace(/\s+/g, ' ').trim()
    return t.length > n ? t.slice(0, n - 1) + '…' : t
}

function fmtSearch(res, mode, q) {
    const videos = Array.isArray(res.videos) ? res.videos : (Array.isArray(res.items) ? res.items : [])
    // merge ala situs: video tanpa presetLinks → deteksi ulang dari snippet.
    // (v2: backend cari gak lagi ngisi presetLinks — kirim isPreset + presetType;
    //  kalau snippet kebetulan ada link langsung, tetep ke-deteksi di sini)
    for (const v of videos) {
        if ((!v.presetLinks || v.presetLinks.length === 0) && v.snippet) {
            const det = detectPresetLinks(v.snippet, 'deskripsi video', true).map(x => ({ ...x, source: 'description' }))
            if (det.length) { v.presetLinks = det; v.found = true }
        }
    }
    const ketemu = videos.filter(v => v.found && Array.isArray(v.presetLinks) && v.presetLinks.length > 0)
    const kandidat = videos.filter(v => (v.found || v.isPreset) && (!v.presetLinks || v.presetLinks.length === 0))
    const garis = []
    garis.push(`🔎 *CARI PRESET AM* — "${q}"`)
    garis.push(`_mode ${mode === 'creator' ? 'kreator' : 'kata kunci'}${res.fromCache ? ' • cache' : ''}_`)
    garis.push('')
    if (ketemu.length === 0 && kandidat.length === 0) {
        garis.push(`❌ Dari ${videos.length || 0} video yang discan, gak ada yang punya preset.`)
        garis.push('')
        garis.push(`Tips:`)
        garis.push(`• Coba kata kunci lain, mis. "preset xml", "preset 5mb", "preset am", "preset am <nama lagu>"`)
        garis.push(`• Udah nemu video tapi mau diperdalem (komentar & balasan)?`)
        garis.push(`  .ampfind <link video tiktok nya>`)
    } else {
        if (ketemu.length > 0) {
            garis.push(`✅ ${ketemu.length} video bawa link preset langsung (${videos.length} video discan):`)
            garis.push('')
            ketemu.slice(0, MAX_VIDEO_TAMPIL).forEach((v, i) => {
                garis.push(`*${i + 1}. ${v.handle || '@?'}* ${potongTeks(v.snippet, 80)}`)
                for (const p of (v.presetLinks || []).slice(0, MAX_LINK_PER_VIDEO)) {
                    const meta = [labelTipe(p.type)]
                    if (p.size) meta.push(p.size)
                    garis.push(`   ⬇️ [${meta.join(' • ')}] ${p.url}`)
                }
                const sisa = (v.presetLinks || []).length - MAX_LINK_PER_VIDEO
                if (sisa > 0) garis.push(`   _+${sisa} link lagi di video ini_`)
                garis.push(`   🎬 ${v.url}`)
                garis.push('')
            })
            const sisaV = ketemu.length - MAX_VIDEO_TAMPIL
            if (sisaV > 0) garis.push(`_+${sisaV} video lagi gak ditampilin._`)
            garis.push('')
        }
        if (kandidat.length > 0) {
            const tipeUnik = [...new Set(kandidat.map(v => (v.presetType || '5MB').toLowerCase()))].join('/')
            garis.push(`🎯 ${kandidat.length} video preset ke-deteksi (tipe ${tipeUnik}) dari ${videos.length} video discan:`)
            garis.push('')
            kandidat.slice(0, MAX_VIDEO_TAMPIL).forEach((v, i) => {
                garis.push(`*${i + 1}. ${v.handle || '@?'}* [${String(v.presetType || '5MB').toUpperCase()}] ${potongTeks(v.snippet, 80)}`)
                garis.push(`   🎬 ${v.url}`)
                garis.push('')
            })
            const sisaK = kandidat.length - MAX_VIDEO_TAMPIL
            if (sisaK > 0) garis.push(`_+${sisaK} video lagi gak ditampilin._`)
            garis.push(`ℹ️ Mau link preset langsung nya? Scan 1-1 video nya:`)
            garis.push(`_ketik .ampfind <link video>_`)
            garis.push('')
        }
    }
    return garis.join('\n')
}

// ============================================================
// HANDLER
// ============================================================

const HELP = (p) =>
    `🔎 *AM PRESET FINDER*\n\n` +
    `Cari link preset Alight Motion (XML/5MB) dari TikTok.\n\n` +
    `1) Scan 1 video (deskripsi, bio, link-in-bio, komentar & balasan):\n` +
    `${p}ampfind <link video tiktok>\n` +
    `contoh: ${p}ampfind https://www.tiktok.com/@kreator/video/7490053998079167751\n\n` +
    `2) Cari video preset by kata kunci / judul lagu:\n` +
    `${p}ampfind cari <kata kunci>\n` +
    `contoh: ${p}ampfind cari preset xml sakura\n\n` +
    `3) Cari video by kreator:\n` +
    `${p}ampfind creator @handle\n\n` +
    `4) Halaman hasil carian berikutnya:\n` +
    `${p}ampfind lagi`

async function jalankanCari(m, { sock, conn, prefix }, q, mode, cursor) {
    await m.react('⏳')
    await m.reply(
        `🔎 Nyari video preset "${q}"${mode === 'creator' ? ' (kreator)' : ''}...\n` +
        `Situsnya bakal nge-scan beberapa video sekaligus. Tunggu 15-90 detik ya.`
    )
    let res = null
    try {
        res = await searchViaSSE(q, mode, cursor, () => { })
    } catch (e) {
        await m.react('❌')
        await m.reply(
            `❌ *Gagal cari preset.*\n${String((e && e.message) || e).slice(0, 150)}\n\n` +
            `Situs finder-nya mungkin lagi down/sibuk. Coba lagi nanti, atau pake ${prefix || '.'}ampfind <link tiktok> buat scan 1 video.`
        )
        return
    }
    if (!res || res.ok === false) {
        await m.react('❌')
        await m.reply(`❌ Gagal cari preset.\n${(res && (res.error || res.message)) || 'Respon situs gak bisa dibaca.'}`)
        return
    }
    // ⛑ lapis pengaman sama kayak scan video: formatter gagal ≠ crash framework
    try {
        const videos = Array.isArray(res.videos) ? res.videos : (Array.isArray(res.items) ? res.items : [])
        const adaHasil = videos.some(v => (v.found || v.isPreset) || (Array.isArray(v.presetLinks) && v.presetLinks.length > 0)) ||
            videos.some(v => (!v.presetLinks || v.presetLinks.length === 0) && v.snippet && detectPresetLinks(v.snippet, '', true).length > 0)
        await m.react(adaHasil ? '✅' : '🔎')
        let out = fmtSearch(res, mode, q)
        if (out.length > 6000) out = out.slice(0, 6000) + '\n…'
        await m.reply(out)
        // simpan sesi buat .ampfind lagi
        if (typeof res.cursor === 'number' && res.hasMore === true) {
            sesiCari.set(m.chat, { q, mode, cursor: res.cursor, hasMore: true, ts: Date.now() })
        } else {
            sesiCari.delete(m.chat)
        }
    } catch (eFmt) {
        await m.react('❌')
        await m.reply(
            `❌ Hasil carian udah keambil tapi gagal dirapiin (${String((eFmt && eFmt.message) || eFmt).slice(0, 120)}).\n` +
            `Coba lagi — kalau tetep, lapor owner (fitur ampfind).`
        )
    }
}

async function handler(m, { sock, conn, text, prefix }) {
    const input = (text || '').trim().replace(/^[<"']|[>"']$/g, '')
    const p = prefix || '.'
    const low = input.toLowerCase()

    if (!input || low === 'help') {
        await m.reply(HELP(p))
        return
    }

    // ── cari <kata kunci>
    if (low === 'cari' || low === 'search') {
        await m.reply(`Kata kunci nya mana?\n\nContoh:\n${p}ampfind cari preset xml sakura`)
        return
    }
    if (low.startsWith('cari ') || low.startsWith('search ')) {
        const q = input.slice(low.startsWith('cari') ? 5 : 7).trim()
        if (!q) { await m.reply(`Kata kunci nya mana?\n\nContoh:\n${p}ampfind cari preset xml sakura`); return }
        await jalankanCari(m, { sock, conn, prefix }, q, 'keyword', 0)
        return
    }

    // ── lagi (halaman berikutnya)
    if (low === 'lagi' || low === 'next') {
        const s = sesiCari.get(m.chat)
        if (!s || Date.now() - s.ts > SESI_TTL) {
            sesiCari.delete(m.chat)
            await m.reply(`Gak ada carian aktif.\n\nDulu-in dulu:\n${p}ampfind cari <kata kunci>`)
            return
        }
        if (!s.hasMore) {
            await m.reply(`Halaman udah habis buat "${s.q}".\nCoba kata kunci lain.`)
            sesiCari.delete(m.chat)
            return
        }
        await jalankanCari(m, { sock, conn, prefix }, s.q, s.mode, s.cursor)
        return
    }

    // ── creator <handle> / @handle
    if (low.startsWith('creator ')) {
        const h = input.slice(8).trim().replace(/^@/, '')
        if (!h) { await m.reply(`Handle nya mana?\n\nContoh:\n${p}ampfind creator @ben_preset3`); return }
        await jalankanCari(m, { sock, conn, prefix }, h, 'creator', 0)
        return
    }
    if (/^@[a-zA-Z0-9_.]{2,30}$/.test(input)) {
        await jalankanCari(m, { sock, conn, prefix }, input.slice(1), 'creator', 0)
        return
    }

    // ── scan 1 video
    const isTiktok = /tiktok\.com/i.test(input)
    const isId = /^\d{15,}$/.test(input)
    if (!isTiktok && !isId) {
        await m.react('❌')
        await m.reply(
            `❌ Input gak dikenal. Pake salah satu:\n\n` +
            `${p}ampfind <link video tiktok>\n` +
            `${p}ampfind cari <kata kunci>\n` +
            `${p}ampfind creator @handle\n` +
            `${p}ampfind lagi`
        )
        return
    }
    const videoUrl = isId ? `https://www.tiktok.com/@_/video/${input}` : input

    await m.react('⏳')
    await m.reply(`🔎 Nge-scan video TikTok lu...\nCek deskripsi, bio, link-in-bio & komentar. Tunggu 1-2 menit ya.`)

    let result = null
    try {
        result = await scanViaSSE(videoUrl, (t) => { })
    } catch (eSSE) {
        // Path A gagal → fallback tikwm
        try {
            result = await scanViaTikwm(videoUrl)
        } catch (eTwm) {
            await m.react('❌')
            const det = (eSSE && (eSSE.message || eSSE.code)) || 'error'
            await m.reply(
                `❌ *Gagal scan video.*\n\n` +
                `• Finder utama: ${String(det).slice(0, 120)}\n` +
                `• Fallback tikwm: ${String((eTwm && (eTwm.message || eTwm.code)) || 'error').slice(0, 120)}\n\n` +
                `Kemungkinan: video privat/deleted, TikTok lagi ngeblok server, atau situs finder lagi down. Coba lagi nanti.`
            )
            return
        }
    }

    if (!result || result.ok === false) {
        await m.react('❌')
        await m.reply(`❌ Gagal proses video.\n${(result && (result.error || result.message)) || 'Respon situs gak bisa dibaca.'}`)
        return
    }

    // ⛑ Lapis pengaman: kalau format payload situs berubah lagi & formatter meledak,
    // balas actionable — JANGAN sampe crash ke framework ("Sepertinya ada kendala...")
    try {
        await m.react(result.found ? '✅' : '🔎')
        let out = fmtResult(result)
        if (out.length > 6000) out = out.slice(0, 6000) + '\n…'
        await m.reply(out)
    } catch (eFmt) {
        await m.react('❌')
        await m.reply(
            `❌ Hasil scan udah keambil tapi gagal dirapiin (${String((eFmt && eFmt.message) || eFmt).slice(0, 120)}).\n` +
            `Coba lagi — kalau tetep, lapor owner (fitur ampfind).`
        )
    }
}

export { pluginConfig as config, handler, detectPresetLinks, detectShareLinks }