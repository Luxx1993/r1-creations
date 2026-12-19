// Screenshots for the presentation video storyboard (English build, 2x).
// Runs the real page in Chromium at 240x282 with mocked providers and realistic sample texts,
// walks through the scenes and writes screenshots/story/*.png. No real keys, no network.
//   node test/story.mjs
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'screenshots/story');
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const URL_ = `http://localhost:${server.address().port}/en/index.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sample texts (made up for the video)
const NOTE_RAW = 'um okay so note for tomorrow, uh call the printer about the flyers and and move the team call to Thursday at ten, oh and ask Sam for the budget numbers';
const NOTE_CLEAN = 'Note for tomorrow: call the printer about the flyers, move the team call to Thursday at 10 and ask Sam for the budget numbers.';
const TALK = [
  ['A', "Okay, let's start with the launch date. Are we still on track for the fifteenth?"],
  ['B', 'Mostly. The app is ready, the website needs two more days.'],
  ['A', 'Then we keep the fifteenth and move the newsletter to the sixteenth.'],
  ['B', "Fine. I'll tell the printer and update the plan today."]
];
// Start and end of each turn in seconds, and the clock: the same as in the Unisono Web capture (video/web/capture.mjs),
// so R1 and Unisono show the same recording (14:38, 0:31, Speaker B at 0:08, marker at 0:17).
const TURNS = [[0, 8.4], [8.4, 17.9], [17.9, 24.6], [24.6, 31.2]];
const CLOCK = new Date(); CLOCK.setUTCHours(14, 38, 2, 0);

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 240, height: 282 }, deviceScaleFactor: 2, timezoneId: 'UTC' });
// The page's clock starts at 14:38:02 UTC today and runs normally from there
await ctx.addInitScript((target) => {
  const R = Date, off = target - R.now();
  function D(...a) { if (!new.target) return new R(R.now() + off).toString(); return a.length ? new R(...a) : new R(R.now() + off); }
  D.prototype = R.prototype; D.now = () => R.now() + off; D.parse = R.parse; D.UTC = R.UTC;
  window.Date = D;
}, CLOCK.getTime());
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
const json = (route, body) => route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
let slow = 0;
await ctx.route('https://api.elevenlabs.io/**', async (route) => {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  await sleep(slow);
  const diarize = /name="diarize"\r\n\r\ntrue/.test(route.request().postData() || '');
  if (!diarize) return json(route, { text: NOTE_RAW, words: [] });
  const words = [];
  TALK.forEach(([spk, text], i) => {
    const ws = text.split(' '), [a, b] = TURNS[i], d = (b - a) / ws.length, id = 'speaker_' + (spk === 'A' ? 0 : 1);
    ws.forEach((w, j) => {
      words.push({ text: w, type: 'word', start: a + j * d, end: a + j * d + d * 0.8, speaker_id: id });
      words.push({ text: ' ', type: 'spacing', start: a + j * d + d * 0.8, end: a + (j + 1) * d, speaker_id: id });
    });
  });
  json(route, { text: TALK.map((x) => x[1]).join(' '), words });
});
await ctx.route('https://api.anthropic.com/**', async (route) => {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  await sleep(slow);
  json(route, { content: [{ type: 'text', text: NOTE_CLEAN }] });
});

// The account: answer every Supabase call with success, so the result shows "Saved to your account".
await ctx.route(/supabase\.co\//, (route) => route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers: cors })
  : route.fulfill({ status: 201, headers: { ...cors, 'Content-Type': 'application/json' }, body: '[]' }));

const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('page error:', e.message));
await p.goto(URL_);
await p.waitForFunction(() => typeof cfg !== 'undefined');
await p.waitForFunction(() => document.getElementById('histCount').textContent !== '', null, { timeout: 8000 });
await sleep(400);
const fire = (n) => p.evaluate((x) => window.dispatchEvent(new Event(x)), n);
async function shot(name) {
  await p.evaluate(() => document.getElementById('toast').classList.remove('on'));
  await sleep(350);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
  console.log('wrote', name);
}

// 1 First start without keys
await shot('01-first-start');
// 2 Keys arrive (as after "Connect account"), a signed-in look
await p.evaluate(() => {
  sec.keys = { elevenlabs: 'demo', anthropic: 'demo' };
  sec.session = { user: { id: 'demo' }, access_token: 'demo', expires_at: Date.now() + 3600 * 1000 };
  cfg.engine = 'elevenlabs'; cfg.model = 'scribe_v3'; cfg.llm = 'anthropic'; cfg.llmModel = 'claude-haiku-5-5';
  fixChoices(); show('home'); renderHome();
});
await sleep(400);
await shot('02-ready');
// 3 Settings (account connected)
await p.evaluate(() => openSettings()); await sleep(300);
await shot('03-settings');
await p.evaluate(() => show('home')); await sleep(600);
// 4 Recording a note with a marker
await fire('longPressStart'); await fire('longPressEnd');
// Timer frames for the video (0:00, 0:01, 0:02), taken without the toast pause so the seconds line up.
for (const s of [0, 1, 2]) { await sleep(s ? 1000 : 150); await p.screenshot({ path: path.join(OUT, `rec-0${s}.png`) }); }
await sleep(1000);
await shot('04-recording');
await fire('sideClick'); await sleep(1300);
await shot('05-marker');
// 6 Processing, 7 result
slow = 2500;
await fire('longPressStart'); await fire('longPressEnd');
await sleep(700);
await shot('06-processing');
await p.waitForFunction(() => screen === 'result', null, { timeout: 20000 });
await p.evaluate(() => { current.sync = 'done'; renderResult(); });
await shot('07-note-clean');
await p.click('#resSeg button[data-v="raw"]'); await sleep(250);
await p.evaluate(() => { current.sync = 'done'; renderResult(); });
await shot('08-note-raw');
await p.click('#resSeg button[data-v="text"]').catch(() => {}); await sleep(200);
await p.evaluate(() => { current.sync = 'done'; renderResult(); });
await p.click('#resCopy'); await sleep(250);
await p.screenshot({ path: path.join(OUT, '09-copied.png') }); console.log('wrote 09-copied');
// 10 A meeting as a conversation
slow = 300;
await p.evaluate(() => { cfg.kind = 'talk'; show('home'); }); await sleep(600);
await fire('longPressStart'); await fire('longPressEnd'); await sleep(17900);
await fire('sideClick'); await sleep(13300);   // marker at 0:17, stop at 0:31
await fire('longPressStart'); await fire('longPressEnd');
await p.waitForFunction(() => screen === 'result' && document.getElementById('resTitle').textContent === 'Conversation', null, { timeout: 20000 });
await p.evaluate(() => { current.sync = 'done'; renderResult(); });
await shot('10-conversation');
// The wheel scrolls the transcript (video: the text moves up)
await fire('scrollDown'); await fire('scrollDown'); await sleep(400);
await shot('10-conversation-b');
// 11 History
await p.evaluate(() => { cfg.kind = 'auto'; show('home'); }); await sleep(600);
await fire('scrollDown'); await sleep(400);
await shot('11-history');
// 12 Start after the recordings, dark and light (the video's theme wipe goes from one to the other)
await p.evaluate(() => { show('home'); renderHome(); }); await sleep(500);
await shot('12-dark');
await p.evaluate(() => { cfg.theme = 'light'; applyTheme(); show('home'); renderHome(); }); await sleep(500);
await shot('12-light');

await browser.close();
server.close();
