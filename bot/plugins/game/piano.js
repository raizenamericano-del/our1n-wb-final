const pluginConfig = {
    name: 'piano',
    alias: ['pianogame', 'doremi', 'music'],
    category: 'game',
    description: 'Mainkan Mini Piano Do-Re-Mi langsung di chat WhatsApp',
    usage: '.piano',
    cooldown: 5,
    isEnabled: true
};

const HTML_PIANO = `<style>body{margin:0;background:#181210;color:#fff;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;touch-action:none}.container{background:#221a18;padding:12px;border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,0.6);text-align:center}.title{font-size:16px;font-weight:bold;color:#f9f6f2;margin-bottom:2px}.sub{font-size:10px;color:#a89f9e;margin-bottom:12px}.piano{display:flex;position:relative;background:#111;padding:8px;border-radius:8px;box-shadow:inset 0 -4px 10px rgba(0,0,0,0.9);justify-content:center}.key{width:30px;height:110px;background:#fff;margin:1px;border-radius:0 0 4px 4px;box-shadow:inset 0 -6px 4px rgba(0,0,0,0.15);display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;font-size:10px;font-weight:bold;color:#777;cursor:pointer}.key:active{background:#e0e0e0;transform:translateY(2px);box-shadow:inset 0 -2px 3px rgba(0,0,0,0.3)}.black{width:18px;height:65px;background:#1e1e1e;position:absolute;top:8px;border-radius:0 0 3px 3px;box-shadow:inset 0 -3px 3px rgba(255,255,255,0.15);z-index:2;cursor:pointer}.black:active{background:#000;transform:translateY(2px)}</style><div class="container"><div class="title">🎹 Mini Piano Pro</div><div class="sub">Do - Re - Mi - Fa - Sol - La - Si - Do</div><div class="piano"><div class="key" onpointerdown="play(261.63)">Do</div><div class="black" style="left:27px" onpointerdown="play(277.18)"></div><div class="key" onpointerdown="play(293.66)">Re</div><div class="black" style="left:59px" onpointerdown="play(311.13)"></div><div class="key" onpointerdown="play(329.63)">Mi</div><div class="key" onpointerdown="play(349.23)">Fa</div><div class="black" style="left:123px" onpointerdown="play(369.99)"></div><div class="key" onpointerdown="play(392.00)">Sol</div><div class="black" style="left:155px" onpointerdown="play(415.30)"></div><div class="key" onpointerdown="play(440.00)">La</div><div class="black" style="left:187px" onpointerdown="play(466.16)"></div><div class="key" onpointerdown="play(493.88)">Si</div><div class="key" onpointerdown="play(523.25)">Do'</div></div></div><script>let audioCtx=null;function play(freq){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();let osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sine';osc.frequency.setValueAtTime(freq,audioCtx.currentTime);gain.gain.setValueAtTime(0.3,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(0.0001,audioCtx.currentTime+0.6);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+0.6)}</script>`;

async function handler(m, { conn, AIRich }) {
    await m.react('⏳');
    const rich = new AIRich(conn).setTitle('🎹 Mini Piano').setFooter('Ketuk tuts untuk melodi indah!');
    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));
        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_PIANO
                }
            }
        });
        await rich.sendEdit();
        await m.react('🎵');
    } catch (e) {
        m.reply(`❌ *Gagal memuat Piano*`);
    }
}
export { pluginConfig as config, handler };