// Renders the final diktat r1 video: compose.html frame by frame in Chromium, then ffmpeg with music and sound effects.
//   cd video/final && python3 music.py out && node render.mjs            -> out/diktat-r1.mp4
//   node render.mjs --frames 2.0,27.5,44   (single frames as PNG to out/check/, for checking)
//   node render.mjs --mux                  (only mix the sound and encode again, frames from the last run)
// Needs the 3D stills and clips (video/3d), the Android and web clips (see README.md) as JPG frames in out/clips/.
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { execFileSync, spawnSync } from 'child_process'; import { createRequire } from 'module';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/usr/lib/node_modules/')('playwright'); }
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '..');   // served from video/, so the page reaches ../3d/out/stills
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
}).listen(8951);

const TL = JSON.parse(fs.readFileSync(path.join(HERE, 'timeline.json'), 'utf8'));
const counts = {}; for (const c of fs.readdirSync(path.join(HERE, 'out/clips'))) counts[c] = fs.readdirSync(path.join(HERE, 'out/clips', c)).length;
const MUX = process.argv.includes('--mux');
const arg = process.argv.indexOf('--frames');
const only = arg > 0 ? process.argv[arg + 1].split(',').map(Number) : null;
const N = Math.round(TL.duration * TL.fps);
const jobs = only ? only.map((t) => ({ t, file: path.join(HERE, 'out/check', `t${t.toFixed(2)}.png`) }))
  : Array.from({ length: N }, (_, i) => ({ t: i / TL.fps, file: path.join(HERE, 'out/frames', String(i).padStart(5, '0') + '.png') }));
fs.mkdirSync(path.dirname(jobs[0].file), { recursive: true });

const b = MUX ? null : await pw.chromium.launch();
const W = only ? 1 : Math.max(1, Math.min(4, os.cpus().length - 1));
const t0 = Date.now(); let done = 0;
if (!MUX) await Promise.all(Array.from({ length: W }, async (_, w) => {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:8951/final/compose.html'); await p.evaluate((c) => init(c), counts);
  // each worker takes a contiguous block, so image changes stay incremental
  const per = Math.ceil(jobs.length / W);
  for (const j of jobs.slice(w * per, (w + 1) * per)) {
    await p.evaluate((t) => render(t), j.t);
    await p.screenshot({ path: j.file });
    if (++done % 150 === 0) console.log(done, '/', jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
}));
if (b) await b.close(); srv.close();
if (only) { console.log('wrote', jobs.map((j) => path.relative(HERE, j.file)).join(' ')); process.exit(0); }

// Sound: music bed and sound effects mixed, then one fixed gain measured on the mix: -14 LUFS for web video, but never
// closer than 3 dB to full scale, so the AAC encoder cannot clip. No dynamic processing, the same result on every run.
const o = path.join(HERE, 'out', 'diktat-r1.mp4'), mixWav = path.join(HERE, 'out', 'mix.wav');
const MIX = '[2:a]volume=0.55[s];[1:a][s]amix=inputs=2:normalize=0';
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-i', path.join(HERE, 'out/music.wav'),
  '-i', path.join(HERE, 'out/sfx.wav'), '-filter_complex', MIX + '[a]', '-map', '[a]', '-t', String(TL.duration), '-c:a', 'pcm_f32le', mixWav]);
const meter = spawnSync('ffmpeg', ['-hide_banner', '-i', mixWav, '-af', 'ebur128=peak=sample:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const summary = meter.slice(meter.lastIndexOf('Summary:'));
const lufs = +summary.match(/I:\s+(-?[\d.]+) LUFS/)[1], peak = +summary.match(/Peak:\s+(-?[\d.]+) dBFS/)[1];
const gain = Math.min(-14 - lufs, -3 - peak);
console.log(`mix ${lufs} LUFS, peak ${peak} dBFS -> gain ${gain.toFixed(2)} dB`);
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(TL.fps), '-i', path.join(HERE, 'out/frames/%05d.png'), '-i', mixWav,
  '-filter_complex', `[1:a]volume=${gain.toFixed(2)}dB,aresample=48000[a]`,
  '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', String(TL.duration), o], { stdio: 'inherit' });
fs.rmSync(mixWav);
console.log('wrote', path.relative(HERE, o), ((Date.now() - t0) / 1000).toFixed(0) + 's');
