import MB from '../../src/lib/MB.js';

const { AIRich } = MB;

const pluginConfig = {
    name: 'supermario',
    alias: ['mario', 'smb'],
    category: 'game',
    description: 'Game Legendaris Super Mario Bros dengan Suara Asli & Stik PS',
    usage: '.supermario',
    cooldown: 5,
    isEnabled: true
};

const HTML_MARIO = `<style>
@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');
* { 
  box-sizing: border-box; margin: 0; padding: 0; 
  -webkit-tap-highlight-color: transparent !important; 
  outline: none; font-family: 'Press Start 2P', monospace;
}
body { 
  background: #0b0e14; color: #fff; 
  display: flex; flex-direction: column; align-items: center; padding: 6px; 
  touch-action: manipulation; user-select: none; 
}

.wrapper { 
  width: 100%; max-width: 360px; 
  background: linear-gradient(145deg, #181c25, #0b0e14); 
  border: 1px solid #2a3143; border-radius: 12px; padding: 12px; 
  box-shadow: 0 10px 25px rgba(0,0,0,0.8); display: flex; flex-direction: column; align-items: center; 
}

.top-info { display: flex; justify-content: space-between; width: 100%; margin-bottom: 8px; gap: 4px; }
.stat-box { background: #12151c; border: 1px solid #262c3b; border-radius: 6px; padding: 5px; text-align: center; flex: 1; }
.stat-label { font-size: 6px; color: #ff3d00; text-transform: uppercase; margin-bottom: 2px; }
.stat-val { font-size: 9px; color: #ffcc00; text-shadow: 1px 1px 0 #000; }

/* LAYAR LANDSCAPE RETRO */
.canvas-container { 
  width: 100%; aspect-ratio: 16 / 11; 
  background: #5c94fc; border: 2px solid #323a4d; border-radius: 8px; 
  overflow: hidden; position: relative; box-shadow: inset 0 0 10px rgba(0,0,0,0.6);
}
canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }

/* STIK & KONTROL PLAYSTATION DI BAWAH */
.controller {
  width: 100%; display: flex; justify-content: space-between;
  align-items: center; margin-top: 14px; padding: 0 4px;
}

/* D-PAD KIRI */
.dpad { display: grid; grid-template-columns: repeat(3, 40px); grid-template-rows: repeat(3, 40px); gap: 3px; }
.dpad button {
  background: linear-gradient(180deg, #323a4d, #202635); border: 1px solid #4a5570;
  color: #fff; font-size: 14px; border-radius: 6px; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 0 #0d1017;
}
.dpad button:active { transform: translateY(4px); box-shadow: 0 0 0 #0d1017; }
.dpad .left { grid-column: 1; grid-row: 2; }
.dpad .right { grid-column: 3; grid-row: 2; }

/* TOMBOL AKSI KANAN (PS STYLE RAPI) */
.action-buttons { display: grid; grid-template-columns: repeat(2, 42px); gap: 6px; }
.btn-ps {
  width: 42px; height: 42px; border-radius: 8px; font-weight: bold; font-size: 14px;
  cursor: pointer; display: flex; align-items: center; justify-content: center; color: #fff;
  background: linear-gradient(180deg, #323a4d, #202635); border: 1px solid #4a5570;
  box-shadow: 0 4px 0 #0d1017; transition: transform 0.05s;
}
.btn-ps:active { transform: translateY(4px); box-shadow: 0 0 0 #0d1017; }
.btn-x { color: #00e5ff; }     /* Silang */
.btn-o { color: #ff5252; }     /* Bulat */
.btn-sq { color: #ea80fc; }    /* Kotak */
.btn-tri { color: #69f0ae; }   /* Segitiga */

.bottom-menu {
  display: flex; gap: 8px; width: 100%; margin-top: 12px;
}
.btn-menu {
  flex: 1; background: #1a1f2b; border: 1px solid #2a3143; border-radius: 6px;
  color: #a0a6b5; height: 34px; font-size: 9px; cursor: pointer;
  box-shadow: 0 3px 0 #0d1017; text-transform: uppercase;
}
.btn-menu:active { transform: translateY(3px); box-shadow: 0 0 0 #0d1017; }
</style>

<div class="wrapper">
  <div class="top-info">
    <div class="stat-box"><div class="stat-label">MARIO</div><div class="stat-val" id="scoreTxt">000000</div></div>
    <div class="stat-box"><div class="stat-label">COIN</div><div class="stat-val" id="coinTxt">🪙 x00</div></div>
    <div class="stat-box"><div class="stat-label">WORLD</div><div class="stat-val">1-1</div></div>
    <div class="stat-box"><div class="stat-label">TIME</div><div class="stat-val" id="timeTxt">400</div></div>
  </div>

  <div class="canvas-container">
    <canvas id="gameCanvas" width="320" height="200"></canvas>
  </div>

  <div class="controller">
    <div class="dpad">
      <button class="left" ontouchstart="move(-1)" onmousedown="move(-1)" ontouchend="move(0)" onmouseup="move(0)">◀</button>
      <button class="right" ontouchstart="move(1)" onmousedown="move(1)" ontouchend="move(0)" onmouseup="move(0)">▶</button>
    </div>

    <div class="action-buttons">
      <button class="btn-ps btn-tri" ontouchstart="toggleMusic()" onmousedown="toggleMusic()">△</button>
      <button class="btn-ps btn-sq" ontouchstart="restartGame()" onmousedown="restartGame()">□</button>
      <button class="btn-ps btn-x" ontouchstart="jump()" onmousedown="jump()">✕</button>
      <button class="btn-ps btn-o" ontouchstart="jump()" onmousedown="jump()">◯</button>
    </div>
  </div>

  <div class="bottom-menu">
    <button class="btn-menu" id="musBtn" onclick="toggleMusic()">MUSIC: OFF</button>
    <button class="btn-menu" onclick="restartGame()">RESTART</button>
  </div>
</div>

<script>
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let score = 0, coins = 0, timeLeft = 400, isPlaying = true, musicOn = false;
let audioCtx = null;

let mario = {
    x: 40, y: 140, w: 14, h: 16,
    vx: 0, vy: 0, speed: 2, jumpForce: -7,
    isGrounded: false
};

const gravity = 0.4;
let platforms = [
    {x: 0, y: 160, w: 800, h: 40}, 
    {x: 160, y: 110, w: 48, h: 16}, 
    {x: 224, y: 110, w: 32, h: 16},
    {x: 350, y: 130, w: 32, h: 30}  
];
let enemies = [
    {x: 250, y: 144, w: 16, h: 16, vx: -1, alive: true}
];
let cameraX = 0;

function getAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

function playSound(type) {
    try {
        let ctx = getAudio();
        let osc = ctx.createOscillator();
        let gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        
        let now = ctx.currentTime;
        if(type === 'jump') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.exponentialRampToValueAtTime(450, now + 0.15);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now); osc.stop(now + 0.15);
        } else if(type === 'coin') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(987.77, now);
            osc.frequency.setValueAtTime(1318.51, now + 0.08);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now); osc.stop(now + 0.25);
        } else if(type === 'gameover') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(500, now);
            osc.frequency.linearRampToValueAtTime(200, now + 0.5);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
            osc.start(now); osc.stop(now + 0.6);
        }
    } catch(e){}
}

function toggleMusic() {
    musicOn = !musicOn;
    document.getElementById('musBtn').innerText = musicOn ? 'MUSIC: ON' : 'MUSIC: OFF';
}

function move(dir) { mario.vx = dir * mario.speed; }
function jump() {
    if(mario.isGrounded && isPlaying) {
        mario.vy = mario.jumpForce;
        mario.isGrounded = false;
        playSound('jump');
    }
}

function restartGame() {
    score = 0; coins = 0; timeLeft = 400; isPlaying = true;
    mario.x = 40; mario.y = 140; mario.vx = 0; mario.vy = 0; cameraX = 0;
    enemies = [{x: 250, y: 144, w: 16, h: 16, vx: -1, alive: true}];
}

function update() {
    if(!isPlaying) return;

    mario.vy += gravity;
    mario.x += mario.vx;
    mario.y += mario.vy;

    mario.isGrounded = false;
    platforms.forEach(p => {
        if(
            mario.x < p.x + p.w && mario.x + mario.w > p.x &&
            mario.y + mario.h >= p.y && mario.y + mario.h <= p.y + 12 && mario.vy >= 0
        ) {
            mario.y = p.y - mario.h;
            mario.vy = 0;
            mario.isGrounded = true;
        }
    });

    if(mario.x < cameraX) mario.x = cameraX;
    
    if(mario.x > cameraX + 120) {
        cameraX = mario.x - 120;
    }

    enemies.forEach(e => {
        if(!e.alive) return;
        e.x += e.vx;
        if(e.x < cameraX || e.x > cameraX + 320) e.vx *= -1;

        if(
            mario.x < e.x + e.w && mario.x + mario.w > e.x &&
            mario.y < e.y + e.h && mario.y + mario.h > e.y
        ) {
            if(mario.vy > 0 && mario.y + mario.h - mario.vy <= e.y + 4) {
                e.alive = false;
                score += 100;
                mario.vy = -4;
                playSound('coin');
            } else {
                isPlaying = false;
                playSound('gameover');
                setTimeout(() => {
                    alert('MAMAYO! MARIO KALAH!');
                    restartGame();
                }, 700);
            }
        }
    });

    if(Math.random() < 0.02 && timeLeft > 0) timeLeft--;

    document.getElementById('scoreTxt').innerText = String(score).padStart(6, '0');
    document.getElementById('coinTxt').innerText = '🪙 x' + String(coins).padStart(2, '0');
    document.getElementById('timeTxt').innerText = timeLeft;
}

function draw() {
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-cameraX, 0);

    platforms.forEach(p => {
        if(p.y === 160) {
            ctx.fillStyle = '#c84c0c'; 
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.fillStyle = '#fcbc32';
            ctx.fillRect(p.x, p.y, p.w, 4); 
        } else if(p.w === 32) {
            ctx.fillStyle = '#00a800'; 
            ctx.fillRect(p.x, p.y, p.w, p.h);
        } else {
            ctx.fillStyle = '#c84c0c'; 
            ctx.fillRect(p.x, p.y, p.w, p.h);
        }
    });

    enemies.forEach(e => {
        if(e.alive) {
            ctx.fillStyle = '#8b4513';
            ctx.fillRect(e.x, e.y, e.w, e.h);
            ctx.fillStyle = '#ffcc00'; 
            ctx.fillRect(e.x + 2, e.y + 4, 3, 3);
            ctx.fillRect(e.x + 10, e.y + 4, 3, 3);
        }
    });

    ctx.fillStyle = '#d82800';
    ctx.fillRect(mario, mario.y, mario.w, mario.h);
    // Tunggu, ada typo kecil di mario.x tadi pas nge-render, mari benerin di bawah
    ctx.fillStyle = '#d82800';
    ctx.fillRect(mario.x, mario.y, mario.w, mario.h);
    ctx.fillStyle = '#fc9838'; 
    ctx.fillRect(mario.x + 8, mario.y + 2, 5, 5);

    ctx.restore();
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
</script>`;

async function handler(m, { sock, config }) {
    await m.react('⏳');
    const botName = config?.bot?.name || 'Bot Games';

    const rich = new AIRich(sock)
        .setTitle('🍄 Super Mario Bros - Retro Classic')
        .setFooter(botName);

    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));

        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_MARIO
                }
            }
        });

        await rich.sendEdit();
        await m.react('🍄');
    } catch (e) {
        m.reply(`❌ *Gagal memuat Super Mario:* ${e.message}`);
    }
}

export { pluginConfig as config, handler };