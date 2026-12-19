// Renders the two 3D R1 clips for the diktat r1 video (see README.md here).
//   cd video/3d && npm install && node shots.mjs intro && node shots.mjs end
// Needs r1.glb next to this file: "Rabbit R1 | AI" by ItsKevin, CC BY 4.0 (Sketchfab), not in the repo.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');   // served from the repo root, so the page reaches screenshots/ and en/qr.png
const T = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(8942);
const which = process.argv[2] || 'intro', FPS = +(process.argv[3] || 30);
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const seg = (t, a, b) => ease((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const SC = -43.3 / 360.3; // screen centre x, in device widths (from scene.html info)

const SHOT = (n) => '../../screenshots/story/' + n + '.png';
// Close-up: front view, zoomed on the screen (the case shows only around it). The intro ends on exactly this framing.
const CLOSE = { ry: 0, rx: 0, dist: 2.1, tx: SC, ty: 0 };
const scenes = {
  // 5 s: from the right (side button visible) to the front; the button is pressed and the screen starts recording;
  // push in to the close-up framing of scenes 2–9
  intro: { dur: 5, screens: [SHOT('02-ready'), SHOT('rec-00')], pose(t) {
    const k1 = seg(t, 0, 2.4), k2 = seg(t, 3.0, 4.2), k3 = seg(t, 4.2, 5);
    const press = t > 2.45 && t < 3.0 ? Math.sin(Math.PI * (t - 2.45) / 0.55) : 0;
    return { ry: lerp(lerp(-0.85, -0.4, k1), 0, k2), rx: lerp(-0.14, -0.06, k1) * (1 - k2), dist: lerp(lerp(lerp(3.7, 3.2, k1), 2.8, k2), CLOSE.dist, k3),
      tx: lerp(0, SC, k3), ty: lerp(0.17, 0, k3), press, screen: t >= 2.75 ? 1 : 0 };
  } },
  // 2 s: the one light-mode moment: close-up, light theme wipes in from the top, holds
  theme: { dur: 2, screens: [SHOT('02-ready'), SHOT('12-light')], pose(t) {
    return { ...CLOSE, screen: 0, to: 1, wipe: seg(t, 0.3, 0.9) };
  } },
  // 6 s: dark end card, the R1 slides in from the left and ends turned 10° towards the QR on the right
  end: { dur: 6, screens: [SHOT('02-ready')], pose(t) {
    const k = seg(t, 0, 1.4);
    return { x: lerp(-1.7, 0, k), ry: lerp(0.55, 0.17, k), rx: lerp(-0.05, -0.04, k), dist: 2.6, tx: 0.55, ty: 0 };
  } }
};
// Stills for scenes 2–9: every story screen in the close-up framing (rec-0x = the timer counting after the intro)
const STILLS = ['rec-00', 'rec-01', 'rec-02', '10-conversation-b', '03-settings', '04-recording', '05-marker', '06-processing', '07-note-clean', '08-note-raw', '09-copied', '10-conversation', '11-history', '02-ready'];
const S = which === 'stills' ? { dur: 0, screens: STILLS.map(SHOT) } : scenes[which];
const out = path.join(HERE, 'out', 'frames-' + which); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:8942/video/3d/scene.html?w=1920&h=1080'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
await p.evaluate((s) => setup({ background: '#1f1c1a', screens: s }), S.screens);
if (which === 'stills') {
  const dir = path.join(HERE, 'out', 'stills'); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < STILLS.length; i++) { await p.evaluate((po) => pose(po), { ...CLOSE, screen: i }); await p.screenshot({ path: path.join(dir, STILLS[i] + '.png') }); }
  console.log('wrote', STILLS.length, 'stills to out/stills'); await b.close(); srv.close(); process.exit(0);
}
const N = Math.round(S.dur * FPS); const t0 = Date.now();
for (let i = 0; i < N; i++) {
  await p.evaluate((po) => pose(po), S.pose(i / FPS));
  await p.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.png') });
}
console.log(which, N, 'frames in', ((Date.now() - t0) / 1000).toFixed(1), 's');
// Overlay (title or end card) as one transparent PNG, rendered with the real fonts
const o = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await o.goto('http://localhost:8942/video/3d/overlay.html?m=' + which); await o.evaluate(() => document.fonts.ready); await o.waitForTimeout(300);
await o.screenshot({ path: path.join(HERE, 'out', 'overlay-' + which + '.png'), omitBackground: true });
await b.close(); srv.close();
// MP4: the clean clip and the clip with the overlay faded in
const mp4 = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart'], { stdio: 'inherit' });
const frames = ['-framerate', String(FPS), '-i', path.join(out, '%04d.png')];
const fade = which === 'theme' ? 'fade=in:st=0.9:d=0.3:alpha=1' : which === 'intro' ? 'fade=in:st=0.5:d=0.7:alpha=1,fade=out:st=3.7:d=0.5:alpha=1' : 'fade=in:st=1.0:d=1.0:alpha=1';
if (which !== 'end') mp4([...frames, '-pix_fmt', 'yuv420p', path.join(HERE, 'out', `r1-${which}-clean.mp4`)]);
mp4([...frames, '-loop', '1', '-framerate', String(FPS), '-i', path.join(HERE, 'out', 'overlay-' + which + '.png'),
  '-filter_complex', `[1:v]format=rgba,${fade}[o];[0:v][o]overlay=shortest=1,format=yuv420p`, path.join(HERE, 'out', `r1-${which}.mp4`)]);
console.log('wrote', path.join('out', `r1-${which}.mp4`));
