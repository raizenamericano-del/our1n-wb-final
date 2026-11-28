#!/usr/bin/env node
/**
 * ourin-md brutal obfuscator
 * usage: node tools/obfuscate.mjs [--dry] [file ...]
 * originals are kept once in .ryuu/obf-backup/<relative path>
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Obfuscator from 'javascript-obfuscator';

const ROOT = process.cwd();
const BACKUP = path.join(ROOT, '.ryuu', 'obf-backup');

const DEFAULTS = [
  'index.js',
  'src/connection.js',
  'src/handler.js',
  'src/lib/ourin-seal.js',
  'src/lib/ourin-agent.js',
  'src/lib/ourin-database.js',
  'src/lib/ourin-plugins.js',
  'src/lib/ourin-serialize.js',
  'src/lib/ourin-socket.js',
  'src/lib/ourin-builder.js',
  'src/lib/ourin-watermark.js',
  'src/lib/ourin-jadibot-manager.js',
  'src/lib/ourin-jadibot-database.js',
  'src/lib/ourin-roles-cpanel.js',
  'src/lib/ourin-group-protection.js'
];

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const light = argv.includes('--light');
const targets = argv.filter((a) => !a.startsWith('--'));
const files = targets.length ? targets : DEFAULTS;

function opts(seed) {
  return {
    compact: true,
    target: 'node',
    seed,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: true,
    simplify: true,
    splitStrings: true,
    splitStringsChunkLength: 4,
    numbersToExpressions: true,
    transformObjectKeys: true,
    unicodeEscapeSequence: false,
    controlFlowFlattening: !light,
    controlFlowFlatteningThreshold: light ? 0 : 0.85,
    deadCodeInjection: !light,
    deadCodeInjectionThreshold: light ? 0 : 0.25,
    stringArray: true,
    stringArrayThreshold: 0.85,
    stringArrayEncoding: ['rc4'],
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayIndexShift: true,
    stringArrayWrappersCount: 3,
    stringArrayWrappersType: 'function',
    stringArrayWrappersChainedCalls: true,
    stringArrayCallsTransform: true,
    stringArrayCallsTransformThreshold: 0.6
  };
}

const rows = [];
for (const rel of files) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) {
    rows.push([rel, 'MISSING', 0, 0]);
    continue;
  }
  const code = fs.readFileSync(file, 'utf8');
  const seed = parseInt(crypto.createHash('sha256').update(rel).digest('hex').slice(0, 8), 16) || 1337;
  let out;
  try {
    out = Obfuscator.obfuscate(code, opts(seed)).getObfuscatedCode();
  } catch (err) {
    rows.push([rel, 'FAIL ' + err.message.slice(0, 40), code.length, 0]);
    continue;
  }
  if (dry) {
    fs.writeFileSync(path.join('/tmp', 'obf-' + path.basename(rel)), out);
  } else {
    const bak = path.join(BACKUP, rel);
    if (!fs.existsSync(bak)) {
      fs.mkdirSync(path.dirname(bak), { recursive: true });
      fs.writeFileSync(bak, code);
      fs.chmodSync(bak, 0o600);
    }
    fs.writeFileSync(file, out);
  }
  rows.push([rel, dry ? 'DRY' : 'OK', code.length, out.length]);
}

let bad = 0;
for (const [rel, st, a, b] of rows) {
  if (st.startsWith('FAIL') || st === 'MISSING') bad++;
  console.log(
    rel.padEnd(40) + st.padEnd(10) + (a ? (a + 'B -> ' + b + 'B  x' + (b / a).toFixed(1)) : '')
  );
}
console.log(bad ? bad + ' file(s) bermasalah' : 'semua file ter-obfuscate');
process.exit(bad ? 1 : 0);
