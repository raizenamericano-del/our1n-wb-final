/*
 * profilecard — kartu profil bergaya website developer (AIRich HTML)
 *
 *  • Kartu holo-foil: berkilau & miring 3D mengikuti jari, warna foil diambil dari foto profil
 *  • Tab Profil / Kode / Link — tab Kode mengetik objek profil seperti di editor
 *  • Waktu lokal pemilik nomor berjalan live (berdasarkan kode negara)
 *
 * Pakai:
 *   .profilecard                  → profil WhatsApp kamu
 *   .profilecard (reply / @tag)   → profil orang itu
 *   .profilecard Nama | Peran | Bio | stack1,stack2 | Label=https://url,Label2=https://url2 | https://foto.jpg
 *                                 → kartu kustom (portfolio), bagian kosong boleh dilewati
 *
 * Dari plugin lain:
 *   import { sendProfileHtml, sendEntityCard } from './profilecard.js'
 *
 * Taruh di: plugins/main/profilecard.js
 */

import { randomUUID } from 'crypto';
import { relayRichWithEdit } from '../../src/lib/ourin-send.js';

const pluginConfig = {
  name: 'profilecard',
  alias: ['kartu', 'pcard'],
  category: 'main',
  description: 'Kartu profil bergaya website developer (holo-foil, kode ketik, waktu lokal)',
  usage: '.profilecard [reply/@tag] atau .profilecard Nama | Peran | Bio | stack | Label=url | foto',
  example: '.profilecard',
  cooldown: 8,
  isEnabled: true
};

const BOT_JID = '867051314767696@bot';

