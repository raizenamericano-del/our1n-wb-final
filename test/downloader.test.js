import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { downloadVideo } from '../web/downloader.js';
test('downloader creates and cleans up a media file with fake yt-dlp', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ytdlp-test-'));
  const fake = join(dir, 'yt-dlp');
  await writeFile(fake, '#!/usr/bin/env node\nconst fs=require("fs");const a=process.argv.slice(2);fs.writeFileSync(a[a.indexOf("-o")+1].replace("%(ext)s","mp4"),"test media")');
  await chmod(fake, 0o755);
  process.env.YTDLP_PATH = fake;
  try {
    const result = await downloadVideo('https://www.tiktok.com/video/123', {maxMB: 1, timeout: 20});
    assert.equal(result.size, 10);
    await access(result.path);
    await result.cleanup();
    await assert.rejects(access(result.path));
  } finally { delete process.env.YTDLP_PATH; await rm(dir, {recursive: true, force: true}); }
});
