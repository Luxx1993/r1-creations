/**
 * diktat r1 – browser harness: Chromium at 240x282 with a fake microphone, mocked providers and a mocked
 * Unisono account (Supabase REST) whose key vault is made with Unisono's own key-vault-core.js.
 *
 *   node test/harness.mjs
 *
 * Covers: no keys → hint, keys typed on the R1, record → ElevenLabs → Anthropic → result, raw/clean
 * toggle, replacements from the account glossary, login + vault unlock (real AES-GCM/PBKDF2), note → dictations
 * row, talk with speakers → transcripts row, network failure → waits and retries, recording while another one is
 * processed, last 10 recordings kept, wheel and side button, no overflow, no page errors. Screenshots → screenshots/.
 * Then the English version (/en/, same file): every text has a translation, nothing German on screen, English styles
 * and prompt, auto language, its own storage. Screenshots → screenshots/en/.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
fs.mkdirSync(path.join(SHOTS, 'en'), { recursive: true });
if (!globalThis.crypto) globalThis.crypto = webcrypto;
const vaultCore = require(path.join(ROOT, 'src/unisono/key-vault-core.js'));

// ── Account fixture: a vault with two keys, encrypted like Unisono Web does it ──
const UID = '11111111-2222-3333-4444-555555555555';
const SYNC_PW = 'mein langes sync passwort';
const { key: vkey, vault } = await vaultCore.createVault(SYNC_PW, UID);
vault.keys = {
  elevenlabs: { ...(await vaultCore.encryptKey(vkey, UID, 'elevenlabs', 'el-from-vault')), at: new Date().toISOString() },
  anthropic: { ...(await vaultCore.encryptKey(vkey, UID, 'anthropic', 'an-from-vault')), at: new Date().toISOString() },
  openrouter: { ...(await vaultCore.encryptKey(vkey, UID, 'openrouter', 'or-from-vault')), at: new Date().toISOString() }
};
// Settings as Unisono Web stores them in the account: each section holds the localStorage text.
const SETTINGS = {
  providers: { value: JSON.stringify({ assembly: { region: 'eu' }, openrouter: { region: 'eu' }, azure: { endpoint: 'https://x.cognitiveservices.azure.com' } }), at: '2026-12-18T10:00:00.000Z' },
  styles: { value: JSON.stringify([{ id: 's-bau', name: 'Bauprotokoll', prompt: 'Schreibe es als knappes Bauprotokoll.' }]), at: '2026-12-18T10:00:00.000Z' },
  dictation: { value: JSON.stringify({ engine: 'elevenlabs', model: 'scribe_v2', llmProvider: 'openrouter', llmModel: 'anthropic/claude-sonnet-5-5', style: 's-bau', language: 'de' }), at: '2026-12-18T11:00:00.000Z' }
};

// ── Static server ──
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const BASE = `http://localhost:${server.address().port}`;
const URL_ = BASE + '/index.html';

let failed = 0;
const check = (ok, name, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args });
const ctx = await browser.newContext({ viewport: { width: 240, height: 282 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

// ── Mocked providers and account ──
const calls = [];
let elevenMode = 'ok';   // ok | down | en
const rows = { dictations: [], transcripts: [] };
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function mock(ctx) {
await ctx.route('https://api.elevenlabs.io/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const body = req.postDataBuffer()?.toString('latin1') || '';
  calls.push({ to: 'elevenlabs', key: req.headers()['xi-api-key'], diarize: /name="diarize"\r\n\r\ntrue/.test(body), lang: (body.match(/name="language_code"\r\n\r\n(\w+)/) || [])[1], model: (body.match(/name="model_id"\r\n\r\n([\w.-]+)/) || [])[1] });
  if (elevenMode === 'down') return route.abort('failed');
  const w = (text, start, spk) => [{ text, type: 'word', start, end: start + 0.4, speaker_id: spk }, { text: ' ', type: 'spacing', start: start + 0.4, end: start + 0.45, speaker_id: spk }];
  if (elevenMode === 'en') return json(route, 200, { text: 'uh so the site meeting is at nine', words: [...w('uh', 0, 'speaker_0'), ...w('so', 0.5, 'speaker_0'), ...w('the', 1, 'speaker_0'), ...w('site', 1.5, 'speaker_1'), ...w('meeting', 2, 'speaker_1'), ...w('at', 2.5, 'speaker_1'), ...w('nine.', 3, 'speaker_1')] });
  json(route, 200, { text: 'äh also der kah geh 300 Nachtrag', words: [...w('äh', 0, 'speaker_0'), ...w('also', 0.5, 'speaker_0'), ...w('der', 1, 'speaker_0'), ...w('kah', 1.5, 'speaker_1'), ...w('geh', 2, 'speaker_1'), ...w('300', 2.5, 'speaker_1'), ...w('Nachtrag.', 3, 'speaker_1')] });
});
await ctx.route('https://api.anthropic.com/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const b = JSON.parse(req.postData() || '{}');
  calls.push({ to: 'anthropic', key: req.headers()['x-api-key'], model: b.model, system: b.system, user: JSON.stringify(b.messages) });
  json(route, 200, { content: [{ type: 'text', text: elevenMode === 'en' ? 'The site meeting is at nine.' : 'Der kah geh 300 Nachtrag.' }] });
});
// OpenRouter (EU address from the account's provider settings): live model list and chat
await ctx.route('https://eu.openrouter.ai/**', async (route) => {
  const req = route.request(); const u = new URL(req.url());
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname.endsWith('/models')) { calls.push({ to: 'openrouter-models', key: req.headers().authorization }); return json(route, 200, { data: ['openai/gpt-6-luna', 'anthropic/claude-sonnet-5-5', 'qwen/qwen3.8-27b', 'openai/whisper-large-v3'].concat(Array.from({ length: 30 }, (_, i) => 'vendor/model-' + i)).map((id) => ({ id })) }); }
  const b = JSON.parse(req.postData() || '{}');
  calls.push({ to: 'openrouter', key: req.headers().authorization, model: b.model, system: b.messages && b.messages[0].content });
  json(route, 200, { choices: [{ message: { content: 'Der kah geh 300 Nachtrag.' } }] });
});
await ctx.route('https://bmjqvayuezbabuqzcnwn.supabase.co/**', async (route) => {
  const req = route.request(); const u = new URL(req.url());
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const auth = req.headers().authorization || '';
  if (u.pathname === '/auth/v1/token') {
    const b = JSON.parse(req.postData());
    if (b.password && b.password !== 'login-pw') return json(route, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
    return json(route, 200, { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600, user: { id: UID, email: 'lukas@example.org' } });
  }
  if (auth !== 'Bearer at-1') return json(route, 401, { message: 'JWT' });
  if (u.pathname === '/rest/v1/glossary') return json(route, 200, [{ kind: 'terms', content: 'Bauleiter Meier\n# Projekt\nKG 300' }, { kind: 'replacements', content: [{ from: 'kah geh', to: 'KG', wholeWord: true }] }]);
  if (u.pathname === '/rest/v1/key_vault') return json(route, 200, [vault]);
  if (u.pathname === '/rest/v1/settings') return json(route, 200, [{ sections: SETTINGS }]);
  const table = u.pathname.replace('/rest/v1/', '');
  if (rows[table] && req.method() === 'POST') { rows[table].push(...JSON.parse(req.postData())); calls.push({ to: table, prefer: req.headers().prefer, conflict: u.searchParams.get('on_conflict') }); return route.fulfill({ status: 201, headers: cors }); }
  json(route, 404, {});
});
}
await mock(ctx);

await page.goto(URL_);
await page.waitForTimeout(3500);   // waits up to 3 s for creationStorage
const fire = (name) => page.evaluate((n) => window.dispatchEvent(new Event(n)), name);
const text = (id) => page.evaluate((i) => document.getElementById(i).textContent, id);
const waitText = (id, re, ms = 15000) => page.waitForFunction(([i, r]) => new RegExp(r).test(document.getElementById(i).textContent), [id, re.source], { timeout: ms });
const screenNow = () => page.evaluate(() => screen);
const latest = () => page.evaluate(async () => (await DB.all('recs')).sort((a, b) => b.start - a.start)[0]);
async function waitLatest(pred, ms = 20000) { const end = Date.now() + ms; for (;;) { const r = await latest(); if (pred(r)) return r; if (Date.now() > end) throw new Error('timeout, latest: ' + JSON.stringify(r && [r.status, r.error])); await sleep(200); } }

check(await page.evaluate(() => document.documentElement.scrollWidth <= 240 && document.documentElement.scrollHeight <= 282), 'fits 240x282');
check(/Keys einrichten/.test(await text('homeLine')), 'no keys: hint to set them up');
check(await page.evaluate(() => Object.keys(Unisono.apis).length >= 15 && Object.keys(Unisono.llms).length >= 15), 'Unisono providers loaded',
  await page.evaluate(() => Object.keys(Unisono.apis).length + ' STT / ' + Object.keys(Unisono.llms).length + ' KI'));
await page.screenshot({ path: path.join(SHOTS, 'start.png') });

// ── Keys typed on the R1 (key form); glossary as it comes from the account ──
await page.evaluate(() => openSettings());
for (const [id, key] of [['elevenlabs', 'el-typed'], ['anthropic', 'an-typed']]) {
  await page.evaluate((i) => openKeyForm(i), id);
  await page.fill('#kfKey', key); await page.click('#formOk'); await sleep(200);
}
check(await page.evaluate(() => sec.keys.elevenlabs === 'el-typed' && sec.keys.anthropic === 'an-typed' && cfg.engine === 'elevenlabs' && cfg.llm === 'anthropic'), 'keys typed: ElevenLabs and Anthropic chosen');
await page.evaluate(() => { glo = { terms: ['Aufmaß Müller', 'HOAI'], rules: core.sanitizeRules([{ from: 'kah geh', to: 'KG' }]), from: 'Test' }; cfg.model = 'scribe_v3'; cfg.llmModel = 'claude-haiku-5-5'; });
check(await page.evaluate(() => !document.getElementById('scan') && typeof openScan === 'undefined'), 'no QR scanner (dropped for now)');
await page.screenshot({ path: path.join(SHOTS, 'settings.png') });
await page.evaluate(() => show('home'));

// ── Note: long press → record → short = marker → long = stop → ElevenLabs → Anthropic → result ──
await fire('longPressStart'); await sleep(50); await fire('longPressStart'); await fire('longPressEnd');   // repeated start must not stop at once
await page.waitForTimeout(2600);
check(await page.evaluate(() => R.on), 'long press starts recording (repeat ignored)');
await page.screenshot({ path: path.join(SHOTS, 'recording.png') });
await fire('sideClick'); await sleep(50); await fire('sideClick');   // double click = one marker
check(await page.evaluate(() => R.on && R.cur.markers.length === 1), 'short press while recording = one marker, keeps recording');
await sleep(700);
await fire('longPressStart'); await fire('longPressEnd');
await page.waitForFunction(() => screen === 'result', null, { timeout: 15000 });
const el = calls.find((c) => c.to === 'elevenlabs'); const an = calls.find((c) => c.to === 'anthropic');
check(el && el.key === 'el-typed' && el.lang === 'de' && el.model === 'scribe_v3' && !el.diarize, 'ElevenLabs: key, scribe_v3, de, no speakers', JSON.stringify(el));
check(an && an.model === 'claude-haiku-5-5' && /HOAI/.test(an.system) && /Aufmaß Müller/.test(an.system) && /<diktat>|diktat/.test(an.system), 'Anthropic: Haiku 5.5, prompt with Bau terms and own terms');
check(/Der KG 300 Nachtrag/.test(await text('resText')), 'cleaned text with replacement kah geh → KG', await text('resText'));
await page.screenshot({ path: path.join(SHOTS, 'result.png') });
await page.click('#resSeg button[data-v="raw"]');
check(/äh also der KG 300/.test(await text('resText')), 'raw toggle shows the transcript');
await page.click('#resSeg button[data-v="text"]');
check(/ohne Konto/.test(await text('resStatus')), 'without account: stays on the R1');

// ── Account: login, vault, glossary; then the note goes to dictations ──
await page.evaluate(() => openLogin());
await page.fill('#lfMail', 'lukas@example.org'); await page.fill('#lfPw', 'wrong');
await page.click('#formOk'); await sleep(500);
check(await page.evaluate(() => !sec.session && screen === 'form'), 'wrong password: stays on the form');
await page.fill('#lfPw', 'login-pw'); await page.click('#formOk');
await page.waitForFunction(() => document.getElementById('formTitle').textContent === 'Keys aus dem Konto', null, { timeout: 8000 });
await page.screenshot({ path: path.join(SHOTS, 'vault.png') });
await page.fill('#vfPw', 'falsch falsch falsch'); await page.click('#formOk');
await page.waitForFunction(() => document.getElementById('formOk').textContent === 'Entsperren', null, { timeout: 20000 });
check(await page.evaluate(() => screen === 'form'), 'wrong sync password: stays');
await page.fill('#vfPw', SYNC_PW); await page.click('#formOk');
await page.waitForFunction(() => screen === 'list', null, { timeout: 20000 });
check(await page.evaluate(() => sec.keys.elevenlabs === 'el-from-vault' && sec.keys.anthropic === 'an-from-vault'), 'vault unlocked: keys decrypted (AES-GCM from Unisono)');
check(await page.evaluate(() => glo.from === 'account' && glo.terms.includes('KG 300')), 'glossary from the account');
check(await page.evaluate(() => S.providerSettings.get('assembly', 'region') === 'eu' && S.providerSettings.get('azure', 'endpoint') && sec.settings.openrouter.region === 'eu'), 'provider settings from the account (region, Azure endpoint)');
check(await page.evaluate(() => glo.styles.length === 1 && glo.styles[0].name === 'Bauprotokoll'), 'own styles from the account');
check(await page.evaluate(() => cfg.engine === 'elevenlabs' && cfg.model === 'scribe_v2' && cfg.llm === 'openrouter' && cfg.llmModel === 'anthropic/claude-sonnet-5-5' && cfg.style === 's-bau'), 'dictation choice from Unisono', await page.evaluate(() => JSON.stringify(cfg)));
await page.waitForFunction(() => glo.models && glo.models.openrouter && glo.models.openrouter.length > 10, null, { timeout: 8000 }).catch(() => {});
check(await page.evaluate(() => glo.models.openrouter && glo.models.openrouter.includes('vendor/model-29') && !glo.models.openrouter.includes('openai/whisper-large-v3')), 'OpenRouter model list loaded live (no speech models)',
  await page.evaluate(() => (glo.models.openrouter || []).length + ' models'));
check(calls.some((c) => c.to === 'openrouter-models' && c.key === 'Bearer or-from-vault'), 'model list asked with the key from the vault');
await page.evaluate(() => openModelList(0)); await sleep(200);
check(await screenNow() === 'list' && /KI-Modell/.test(await text('listTitle')) && await page.evaluate(() => list.items[list.sel].html === 'anthropic/claude-sonnet-5-5'), 'model list opens on the current model');
await page.screenshot({ path: path.join(SHOTS, 'models.png') });
await fire('scrollDown'); await sleep(50); await fire('sideClick'); await sleep(200);
check(await page.evaluate(() => cfg.llmModel !== 'anthropic/claude-sonnet-5-5' && screen === 'list' && /Einstellungen/.test(document.getElementById('listTitle').textContent)), 'wheel + short press picks another model', await page.evaluate(() => cfg.llmModel));
await page.evaluate(() => { cfg.llmModel = 'anthropic/claude-sonnet-5-5'; });
await page.evaluate(() => { cfg.llm = 'anthropic'; cfg.llmModel = 'claude-haiku-5-5'; }); await page.evaluate(() => Cloud.pullSettings());
check(await page.evaluate(() => cfg.llm === 'anthropic'), 'a choice made on the R1 stays until Unisono changes it');
await page.evaluate(() => { cfg.llm = 'openrouter'; cfg.llmModel = 'anthropic/claude-sonnet-5-5'; saveCfg(); });
await page.evaluate(async () => { const r = (await DB.all('recs')).find((x) => x.status === 'done'); r.sync = 'pending'; await DB.put('recs', r); await runQueue(); });
await sleep(500);
const d = rows.dictations[0];
check(d && d.user_id && d.id.startsWith('d-') && d.entry.kind === 'dictation' && d.entry.text && d.entry.raw && d.entry.styleName === 'Aufräumen' && d.entry.device === 'r1' && d.version === new Date(d.entry.at).toISOString(), 'note → dictations row in Unisono format', JSON.stringify(d && d.entry).slice(0, 120));
check(calls.some((c) => c.to === 'dictations' && /merge-duplicates/.test(c.prefer) && c.conflict === 'user_id,id'), 'upsert on (user_id, id)');

// ── Talk with speakers → transcripts ──
await page.evaluate(() => { cfg.kind = 'talk'; show('home'); });
await sleep(700);
await fire('longPressStart'); await fire('longPressEnd'); await page.waitForTimeout(2500); await fire('longPressStart'); await fire('longPressEnd');
await page.waitForFunction(() => screen === 'result' && document.getElementById('resTitle').textContent === 'Gespräch', null, { timeout: 15000 });
check(calls.filter((c) => c.to === 'elevenlabs').pop().diarize === true, 'talk: speakers requested from ElevenLabs');
check(/Sprecher A/.test(await text('resText')) && /Sprecher B/.test(await text('resText')), 'talk: speaker labels shown');
await page.screenshot({ path: path.join(SHOTS, 'talk.png') });
await page.waitForFunction(() => /Im Konto/.test(document.getElementById('resStatus').textContent), null, { timeout: 8000 }).catch(() => {});
const t = rows.transcripts[0];
check(t && t.id.startsWith('ar-') && t.entry.data.segments.length === 2 && t.entry.speakers === 2 && t.entry.data.speakers.length === 2 && t.version === t.entry.updatedAt && !('hasAudio' in t.entry), 'talk → transcripts row (archive entry with segments and speakers)', JSON.stringify(t && { title: t.entry.title, speakers: t.entry.speakers, seconds: t.entry.seconds }));
check(/Im Konto/.test(await text('resStatus')), 'result says: saved in the account');

// ── No connection: the recording waits and is retried ──
await page.evaluate(() => { cfg.kind = 'note'; show('home'); });
elevenMode = 'down';
await sleep(700);
await fire('longPressStart'); await fire('longPressEnd'); await page.waitForTimeout(2000); await fire('longPressStart'); await fire('longPressEnd');
await waitLatest((r) => ['error', 'done'].includes(r.status));
const failedRec = await page.evaluate(async () => (await DB.all('recs')).sort((a, b) => b.start - a.start)[0]);
check(failedRec.status === 'error' && failedRec.retry && /Verbindung|Netz/.test(failedRec.error), 'no connection: clear message, kept for retry', failedRec.error);
elevenMode = 'ok';
await page.evaluate(async () => { const r = (await DB.all('recs')).sort((a, b) => b.start - a.start)[0]; r.retryAt = 0; await DB.put('recs', r); runQueue(); });
await waitLatest((r) => r.status === 'done');
check(true, 'retried when back online');
const orc = calls.filter((c) => c.to === 'openrouter').pop();
check(orc && orc.key === 'Bearer or-from-vault' && orc.model === 'anthropic/claude-sonnet-5-5' && /Bauprotokoll/.test(orc.system), 'cleanup through OpenRouter (EU) with the own style', JSON.stringify(orc && { model: orc.model }));
await sleep(300);

// ── History, wheel and too-short recordings ──
await page.evaluate(() => show('home'));
await sleep(700);
await fire('scrollDown'); await sleep(300);
check(await screenNow() === 'list' && /Verlauf/.test(await text('listTitle')), 'wheel down on start opens the history');
const sel0 = await page.evaluate(() => list.sel); await fire('scrollDown');
check(await page.evaluate((s) => list.sel === s + 1, sel0), 'wheel moves the selection');
await page.screenshot({ path: path.join(SHOTS, 'history.png') });
await fire('longPressStart'); await fire('longPressEnd');
check(await screenNow() === 'home', 'long press in a list = back');
await sleep(700);
await fire('sideClick'); await sleep(300);
check(await screenNow() === 'list' && /Einstellungen/.test(await text('listTitle')), 'short press on start opens the settings');
await page.evaluate(() => show('home')); await sleep(700);
await fire('longPressStart'); await fire('longPressEnd'); await sleep(700); await page.evaluate(() => { R.cur.start = Date.now() - 300; }); await fire('longPressStart'); await fire('longPressEnd');
await page.waitForFunction(() => !busy && /zu kurz/.test(document.getElementById('homeLine').textContent), null, { timeout: 8000 }).catch(() => {});
check(/zu kurz/.test(await text('homeLine')), 'too short recording: message');

// ── Last 10 kept ──
await page.evaluate(async () => { for (let i = 0; i < 12; i++) await DB.put('recs', { id: 'old' + i, start: i, stop: i + 2000, segs: [], markers: [], status: 'done', kind: 'note', result: { raw: 'x', text: 'x' }, sync: 'local' }); await pruneRecordings(); });
check(await page.evaluate(async () => (await DB.all('recs')).length === 10), 'keeps the last 10 recordings');

// ── Light theme screenshot ──
await page.evaluate(() => { cfg.theme = 'light'; applyTheme(); show('home'); });
await page.screenshot({ path: path.join(SHOTS, 'start-light.png') });

check(errors.length === 0, 'no page errors', errors.join(' | '));

// ════════════════════ English version (/en/) ════════════════════
console.log('-- English --');
// Every text in t() and in data-t/data-ta has an English entry (static, so texts on screens the test does not open count too).
{
  const src = fs.readFileSync(path.join(ROOT, 'src/index.src.html'), 'utf8');
  const enBlock = src.slice(src.indexOf('const EN = {'), src.indexOf('const missingEn'));
  const enKeys = new Set([...enBlock.matchAll(/^\s*'((?:[^'\\]|\\.)*)':|,\s*'((?:[^'\\]|\\.)*)':/gm)].map((m) => m[1] || m[2]));
  const used = new Set();
  for (let i = src.indexOf('function t(de, vars)'); (i = src.indexOf('t(', i + 1)) > 0;) {
    if (/[\w.$]/.test(src[i - 1])) continue;
    let depth = 0, j = i + 1; for (; j < src.length; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; }
    const arg = src.slice(i + 2, j).replace(/,\s*\{[^{}]*\}\s*$/, '');   // drop the vars object
    for (const m of arg.matchAll(/(===?\s*|!==?\s*)?'((?:[^'\\]|\\.)*)'/g)) if (!m[1] && /[A-Za-zÄÖÜäöüß]/.test(m[2])) used.add(m[2]);
  }
  for (const m of src.matchAll(/data-t>([^<]+)</g)) used.add(m[1]);
  for (const m of src.matchAll(/data-ta="([^"]+)"/g)) used.add(m[1]);
  const missing = [...used].filter((k) => !enKeys.has(k));
  check(used.size > 120 && missing.length === 0, 'every text has an English version', used.size + ' texts' + (missing.length ? ', missing: ' + missing.join(' | ') : ''));
}
const ctxEn = await browser.newContext({ viewport: { width: 240, height: 282 }, deviceScaleFactor: 2 });
await mock(ctxEn);
const pe = await ctxEn.newPage();
const errorsEn = []; pe.on('pageerror', (e) => errorsEn.push(e.message));
elevenMode = 'en'; calls.length = 0; rows.dictations.length = 0; rows.transcripts.length = 0;
await pe.goto(BASE + '/en/index.html');
await pe.waitForTimeout(3500);
const fireEn = (name) => pe.evaluate((n) => window.dispatchEvent(new Event(n)), name);
const textEn = (id) => pe.evaluate((i) => document.getElementById(i).textContent, id);
const GERMAN = /[äöüÄÖÜß]|Einstellungen|Verlauf|Konto|Aufnahme|Notiz|Gespräch|Sprecher|Zurück|Merker|Anbieter|Spracherkennung|Seitentaste/;
const visibleGerman = () => pe.evaluate((re) => (document.body.innerText.match(new RegExp(re, 'i')) || [''])[0], GERMAN.source);
const german = [];
const noGerman = async (where) => { const g = await visibleGerman(); if (g) german.push(where + ': ' + g); };

check(await pe.evaluate(() => LANG === 'en' && document.documentElement.lang === 'en'), 'English from the path /en/');
check(await pe.evaluate(() => document.documentElement.scrollWidth <= 240 && document.documentElement.scrollHeight <= 282), 'en: fits 240x282');
check(/Set up your keys/.test(await textEn('homeLine')), 'en: no keys hint', await textEn('homeLine'));
check(await pe.evaluate(async () => (await DB.all('recs')).length === 0 && cfg.lang === 'auto' && !sec.keys.elevenlabs), 'en: own storage (no German recordings or keys), language auto');
await noGerman('start'); await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/start.png') });
for (const [id, key] of [['elevenlabs', 'el-typed'], ['anthropic', 'an-typed']]) {
  await pe.evaluate((i) => openKeyForm(i), id); await noGerman('key form');
  await pe.fill('#kfKey', key); await pe.click('#formOk'); await sleep(200);
}
await pe.evaluate(() => { cfg.model = 'scribe_v3'; cfg.llmModel = 'claude-haiku-5-5'; openSettings(); });
check(/Settings/.test(await textEn('listTitle')) && /Speech to text/i.test(await pe.evaluate(() => document.body.innerText)) && /Clean up/i.test(await pe.evaluate(() => document.body.innerText)), 'en: settings in English, style "Clean up"');
check(/Scribe v3\s*$/.test(await pe.evaluate(() => list.items.find((i) => /Model/.test(i.html || '')).html.replace(/<[^>]+>/g, ' '))), 'en: model name without German note');
await noGerman('settings'); await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/settings.png') });
for (let i = 0; i < 14; i++) await fireEn('scrollDown');
await noGerman('settings (bottom)');
await pe.evaluate(() => show('home')); await sleep(700);
await fireEn('longPressStart'); await fireEn('longPressEnd'); await pe.waitForTimeout(2600);
check(/Note · press = marker · hold = stop/.test(await textEn('homeLine')), 'en: recording line', await textEn('homeLine'));
await fireEn('sideClick'); await sleep(300); await noGerman('recording');
await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/recording.png') });
await sleep(400); await fireEn('longPressStart'); await fireEn('longPressEnd');
await pe.waitForFunction(() => screen === 'result', null, { timeout: 15000 });
const elEn = calls.find((c) => c.to === 'elevenlabs'); const anEn = calls.find((c) => c.to === 'anthropic');
check(elEn && !elEn.lang, 'en: language auto (no language_code sent)', JSON.stringify(elEn));
check(anEn && /You edit dictated texts/.test(anEn.system) && /Remove filler words/.test(anEn.system) && !/HOAI|Füllwörter/.test(anEn.system) && /<text>/.test(anEn.user), 'en: English clean-up prompt, no German construction terms');
check(/The site meeting is at nine\./.test(await textEn('resText')) && await textEn('resTitle') === 'Note' && /Clean up/.test(await textEn('resSeg')) && /no account/.test(await textEn('resStatus')), 'en: result in English');
await noGerman('result'); await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/result.png') });
await pe.click('#resMore'); await sleep(200); await noGerman('more');
await pe.evaluate(() => { cfg.kind = 'talk'; show('home'); }); await sleep(700);
await fireEn('longPressStart'); await fireEn('longPressEnd'); await pe.waitForTimeout(2500); await fireEn('longPressStart'); await fireEn('longPressEnd');
await pe.waitForFunction(() => screen === 'result' && document.getElementById('resTitle').textContent === 'Conversation', null, { timeout: 15000 });
check(/Speaker A/.test(await textEn('resText')) && /Speaker B/.test(await textEn('resText')), 'en: speakers "Speaker A/B"');
await noGerman('conversation'); await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/talk.png') });
await pe.evaluate(() => show('home')); await sleep(700); await fireEn('scrollDown'); await sleep(300);
check(await textEn('listTitle') === 'History' && /2 of 10/.test(await textEn('listMeta')), 'en: history', await textEn('listMeta'));
await noGerman('history'); await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/history.png') });
await pe.evaluate(() => openLogin()); await noGerman('login');
await pe.fill('#lfMail', 'lukas@example.org'); await pe.fill('#lfPw', 'login-pw'); await pe.click('#formOk');
await pe.waitForFunction(() => document.getElementById('formTitle').textContent === 'Keys from your account', null, { timeout: 8000 });
await noGerman('vault');
await pe.fill('#vfPw', SYNC_PW); await pe.click('#formOk');
await pe.waitForFunction(() => screen === 'list', null, { timeout: 20000 });
await pe.evaluate(() => openAccount()); await noGerman('account');
await pe.evaluate(async () => { const r = (await DB.all('recs')).find((x) => x.kind === 'talk'); r.sync = 'pending'; await DB.put('recs', r); await runQueue(); });
await sleep(500);
const tEn = rows.transcripts[0];
check(tEn && tEn.entry.title.startsWith('R1 ') && tEn.entry.data.speakers[0].name === 'Speaker A', 'en: conversation → transcripts with "Speaker A"', JSON.stringify(tEn && tEn.entry.data.speakers));
await pe.evaluate(() => { cfg.theme = 'light'; applyTheme(); show('home'); });
await pe.evaluate(() => document.getElementById('toast').classList.remove('on')); await sleep(300); await pe.screenshot({ path: path.join(SHOTS, 'en/start-light.png') });
check(german.length === 0, 'en: nothing German on screen', german.join(' | '));
check(await pe.evaluate(() => missingEn.size === 0), 'en: no text without translation at runtime', await pe.evaluate(() => [...missingEn].join(' | ')));
check(errorsEn.length === 0, 'en: no page errors', errorsEn.join(' | '));

await browser.close(); server.close();
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