function createProfileHtml(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');

  return `<style>
  :root{color-scheme:light;--ink:#1a1740;--mute:#6b6a8a;--surface:#ecebf7;--panel:rgba(255,255,255,.72);--line:rgba(26,23,64,.12)}
  *{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;outline:none;user-select:none}
  html,body{background:transparent;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;color:var(--ink);width:100%}
  .wrap{display:flex;justify-content:center;padding:10px}

  .card{--h:262;--h2:317;--h3:32;--h4:112;--accent:hsl(var(--h),70%,46%);--accent-soft:hsl(var(--h),80%,93%);width:100%;max-width:340px;border-radius:26px;overflow:hidden;background:var(--surface);box-shadow:0 24px 50px rgba(8,6,30,.55)}

  .stage{position:relative;padding:10px 10px 0;perspective:900px}
  .tiltbox{position:relative;transition:transform .25s ease;transform-style:preserve-3d;will-change:transform}
  .foil{position:relative;height:150px;border-radius:20px;overflow:hidden;--gx:30%;--gy:20%;--bx:30%;background:linear-gradient(115deg,hsl(var(--h),85%,55%),hsl(var(--h2),90%,60%),hsl(var(--h3),88%,60%),hsl(var(--h4),85%,56%),hsl(var(--h),85%,55%));background-size:320% 320%;background-position:var(--bx) 50%}
  .foil i{position:absolute;inset:0;pointer-events:none}
  .foil .lines{background:repeating-linear-gradient(135deg,rgba(255,255,255,.14) 0 1px,transparent 1px 7px);mix-blend-mode:overlay}
  .foil .glare{background:radial-gradient(circle at var(--gx) var(--gy),rgba(255,255,255,.6),transparent 46%);mix-blend-mode:soft-light}
  .foil .sheen{background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.32) 48%,transparent 66%);background-size:260% 100%;animation:idle 7s ease-in-out infinite}
  @keyframes idle{0%,100%{background-position:100% 0}50%{background-position:0 0}}
  .foil .sweep{background:linear-gradient(105deg,transparent 36%,rgba(255,255,255,.7) 50%,transparent 64%);transform:translateX(-130%);animation:sweep 1.5s .35s ease-out 1 forwards}
  @keyframes sweep{to{transform:translateX(130%)}}
  .foil .grain{opacity:.16;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
  .chip{position:absolute;top:12px;padding:5px 11px;border-radius:14px;background:rgba(26,23,64,.5);color:#fff;font-size:12px;font-weight:600;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
  .chip.l{left:12px}.chip.r{right:12px;font-variant-numeric:tabular-nums}

  .avatar{position:absolute;left:20px;bottom:-46px;width:96px;height:96px;transform:translateZ(36px)}
  .ring{position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(from 0deg,hsl(var(--h),90%,60%),hsl(var(--h2),90%,62%),hsl(var(--h3),90%,62%),hsl(var(--h4),90%,60%),hsl(var(--h),90%,60%));animation:spin 9s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}
  .pic{position:absolute;inset:0;border-radius:50%;border:4px solid var(--surface);background:var(--accent-soft);overflow:hidden;display:flex;align-items:center;justify-content:center}
  .pic img{width:100%;height:100%;object-fit:cover;display:block}
  .pic b{font-size:38px;font-weight:800;color:var(--accent)}

  .id{padding:58px 20px 6px}
  .id h1{font-size:34px;line-height:1.02;font-weight:800;letter-spacing:-1.3px;word-break:break-word}
  .id .hd{margin-top:6px;font-size:13.5px;color:var(--mute);font-weight:500}

  .tabs{position:relative;display:flex;margin:16px 16px 0;padding:4px;border-radius:16px;background:rgba(26,23,64,.07)}
  .tabs button{position:relative;z-index:1;flex:1;padding:9px 0;border:none;background:none;font-size:13px;font-weight:600;color:var(--mute);cursor:pointer;transition:color .2s ease}
  .tabs button.on{color:var(--ink)}
  .pill{position:absolute;left:4px;top:4px;bottom:4px;width:calc((100% - 8px) / 3);border-radius:12px;background:#fff;box-shadow:0 2px 8px rgba(26,23,64,.14);transition:transform .35s cubic-bezier(.3,.9,.3,1)}

  .pg{display:none;padding:16px 16px 6px}
  .pg.on{display:block;animation:pgin .3s ease both}
  @keyframes pgin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

  .bio{font-size:15px;line-height:1.55;padding:0 4px 14px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .tile{padding:12px 13px;border-radius:16px;background:var(--panel);border:1px solid var(--line);min-width:0}
  .tile .k{font-size:12px;color:var(--mute);font-weight:500}
  .tile .v{margin-top:4px;font-size:15px;font-weight:700;letter-spacing:-.2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
  .tile.wide{grid-column:1 / -1}
  .stack{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
  .stack span{padding:6px 12px;border-radius:14px;background:var(--accent-soft);color:var(--accent);font-size:12.5px;font-weight:700}
  .stackt{margin-top:14px;font-size:12px;color:var(--mute);font-weight:500;padding-left:4px}

  .code{border-radius:18px;background:var(--ink);color:#e6e4f7;padding:14px 14px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.7;min-height:250px;position:relative}
  .code .fn{font-size:11px;color:#8b89b3;margin-bottom:8px}
  .ln{min-height:20px;white-space:pre-wrap;word-break:break-word}
  .kw{color:hsl(var(--h2),90%,76%)}.var{color:#ffd9a0}.key{color:#e6e4f7}.str{color:#9ee0b0}.num{color:#f6c985}.bool{color:#8db9ff}.p{color:#8b89b3}
  .caret{display:inline-block;width:7px;height:14px;margin-left:1px;vertical-align:-2px;background:hsl(var(--h2),90%,76%);animation:blink 1s steps(1) infinite}
  @keyframes blink{50%{opacity:0}}
  .replay{position:absolute;right:12px;bottom:10px;padding:5px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#e6e4f7;font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit}

  .rows{display:grid;gap:8px}
  .row{display:block;text-decoration:none;color:inherit;padding:13px 14px;border-radius:16px;background:var(--panel);border:1px solid var(--line)}
  .row b{display:block;font-size:14.5px;font-weight:700}
  .row span{display:block;margin-top:3px;font-size:12px;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .row:active{background:#fff}

  .foot{padding:14px 20px 18px;font-size:11.5px;color:var(--mute);font-weight:500}

  @media (prefers-reduced-motion:reduce){.ring,.foil .sheen,.foil .sweep,.caret{animation:none}.tiltbox{transition:none}}
  </style>

  <div class="wrap">
    <div class="card" id="card">
      <div class="stage">
        <div class="tiltbox" id="tilt">
          <div class="foil" id="foil">
            <i class="lines"></i><i class="sheen"></i><i class="glare"></i><i class="grain"></i><i class="sweep"></i>
            <span class="chip l" id="badge">WhatsApp</span>
            <span class="chip r" id="clock" style="display:none"></span>
          </div>
          <div class="avatar">
            <div class="ring"></div>
            <div class="pic"><img id="pic" alt="" style="display:none"><b id="ini"></b></div>
          </div>
        </div>
      </div>

      <div class="id">
        <h1 id="nm">Nama</h1>
        <div class="hd" id="hd">@handle</div>
      </div>

      <div class="tabs" id="tabs">
        <div class="pill" id="pill"></div>
        <button class="on">Profil</button>
        <button>Kode</button>
        <button>Link</button>
      </div>

      <section class="pg on" id="pg0">
        <div class="bio" id="bio"></div>
        <div class="grid" id="tiles"></div>
        <div id="stackBox" style="display:none"><div class="stackt">Tech stack</div><div class="stack" id="stack"></div></div>
      </section>

      <section class="pg" id="pg1">
        <div class="code">
          <div class="fn" id="fname">profile.js</div>
          <div id="codeBox"></div>
          <button class="replay" id="replay">Ulangi</button>
        </div>
      </section>

      <section class="pg" id="pg2">
        <div class="rows" id="rows"></div>
      </section>

      <div class="foot" id="foot"></div>
    </div>
  </div>

  <script>
  (function(){
    const D = ${json};
    const $ = function(id){ return document.getElementById(id); };
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function mk(tag, cls, text){
      const e = document.createElement(tag);
      if(cls) e.className = cls;
      if(text !== undefined) e.textContent = text;
      return e;
    }

    $('nm').textContent = D.name;
    $('hd').textContent = D.handle;
    $('bio').textContent = D.bio || 'Belum ada bio.';
    $('badge').textContent = D.badge;
    $('foot').textContent = 'Dibuat oleh ' + D.maker + ' pada ' + D.made;

    /* ---- foto + warna foil dari foto ---- */
    const card = $('card'), pic = $('pic');
    function setHue(h){
      card.style.setProperty('--h', String(h));
      card.style.setProperty('--h2', String((h + 55) % 360));
      card.style.setProperty('--h3', String((h + 130) % 360));
      card.style.setProperty('--h4', String((h + 210) % 360));
    }
    function hashHue(s){
      let x = 7;
      for(let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) % 360;
      return x;
    }
    function tint(){
      try {
        const c = document.createElement('canvas');
        c.width = 16; c.height = 16;
        const g = c.getContext('2d');
        g.drawImage(pic, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data;
        let r = 0, gr = 0, b = 0, n = 0;
        for(let i = 0; i < d.length; i += 4){
          const mx = Math.max(d[i], d[i+1], d[i+2]), mn = Math.min(d[i], d[i+1], d[i+2]);
          if(mx - mn < 28 || mx < 60) continue;
          r += d[i]; gr += d[i+1]; b += d[i+2]; n++;
        }
        if(!n) return;
        r /= n * 255; gr /= n * 255; b /= n * 255;
        const mx = Math.max(r, gr, b), dl = mx - Math.min(r, gr, b);
        let h = 0;
        if(dl){
          if(mx === r) h = ((gr - b) / dl) % 6;
          else if(mx === gr) h = (b - r) / dl + 2;
          else h = (r - gr) / dl + 4;
        }
        h = Math.round(h * 60);
        if(h < 0) h += 360;
        setHue(h);
      } catch(e) {}
    }
    setHue(hashHue(D.name));
    if(D.avatar){
      pic.style.display = 'block';
      $('ini').style.display = 'none';
      pic.onload = tint;
      pic.src = D.avatar;
      if(pic.complete) tint();
    } else {
      $('ini').textContent = (D.name || '?').trim().charAt(0).toUpperCase();
    }

    /* ---- jam lokal ---- */
    const clocks = [];
    function timeIn(tz){
      try {
        return new Intl.DateTimeFormat('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()).split('.').join(':');
      } catch(e) { return ''; }
    }
    if(D.tz){
      const ck = $('clock');
      ck.style.display = 'block';
      clocks.push({ el: ck, tz: D.tz, pre: D.tzLabel ? D.tzLabel + ' ' : '' });
    }

    /* ---- tile ---- */
    const tiles = $('tiles');
    D.tiles.forEach(function(t){
      const w = mk('div', 'tile' + (t.wide ? ' wide' : ''));
      w.appendChild(mk('div', 'k', t.k));
      const v = mk('div', 'v', t.v || '');
      w.appendChild(v);
      if(t.tz) clocks.push({ el: v, tz: t.tz, pre: '' });
      tiles.appendChild(w);
    });
    function tickClocks(){
      clocks.forEach(function(c){ const s = timeIn(c.tz); if(s) c.el.textContent = c.pre + s; });
    }
    tickClocks();
    setInterval(tickClocks, 1000);

    /* ---- stack + link ---- */
    if(D.stack.length){
      $('stackBox').style.display = 'block';
      D.stack.forEach(function(s){ $('stack').appendChild(mk('span', '', s)); });
    }
    D.links.forEach(function(l){
      const a = mk('a', 'row');
      a.href = l.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.appendChild(mk('b', '', l.label));
      a.appendChild(mk('span', '', l.sub || l.url.split('//').pop().split('/')[0]));
      $('rows').appendChild(a);
    });
    if(!D.links.length) $('rows').appendChild(mk('div', 'bio', 'Belum ada link.'));

    /* ---- kode yang diketik ---- */
    const lines = [];
    function val(e){
      if(e.t === 's') return [['"' + e.v + '"', 'str']];
      if(e.t === 'b') return [[String(e.v), 'bool']];
      if(e.t === 'n') return [[String(e.v), 'num']];
      const out = [['[', 'p']];
      e.v.forEach(function(x, i){
        if(i) out.push([', ', 'p']);
        out.push(['"' + x + '"', 'str']);
      });
      out.push([']', 'p']);
      return out;
    }
    lines.push([['const', 'kw'], [' ', ''], ['profile', 'var'], [' = {', 'p']]);
    D.code.forEach(function(e){
      lines.push([['  ', ''], [e.k, 'key'], [': ', 'p']].concat(val(e)).concat([[',', 'p']]));
    });
    lines.push([['};', 'p']]);
    let total = 0;
    lines.forEach(function(l){ l.forEach(function(s){ total += s[0].length; }); });
    $('fname').textContent = D.file;

    const box = $('codeBox');
    function renderCode(n){
      box.textContent = '';
      let left = n;
      for(let i = 0; i < lines.length; i++){
        const row = mk('div', 'ln');
        for(let j = 0; j < lines[i].length; j++){
          if(left <= 0) break;
          const seg = lines[i][j];
          const take = Math.min(left, seg[0].length);
          row.appendChild(mk('span', seg[1], seg[0].slice(0, take)));
          left -= take;
        }
        box.appendChild(row);
        if(left <= 0){
          if(n < total) row.appendChild(mk('span', 'caret'));
          for(let k = i + 1; k < lines.length; k++) box.appendChild(mk('div', 'ln'));
          break;
        }
      }
    }
    let typing = 0;
    function typeCode(){
      const id = ++typing;
      if(reduce){ renderCode(total); return; }
      let n = 0;
      (function step(){
        if(id !== typing) return;
        n = Math.min(total, n + 3);
        renderCode(n);
        if(n < total) setTimeout(step, 34);
      })();
    }
    $('replay').onclick = typeCode;

    /* ---- tab ---- */
    const tabBtns = Array.prototype.slice.call($('tabs').querySelectorAll('button'));
    let codeStarted = false;
    function show(i){
      for(let k = 0; k < 3; k++){
        $('pg' + k).classList.toggle('on', k === i);
        if(tabBtns[k]) tabBtns[k].classList.toggle('on', k === i);
      }
      $('pill').style.transform = 'translateX(' + (i * 100) + '%)';
      if(i === 1 && !codeStarted){ codeStarted = true; typeCode(); }
    }
    tabBtns.forEach(function(b, i){ b.onclick = function(){ show(i); }; });

    /* ---- holo foil: miring 3D + kilau mengikuti jari ---- */
    const tilt = $('tilt'), foil = $('foil');
    function aim(e){
      const r = tilt.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)));
      const y = Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)));
      tilt.style.transform = 'rotateX(' + ((0.5 - y) * 12).toFixed(2) + 'deg) rotateY(' + ((x - 0.5) * 16).toFixed(2) + 'deg)';
      foil.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      foil.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      foil.style.setProperty('--bx', (x * 100).toFixed(1) + '%');
    }
    function rest(){
      tilt.style.transform = '';
      foil.style.setProperty('--gx', '30%');
      foil.style.setProperty('--gy', '20%');
    }
    tilt.onpointermove = aim;
    tilt.onpointerdown = aim;
    tilt.onpointerleave = rest;
    tilt.onpointerup = rest;
    tilt.onpointercancel = rest;

    show(0);
  })()
  </script>`;
}

