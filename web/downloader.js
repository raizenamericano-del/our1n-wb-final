import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export async function downloadVideo(url, opts) {
  await mkdir('tmp', { recursive: true });
  const dir = await mkdtemp(resolve('tmp', 'dl-'));
  const binary = process.env.YTDLP_PATH || join(require.resolve('youtube-dl-exec/package.json').replace(/package\.json$/, ''), 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  // No shell; prefer a single pre-muxed file to reduce ffmpeg requirements.
  const args = ['--ignore-config', '--no-playlist', '--no-progress', '--no-warnings', '--js-runtimes', 'node', '--restrict-filenames', '--socket-timeout', '20', '--retries', '2', '--max-filesize', `${opts.maxMB}M`, '-f', 'best[ext=mp4][vcodec!=none][acodec!=none]/best[ext=mp4]/best', '-o', join(dir, 'media.%(ext)s'), '--', url];
  if (process.env.FFMPEG_LOCATION) args.splice(args.indexOf('--'), 0, '--ffmpeg-location', process.env.FFMPEG_LOCATION);
  try {
    await new Promise((ok, fail) => {
      const child = spawn(binary, args, { stdio: ['ignore','ignore','pipe'] });
      let errors = '';
      child.stderr.on('data', d => { errors = (errors + d.toString()).slice(-3000); });
      const timer = setTimeout(() => { child.kill('SIGKILL'); }, opts.timeout * 1000);
      child.on('error', e => { clearTimeout(timer); fail(e); });
      child.on('close', (code, signal) => { clearTimeout(timer); if (code === 0) ok(); else fail(new Error(signal ? 'Download melewati batas waktu' : (errors.trim() || `yt-dlp keluar dengan kode ${code}`))); });
    });
    const files = (await readdir(dir)).filter(f => f.startsWith('media.') && !/\.(part|ytdl|json)$/.test(f));
    if (files.length !== 1) throw new Error('Media tidak ditemukan atau melewati batas ukuran.');
    const path = join(dir, files[0]);
    const size = (await stat(path)).size;
    if (!size || size > opts.maxMB * 1024 * 1024) throw new Error(`Media kosong atau lebih dari ${opts.maxMB} MB.`);
    return { path, size, cleanup: () => rm(dir, { recursive: true, force: true }) };
  } catch (e) { await rm(dir, { recursive: true, force: true }); throw e; }
}
