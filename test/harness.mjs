/**
 * diktat r1 test – browser harness (Chromium at 240x282, fake microphone and camera).
 *
 *   node test/harness.mjs                       (Playwright and Chromium installed)
 *   FAKE_VIDEO=/path/qr.y4m node test/harness.mjs   (camera shows that video, e.g. a QR code)
 *
 * Checks: page fits 240x282, recording starts and stops via the side button (sideClick), chunks land
 * in IndexedDB, a frozen page (like the screen going off) is detected as a gap, markers via long press,
 * the QR scan (jsQR fallback) and that a double click does not stop the recording at once.
 * Screenshots go to screenshots/.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const URL_ = `http://localhost:${server.address().port}/index.html`;

let failed = 0;
const check = (ok, name, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
if (process.env.FAKE_VIDEO) args.push('--use-file-for-fake-video-capture=' + process.env.FAKE_VIDEO);
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 240, height: 282 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
// BarcodeDetector stürzt auf dem R1 ab (Test 0.2.0): ein Spion zählt, ob die Seite ihn je aufruft.
await page.addInitScript(() => { window.__bd = 0; window.BarcodeDetector = class { constructor() { window.__bd++; } static getSupportedFormats() { window.__bd++; return Promise.resolve(['qr_code']); } detect() { window.__bd++; return Promise.resolve([]); } }; });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL_);
await page.waitForTimeout(800);
const fire = (name) => page.evaluate((n) => window.dispatchEvent(new Event(n)), name);

check(await page.evaluate(() => document.documentElement.scrollWidth <= 240), 'no horizontal overflow');
await page.screenshot({ path: path.join(SHOTS, 'start.png') });

// Start with a short press; a double click (second sideClick 50 ms later) must not stop it.
await fire('sideClick'); await sleep(50); await fire('sideClick');
await page.waitForTimeout(1500);
check(await page.evaluate(() => R.on), 'side button starts recording, double click ignored');
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(SHOTS, 'recording.png') });

// Marker via long press
await fire('longPressStart'); await sleep(300); await fire('longPressEnd');
check(await page.evaluate(() => R.sess.markers.length === 1), 'long press sets a marker');

// Simulate the screen going off: hidden + frozen page for 25 s (JS and timers stop).
await page.waitForTimeout(11000);
const cdp = await ctx.newCDPSession(page);
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
await sleep(25000);
await cdp.send('Page.setWebLifecycleState', { state: 'active' });
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(12000);

await fire('sideClick');
await page.waitForFunction(() => !R.on && /Fertig/.test(document.getElementById('recState').textContent), null, { timeout: 20000 });
const res = await page.evaluate(async () => {
  const s = (await DB.all('sessions')).sort((a, b) => b.start - a.start)[0];
  const chunks = await DB.chunks(s.sid);
  return { chunks: chunks.length, mime: s.mime, beatGaps: s.beatGaps.length, events: s.events.map((e) => e.e), verdict: document.getElementById('verdict').textContent };
});
console.log('     ', JSON.stringify(res));
check(res.chunks >= 4, 'chunks stored in IndexedDB', String(res.chunks));
check(/webm|ogg|mp4/.test(res.mime), 'recorder format', res.mime);
// Headless Chromium does not really freeze a visible page, so the gap logic is checked with a
// synthetic session: recorder ran 0–60 s, stopped while the screen was off, restarted at 120 s.
const gap = await page.evaluate(async () => {
  const s = { sid: 'gaptest', start: 0, stop: 185000, mime: 'audio/webm', segs: [{ n: 0, start: 0, last: 60000 }, { n: 1, start: 120000, last: 185000 }],
    chunks: 0, hiddenChunks: 0, bytes: 0, beatGaps: [[60000, 120000]], events: [], markers: [], ended: true };
  const a = analyse(s); await showResult(s); const v = document.getElementById('verdict').textContent; return { gap: a.gap, beat: a.beatGap, v };
});
check(gap.gap >= 50000 && /Lücke/.test(gap.v), 'gap detected and reported', JSON.stringify(gap));
check(res.events.includes('versteckt') && res.events.includes('sichtbar'), 'screen off/on events logged');
await page.evaluate(() => document.getElementById('page').scrollTo(0, 170));
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(SHOTS, 'result.png') });

// Wheel scrolls the page
const y0 = await page.evaluate(() => document.getElementById('page').scrollTop);
await fire('scrollDown');
check(await page.evaluate((y) => document.getElementById('page').scrollTop > y, y0), 'wheel scrolls');

// Camera diagnosis, step by step (jsQR in headless Chromium: no BarcodeDetector)
const camRows = () => page.evaluate(() => document.getElementById('qrRows').textContent);
const crumb = () => page.evaluate(() => JSON.parse(localStorage.getItem('diktat_r1_test_cam') || 'null'));
await page.click('.cam[data-step="1"]'); await sleep(500);
check(/Kameras1/.test(await camRows()), 'step 1: cameras listed', (await camRows()).slice(0, 60));
await page.click('.cam[data-step="2"]'); await sleep(3800);
check(/Kamera ohne Bildok/.test(await camRows()) && (await crumb()).state === 'fertig', 'step 2: camera on without preview', (await camRows()).slice(-50));
await page.click('.cam[data-step="3"]'); await sleep(6000);
check(/Kamera mit Bildok/.test(await camRows()), 'step 3: preview', (await camRows()).slice(-50));
if (process.env.FAKE_VIDEO) {
  await page.click('.cam[data-step="4"]');
  await page.waitForFunction(() => /Gelesen/.test(document.getElementById('qrRows').textContent), null, { timeout: 20000 }).catch(() => {});
  check(/Gelesen \(jsQR, Kamera wie in 3\)/.test(await camRows()) && (await crumb()).info === 'gelesen', 'step 4: QR read with jsQR', (await camRows()).slice(-80));
  await page.click('.cam[data-step="5"]');
  await page.waitForFunction(() => /andere Kamera\)/.test(document.getElementById('qrRows').textContent), null, { timeout: 20000 }).catch(() => {});
  check(/Gelesen \(jsQR, andere Kamera\)/.test(await camRows()), 'step 5: QR read with the other camera', (await camRows()).slice(-80));
}
check(await page.evaluate(() => window.__bd === 0), 'BarcodeDetector is never called');
// a crash in the middle of a step is shown after reopening
await page.evaluate(() => localStorage.setItem('diktat_r1_test_cam', JSON.stringify({ step: 4, state: 'läuft', info: 'erstes Bild 320×240', at: Date.now() })));
await page.reload(); await sleep(3500);
check(/Absturz bei Schritt 4/.test(await page.evaluate(() => document.getElementById('crashRow').textContent)), 'crash breadcrumb shown after reopening');
await page.screenshot({ path: path.join(SHOTS, 'camera-steps.png') });

// Older sessions are pruned to the last 10
await page.evaluate(async () => { for (let i = 0; i < 12; i++) await DB.put('sessions', { sid: 'x' + i, start: i, stop: i + 1, segs: [], beatGaps: [], events: [], markers: [], ended: true, chunks: 0, bytes: 0 }); await pruneSessions(10); });
check(await page.evaluate(async () => (await DB.all('sessions')).length === 10), 'keeps the last 10 recordings');

check(errors.length === 0, 'no page errors', errors.join(' | '));
await browser.close(); server.close();
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
