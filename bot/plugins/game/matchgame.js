import MB from '../../src/lib/MB.js';

const { AIRich } = MB;

const pluginConfig = {
    name: 'matchgame',
    alias: ['memory', 'matchgame'],
    category: 'game',
    description: 'Game Memory Match Card interaktif dengan AIRich',
    usage: '.memorygame',
    cooldown: 5,
    isEnabled: true
};

const HTML_GAME = `<style>
@import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@600;700&family=Share+Tech+Mono&display=swap');
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;user-select:none;}
html,body{width:100%}
body{background:transparent;color:#e8f0ff;font-family:'Share Tech Mono',monospace;padding:4px;display:flex;justify-content:center;overflow:hidden}

.wrapper{width:100%;max-width:320px;background:linear-gradient(145deg,rgba(24,28,37,0.95),rgba(11,14,20,0.95));border:2px solid #00f3ff;border-radius:14px;padding:10px;box-shadow:0 15px 35px rgba(0,0,0,0.9);display:flex;flex-direction:column;gap:8px}

.header{display:flex;justify-content:space-between;align-items:center;background:#12151c;border:1px solid #262c3b;border-radius:8px;padding:6px 10px;}
.brand{font-family:'Rajdhani',sans-serif;font-size:12px;font-weight:700;color:#00f3ff;letter-spacing:1px;}
.score-board{font-size:10px;color:#ffcc00;font-weight:bold;}

.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:4px 0;}
.card{height:55px;background:#12151c;border:1.5px solid #262c3b;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer;transition:transform 0.2s;}
.card.flipped{background:#1a233a;border-color:#00f3ff;transform:scale(0.95);}
.card.matched{background:rgba(0,255,136,0.15);border-color:#00ff88;opacity:0.6;}

.btn-action{width:100%;background:linear-gradient(180deg,#2a3143,#1a1f2b);border:1.5px solid #00f3ff;border-radius:8px;color:#fff;height:34px;font-family:'Rajdhani',sans-serif;font-size:11px;font-weight:bold;cursor:pointer;text-transform:uppercase;letter-spacing:2px;box-shadow:0 3px 0 #0d1017;}
.btn-action:active{transform:translateY(3px);box-shadow:0 0 0 #0d1017;}

.status{text-align:center;font-size:9px;color:#8a9ba8;letter-spacing:1px;}
</style>

<div class="wrapper">
  <div class="header">
    <div class="brand">🧩 MEMORY MATCH</div>
    <div class="score-board">MOVES: <span id="moves">0</span></div>
  </div>

  <div class="grid" id="cardGrid"></div>

  <div class="status" id="statusMsg">COCOKKAN SEMUA PASANGAN EMOJI!</div>

  <button class="btn-action" onclick="resetGame()">[ RESET GAME ]</button>
</div>

<script>
const emojis = ['⚡', '🔥', '💎', '🚀', '⚡', '🔥', '💎', '🚀'];
let board = [];
let flippedCards = [];
let matchedCount = 0;
let moves = 0;
let isLocked = false;

function shuffle(array) {
    return array.sort(() => Math.random() - 0.5);
}

function initGame() {
    board = shuffle([...emojis]);
    matchedCount = 0;
    moves = 0;
    flippedCards = [];
    isLocked = false;
    document.getElementById('moves').textContent = moves;
    document.getElementById('statusMsg').textContent = "COCOKKAN SEMUA PASANGAN EMOJI!";
    
    const grid = document.getElementById('cardGrid');
    grid.innerHTML = '';
    
    board.forEach((emoji, index) => {
        const card = document.createElement('div');
        card.className = 'card';
        card.dataset.index = index;
        card.dataset.emoji = emoji;
        card.addEventListener('click', flipCard);
        grid.appendChild(card);
    });
}

function flipCard() {
    if (isLocked) return;
    const card = this;
    if (card.classList.contains('flipped') || card.classList.contains('matched')) return;

    card.classList.add('flipped');
    card.textContent = card.dataset.emoji;
    flippedCards.push(card);

    if (flippedCards.length === 2) {
        moves++;
        document.getElementById('moves').textContent = moves;
        checkMatch();
    }
}

function checkMatch() {
    const [card1, card2] = flippedCards;
    if (card1.dataset.emoji === card2.dataset.emoji) {
        card1.classList.add('matched');
        card2.classList.add('matched');
        matchedCount += 2;
        flippedCards = [];

        if (matchedCount === board.length) {
            document.getElementById('statusMsg').textContent = "🎉 MENANG DALAM " + moves + " LANGKAH!";
        }
    } else {
        isLocked = true;
        setTimeout(() => {
            card1.classList.remove('flipped');
            card1.textContent = '';
            card2.classList.remove('flipped');
            card2.textContent = '';
            flippedCards = [];
            isLocked = false;
        }, 600);
    }
}

function resetGame() {
    initGame();
}

initGame();
</script>`;

async function handler(m, { sock }) {
    const socket = sock || m.conn;
    await m.react('🧩');

    const rich = new AIRich(socket)
        .setTitle('🧩 Neon Memory Match')
        .setFooter('Interactive Card Matching Game');

    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));
        
        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_GAME
                }
            }
        });

        await rich.sendEdit();
        await m.react('✅');
    } catch (e) {
        console.error('[Memory Game Error]', e);
        m.reply(`❌ Gagal memuat game: ${e.message}`);
    }
}

export { pluginConfig as config, handler };