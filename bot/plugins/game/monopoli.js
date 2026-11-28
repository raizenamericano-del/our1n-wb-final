/**
 * ★monopoli v8.2-nonMB — MONOPOLI MINI (rich HTML • TANPA MB.js • tampilan single-HTML ala menu html)
 *
 * Papan ringkas 20 petak (ring 6x6), 1v1 lawan BOT AI.
 * Uang & properti live update di kartu.
 *
 * Aturan:
 *  - Modal start $600 • lewat START +$150
 *  - 12 properti (4 blok warna x 3) • sewa = 50% harga
 *  - Pegang 1 set warna penuh = sewa x2 • 3 set penuh = MENANG MONOPOLI
 *  - KESEMPATAN (3 petak) • PAJAK -$100 • Penjara (skip / jaminan $50)
 *  - Bangkrut = kalah
 *
 * ─── JANTUNG DIGANTI: AIRichLite (inline, self-contained) ───
 * TIDAK ADA import MB.js sama sekali. Envelope wire-nya direplikasi PERSIS
 * kayak AIRich MB.js v4.8-alpha (hasil bedah src/lib/MB.js asli):
 *   1. messageContextInfo.botMetadata = messageDisclaimerText (title) +
 *      verificationMetadata (proofs v1, useCase 1, signature 64B,
 *      certificateChain 684B + 892B) + botResponseId (UUID).
 *   2. botForwardedMessage.message.richResponseMessage =
 *      messageType 1 + submessages [] + unifiedResponse.data = base64 dari
 *      JSON.stringify-escaped({ response_id: UUID, sections: [...] }) +
 *      contextInfo forwarded (forwardingScore 1, forwardedAiBotMessageInfo
 *      botJid '867051314767696@bot', forwardOrigin 4) + quote (stanzaId,
 *      participant, quotedType 0, quotedMessage).
 *   3. Section dikirim mentah (persis perilaku addSection MB.js — tanpa
 *      newLayout): view_model GenAISingleLayoutViewModel + primitive
 *      GenAIaeacdsnwHtmlPrimitive, pola proved catur.js/menu html.
 *   4. Trick "bypassDownload" MB.js: setelah relay, pesan di-self-edit lewat
 *      protocolMessage type 14 (editedMessage = konten yang sama) — ini yang
 *      bikin kartu HTML render mulus di klien WA. Gagal self-edit = non-fatal.
 *
 * Library WA di-resolve RUNTIME (tanpa hard-dependency): coba 'ourin'
 * (paket utama base), lalu 'baileys', lalu '@whiskeysockets/baileys'.
 * Yang dibutuhkan cuma generateWAMessageFromContent + cli.relayMessage.
 *
 * Fallback anti-blank: kalau jalur rich gagal total (socket aneh/relay
 * error), game dikirim sebagai FILE HTML — disimpan & dibuka di browser,
 * game tetap full interaktif karena semua JS-nya inline.
 *
 * Papan dirender STATIS di HTML (anti-blank): walau JS mati, papan tetap tampil.
 *
 * Pasang: plugins/game/monopoli.js (timpa file lama jika ada, lalu restart bot).
 */

import crypto from 'crypto';

/* ═══════ AIRichLite — replikasi jalur kirim MB.js v4.8-alpha, TANPA MB.js ═══════ */

const WA_LIB_CANDIDATES = ['ourin', 'baileys', '@whiskeysockets/baileys'];
let _waLib = null;

async function getWaLib() {
  if (_waLib) return _waLib;
  for (const name of WA_LIB_CANDIDATES) {
    try {
      const lib = await import(name);
      const gen = lib?.generateWAMessageFromContent || lib?.default?.generateWAMessageFromContent;
      if (typeof gen === 'function') {
        _waLib = { ...lib, ...(lib.default || {}), generateWAMessageFromContent: gen };
        return _waLib;
      }
    } catch { /* coba kandidat berikutnya */ }
  }
  throw new Error('Library WA gak ketemu (ourin/baileys/@whiskeysockets/baileys) — generateWAMessageFromContent gak tersedia');
}

