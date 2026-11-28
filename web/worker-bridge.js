import { SessionManager } from './session-manager.js';
const phone=process.env.OURIN_SESSION_PHONE;
if(!/^[1-9]\d{7,14}$/.test(phone||'')) throw Error('Nomor sesi worker tidak valid');
const manager=new SessionManager({dataDir:process.env.DATA_DIR,maxMB:Number(process.env.MAX_MEDIA_MB)||50,timeout:Number(process.env.DOWNLOAD_TIMEOUT)||180});
const session=manager.createSession(phone);
const send=(payload)=>{if(process.connected)process.send(payload);};
manager.log=(_s,text)=>send({type:'log',text:String(text).slice(0,250)});
manager.error=(_s,text,e)=>manager.log(session,`${text}: ${String(e?.message||e).replace(/https?:\/\/[^\s]+/g,'[tautan disensor]').slice(0,160)}${e?.output?.statusCode?` (HTTP ${e.output.statusCode})`:''}`);
let latest;
export function attach(sock){
  latest=sock;session.sock=sock;session.status='connecting';
  if(typeof sock.requestPairingCode==='function'){
    const original=sock.requestPairingCode.bind(sock);
    sock.requestPairingCode=async(...args)=>{const code=await original(...args);send({type:'pairing',code:String(code)});return code;};
  }
  sock.ev.on('connection.update',update=>{
    if(sock!==latest)return;
    if(update.connection==='open'){session.status='connected';send({type:'status',status:'connected',message:'WhatsApp terhubung'});}
    if(update.connection==='close'){session.status='disconnected';send({type:'status',status:'disconnected',message:'Koneksi terputus; menunggu Ourin menyambung ulang'});}
  });
  sock.ev.on('messages.upsert',({messages,type})=>{
    for(const m of messages||[]){
      // Preserve Ourin's own commands: these names are already handled by its plugins.
      const text=m?.message?.conversation||m?.message?.extendedTextMessage?.text||'';
      if(m?.key?.fromMe && /^[.!\/]?(?:rvo|dl|menu|status|rvoauto|autodl|grup)(?:\s|$)/i.test(text.trim()))continue;
      manager.processMessage(session,m,type==='notify').catch(e=>manager.error(session,'Pesan gagal',e));
    }
  });
  send({type:'status',status:'connecting',message:'Soket Ourin dibuat'});
  return sock;
}
process.on('message',message=>{
  if(message?.type==='settings')for(const [key,value] of Object.entries(message.settings||{}))if(key in session.settings)session.settings[key]=value;
  if(message?.type==='download'){
    manager.download(session,message.url).catch(e=>manager.error(session,'Unduhan web gagal',e));
  }
});
let lastBusy=null;
setInterval(()=>{if(lastBusy!==session.busy){lastBusy=session.busy;send({type:'busy',busy:session.busy});}},1000).unref();
