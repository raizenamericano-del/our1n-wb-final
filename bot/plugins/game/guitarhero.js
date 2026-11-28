import MB from '../../src/lib/MB.js';

const { AIRich } = MB;

const pluginConfig = {
    name: 'guitarhero',
    alias: ['gh'],
    category: 'game',
    description: 'Game Guitar Hero Arcade interaktif dengan efek melodi suara',
    usage: '.guitar',
    cooldown: 5,
    isEnabled: true
};

const HTML_GUITAR = `<style>
@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&display=swap');
*{margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-tap-highlight-color:transparent}
body{background:#050b14;color:#fff;font-family:'Orbitron',sans-serif;display:flex;justify-content:center;padding:4px}
.card{
 width:100%;max-width:320px;margin:auto;overflow:hidden;
 background:#08111e;border:2px solid #00f3ff;border-radius:12px;
 box-shadow:0 0 20px rgba(0,243,255,0.35)
}
.head{
 padding:10px 12px;background:linear-gradient(135deg,#001f3f,#003366);
 display:flex;justify-content:space-between;align-items:center;
 border-bottom:1px solid rgba(0,243,255,0.3)
}
.brand{font-size:8px;letter-spacing:2px;color:#00f3ff}
.title{font-size:15px;font-weight:700;color:#fff}
.score{text-align:right;font-weight:bold;font-size:14px;color:#ffb700}
.best{font-size:7px;color:#88a;margin-top:2px}

.info{
 display:flex;justify-content:space-around;padding:6px;
 background:#0c1829;font-size:10px;color:#99b;
 border-bottom:1px solid rgba(255,255,255,0.05)
}
.info b{color:#fff}

.stage{
 position:relative;height:310px;overflow:hidden;
 background:
 radial-gradient(circle at 50% 20%,rgba(0,243,255,0.18),transparent 40%),
 linear-gradient(#050b14,#0a192f)
}
.lane{
 position:absolute;top:0;bottom:0;width:25%;
 border-left:1px solid rgba(255,255,255,0.05);
 border-right:1px solid rgba(255,255,255,0.02)
}
.l1{left:0}.l2{left:25%}.l3{left:50%}.l4{left:75%}
.note{
 position:absolute;width:36px;height:16px;border-radius:8px;
 box-shadow:0 0 12px currentColor;
 transform:translateX(-50%)
}
.n1{background:#00f3ff;color:#00f3ff}
.n2{background:#00ff66;color:#00ff66}
.n3{background:#ff9900;color:#ff9900}
.n4{background:#ff00ff;color:#ff00ff}

.hitline{
 position:absolute;bottom:52px;left:4%;right:4%;height:3px;
 background:rgba(255,255,255,0.4);box-shadow:0 0 10px #fff
}
.target{
 position:absolute;bottom:38px;width:38px;height:38px;
 border:2.5px solid currentColor;border-radius:50%;
 transform:translateX(-50%);box-shadow:0 0 12px currentColor
}
.t1{left:12.5%;color:#00f3ff}.t2{left:37.5%;color:#00ff66}
.t3{left:62.5%;color:#ff9900}.t4{left:87.5%;color:#ff00ff}

.pop{
 position:absolute;top:38%;left:50%;transform:translate(-50%,-50%);
 font-size:18px;font-weight:bold;opacity:0;pointer-events:none;
 text-shadow:0 0 10px currentColor
}
.combo{
 position:absolute;top:10px;left:50%;transform:translateX(-50%);
 font-size:11px;color:#00f3ff
}

.controls{
 padding:8px;background:#060e18;display:flex;gap:6px
}
.key{
 flex:1;height:48px;border:0;border-radius:10px;color:#fff;
 font-size:15px;font-weight:bold;background:#0d1d33;
 box-shadow:0 4px 0 #040912;cursor:pointer
}
.key:active{transform:translateY(3px);box-shadow:0 1px 0 #040912}
.k1{border-bottom:3px solid #00f3ff}
.k2{border-bottom:3px solid #00ff66}
.k3{border-bottom:3px solid #ff9900}
.k4{border-bottom:3px solid #ff00ff}

.bottom{text-align:center;padding:6px;color:#679;font-size:8px}
</style>

<div class="card">
 <div class="head">
  <div>
   <div class="brand">ARCADE STATION</div>
   <div class="title">GUITAR HERO</div>
  </div>
  <div class="score">
   <span id="score">000000</span>
   <div class="best">BEST <span id="best">000000</span></div>
  </div>
 </div>

 <div class="info">
  <span>❤️ <b id="life">5</b></span>
  <span>🔥 COMBO <b id="comboTop">0</b></span>
  <span>LV <b id="level">1</b></span>
 </div>

 <div class="stage" id="stage">
  <div class="lane l1"></div>
  <div class="lane l2"></div>
  <div class="lane l3"></div>
  <div class="lane l4"></div>

  <div class="combo" id="combo">TAP TO START 🎸</div>

  <div class="target t1"></div>
  <div class="target t2"></div>
  <div class="target t3"></div>
  <div class="target t4"></div>

  <div class="hitline"></div>
  <div class="pop" id="pop">PERFECT!</div>
 </div>

 <div class="controls">
  <button class="key k1" id="b1">●</button>
  <button class="key k2" id="b2">●</button>
  <button class="key k3" id="b3">●</button>
  <button class="key k4" id="b4">●</button>
 </div>

 <div class="bottom">
  TAP THE NOTES • ROCK THE STAGE 🎸
 </div>
</div>

<script>
const stage=document.getElementById("stage");
const scoreEl=document.getElementById("score");
const bestEl=document.getElementById("best");
const lifeEl=document.getElementById("life");
const comboEl=document.getElementById("combo");
const comboTop=document.getElementById("comboTop");
const levelEl=document.getElementById("level");
const pop=document.getElementById("pop");

let score=0,best=0,combo=0,life=5,level=1;
let notes=[],running=true,lastSpawn=0,speed=2.5;
let audioCtx=null;

try{
 best=Number(localStorage.getItem("guitar_clean_best")||0);
}catch(e){}

bestEl.textContent=String(best).padStart(6,"0");

// Inisialisasi & Paksa AudioContext aktif via Interaksi User
function initAudio() {
 try {
  if(!audioCtx) {
   audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if(audioCtx.state === 'suspended') {
   audioCtx.resume();
  }
 } catch(e){}
}

function sound(freq){
 try{
  initAudio();
  if(!audioCtx) return;
  const o=audioCtx.createOscillator();
  const g=audioCtx.createGain();
  o.type="triangle";
  o.frequency.value=freq;
  g.gain.setValueAtTime(.0001,audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.15,audioCtx.currentTime+.01);
  g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+.12);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime+0.13);
 }catch(e){}
}

function spawn(){
 const lane=Math.floor(Math.random()*4);
 const n=document.createElement("div");
 n.className="note n"+(lane+1);
 n.style.left=(12.5+lane*25)+"%";
 n.style.top="-20px";
 stage.appendChild(n);
 notes.push({el:n, lane, y:-20, hit:false});
}

function popup(text){
 pop.textContent=text;
 pop.style.color=text==="MISS"?"#ff3366":"#00f3ff";
 pop.style.opacity="1";
 pop.style.transform="translate(-50%,-50%) scale(1.2)";
 setTimeout(()=>{
  pop.style.opacity="0";
  pop.style.transform="translate(-50%,-50%) scale(1)";
 },250);
}

function updateUI(){
 scoreEl.textContent=String(Math.floor(score)).padStart(6,"0");
 bestEl.textContent=String(Math.floor(best)).padStart(6,"0");
 comboTop.textContent=combo;
 levelEl.textContent=level;
 lifeEl.textContent=life;
}

function hitLane(lane){
 initAudio();
 if(!running) return;
 let candidate=null;
 let distance=999;

 for(const n of notes){
  if(n.lane!==lane || n.hit) continue;
  const d=Math.abs(n.y-255);
  if(d<distance){ distance=d; candidate=n; }
 }

 // Nada melodi gitar bertingkat (Chord tangga nada C Major / Pentatonik)
 const melodyNotes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5

 if(candidate && distance<45){
  candidate.hit=true;
  if(distance<15){
   score+=100+combo*5;
   combo++;
   popup("PERFECT!");
   sound(melodyNotes[lane] * 1.25);
  }else{
   score+=50+combo*2;
   combo++;
   popup("GOOD!");
   sound(melodyNotes[lane]);
  }
  candidate.el.remove();
  notes=notes.filter(n=>n!==candidate);

  if(combo>0 && combo%10===0){
   level++;
   speed=Math.min(5.5, speed+.3);
   comboEl.textContent="LEVEL UP! 🔥";
  }else{
   comboEl.textContent=combo+"x COMBO 🔥";
  }

  if(score>best){
   best=score;
   try{localStorage.setItem("guitar_clean_best",best)}catch(e){}
  }
  updateUI();
 }else{
  combo=0;
  comboEl.textContent="KEEP THE BEAT 🎸";
  popup("MISS");
  life--;
  sound(130); // Suara bass rendah tanda miss/salah
  if(life<=0) endGame();
  updateUI();
 }
}

function endGame(){
 running=false;
 comboEl.textContent="GAME OVER • TAP TO RESTART";
}

function restart(){
 initAudio();
 score=0; combo=0; life=5; level=1; speed=2.5; running=true;
 notes.forEach(n=>n.el.remove());
 notes=[];
 comboEl.textContent="ROCK THE STAGE 🎸";
 updateUI();
}

function loop(t){
 if(!lastSpawn) lastSpawn=t;
 if(running){
  if(t-lastSpawn > Math.max(300, 750-level*50)){
   spawn();
   lastSpawn=t;
  }
  notes.forEach(n=>{
   n.y+=speed;
   n.el.style.top=n.y+"px";
  });
  for(const n of [...notes]){
   if(n.y>310){
    n.el.remove();
    notes=notes.filter(x=>x!==n);
    combo=0; life--;
    popup("MISS");
    sound(130);
    if(life<=0) endGame();
    updateUI();
   }
  }
 }
 requestAnimationFrame(loop);
}

["b1","b2","b3","b4"].forEach((id,i)=>{
 const b=document.getElementById(id);
 b.addEventListener("pointerdown", e=>{
  e.preventDefault();
  if(!running){ restart(); return; }
  hitLane(i);
 });
});

stage.addEventListener("pointerdown", ()=>{
 if(!running) restart();
});

updateUI();
requestAnimationFrame(loop);
</script>`;

async function handler(m, { sock }) {
    await m.react('🎸');
    
    const rich = new AIRich(sock)
        .setTitle('🎸 GUITAR HERO')
        .setFooter('Rhythm Arcade Edition');

    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));
        
        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_GUITAR
                }
            }
        });

        await rich.sendEdit();
        await m.react('🎵');
    } catch (e) {
        m.reply(`❌ *Gagal memuat game:* ${e.message}`);
    }
}

export { pluginConfig as config, handler };