function stringifyEscaped(obj) {
  return JSON.stringify(obj).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

function generateVerificationMetadata() {
  const signatureMaterial = Buffer.from('NIXEL.MessageBuilderV4.8-alpha-VerificationSignature.Metadata');
  const certificateMaterial = Buffer.from('NIXEL.MessageBuilderV4.8-alpha-CertificateChain.Metadata');
  const signature = Buffer.concat([signatureMaterial, crypto.randomBytes(64 - signatureMaterial.length)]).toString('base64');
  const certificateChain = [
    Buffer.concat([certificateMaterial, crypto.randomBytes(684 - certificateMaterial.length)]).toString('base64'),
    Buffer.concat([certificateMaterial, crypto.randomBytes(892 - certificateMaterial.length)]).toString('base64'),
  ];
  return { proofs: [{ version: 1, useCase: 1, signature, certificateChain }] };
}

function assertPlainSection(section) {
  if (!section || typeof section !== 'object' || Array.isArray(section)) {
    throw new Error('Sections must be plain objects');
  }
  return section;
}

async function buildAIRich({ jid, title = '', sections = [], quoted, forwarded = true, notification = false, includesUnifiedResponse = true, includesSubmessages = true }) {
  const wa = await getWaLib();

  const forward = forwarded
    ? { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' }, forwardOrigin: 4 }
    : {};

  const notif = notification
    ? { sessionTransparencyMetadata: { disclaimerText: '~ rich lite', hcaId: `hca_${Date.now()}`, sessionTransparencyType: 1 } }
    : {};

  const qObj = quoted
    ? {
        stanzaId: quoted?.key?.id || quoted?.id,
        participant: quoted?.key?.participant || quoted?.participant || quoted?.key?.remoteJid,
        quotedType: 0,
        quotedMessage: quoted && typeof quoted === 'object' ? (quoted.message ?? quoted) : undefined,
      }
    : {};

  const content = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: title,
        ...notif,
        verificationMetadata: generateVerificationMetadata(),
        botResponseId: crypto.randomUUID(),
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: includesSubmessages ? [] : [],
          unifiedResponse: {
            data: includesUnifiedResponse
              ? Buffer.from(stringifyEscaped({ response_id: crypto.randomUUID(), sections })).toString('base64')
              : '',
          },
          contextInfo: { ...forward, ...qObj },
        },
      },
    },
  };

  return wa.generateWAMessageFromContent(jid, content, {});
}

async function buildAIRichEdit(jid, targetId, editedMessage) {
  const wa = await getWaLib();
  return wa.generateWAMessageFromContent(jid, {
    botForwardedMessage: {
      message: {
        protocolMessage: {
          key: { remoteJid: jid, fromMe: true, id: targetId },
          type: 14,
          editedMessage,
        },
      },
    },
  }, {});
}

/* Equivalent: new AIRich(cli).setTitle(t).addSection(sec).send(jid, opts) */
async function sendAIRichHtml(cli, jid, title, html, opts = {}) {
  if (!cli || typeof cli.relayMessage !== 'function') {
    throw new Error('Socket gak punya relayMessage — jalur rich HTML gak tersedia');
  }

  const sections = [assertPlainSection({
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: {
        __typename: 'GenAIaeacdsnwHtmlPrimitive',
        payload: html,
        trusted_sources: []
      },
    },
  })];

  const msg = await buildAIRich({ jid, title, sections, ...opts });
  await cli.relayMessage(msg.key.remoteJid, msg.message, { messageId: msg.key.id });

  try {
    const edit = await buildAIRichEdit(jid, msg.key.id, msg.message);
    await cli.relayMessage(edit.key.remoteJid, edit.message, { messageId: edit.key.id });
  } catch { /* self-edit gagal = non-fatal (pesan utama sudah terkirim) */ }

  return msg;
}

