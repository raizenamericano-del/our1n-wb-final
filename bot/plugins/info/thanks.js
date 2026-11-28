import config from "../../config.js";
import { creditPlainText, CREDITS } from "../../src/lib/ourin-watermark.js";

const pluginConfig = {
  name: "thanks",
  alias: ["tqto", "credit", "credits", "thanks"],
  category: "info",
  description: "Menampilkan daftar thanks to & developer Ourin",
  usage: ".thanks",
  example: ".thanks",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 5,
  energi: 0,
  isEnabled: true,
};

const BADGE = {
  1: "👑",
  2: "🚀",
  3: "⚡",
  4: "🔥",
  5: "💠",
  6: "🧩",
  7: "🛠️",
};

async function handler(m) {
  const botName = config.bot?.name || "Ourin-AI";
  const version = config.bot?.version || "1.0.0";

  let txt = `╭─「 *ᴛʜᴀɴᴋꜱ ᴛᴏ & ᴄʀᴇᴅɪᴛꜱ* 」\n`;
  txt += `│ ${botName} v${version}\n`;
  txt += `│\n`;

  for (const c of CREDITS) {
    const badge = BADGE[c.no] || "▸";
    txt += `│ ${badge} *${c.no}. ${c.name}*\n`;
    txt += `│     └ ${c.role}\n`;
  }

  txt += `│\n`;
  txt += `│ _Terima kasih sudah memakai & menjaga Ourin MD._\n`;
  txt += `│ _Mohon jangan hapus watermark ini._\n`;
  txt += `╰────────────────────\n\n`;
  txt += `> Panel & Lisensi: *ourindeluxe-db.my.id*\n`;
  txt += `> Engine: *ourin*`;

  return m.reply(txt);
}

export { pluginConfig as config, handler, creditPlainText };