function richSection(html) {
  return {
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: { __typename: 'GenAIaeacdsnwHtmlPrimitive', trusted_sources: [], payload: html }
    }
  };
}

// kode negara → [kode, iso, nama, zona waktu]
const COUNTRIES = [
  ['62', 'ID', 'Indonesia', 'Asia/Jakarta'], ['60', 'MY', 'Malaysia', 'Asia/Kuala_Lumpur'], ['65', 'SG', 'Singapura', 'Asia/Singapore'],
  ['63', 'PH', 'Filipina', 'Asia/Manila'], ['66', 'TH', 'Thailand', 'Asia/Bangkok'], ['84', 'VN', 'Vietnam', 'Asia/Ho_Chi_Minh'],
  ['81', 'JP', 'Jepang', 'Asia/Tokyo'], ['82', 'KR', 'Korea Selatan', 'Asia/Seoul'], ['86', 'CN', 'Tiongkok', 'Asia/Shanghai'],
  ['91', 'IN', 'India', 'Asia/Kolkata'], ['92', 'PK', 'Pakistan', 'Asia/Karachi'], ['880', 'BD', 'Bangladesh', 'Asia/Dhaka'],
  ['61', 'AU', 'Australia', 'Australia/Sydney'], ['44', 'GB', 'Inggris', 'Europe/London'], ['49', 'DE', 'Jerman', 'Europe/Berlin'],
  ['33', 'FR', 'Prancis', 'Europe/Paris'], ['31', 'NL', 'Belanda', 'Europe/Amsterdam'], ['34', 'ES', 'Spanyol', 'Europe/Madrid'],
  ['39', 'IT', 'Italia', 'Europe/Rome'], ['90', 'TR', 'Turki', 'Europe/Istanbul'], ['7', 'RU', 'Rusia', 'Europe/Moscow'],
  ['966', 'SA', 'Arab Saudi', 'Asia/Riyadh'], ['971', 'AE', 'Uni Emirat Arab', 'Asia/Dubai'], ['20', 'EG', 'Mesir', 'Africa/Cairo'],
  ['234', 'NG', 'Nigeria', 'Africa/Lagos'], ['55', 'BR', 'Brasil', 'America/Sao_Paulo'], ['52', 'MX', 'Meksiko', 'America/Mexico_City'],
  ['1', 'US', 'Amerika Serikat', 'America/New_York']
].sort((a, b) => b[0].length - a[0].length);

