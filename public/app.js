const $=s=>document.querySelector(s);
const login=$('#login'), dashboard=$('#dashboard'), sessionsEl=$('#sessions');
let known='', refreshTimer;
async function api(path,options={}){
  const res=await fetch(path,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})},credentials:'same-origin'});
  const data=await res.json().catch(()=>({}));
  if(res.status===401&&path!=='/api/login'){showLogin();throw new Error('Sesi dashboard berakhir.');}
  if(!res.ok)throw new Error(data.error||'Permintaan gagal.');return data;
}
function showLogin(){login.classList.remove('hidden');dashboard.classList.add('hidden');clearInterval(refreshTimer);}
function showDashboard(){login.classList.add('hidden');dashboard.classList.remove('hidden');known='';load();clearInterval(refreshTimer);refreshTimer=setInterval(load,3500);}
let toastTimer;
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),3500);}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function formatCode(code){return code?.match(/.{1,4}/g)?.join(' - ')||'Menyiapkan kode...';}
function switchRow(s,key,title,desc){
  const row=el('div','feature'),left=el('div');left.append(el('strong','',title),el('small','',desc));
  const label=el('label','switch'),input=el('input');input.type='checkbox';input.checked=s.settings[key];input.setAttribute('aria-label',title);label.append(input,el('span'));row.append(left,label);
  input.addEventListener('change',async()=>{input.disabled=true;try{await api(`/api/sessions/${s.phone}`,{method:'PATCH',body:JSON.stringify({[key]:input.checked})});toast('Pengaturan disimpan.');known='';await load();}catch(e){input.checked=!input.checked;toast(e.message);}finally{input.disabled=false;}});return row;
}
function makeCard(s){
 const card=el('article','session-card'),head=el('div','card-head'),title=el('div','card-title');
 const account=el('div','account-icon','W'),info=el('div');info.append(el('h3','',`+${s.phone}`),el('small','',s.message||'WhatsApp'));title.append(account,info);
 const labels={connected:'TERHUBUNG',connecting:'MENGHUBUNGKAN',pairing:'PAIRING',disconnected:'TERPUTUS',error:'GAGAL',logged_out:'LOGOUT'};
 head.append(title,el('span',`connection ${s.status==='connected'?'connected':''}`,labels[s.status]||s.status));card.append(head);
 if(s.pairingCode||s.status==='pairing'){const box=el('div','pairing-box');box.append(el('span','','KODE PAIRING'),el('strong','',formatCode(s.pairingCode)),el('span','','WhatsApp → Perangkat tertaut → Tautkan dengan nomor telepon'));if(s.pairingCode){const copy=el('button','copy-code','Salin kode');copy.type='button';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(s.pairingCode);toast('Kode pairing disalin. Jangan bagikan ke siapa pun.');}catch{toast('Tidak dapat menyalin otomatis; catat kode yang tampil.');}});box.append(copy);}card.append(box);}
 const features=el('div','features');features.append(switchRow(s,'autoRvo','View once otomatis','Kirim media sekali lihat ke diri sendiri'),switchRow(s,'autoDownload','Auto downloader','Proses tautan di pesan masuk'),switchRow(s,'allowGroups','Aktif di grup','Izinkan fitur otomatis dalam grup'));
 const destination=el('div','destination-setting'),destinationText=el('div');destinationText.append(el('strong','','Tujuan auto downloader'),el('small','','Chat asal akan melihat hasil'));const select=el('select','destination-select');select.setAttribute('aria-label','Tujuan auto downloader');for(const [value,label] of [['self','Diri sendiri'],['chat','Chat asal']]){const option=el('option','',label);option.value=value;select.append(option);}select.value=s.settings.downloadTarget||'self';select.addEventListener('change',async()=>{select.disabled=true;try{await api(`/api/sessions/${s.phone}`,{method:'PATCH',body:JSON.stringify({downloadTarget:select.value})});toast('Tujuan unduhan disimpan.');known='';await load();}catch(e){toast(e.message);select.value=s.settings.downloadTarget||'self';}finally{select.disabled=false;}});destination.append(destinationText,select);features.append(destination);card.append(features);
 const form=el('form','dl-form'),url=el('input');url.placeholder='Tempel link (hasil ke diri sendiri)';url.type='url';url.required=true;url.setAttribute('aria-label','Tautan media');const submit=el('button','secondary',s.busy?'Memproses...':'Unduh ↗');submit.type='submit';submit.disabled=s.busy||s.status!=='connected';form.append(url,submit);form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;try{await api(`/api/sessions/${s.phone}/download`,{method:'POST',body:JSON.stringify({url:url.value})});url.value='';toast('Download dimulai; hasil dikirim ke diri sendiri.');known='';await load();}catch(e){toast(e.message);submit.disabled=false;}});card.append(form);card.append(el('p','command-hint','Reply view-once: ambil → diri sendiri · buka → chat ini. .rvo dan .dl mengikuti fitur bawaan Ourin. .dlchat → chat ini.'));
 const actions=el('div','card-actions');
 if(['disconnected','error','pairing'].includes(s.status)){const retry=el('button','secondary',s.status==='pairing'?'↻ Perbarui pairing':'↻ Sambungkan ulang');retry.addEventListener('click',async()=>{retry.disabled=true;try{await api(`/api/sessions/${s.phone}/retry`,{method:'POST'});known='';await load();}catch(e){toast(e.message);retry.disabled=false;}});actions.append(retry);}
 const del=el('button','danger','Hapus sesi');del.addEventListener('click',async()=>{if(!confirm(`Hapus sesi +${s.phone} dan data login lokal? Perangkat tertaut juga bisa dicabut di WhatsApp.`))return;del.disabled=true;try{await api(`/api/sessions/${s.phone}`,{method:'DELETE'});toast('Sesi dihapus.');known='';await load();}catch(e){toast(e.message);del.disabled=false;}});actions.append(del);card.append(actions);
 if(s.logs?.length){const details=el('details','logs'),summary=el('summary','','Aktivitas terbaru');details.append(summary);for(const l of s.logs.slice(0,5)){const d=new Date(l.time);details.append(el('p','',`${d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})} • ${l.text}`));}card.append(details);}
 return card;
}
async function load(){try{const data=await api('/api/sessions');$('#total-count').textContent=data.sessions.length;$('#connected-count').textContent=data.sessions.filter(s=>s.status==='connected').length;$('#capacity-count').textContent=`${data.sessions.length} / ${data.maxSessions}`;const key=JSON.stringify(data.sessions);if(key===known)return;if(sessionsEl.contains(document.activeElement)&&document.activeElement.matches('input:not([type=checkbox]), select'))return;known=key;sessionsEl.replaceChildren(...data.sessions.map(makeCard));$('#empty').classList.toggle('hidden',data.sessions.length>0);}catch(e){if(!e.message.includes('berakhir'))console.error(e);}}
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;$('#login-error').textContent='';try{await api('/api/login',{method:'POST',body:JSON.stringify({password:$('#password').value})});$('#password').value='';showDashboard();}catch(e){$('#login-error').textContent=e.message;}finally{btn.disabled=false;}});
$('#add-form').addEventListener('submit',async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;$('#add-error').textContent='';try{await api('/api/sessions',{method:'POST',body:JSON.stringify({phone:$('#phone').value.trim()})});$('#phone').value='';known='';await load();toast('Nomor ditambahkan. Tunggu kode pairing.');}catch(e){$('#add-error').textContent=e.message;}finally{btn.disabled=false;}});
$('#logout').addEventListener('click',async()=>{try{await api('/api/logout',{method:'POST'});}catch{}showLogin();});
$('#add-scroll').addEventListener('click',()=>{$('#connect-panel').scrollIntoView({behavior:'smooth',block:'center'});$('#phone').focus();});
api('/api/auth').then(data=>data.authenticated?showDashboard():showLogin()).catch(()=>showLogin());
