import makeWASocket, { useMultiFileAuthState, DisconnectReason, Browsers, downloadContentFromMessage, makeCacheableSignalKeyStore } from 'baileys';
import pino from 'pino';
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { viewOnceOf, textAndContext, supportedUrl, chooseViewOnce } from './core.js';
import { downloadVideo } from './downloader.js';

const logger = pino({ level: 'silent' });
const defaults = () => ({ autoRvo: false, autoDownload: true, allowGroups: false, downloadTarget: 'self' });
export class SessionManager {
  constructor({dataDir, maxSessions=5, maxMB=50, timeout=180, socketFactory=makeWASocket, authLoader=useMultiFileAuthState, mediaDownload=downloadContentFromMessage, videoDownloader=downloadVideo}) {
    this.dataDir=dataDir; this.maxSessions=maxSessions; this.maxMB=maxMB; this.timeout=timeout; this.sessions=new Map(); this.socketFactory=socketFactory; this.authLoader=authLoader; this.mediaDownload=mediaDownload; this.videoDownloader=videoDownloader; this.deleting=new Set();
  }
  async init() {
    await mkdir(join(this.dataDir,'auth'),{recursive:true});
    try {
      const saved=JSON.parse(await readFile(join(this.dataDir,'sessions.json'),'utf8'));
      for (const entry of saved) if (/^[1-9]\d{7,14}$/.test(entry.phone)) {
        const s=this.createSession(entry.phone, entry.settings); this.sessions.set(s.phone,s);
        this.connect(s).catch(e=>{s.status='error';s.message='Koneksi gagal; coba sambungkan ulang';this.error(s,'Koneksi gagal',e);});
      }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  createSession(phone, settings={}) {
    const safe=defaults(); for (const k of Object.keys(safe)) if ((typeof safe[k]==='boolean' && typeof settings?.[k]==='boolean') || (k==='downloadTarget' && ['self','chat'].includes(settings?.[k]))) safe[k]=settings[k];
    return {phone, settings:safe, status:'connecting', pairingCode:null, message:'Menyiapkan koneksi', sock:null, cache:new Map(), seen:new Set(), busy:false, logs:[], deleted:false, retryTimer:null, retryCount:0, credsPending:Promise.resolve(), mediaRetryBusy:false};
  }
  list() { return [...this.sessions.values()].map(s=>this.publicSession(s)); }
  publicSession(s) { return { phone:s.phone, status:s.status, pairingCode:s.pairingCode, message:s.message, settings:s.settings, busy:s.busy, logs:s.logs.slice(0,12) }; }
  log(s, text) { s.logs.unshift({time:new Date().toISOString(),text}); s.logs=s.logs.slice(0,30); console.log(`[${s.phone.slice(0,4)}••••] ${text}`); }
  error(s, text, e) { const message=String(e?.message||e).replace(/https?:\/\/[^\s]+/g,'[tautan disensor]').slice(0,220); const status=e?.output?.statusCode||e?.status; this.log(s, `${text}: ${message}${status ? ` (HTTP ${status})` : ''}`); }
  async save() {
    // Serialize writes to prevent simultaneous dashboard operations overwriting each other.
    this.saving=(this.saving||Promise.resolve()).catch(()=>{}).then(async()=>{
      const file=join(this.dataDir,'sessions.json'), temp=file+'.tmp';
      await writeFile(temp,JSON.stringify([...this.sessions.values()].map(s=>({phone:s.phone,settings:s.settings})),null,2),{mode:0o600}); await rename(temp,file);
    });
    return this.saving;
  }
  async add(phone) {
    if (!/^[1-9]\d{7,14}$/.test(phone)) throw new Error('Nomor harus 8–15 digit, format internasional tanpa + atau 0 di depan.');
    if (this.deleting.has(phone)) throw new Error('Sesi masih dihapus; tunggu sebentar.');
    if (this.sessions.has(phone)) throw new Error('Nomor ini sudah ada di dashboard.');
    if (this.sessions.size >= this.maxSessions) throw new Error('Batas jumlah sesi tercapai.');
    const s=this.createSession(phone); this.sessions.set(phone,s);
    try { await this.save(); } catch(e) { this.sessions.delete(phone); throw e; }
    this.connect(s).catch(e=>{s.status='error';s.message='Gagal memulai koneksi';this.error(s,'Koneksi',e);});
    return this.publicSession(s);
  }
  async update(phone, input) {
    const s=this.get(phone);
    for (const k of Object.keys(s.settings)) { if (typeof s.settings[k]==='boolean' && typeof input[k]==='boolean') s.settings[k]=input[k]; else if (k==='downloadTarget' && ['self','chat'].includes(input[k])) s.settings[k]=input[k]; }
    await this.save(); this.log(s,'Pengaturan diperbarui'); return this.publicSession(s);
  }
  get(phone) { const s=this.sessions.get(phone); if (!s) {const e=new Error('Sesi tidak ditemukan');e.status=404;throw e;} return s; }
  async remove(phone) {
    const s=this.get(phone); this.deleting.add(phone); s.deleted=true; clearTimeout(s.retryTimer);
    // Close the local client. Revoke the linked device separately in WhatsApp.
    const old=s.sock; s.sock=null;
    try { old?.end(undefined); } catch {}
    try {
      this.sessions.delete(phone); await this.save();
      await s.credsPending.catch(()=>{});
      await rm(join(this.dataDir,'auth',phone),{recursive:true,force:true});
    } finally { this.deleting.delete(phone); }
  }
  async retry(phone) {
    const s=this.get(phone);
    if (s.status==='connected'||s.status==='connecting') throw new Error('Sesi sedang terhubung atau menghubungkan.');
    clearTimeout(s.retryTimer); const old=s.sock; s.sock=null; try { old?.end(undefined); } catch {} await this.connect(s); return this.publicSession(s);
  }
  async connect(s) {
    if(s.deleted) return;
    s.status='connecting';s.message='Menghubungkan ke WhatsApp';s.pairingCode=null;
    const {state,saveCreds}=await this.authLoader(join(this.dataDir,'auth',s.phone));
    if(s.deleted) return;
    const sock=this.socketFactory({auth:{creds:state.creds,keys:makeCacheableSignalKeyStore(state.keys,logger)},logger,browser:Browsers.ubuntu('Chrome'),syncFullHistory:false,markOnlineOnConnect:false});
    s.sock=sock; let pairingRequested=false;
    sock.ev.on('creds.update',()=>{
      s.credsPending=s.credsPending.catch(()=>{}).then(()=>s.deleted ? undefined : saveCreds()).catch(e=>this.error(s,'Gagal menyimpan sesi',e));
    });
    sock.ev.on('connection.update',async ({connection,lastDisconnect,qr})=>{
      if(s.deleted || s.sock!==sock) return;
      if(qr && !state.creds.registered && !pairingRequested) {
        pairingRequested=true;
        try { const code=await sock.requestPairingCode(s.phone); if (s.deleted || s.sock!==sock) return; s.pairingCode=String(code);s.status='pairing';s.message='Masukkan kode di WhatsApp';this.log(s,'Kode pairing siap'); }
        catch(e) {if(s.deleted||s.sock!==sock)return;s.status='error';s.message='Gagal membuat kode pairing. Coba sambungkan ulang.';this.error(s,'Pairing gagal',e);}
      }
      if(connection==='open') {s.retryCount=0;s.status='connected';s.message='WhatsApp terhubung';s.pairingCode=null;this.log(s,'WhatsApp terhubung');}
      if(connection==='close') {
        s.pairingCode=null;
        const code=lastDisconnect?.error?.output?.statusCode;
        if(code===DisconnectReason.loggedOut) { s.status='logged_out';s.message='Sesi logout. Hapus sesi dan pairing ulang.';this.log(s,'Sesi logout');return; }
        s.status='disconnected'; const wait=Math.min(120,10*2**Math.min(s.retryCount++,4));
        s.message=`Terputus; mencoba kembali dalam ${wait} detik`;this.log(s,`Koneksi terputus (${code||'unknown'}), coba lagi dalam ${wait} detik`);
        s.sock=null; clearTimeout(s.retryTimer);s.retryTimer=setTimeout(()=>this.connect(s).catch(e=>{s.status='error';s.message='Koneksi gagal; coba sambungkan ulang';this.error(s,'Koneksi gagal',e);}),wait*1000);
      }
    });
    sock.ev.on('messages.upsert',({messages,type})=>{
      for(const m of messages||[]) this.processMessage(s,m,type==='notify').catch(e=>this.error(s,'Pesan gagal',e));
    });
  }
  owner(s) {return s.phone+'@s.whatsapp.net';}
  async sendText(s,text) { if(s.status!=='connected') throw new Error('WhatsApp belum terhubung'); return s.sock.sendMessage(this.owner(s),{text}); }
  cache(s,m) {
    if(!m.key?.id) return;
    s.cache.set(`${m.key.remoteJid}:${m.key.id}`,{message:m.message,key:m.key,time:Date.now()});
    while(s.cache.size>500) s.cache.delete(s.cache.keys().next().value);
    for(const [k,v] of s.cache) if(Date.now()-v.time>6*3600000) s.cache.delete(k);
  }
  async reupload(s, vo, key) {
    const bytes=vo.media.mediaKey;
    const hasKey=bytes && (typeof bytes==='string' ? bytes.length>0 : Number(bytes.length || bytes.byteLength)>0);
    if (!hasKey || !key?.id || !key.remoteJid) throw new Error(`Metadata tidak lengkap (mediaKey=${hasKey?'ada':'tidak'}, ID pesan=${key?.id?'ada':'tidak'}); WhatsApp mungkin tidak mengirim media ke perangkat tertaut.`);
    if (!s.sock?.updateMediaMessage) throw new Error('Permintaan media ulang tidak tersedia.');
    if (s.mediaRetryBusy) throw new Error('Permintaan media ulang lain sedang berjalan.');
    s.mediaRetryBusy=true;
    this.log(s,'Mencoba meminta media ulang (eksperimental)');
    const msg={key:{...key},message:{[vo.kind]:{...vo.media}}};
    // The timeout only bounds this caller. Keep the retry lock until the underlying
    // WhatsApp request settles so repeated commands cannot spawn a retry storm.
    const request=Promise.resolve().then(()=>s.sock.updateMediaMessage(msg));
    request.then(()=>{s.mediaRetryBusy=false;},()=>{s.mediaRetryBusy=false;});
    let timer;
    try {
      const updated=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Permintaan media ulang tidak dijawab dalam 15 detik')),15000);})]);
      const media=updated?.message?.[vo.kind];
      if (!media?.directPath && !media?.url) throw new Error('Permintaan media ulang tidak menghasilkan alamat media');
      return media;
    } finally {clearTimeout(timer);}
  }
  async reveal(s,vo,source,target=this.owner(s),key=null) {
    if(s.status!=='connected') throw new Error('WhatsApp belum terhubung');
    const type=vo.kind.replace('Message','');
    let media=vo.media;
    if (!media.url && !media.directPath) media=await this.reupload(s,vo,key);
    let stream;
    try {
      // Force the current media host when directPath exists (avoids obsolete a.whatsapp.net host).
      stream=await this.mediaDownload(media,type,media.directPath?{host:s.sock.getMediaHost?.() || 'mmg.whatsapp.net'}:{});
    } catch(e) {
      const status=e?.output?.statusCode||e?.status;
      if (![404,410].includes(status)) throw e;
      media=await this.reupload(s,{...vo,media},key);
      stream=await this.mediaDownload(media,type,media.directPath?{host:s.sock.getMediaHost?.() || 'mmg.whatsapp.net'}:{});
    }
    const chunks=[];let size=0;
    for await (const part of stream) {size+=part.length;if(size>this.maxMB*1024*1024){stream.destroy?.();throw new Error('Media melebihi batas ukuran');}chunks.push(part);}
    if(!size) throw new Error('Media kosong');
    const data=Buffer.concat(chunks),caption=`🔐 VIEW ONCE • ${source}\n${media.caption||''}`.trim();
    const payload=type==='image'?{image:data,caption}:type==='video'?{video:data,caption,mimetype:media.mimetype||'video/mp4'}:{audio:data,mimetype:media.mimetype||'audio/ogg; codecs=opus',ptt:!!media.ptt};
    await s.sock.sendMessage(target,payload);this.log(s,`Media view-once dikirim ke ${target===this.owner(s)?'akun sendiri':'chat asal'}`);
  }
  async download(s,url,target=this.owner(s)) {
    if(s.busy) throw new Error('Masih ada unduhan berjalan untuk sesi ini.');
    if(s.status!=='connected') throw new Error('WhatsApp belum terhubung.');
    if(!supportedUrl(url)) throw new Error('Tautan tidak valid atau platform tidak didukung.');
    s.busy=true; let result;
    try {
      this.log(s,'Mengunduh media dari tautan');
      result=await this.videoDownloader(supportedUrl(url),{maxMB:this.maxMB,timeout:this.timeout});
      if(/\.mp4$/i.test(result.path)) await s.sock.sendMessage(target,{video:{url:result.path},mimetype:'video/mp4',caption:'📥 Selesai diunduh • VO PREMIUM'});
      else await s.sock.sendMessage(target,{document:{url:result.path},fileName:result.path.split('/').pop(),caption:'📥 Selesai diunduh • VO PREMIUM'});
      this.log(s,`Media berhasil dikirim ke ${target===this.owner(s)?'akun sendiri':'chat asal'}`);
    } catch(e) {this.error(s,'Download gagal',e);await s.sock?.sendMessage(target,{text:'⚠️ Download gagal. Media mungkin privat, dibatasi, terlalu besar, atau tidak didukung.'}).catch(()=>{});throw e;}
    finally {if(result) await result.cleanup(); s.busy=false;}
  }
  status(s) {return `╭──〔 VO PREMIUM WEB 〕\n│ View once otomatis: ${s.settings.autoRvo?'ON':'OFF'}\n│ Downloader otomatis: ${s.settings.autoDownload?'ON':'OFF'}\n│ Tujuan auto downloader: ${s.settings.downloadTarget==='chat'?'CHAT ASAL':'DIRI SENDIRI'}\n│ Otomatis di grup: ${s.settings.allowGroups?'ON':'OFF'}\n╰────────────────\n\nReply sekali lihat: ambil (kirim ke diri sendiri) / buka (kirim di sini)\n.rvoauto on/off\n.autodl on/off\n.grup on/off\n.dl <link> (ke diri sendiri)\n.dlchat <link> (ke chat ini)\n.status`}
  async processMessage(s,m,live) {
    const chat=m.key?.remoteJid;
    if(s.deleted||!chat||!m.message||chat.endsWith('@broadcast')) return;
    this.cache(s,m);if(!live||!m.key.id) return;
    const id=`${chat}:${m.key.id}`;if(s.seen.has(id))return;s.seen.add(id);while(s.seen.size>1000)s.seen.delete(s.seen.values().next().value);
    const {text,context}=textAndContext(m.message), group=chat.endsWith('@g.us');
    const match=text.trim().match(/^[.!\/]?(ambil|rvo|buka|rvoauto|autodl|grup|status|menu|dl|dlchat)(?:\s+([\s\S]*))?$/i);
    if(match&&m.key.fromMe) {
      const cmd=match[1].toLowerCase(),arg=(match[2]||'').trim();
      if(cmd==='ambil'||cmd==='rvo'||cmd==='buka') {
        const cached=context.stanzaId?s.cache.get(`${chat}:${context.stanzaId}`):null;
        const found=chooseViewOnce(cached,context,chat), target=cmd==='buka'?chat:this.owner(s);
        if(!found)return s.sock.sendMessage(target,{text:'⚠️ Reply pesan sekali lihat yang masih tersedia. Coba pesan baru saat bot online.'});
        try {await this.reveal(s,found.vo,'PERINTAH',target,found.key);}
        catch(e){this.error(s,'View-once gagal',e);await s.sock.sendMessage(target,{text:'⚠️ Media gagal diambil. Data media mungkin tidak diberikan ke perangkat tertaut atau permintaan ulang ditolak. Cek Aktivitas terbaru di dashboard.'});}return;
      }
      const toggles={rvoauto:'autoRvo',autodl:'autoDownload',grup:'allowGroups'};
      if(toggles[cmd]) {if(!['on','off'].includes(arg.toLowerCase()))return this.sendText(s,`Gunakan .${cmd} on atau off`);await this.update(s.phone,{[toggles[cmd]]:arg.toLowerCase()==='on'});return this.sendText(s,this.status(s));}
      if(cmd==='status'||cmd==='menu')return this.sendText(s,this.status(s));
      if(cmd==='dl'||cmd==='dlchat') {const u=supportedUrl(arg),target=cmd==='dlchat'?chat:this.owner(s);if(!u)return s.sock.sendMessage(target,{text:'⚠️ Tautan HTTPS tidak didukung.'});this.download(s,u,target).catch(e=>{if(s.busy){this.log(s,'Tautan dilewati: unduhan masih berjalan');s.sock?.sendMessage(target,{text:'⚠️ Masih ada unduhan berjalan. Coba lagi setelah selesai.'}).catch(()=>{});}});return;}
    }
    if(m.key.fromMe||group&&!s.settings.allowGroups)return;
    if(s.settings.autoRvo){const vo=viewOnceOf(m.message);if(vo)try{await this.reveal(s,vo,'OTOMATIS',this.owner(s),m.key);}catch(e){this.error(s,'View-once gagal',e);}}
    if(s.settings.autoDownload){const url=supportedUrl(text),target=s.settings.downloadTarget==='chat'?chat:this.owner(s);if(url)this.download(s,url,target).catch(e=>{if(s.busy)this.log(s,'Tautan dilewati: unduhan masih berjalan');});}
  }
}