const flagOf = (iso) => String.fromCodePoint(...[...iso].map((c) => 127397 + c.charCodeAt(0)));
const digitsOf = (j) => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '');

function countryOf(num) {
  const c = COUNTRIES.find((x) => num.startsWith(x[0]));
  return c ? { cc: c[0], iso: c[1], name: c[2], tz: c[3], flag: flagOf(c[1]) } : null;
}

function prettyNumber(num, c) {
  const rest = c ? num.slice(c.cc.length) : num;
  const grouped = rest.replace(/(\d{4})(?=\d)/g, '$1-');
  return c ? `+${c.cc} ${grouped}` : `+${grouped}`;
}

async function toDataUri(url) {
  if (!/^https?:\/\//i.test(url || '')) return '';
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 9000);
    const res = await fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    if (!res.ok) return '';
    let buf = Buffer.from(await res.arrayBuffer());
    try {
      const sharp = (await import('sharp')).default;
      buf = await sharp(buf).resize(240, 240, { fit: 'cover' }).jpeg({ quality: 72 }).toBuffer();
    } catch {
      if (buf.length > 150 * 1024) return '';
    }
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

const todayId = () => new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });
const okUrl = (u) => /^https?:\/\/[^\s]+$/i.test(u || '');
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) || 'user';