/* HTML-START */
const H_MONO = `<style>
:root{color-scheme:dark;--a:#8b9cff;--a2:#5eead4;--line:rgba(255,255,255,.08);--mute:#8b95a9;
  --lu:#5eead4;--bot:#f87171;
  --sys:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',sans-serif}
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;outline:none;-webkit-user-select:none;user-select:none}
html,body{background:transparent;color:#eef1f8;font-family:var(--sys);-webkit-font-smoothing:antialiased}
@keyframes enter{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
.stage{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:18px 12px}
.card{width:100%;max-width:340px;border-radius:26px;padding:14px;background:linear-gradient(180deg,#131824 0%,#0b0e15 100%);border:1px solid var(--line);box-shadow:0 22px 46px rgba(0,0,0,.55),0 0 0 1px rgba(139,156,255,.05),inset 0 1px 0 rgba(255,255,255,.05);animation:enter .55s cubic-bezier(.2,.8,.2,1) both}

/* header ala catur */
.hd{display:flex;align-items:center;gap:11px;margin:2px 0 12px}
.logo{flex:none;width:40px;height:40px;border-radius:13px;background:linear-gradient(135deg,var(--a),var(--a2));display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(139,156,255,.35)}
.logo svg{width:22px;height:22px;display:block}
.hcol{flex:1;min-width:0}
.eyebrow{font-size:9px;letter-spacing:1.6px;color:var(--mute);font-weight:700}
.htitle{font-size:20px;font-weight:800;letter-spacing:-.7px;line-height:1.15;color:#eef1f8}
.hsub{margin-top:3px;font-size:10px;color:var(--mute);font-weight:600}
.gil{flex:none;font-size:9.5px;font-weight:700;color:#d9fff8;background:rgba(94,234,212,.12);border:1px solid rgba(94,234,212,.35);border-radius:9px;padding:5px 8px}

/* kartu pemain */
.money{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mpill{display:flex;align-items:center;gap:9px;background:rgba(255,255,255,.045);border:1px solid var(--line);border-radius:14px;padding:9px 10px}
.mpill .av{flex:none;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.07);display:flex;align-items:center;justify-content:center;font-size:17px;border:2px solid rgba(94,234,212,.55);box-shadow:0 0 12px rgba(94,234,212,.3)}
.mpill.bt .av{border-color:rgba(248,113,113,.5);box-shadow:0 0 12px rgba(248,113,113,.25)}
.mpill .lbl{font-size:8.5px;letter-spacing:1.2px;color:var(--mute);font-weight:700}
.mpill .val{font-size:16px;font-weight:800;letter-spacing:-.3px;margin-top:1px;font-variant-numeric:tabular-nums}
.mpill.lu .val{color:var(--lu)}
.mpill.bt .val{color:var(--bot)}
.mpill .own{font-size:9px;color:var(--mute);margin-top:1px;font-weight:600}

/* label section ala catur */
.lb{margin:12px 2px 6px;font-size:9px;letter-spacing:1.6px;font-weight:700;color:var(--mute);text-transform:uppercase}

/* papan */
.board{display:grid;grid-template-columns:1.3fr repeat(4,1fr) 1.3fr;grid-auto-rows:auto;gap:3px;width:100%}
.t{position:relative;background:rgba(255,255,255,.045);border:1px solid var(--line);border-radius:9px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:44px;padding:7px 2px 5px;transition:box-shadow .2s ease,background .2s ease,border-color .2s ease,transform .15s ease}
.t:active{transform:scale(.96)}
.t .bar{position:absolute;top:0;left:0;right:0;height:4px}
.ca{background:#4ade80}.cb{background:#fbbf24}.cc{background:#8b9cff}.cd{background:#f472b6}
.t .ico{font-size:14px;line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
.t .nm{font-size:7px;line-height:1.3;text-align:center;color:#eef1f8;padding:0 2px;font-weight:600;overflow-wrap:break-word}
.t .pr{font-size:7.5px;color:var(--mute);line-height:1.25;overflow-wrap:break-word;font-weight:600}
.t.corner{background:linear-gradient(145deg,rgba(139,156,255,.16),rgba(94,234,212,.07));border-color:rgba(139,156,255,.3)}
.t.corner .ico{font-size:16px}
.t.o0{border-color:rgba(94,234,212,.6);background:rgba(94,234,212,.08);box-shadow:0 0 12px rgba(94,234,212,.22),inset 0 0 0 1px rgba(94,234,212,.3)}
.t.o1{border-color:rgba(248,113,113,.55);background:rgba(248,113,113,.08);box-shadow:0 0 12px rgba(248,113,113,.2),inset 0 0 0 1px rgba(248,113,113,.25)}
.tok{position:absolute;bottom:2px;width:10px;height:10px;border-radius:50%;border:1.5px solid #0b0e15;display:none;z-index:3;box-shadow:0 0 6px rgba(255,255,255,.3)}
.tok.on{display:block}
#tokL{left:3px;background:var(--lu)}
#tokB{right:3px;background:var(--bot)}

/* hub tengah */
.hub{grid-area:2/2/6/6;background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px 10px;text-align:center;position:relative;overflow:hidden}
.hub::before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 28%,rgba(139,156,255,.16),transparent 65%);pointer-events:none}
.hub::after{content:'';position:absolute;top:12px;left:18px;right:18px;height:1px;background:linear-gradient(90deg,transparent,rgba(139,156,255,.35),rgba(94,234,212,.35),transparent);pointer-events:none}
.dice{font-size:30px;line-height:1;filter:drop-shadow(0 4px 8px rgba(0,0,0,.45));z-index:1}
.log{font-size:10.5px;color:#b6c0d0;line-height:1.5;max-height:60px;overflow-y:auto;white-space:pre-line;width:100%;z-index:1;font-weight:600}
.log::-webkit-scrollbar{width:4px}
.log::-webkit-scrollbar-thumb{background:rgba(255,255,255,.14);border-radius:4px}
.roll{position:relative;z-index:1;background:linear-gradient(135deg,var(--a),var(--a2));border:none;border-radius:13px;padding:12px 30px;font-size:13.5px;font-weight:800;letter-spacing:-.1px;color:#0a0c11;font-family:inherit;cursor:pointer;box-shadow:0 8px 22px rgba(94,234,212,.25);transition:transform .15s ease}
.roll:active{transform:scale(.97)}
.roll:disabled{opacity:.4;box-shadow:none}

/* properti */
.props{margin-top:2px;display:flex;flex-direction:column;gap:5px}
.prow{display:flex;flex-wrap:wrap;gap:4px;align-items:center;min-height:18px}
.pnone{font-size:9px;color:var(--mute);font-weight:600}
.ptag{font-size:8.5px;background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:8px;padding:2.5px 7px;color:#cfd5e4;font-weight:600}

.tip{margin-top:10px;font-size:9.5px;color:var(--mute);line-height:1.55;text-align:center;font-weight:600}
.foot{margin-top:11px;text-align:center;font-size:9px;letter-spacing:2px;font-weight:700;color:rgba(255,255,255,.26)}
.errbox{display:none;margin-top:8px;background:rgba(248,113,113,.12);border:1px solid #f87171;color:#fca5a5;border-radius:10px;padding:8px;font-size:10px;font-family:monospace;word-break:break-all}

/* modal */
.modal{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:24px;opacity:0;pointer-events:none;transition:opacity .25s ease;background:rgba(8,10,16,.62)}
.modal.is-open{opacity:1;pointer-events:auto}
.mback{position:absolute;inset:0}
.mcard{position:relative;background:linear-gradient(180deg,#1b2231,#121722);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:20px;text-align:center;max-width:300px;width:100%;box-shadow:0 24px 50px rgba(0,0,0,.6)}
.mtitle{font-size:17px;font-weight:800;letter-spacing:-.4px;margin-bottom:6px;color:#eef1f8}
.msub{font-size:11.5px;color:var(--mute);margin-bottom:16px;line-height:1.5;font-weight:600}
.mrow{display:flex;gap:8px}
.mbtn{flex:1;border:none;border-radius:12px;padding:11px 8px;font-size:12.5px;font-weight:800;font-family:inherit;cursor:pointer;transition:transform .15s ease}
.mbtn:active{transform:scale(.97)}
.mbtn.pri{background:linear-gradient(135deg,var(--a),var(--a2));color:#0a0c11;box-shadow:0 6px 16px rgba(94,234,212,.22)}
.mbtn.sec{background:rgba(255,255,255,.06);border:1px solid var(--line);color:#dbe0ee}
@media (max-width:330px){
  .htitle{font-size:18px}
  .mpill .val{font-size:14px}
  .t{min-height:42px}
  .t .nm{font-size:6.5px}
  .roll{padding:11px 24px;font-size:12.5px}
}
</style>

<main class="stage">
  <div class="card">
    <div class="hd">
      <div class="logo"><svg viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="4.5" fill="#fff"/><circle cx="8.2" cy="8.2" r="1.7" fill="#1c2333"/><circle cx="15.8" cy="8.2" r="1.7" fill="#1c2333"/><circle cx="12" cy="12" r="1.7" fill="#1c2333"/><circle cx="8.2" cy="15.8" r="1.7" fill="#1c2333"/><circle cx="15.8" cy="15.8" r="1.7" fill="#1c2333"/></svg></div>
      <div class="hcol">
        <div class="eyebrow">GETO DELUXE</div>
        <div class="htitle">MONOPOLI MINI</div>
        <div class="hsub">Papan 20 petak • 1v1 vs BOT</div>
      </div>
      <div class="gil" id="gil">Giliran: LU</div>
    </div>
    <div class="money">
      <div class="mpill lu"><div class="av">😎</div><div><div class="lbl">LU (KAMU)</div><div class="val" id="mL">$600</div><div class="own" id="oL">0 properti</div></div></div>
      <div class="mpill bt"><div class="av">🤖</div><div><div class="lbl">BOT (LAWAN)</div><div class="val" id="mB">$600</div><div class="own" id="oB">0 properti</div></div></div>
    </div>
    <div class="lb">Papan Permainan</div>
    <div class="board" id="board">
      <div class="t" id="t0" style="grid-area:6/6"><div class="ico">🚩</div><div class="nm">START</div><div class="pr">+$150</div></div>
      <div class="t" id="t1" style="grid-area:6/5"><div class="bar ca"></div><div class="nm">WARUNG KOPI</div><div class="pr">$60</div></div>
      <div class="t" id="t2" style="grid-area:6/4"><div class="ico">❓</div><div class="nm">KESEM&shy;PATAN</div></div>
      <div class="t" id="t3" style="grid-area:6/3"><div class="bar ca"></div><div class="nm">BAKSO PAK MIN</div><div class="pr">$80</div></div>
      <div class="t" id="t4" style="grid-area:6/2"><div class="bar ca"></div><div class="nm">LAUN&shy;DRY KILOS</div><div class="pr">$100</div></div>
      <div class="t corner" id="t5" style="grid-area:6/1"><div class="ico">🚔</div><div class="nm">PENJARA</div><div class="pr">jaminan $50</div></div>
      <div class="t" id="t6" style="grid-area:5/1"><div class="bar cb"></div><div class="nm">KOS-KOSAN</div><div class="pr">$120</div></div>
      <div class="t" id="t7" style="grid-area:4/1"><div class="bar cb"></div><div class="nm">KELON&shy;TONG</div><div class="pr">$140</div></div>
      <div class="t" id="t8" style="grid-area:3/1"><div class="ico">💸</div><div class="nm">PAJAK</div><div class="pr">-$100</div></div>
      <div class="t" id="t9" style="grid-area:2/1"><div class="bar cb"></div><div class="nm">BENGKEL MOTOR</div><div class="pr">$160</div></div>
      <div class="t corner" id="t10" style="grid-area:1/1"><div class="ico">🅿️</div><div class="nm">PARKIR</div><div class="pr">aman</div></div>
      <div class="t" id="t11" style="grid-area:1/2"><div class="bar cc"></div><div class="nm">KAFE WIFI</div><div class="pr">$200</div></div>
      <div class="t" id="t12" style="grid-area:1/3"><div class="bar cc"></div><div class="nm">SALON CANTIK</div><div class="pr">$220</div></div>
      <div class="t" id="t13" style="grid-area:1/4"><div class="ico">❓</div><div class="nm">KESEM&shy;PATAN</div></div>
      <div class="t" id="t14" style="grid-area:1/5"><div class="bar cc"></div><div class="nm">BUTIK FASH&shy;ION</div><div class="pr">$240</div></div>
      <div class="t corner" id="t15" style="grid-area:1/6"><div class="ico">🏙️</div><div class="nm">PUSAT KOTA</div><div class="pr">netral</div></div>
      <div class="t" id="t16" style="grid-area:2/6"><div class="bar cd"></div><div class="nm">SHOWROOM MOBIL</div><div class="pr">$280</div></div>
      <div class="t" id="t17" style="grid-area:3/6"><div class="bar cd"></div><div class="nm">APART&shy;EMEN ELITE</div><div class="pr">$300</div></div>
      <div class="t" id="t18" style="grid-area:4/6"><div class="bar cd"></div><div class="nm">GEDUNG PENCAKAR</div><div class="pr">$320</div></div>
      <div class="t" id="t19" style="grid-area:5/6"><div class="ico">❓</div><div class="nm">KESEM&shy;PATAN</div></div>
      <div class="hub">
        <div class="dice" id="dice">🎲</div>
        <div class="log" id="log">Giliran LU — tekan LEMPAR buat mulai!</div>
        <button class="roll" id="roll">🎲 LEMPAR</button>
      </div>
    </div>
    <div class="lb">Properti</div>
    <div class="props">
      <div class="prow" id="prowL"><span class="pnone">LU belum punya properti</span></div>
      <div class="prow" id="prowB"><span class="pnone">BOT belum punya properti</span></div>
    </div>
    <div class="tip">💡 Sewa = 50% harga • pegang 1 set warna penuh = sewa x2 • kumpulkan 3 set = MENANG MONOPOLI • lewat START +$150 • pajak -$100</div>
    <div class="errbox" id="errbox"></div>
    <div class="foot">GETO | DELUXE</div>
  </div>
</main>

<div class="modal" id="modal">
  <div class="mback"></div>
  <div class="mcard">
    <div class="mtitle" id="mTitle">Beli properti?</div>
    <div class="msub" id="mSub">-</div>
    <div class="mrow"><button class="mbtn pri" id="mYes">BELI</button><button class="mbtn sec" id="mNo">LEWAT</button></div>
  </div>
</div>

<script>
(function(){
'use strict';
function fail(e){
  var b=document.getElementById('errbox');
  if(b){b.style.display='block';b.textContent='Monopoli JS error: '+(e&&e.message?e.message:e);}
}
try{
  var TL=[
    {k:'go'},
    {k:'p',n:'WARUNG KOPI',p:60,s:0},
    {k:'c'},
    {k:'p',n:'BAKSO PAK MIN',p:80,s:0},
    {k:'p',n:'LAUNDRY KILOS',p:100,s:0},
    {k:'jail'},
    {k:'p',n:'KOS-KOSAN',p:120,s:1},
    {k:'p',n:'KELONTONG',p:140,s:1},
    {k:'tax'},
    {k:'p',n:'BENGKEL MOTOR',p:160,s:1},
    {k:'park'},
    {k:'p',n:'KAFE WIFI',p:200,s:2},
    {k:'p',n:'SALON CANTIK',p:220,s:2},
    {k:'c'},
    {k:'p',n:'BUTIK FASHION',p:240,s:2},
    {k:'city'},
    {k:'p',n:'SHOWROOM MOBIL',p:280,s:3},
    {k:'p',n:'APARTEMEN ELITE',p:300,s:3},
    {k:'p',n:'GEDUNG PENCAKAR',p:320,s:3},
    {k:'c'}
  ];
  var CH=[
    {t:'Dapat THR dari tetangga (+$75)',v:75},
    {t:'Menang lomba masak (+$150)',v:150},
    {t:'Kena tilang elektronik (-$50)',v:-50},
    {t:'HP rusak, bayar bengkel (-$75)',v:-75},
    {t:'Naik ojek juragan ke START (+$150)',mv:0},
    {t:'Kena razia! Masuk penjara',jail:1},
    {t:'Mundur 3 petak',back:3},
    {t:'Investasi untung (+$100)',v:100}
  ];
  var P=[
    {nm:'LU',money:600,pos:0,jail:0},
    {nm:'BOT',money:600,pos:0,jail:0}
  ];
  TL.forEach(function(t){if(t.k==='p'){t.o=-1;t.r=Math.round(t.p/2);}});
  var turn=0,over=0,busy=0,pendBuy=-1,mmode='buy';
  var logs=[];
  var $=function(id){return document.getElementById(id);};
  var logEl=$('log'),diceEl=$('dice'),rollBtn=$('roll'),gilEl=$('gil'),modal=$('modal');
  var tokL=document.createElement('div');tokL.id='tokL';tokL.className='tok';
  var tokB=document.createElement('div');tokB.id='tokB';tokB.className='tok';

  function log(s){logs.push(s);if(logs.length>3)logs.shift();logEl.textContent=logs.join('\\n');}
  function fmt(v){return '$'+v;}
  function ownCount(i){var n=0;for(var k=0;k<20;k++)if(TL[k].k==='p'&&TL[k].o===i)n++;return n;}
  function hasSet(i,s){var n=0,tot=0,k;for(k=0;k<20;k++){if(TL[k].k==='p'&&TL[k].s===s){tot++;if(TL[k].o===i)n++;}}return tot>0&&n===tot;}
  function setsCount(i){var c=0,s;for(s=0;s<4;s++)if(hasSet(i,s))c++;return c;}
  function rentOf(t,to){var r=t.r;if(hasSet(to,t.s))r*=2;return r;}
  function rollDice(){return 1+Math.floor(Math.random()*6);}

  function fillProps(id,i){
    var el=$(id),names=[],k,h='',j;
    for(k=0;k<20;k++)if(TL[k].k==='p'&&TL[k].o===i)names.push(TL[k].n+' $'+TL[k].p);
    if(!names.length){el.innerHTML='<span class="pnone">'+P[i].nm+' belum punya properti</span>';return;}
    for(j=0;j<names.length;j++)h+='<span class="ptag">'+names[j]+'</span>';
    el.innerHTML=h;
  }

  function render(){
    $('mL').textContent=fmt(P[0].money);
    $('mB').textContent=fmt(P[1].money);
    $('oL').textContent=ownCount(0)+' properti'+(setsCount(0)>0?' • '+setsCount(0)+' set':'');
    $('oB').textContent=ownCount(1)+' properti'+(setsCount(1)>0?' • '+setsCount(1)+' set':'');
    gilEl.textContent=over?'Permainan selesai':('Giliran: '+(turn===0?'LU':'BOT'));
    var i,d,el,cl;
    for(i=0;i<20;i++){
      el=$('t'+i);if(!el)continue;
      d=TL[i];cl='t';
      if(d.k==='go'||d.k==='jail'||d.k==='park'||d.k==='city')cl+=' corner';
      if(d.k==='p'&&d.o===0)cl+=' o0';
      else if(d.k==='p'&&d.o===1)cl+=' o1';
      el.className=cl;
    }
    tokL.className='tok on';tokB.className='tok on';
    var tl=$('t'+P[0].pos),tb=$('t'+P[1].pos);
    if(tl)tl.appendChild(tokL);
    if(tb)tb.appendChild(tokB);
    fillProps('prowL',0);fillProps('prowB',1);
    rollBtn.disabled=busy||over||turn!==0;
  }

  function openModal(title,sub,yes,no){
    mmode=arguments.length>4?arguments[4]:'buy';
    $('mTitle').textContent=title;
    $('mSub').textContent=sub;
    $('mYes').textContent=yes;$('mYes').style.display='';
    $('mNo').textContent=no;
    modal.classList.add('is-open');
  }
  function closeModal(){modal.classList.remove('is-open');}

  function openBuy(idx){
    pendBuy=idx;
    var d=TL[idx];
    openModal('Beli '+d.n+'?','Harga '+fmt(d.p)+' • sewa dasar '+fmt(d.r)+' (x2 kalau set penuh). Uangmu '+fmt(P[0].money)+'.','BELI','LEWAT','buy');
  }
  function openJail(){
    if(P[0].money>=50)openModal('Di penjara!','Bayar jaminan $50 buat lempar sekarang, atau skip giliran ini (gratis, bebas abis itu).','BAYAR $50','SKIP','jail');
    else openModal('Di penjara!','Uang kurang dari $50 — skip giliran ini (gratis, bebas abis itu).','SKIP','SKIP','jailfree');
  }

  function moveBy(i,d){
    var pl=P[i],np=(pl.pos+d)%20;
    if(np<pl.pos){pl.money+=150;log(pl.nm+' lewat START +$150.');}
    pl.pos=np;
  }

  function checkSetsWin(i){
    if(setsCount(i)>=3){over=1;log(P[i].nm+' MONOPOLI TOTAL — 3 set penuh! MENANG!');render();return true;}
    return false;
  }
  function bankrupt(i){
    over=1;log(P[i].nm+' BANGKRUT! '+(i===0?'BOT':'LU')+' menang!');
    render();
  }

  function doBuy(i,idx){
    var d=TL[idx];
    if(!d||d.k!=='p'||d.o!==-1)return;
    d.o=i;P[i].money-=d.p;
    log(P[i].nm+' beli '+d.n+' ('+fmt(d.p)+').');
    render();
    if(checkSetsWin(i))return;
    endTurn();
  }

  function endTurn(){
    if(over)return;
    busy=false;
    turn=1-turn;
    render();
    if(turn===1)setTimeout(aiTurn,900);
  }

  function landOn(i,depth){
    if(over)return;
    var pl=P[i],idx=pl.pos,d=TL[idx],r;
    if(d.k==='p'){
      if(d.o===-1){
        if(i===0){
          if(pl.money>=d.p){openBuy(idx);}
          else{log('Mendarat di '+d.n+' ('+fmt(d.p)+') — uang kurang buat beli.');endTurn();}
        }else{
          if(pl.money-d.p>=60){doBuy(1,idx);}
          else{log('BOT lewat '+d.n+'.');endTurn();}
        }
        return;
      }
      if(d.o===i){log('Mendarat di '+d.n+' — properti sendiri.');endTurn();return;}
      r=rentOf(d,d.o);
      pl.money-=r;P[d.o].money+=r;
      log(pl.nm+' bayar sewa '+fmt(r)+' ke '+P[d.o].nm+' di '+d.n+(hasSet(d.o,d.s)?' (set penuh x2!)':''));
      if(pl.money<0){bankrupt(i);return;}
      endTurn();return;
    }
    if(d.k==='tax'){
      pl.money-=100;
      log(pl.nm+' kena PAJAK -'+fmt(100)+'!');
      if(pl.money<0){bankrupt(i);return;}
      endTurn();return;
    }
    if(d.k==='c'){
      if(depth>1){log('Kejadian beruntun, aman dilewati.');endTurn();return;}
      doChance(i,depth+1);return;
    }
    if(idx===0){log(pl.nm+' mendarat pas di START.');endTurn();return;}
    if(d.k==='jail'){log(pl.nm+' cuma njenguk penjara. Aman.');endTurn();return;}
    if(d.k==='park'){log(pl.nm+' ngopi dulu di PARKIR.');endTurn();return;}
    log(pl.nm+' santai di PUSAT KOTA.');endTurn();
  }

  function doChance(i,depth){
    var pl=P[i],c=CH[Math.floor(Math.random()*CH.length)];
    log(pl.nm+' (kesempatan): '+c.t);
    if(c.v){pl.money+=c.v;if(pl.money<0){bankrupt(i);return;}}
    if(c.jail){pl.pos=5;pl.jail=1;}
    if(c.mv!==undefined){pl.pos=c.mv;}
    if(c.back){pl.pos=(pl.pos-c.back+20)%20;}
    render();
    if(c.back){landOn(i,depth);return;}
    endTurn();
  }

  function doHumanRoll(){
    busy=true;render();
    var d=rollDice();
    diceEl.textContent='🎲 '+d;
    log('LU lempar '+d+'.');
    moveBy(0,d);
    landOn(0,0);
    render();
  }

  function aiTurn(){
    if(over)return;
    var pl=P[1],d;
    if(pl.jail>0){
      if(pl.money>=150){pl.money-=50;pl.jail=0;log('BOT bayar jaminan $50, bebas.');render();}
      else{pl.jail=0;log('BOT skip giliran di penjara.');render();endTurn();return;}
    }
    d=rollDice();
    diceEl.textContent='🎲 '+d;
    log('BOT lempar '+d+'.');
    moveBy(1,d);
    landOn(1,0);
    render();
  }

  $('roll').addEventListener('click',function(){
    if(busy||over||turn!==0)return;
    if(P[0].jail>0){openJail();return;}
    doHumanRoll();
  });

  $('mYes').addEventListener('click',function(){
    if(mmode==='buy'){
      if(pendBuy<0)return;
      var idx=pendBuy;pendBuy=-1;closeModal();
      doBuy(0,idx);
    }else if(mmode==='jail'){
      closeModal();
      P[0].money-=50;P[0].jail=0;
      log('LU bayar jaminan $50.');
      render();
      doHumanRoll();
    }else{
      closeModal();
      P[0].jail=0;
      log('LU skip giliran, bebas abis ini.');
      endTurn();
    }
  });

  $('mNo').addEventListener('click',function(){
    if(mmode==='buy'){
      var d=pendBuy>=0?TL[pendBuy]:null;
      pendBuy=-1;closeModal();
      log(d?('LU lewat '+d.n+'.'):'LU lewat.');
      endTurn();
    }else{
      closeModal();
      P[0].jail=0;
      log('LU skip giliran, bebas abis ini.');
      endTurn();
    }
  });

  $('t0').appendChild(tokL);
  $('t0').appendChild(tokB);
  render();
}catch(e){fail(e);}
})();
</script>
`;
/* HTML-END */

