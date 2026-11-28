import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {chooseViewOnce} from '../web/core.js';
import {SessionManager} from '../web/session-manager.js';
const chat='62890000000@s.whatsapp.net', phone='62812345678';
const msg=(media)=>({viewOnceMessageV2:{message:{imageMessage:media}}});
const mk=()=>Buffer.alloc(32,1);
test('choose complete quote instead of cached stripped media',()=>{
 const ctx={stanzaId:'x',quotedMessage:msg({mediaKey:mk(),directPath:'/new'})};
 const cached={key:{remoteJid:chat,id:'x',fromMe:false},message:msg({})};
 const found=chooseViewOnce(cached,ctx,chat);
 assert.equal(found.source,'kutipan');assert.equal(found.vo.media.directPath,'/new');assert.deepEqual(found.key,cached.key);
});
test('missing address with media key requests reupload then sends to chat',async()=>{
 let requested=0, host;const sent=[];
 const m=new SessionManager({dataDir:'unused',mediaDownload:async(media,type,opts)=>{assert.equal(media.directPath,'/new');assert.equal(type,'image');host=opts.host;return Readable.from([Buffer.from('picture')]);}});
 const s=m.createSession(phone);s.status='connected';s.sock={getMediaHost:()=>undefined,updateMediaMessage:async input=>{requested++;input.message.imageMessage.directPath='/new';return input;},sendMessage:async(to,payload)=>sent.push([to,payload])};
 await m.reveal(s,{kind:'imageMessage',media:{mediaKey:mk()}},'PERINTAH',chat,{remoteJid:chat,id:'x'});
 assert.equal(requested,1);assert.equal(host,'mmg.whatsapp.net');assert.equal(sent[0][0],chat);assert.deepEqual(sent[0][1].image,Buffer.from('picture'));
});
test('missing media key cannot be recovered and logs no secret',async()=>{
 const m=new SessionManager({dataDir:'unused'}),s=m.createSession(phone);s.status='connected';s.sock={updateMediaMessage:()=>{throw Error('should not be called')}};
 await assert.rejects(m.reveal(s,{kind:'imageMessage',media:{}},'OTOMATIS',m.owner(s),{remoteJid:chat,id:'x'}),/mediaKey=tidak/);
 m.error(s,'Uji',new Error('failed https://example.test/path?secret=123'));assert.equal(s.logs[0].text.includes('secret=123'),false);
});
test('404 triggers one reupload with fresh address',async()=>{
 let attempts=0,reuploads=0;const sent=[];
 const m=new SessionManager({dataDir:'unused',mediaDownload:async()=>{if(attempts++===0)throw Object.assign(new Error('missing'),{output:{statusCode:404}});return Readable.from([Buffer.from('data')]);}});
 const s=m.createSession(phone);s.status='connected';s.sock={updateMediaMessage:async v=>{reuploads++;v.message.imageMessage.directPath='/renewed';return v;},sendMessage:async(...args)=>sent.push(args)};
 await m.reveal(s,{kind:'imageMessage',media:{directPath:'/old',mediaKey:mk()}},'OTOMATIS',m.owner(s),{id:'y',remoteJid:chat});
 assert.equal(attempts,2);assert.equal(reuploads,1);assert.equal(sent[0][0],m.owner(s));
});
test('buka/ambil and dlchat/dl route to intended chats',async()=>{
 const outputs=[],dl=[];const m=new SessionManager({dataDir:'unused'}),s=m.createSession(phone);s.status='connected';s.sock={sendMessage:async(...a)=>outputs.push(a)};
 m.reveal=async(_s,_vo,_source,target)=>outputs.push(['rvo',target]);m.download=async(_s,_url,target)=>dl.push(target);
 const original={key:{remoteJid:chat,id:'vo',fromMe:false},message:msg({mediaKey:mk(),directPath:'/x'})};await m.processMessage(s,original,true);
 const reply=(id,text)=>({key:{remoteJid:chat,id,fromMe:true},message:{extendedTextMessage:{text,contextInfo:{stanzaId:'vo'}}}});
 await m.processMessage(s,reply('a','buka'),true);await m.processMessage(s,reply('b','ambil'),true);
 assert.deepEqual(outputs,[['rvo',chat],['rvo',m.owner(s)]]);
 for(const [id,text] of [['d','.dlchat https://youtu.be/x'],['e','.dl https://youtu.be/x']])await m.processMessage(s,{key:{remoteJid:chat,id,fromMe:true},message:{conversation:text}},true);
 assert.deepEqual(dl,[chat,m.owner(s)]);
 s.settings.downloadTarget='chat';await m.processMessage(s,{key:{remoteJid:chat,id:'g',fromMe:false},message:{conversation:'https://youtu.be/x'}},true);assert.equal(dl[2],chat);
 s.settings.downloadTarget='self';await m.processMessage(s,{key:{remoteJid:chat,id:'h',fromMe:false},message:{conversation:'https://youtu.be/x'}},true);assert.equal(dl[3],m.owner(s));
});
