const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'];
export function unwrap(message) {
  let m = message;
  for (let i = 0; i < 8 && m; i++) {
    const key = WRAPPERS.find(k => m[k]?.message);
    if (!key) break;
    m = m[key].message;
  }
  return m || {};
}
export function viewOnceOf(message) {
  let m = message, wrapped = false;
  for (let i = 0; i < 8 && m; i++) {
    const key = WRAPPERS.find(k => m[k]?.message);
    if (!key) break;
    if (key.startsWith('viewOnce')) wrapped = true;
    m = m[key].message;
  }
  for (const kind of ['imageMessage', 'videoMessage', 'audioMessage']) {
    if (m?.[kind] && (wrapped || m[kind].viewOnce)) return { kind, media: m[kind] };
  }
  return null;
}
export function textAndContext(message) {
  const m = unwrap(message);
  const content = m.extendedTextMessage || m.imageMessage || m.videoMessage || {};
  return { text: m.conversation || content.text || content.caption || '', context: content.contextInfo || {} };
}
const hosts = ['tiktok.com','tiktokv.com','youtube.com','youtu.be','instagram.com','facebook.com','fb.com','fb.watch','twitter.com','x.com','vimeo.com','dailymotion.com','reddit.com','redd.it','soundcloud.com'];
export function supportedUrl(text) {
  for (const match of String(text).matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    try {
      const u = new URL(match[0].replace(/[.,!?)\]}]+$/, ''));
      const hostname = u.hostname.toLowerCase().replace(/\.$/, '');
      if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) continue;
      if (hosts.some(h => hostname === h || hostname.endsWith('.' + h))) return u.toString();
    } catch {}
  }
  return null;
}
export function boundedInt(raw, fallback, min, max) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : fallback;
}
export function jidNumber(jid) { return String(jid || '').split('@')[0].split(':')[0]; }

// Prefer a complete quoted VO over a redacted cached stub; both describe the same stanza.
export function chooseViewOnce(cached, context, chat) {
  const candidates = [];
  for (const [source, msg] of [['kutipan', context?.quotedMessage], ['cache', cached?.message]]) {
    const vo = viewOnceOf(msg);
    if (!vo) continue;
    const hasKey = !!vo.media.mediaKey && (typeof vo.media.mediaKey === 'string' ? vo.media.mediaKey.length > 0 : Number(vo.media.mediaKey.length || vo.media.mediaKey.byteLength) > 0);
    const hasPath = !!(vo.media.directPath || vo.media.url);
    candidates.push({vo, source, score: (hasKey ? 2 : 0) + (hasPath ? 4 : 0)});
  }
  candidates.sort((a,b)=>b.score-a.score);
  if (!candidates.length) return null;
  const result=candidates[0];
  result.key=cached?.key || (context?.stanzaId ? {remoteJid:chat, id:context.stanzaId, fromMe:false, ...(context.participant ? {participant:context.participant} : {})} : null);
  return result;
}