/** Kirim kartu HTML. `data` = objek yang dibaca createProfileHtml (lihat handler untuk contoh). */
export async function sendProfileHtml(conn, m, data) {
  const html = createProfileHtml({ maker: 'Ourin', made: todayId(), file: 'profile.js', stack: [], links: [], tiles: [], code: [], ...data });
  const title = `🪪 ${data.name}`;
  try {
    await conn.sendAIRich(m.chat, (r) => {
      r.setTitle(title);
      r.addSection(richSection(html));
    }, { quoted: m });
  } catch (e) {
    console.error('[PROFILECARD] sendAIRich gagal, pakai relay:', e?.message || e);
    const id = randomUUID();
    const content = {
      messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, botMetadata: { messageDisclaimerText: '', botResponseId: id } },
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            submessages: [{ messageType: 2, messageText: title }],
            unifiedResponse: { data: Buffer.from(JSON.stringify({ response_id: id, sections: [richSection(html)] })).toString('base64') },
            contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: BOT_JID }, forwardOrigin: 4 }
          }
        }
      }
    };
    await relayRichWithEdit(conn, m.chat, content, {});
  }
}

/** Kartu entity polos ala "Instagram Stalk" (foto kecil + tombol Ikuti), cocok untuk hasil API. */
export async function sendEntityCard(conn, m, o) {
  const id = randomUUID();
  const url = o.imageUrl || '';
  const primitive = {
    __typename: 'GenAICompactEntityPrimitive',
    title: String(o.title || '-'),
    subtitle: String(o.subtitle || ' '),
    secondary_subtitle: String(o.secondary || '.'),
    entity_id: String(o.entityId || Date.now()),
    entity_url: o.entityUrl || '',
    entity_type: 'PAGE',
    action_type: o.action || 'FOLLOW',
    is_verified: false
  };
  if (url) primitive.image = { url, url_fallback: url };
  const sections = [{ view_model: { primitive, __typename: 'GenAISingleLayoutViewModel' } }];
  const submessages = [];
  if (o.text) {
    sections.push({ view_model: { primitive: { text: o.text, __typename: 'FOATextPrimitive' }, __typename: 'GenAISingleLayoutViewModel' } });
    submessages.push({ messageType: 2, messageText: o.text });
  }
  if (o.footer) {
    sections.push({ view_model: { primitive: { text: o.footer, __typename: 'GenAIMetadataTextPrimitive' }, __typename: 'GenAISingleLayoutViewModel' } });
    submessages.push({ messageType: 2, messageText: o.footer });
  }
  if (!submessages.length) submessages.push({ messageType: 2, messageText: String(o.title || '-') });
  const botMetadata = { messageDisclaimerText: o.disclaimer || '', botResponseId: id };
  try {
    const gen = conn.builders?.AIRich?.generateVerificationMetadata;
    if (typeof gen === 'function') botMetadata.verificationMetadata = gen.call(conn.builders.AIRich);
  } catch { /* tanpa verificationMetadata */ }
  const content = {
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, botMetadata },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages,
          unifiedResponse: { data: Buffer.from(JSON.stringify({ response_id: id, sections })).toString('base64') },
          contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: BOT_JID }, forwardOrigin: 4 }
        }
      }
    }
  };
  return relayRichWithEdit(conn, m.chat, content, {});
}

