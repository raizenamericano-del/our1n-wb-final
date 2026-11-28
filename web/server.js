import 'dotenv/config';
import express from 'express';
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { boundedInt, supportedUrl } from './core.js';
import { SessionManager } from './ourin-manager.js';

const password=process.env.DASHBOARD_PASSWORD||'';
const secret=process.env.SESSION_SECRET||'';
if(password.length<24||secret.length<32||password===secret) {
  console.error('Set DASHBOARD_PASSWORD (min 24 karakter) dan SESSION_SECRET (min 32 karakter, harus berbeda). Lihat .env.example.');process.exit(1);
}
const app=express();
app.disable('x-powered-by');
app.use(express.json({limit:'10kb'}));
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('X-Frame-Options','DENY');res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','no-store');res.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");next();});
const manager=new SessionManager({dataDir:resolve(process.env.DATA_DIR||'./data'),maxSessions:boundedInt(process.env.MAX_SESSIONS,2,1,5),maxMB:boundedInt(process.env.MAX_MEDIA_MB,50,1,100),timeout:boundedInt(process.env.DOWNLOAD_TIMEOUT,180,20,900)});
await manager.init();
const sign=x=>createHmac('sha256',secret).update(x).digest('base64url');
const same=(a,b)=>{const x=createHash('sha256').update(String(a)).digest(),y=createHash('sha256').update(String(b)).digest();return timingSafeEqual(x,y);};
const cookieOptions=req=>({httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:12*60*60*1000});
function isAuthed(req) {
  const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('vo_session='))?.slice(11);
  if(!token)return false;
  const [exp,nonce,mac,...rest]=token.split('.');
  return rest.length===0&&/^\d+$/.test(exp)&&Number(exp)>Date.now()&&!!nonce&&!!mac&&same(mac,sign(`${exp}.${nonce}`));
}
function sameOrigin(req) {
  const origin=req.get('origin'); if(!origin)return false;
  try {const u=new URL(origin); return (u.protocol==='http:'||u.protocol==='https:')&&u.host===req.get('host');} catch{return false;}
}
// Bound attempts globally as well as by IP; no trust in arbitrary forwarded headers.
const attempts=[];
function loginLimit() { const now=Date.now();while(attempts.length && attempts[0]<now-15*60000)attempts.shift();if(attempts.length>=30)return false;attempts.push(now);return true; }
const auth=(req,res,next)=>isAuthed(req)?next():res.status(401).json({error:'Silakan login.'});
app.get('/health',(req,res)=>res.status(200).json({ok:true}));
app.get('/api/auth',(req,res)=>res.json({authenticated:isAuthed(req)}));
app.post('/api/login',(req,res)=>{
  if(!sameOrigin(req))return res.status(403).json({error:'Origin tidak valid.'});
  if(!loginLimit())return res.status(429).json({error:'Terlalu banyak percobaan. Coba lagi 15 menit.'});
  if(typeof req.body?.password!=='string'||!same(req.body.password,password))return res.status(401).json({error:'Password salah.'});
  const exp=Date.now()+12*60*60*1000, nonce=randomBytes(24).toString('base64url'), payload=`${exp}.${nonce}`;
  res.cookie('vo_session',`${payload}.${sign(payload)}`,cookieOptions(req)).json({ok:true});
});
app.use('/api',(req,res,next)=>{if(!['GET','HEAD'].includes(req.method)&&!sameOrigin(req))return res.status(403).json({error:'Origin tidak valid.'});next();});
app.post('/api/logout',auth,(req,res)=>{res.clearCookie('vo_session',{...cookieOptions(req),maxAge:undefined});res.json({ok:true});});
app.get('/api/sessions',auth,(req,res)=>res.json({sessions:manager.list(),maxSessions:manager.maxSessions}));
app.post('/api/sessions',auth,async(req,res,next)=>{try{res.status(201).json(await manager.add(String(req.body?.phone||'').trim()));}catch(e){next(e);}});
app.patch('/api/sessions/:phone',auth,async(req,res,next)=>{try{res.json(await manager.update(req.params.phone,req.body||{}));}catch(e){next(e);}});
app.delete('/api/sessions/:phone',auth,async(req,res,next)=>{try{await manager.remove(req.params.phone);res.json({ok:true});}catch(e){next(e);}});
app.post('/api/sessions/:phone/retry',auth,async(req,res,next)=>{try{res.json(await manager.retry(req.params.phone));}catch(e){next(e);}});
app.post('/api/sessions/:phone/download',auth,async(req,res,next)=>{try{const s=manager.get(req.params.phone),url=supportedUrl(req.body?.url||'');if(!url)throw new Error('Masukkan tautan HTTPS dari platform yang didukung.');if(s.busy)throw new Error('Unduhan masih berjalan.');if(s.status!=='connected')throw new Error('WhatsApp belum terhubung.');manager.download(s,url).catch(()=>{});res.json({ok:true});}catch(e){next(e);}});
app.use(express.static(resolve('public'),{index:'index.html',maxAge:0}));
app.use((err,req,res,next)=>{console.error('Request gagal:',err.message);res.status(err.status||400).json({error:err.message||'Permintaan gagal.'});});
const port=boundedInt(process.env.PORT,3000,1,65535);
const server=app.listen(port,'0.0.0.0',()=>console.log(`OURIN WEB siap di port ${port}; data: ${manager.dataDir}`));
function shutdown(){server.close();for(const s of manager.sessions.values()){s.deleted=true;clearTimeout(s.retryTimer);s.worker?.kill('SIGTERM');}setTimeout(()=>process.exit(0),2000).unref();}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