/* ═══════ KIRIM — jantung AIRichLite inline (replikasi MB.js v4.8-alpha, TANPA MB.js) ═══════ */

async function sendRichMono(cli, m) {
  await sendAIRichHtml(cli, m.chat, 'Geto Deluxe • Monopoli Mini', H_MONO, {
    quoted: m,
    forwarded: true,
    notification: false,
    includesUnifiedResponse: true,
    includesSubmessages: true,
  });
}

/* Fallback anti-blank: kalau jalur rich gagal total, kirim game sebagai file
 * HTML — disimpan & dibuka di browser, papan tetap full interaktif. */
async function sendFallbackDocument(cli, m) {
  if (!cli || typeof cli.sendMessage !== 'function') {
    throw new Error('sendMessage juga gak tersedia di socket — fallback dokumen gagal');
  }
  return cli.sendMessage(m.chat, {
    document: Buffer.from(H_MONO, 'utf8'),
    mimetype: 'text/html',
    fileName: 'monopoli-mini.html',
    caption: '🎲 *MONOPOLI MINI — GETO DELUXE*\n\n'
      + 'Kartu rich gak bisa dirender di socket ini, jadi game dikirim sebagai file HTML.\n'
      + '> Simpan file-nya, buka di browser — papan 20 petak, 1v1 vs BOT, full interaktif.',
  }, { quoted: m });
}

/* ═══════ PLUGIN ═══════ */

const pluginConfig = {
  name: 'monopoli',
  alias: ['mono', 'monopolimini', 'monopoli2'],
  category: 'game',
  description: 'Monopoli Mini: papan 20 petak vs BOT, uang & properti live (rich HTML, TANPA MB.js).',
  usage: '.monopoli',
  example: '.monopoli',
  cooldown: 5,
  isEnabled: true,
};

async function handler(m, { sock, conn } = {}) {
  const cli = sock || conn || m.sock || m.conn;
  if (!cli) return m.reply('\u26a0\ufe0f Socket gak tersedia.');

  try {
    if (typeof m.react === 'function') await m.react('🎲');
    try {
      await sendRichMono(cli, m);
    } catch (errRich) {
      console.warn('[monopoli] rich send gagal, fallback dokumen:', errRich?.message || errRich);
      await sendFallbackDocument(cli, m);
    }
    return true;
  } catch (e) {
    console.error('[monopoli]', e);
    if (typeof m.react === 'function') { try { await m.react('❌'); } catch {} }
    return m.reply(`❌ *MONOPOLI ERROR*\n\n> ${e?.message || e}`);
  }
}

export { pluginConfig as config, handler };
export default { config: pluginConfig, handler };