async function realNumber(conn, jid) {
  if (!String(jid).endsWith('@lid')) return digitsOf(jid);
  try {
    const pn = await conn.signalRepository?.lidMapping?.getPNForLID?.(jid);
    if (pn) return digitsOf(pn);
  } catch { /* pakai digit lid */ }
  return digitsOf(jid);
}

async function handler(m, { sock }) {
  const conn = sock || m.conn;
  const react = (e) => Promise.resolve().then(() => m.react(e)).catch(() => {});
  react('🪪');

  try {
    const raw = (m.text || '').trim();

    // ---- mode kustom (portfolio): Nama | Peran | Bio | stack | Label=url,... | foto
    if (raw.includes('|')) {
      const [name, role, bio, stackCsv, linksCsv, photo] = raw.split('|').map((x) => x.trim());
      const stack = (stackCsv || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);
      const links = (linksCsv || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
        const i = x.indexOf('=');
        return i > 0 ? { label: x.slice(0, i).trim(), url: x.slice(i + 1).trim() } : { label: 'Link', url: x };
      }).filter((l) => okUrl(l.url)).slice(0, 6);
      const avatar = await toDataUri(photo);
      const nm = name || 'Tanpa nama';
      await sendProfileHtml(conn, m, {
        name: nm,
        handle: `@${slug(nm)}`,
        badge: role || 'Developer',
        bio: bio || '',
        avatar,
        stack,
        links,
        file: `${slug(nm)}.js`,
        tiles: [
          { k: 'Peran', v: role || '-', wide: true },
          { k: 'Tech stack', v: stack.length ? `${stack.length} teknologi` : '-' },
          { k: 'Link', v: links.length ? `${links.length} tautan` : '-' }
        ],
        code: [
          { k: 'name', v: nm, t: 's' },
          { k: 'role', v: role || '-', t: 's' },
          { k: 'stack', v: stack, t: 'a' },
          { k: 'links', v: links.length, t: 'n' },
          { k: 'available', v: true, t: 'b' }
        ]
      });
      return react('✅');
    }

    // ---- mode profil WhatsApp
    const jid = m.quoted?.sender || m.mentionedJid?.[0] || m.sender;
    const num = await realNumber(conn, jid);
    const country = countryOf(num);

    let name = jid === m.sender ? m.pushName : '';
    if (!name && typeof conn.getName === 'function') {
      try { const g = await conn.getName(jid); if (g && !/^[+\d\s-]+$/.test(String(g))) name = String(g); } catch { /* abaikan */ }
    }
    name = name || prettyNumber(num, country);

    let bio = '';
    let setAt = null;
    try {
      const st = await conn.fetchStatus(jid);
      const first = Array.isArray(st) ? st[0] : st;
      const s = first?.status;
      bio = typeof s === 'string' ? s : s?.status || '';
      setAt = s?.setAt || first?.setAt || null;
    } catch { /* bio privat */ }

    let biz = null;
    try {
      const b = await conn.getBusinessProfile?.(jid);
      if (b && (b.description || b.category || b.website?.length || b.email || b.address)) biz = b;
    } catch { /* bukan akun bisnis */ }

    let photoUrl = '';
    try { photoUrl = (await conn.profilePictureUrl(jid, 'image')) || ''; } catch { /* tanpa foto */ }
    const avatar = await toDataUri(photoUrl);

    const tiles = [];
    if (country) tiles.push({ k: 'Negara', v: `${country.flag} ${country.name}` });
    if (country) tiles.push({ k: 'Waktu lokal', v: '', tz: country.tz });
    tiles.push({ k: 'Nomor', v: prettyNumber(num, country), wide: !country });
    tiles.push({ k: 'Jenis akun', v: biz ? 'Bisnis' : 'Personal' });
    if (biz?.category) tiles.push({ k: 'Kategori', v: String(biz.category), wide: true });
    if (setAt) {
      const d = new Date(setAt);
      if (!Number.isNaN(d.getTime())) tiles.push({ k: 'Bio diubah', v: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }), wide: true });
    }

    const links = [{ label: 'Chat di WhatsApp', url: `https://wa.me/${num}`, sub: `wa.me/${num}` }];
    for (const w of (biz?.website || []).slice(0, 2)) if (okUrl(w)) links.push({ label: 'Website', url: w });
    if (biz?.email) links.push({ label: 'Email', url: `mailto:${biz.email}`.replace(/\s/g, ''), sub: biz.email });

    await sendProfileHtml(conn, m, {
      name,
      handle: `@${num}`,
      badge: 'WhatsApp',
      bio: bio || (biz?.description || ''),
      avatar,
      links,
      tiles,
      tz: country?.tz || '',
      tzLabel: country?.iso || '',
      file: `${num}.js`,
      code: [
        { k: 'name', v: name, t: 's' },
        { k: 'number', v: `+${num}`, t: 's' },
        ...(country ? [{ k: 'country', v: country.iso, t: 's' }, { k: 'timezone', v: country.tz, t: 's' }] : []),
        { k: 'bio', v: bio ? bio.slice(0, 60) : '-', t: 's' },
        { k: 'business', v: !!biz, t: 'b' },
        { k: 'hasPhoto', v: !!avatar, t: 'b' }
      ]
    });
    react('✅');
  } catch (e) {
    console.error('[PROFILECARD Error]', e);
    react('❌');
    m.reply(`❌ ${e.message}`);
  }
}

export { pluginConfig as config, handler };
