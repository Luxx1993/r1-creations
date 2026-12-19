// English Unisono Web captures for the diktat r1 storyboard (scenes 8 and 9). Dark theme, network blocked,
// placeholder keys only (no real keys). Frames are stepped by hand, so the motion is smooth.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/usr/lib/node_modules/')('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const ROOT = process.argv[2], OUT = process.argv[3] || 'out', ONLY = process.argv[4];
const FPS = 25;
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(8951);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, colorScheme: 'dark', locale: 'en-GB', timezoneId: 'UTC' });
const pg = await ctx.newPage();
pg.on('pageerror', e => console.log('ERR', e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());

const day = new Date(); day.setHours(14, 38, 0, 0); const T = day.getTime();
const hist = [
  { id:'h2', at: T-3600e3*22, style:'cleanup', styleName:'Aufräumen', text:'Reminder: send the revised floor plan to Anna before Friday and ask about the parking spaces.', seconds: 14 },
  { id:'h3', at: T-3600e3*46, style:'raw', styleName:'', text:'Ideas for the newsletter: shorter intro, one photo per story, the event dates at the top.', seconds: 11 },
];
const r1note = { id:'d-r1', at: T, style:'cleanup', styleName:'Aufräumen', device:'r1', seconds: 5,
  raw:'um okay so note for tomorrow, uh call the printer about the flyers and and move the team call to Thursday at ten, oh and ask Sam for the budget numbers',
  text:'Note for tomorrow: call the printer about the flyers, move the team call to Thursday at 10 and ask Sam for the budget numbers.' };

await pg.addInitScript(h => {
  if (sessionStorage.getItem('seeded')) return;
  localStorage.clear();
  localStorage.setItem('unisono_lang', 'en');
  localStorage.setItem('unisono_appearance', JSON.stringify({ mode: 'dark' }));
  localStorage.setItem('unisono_key_elevenlabs', 'demo');
  localStorage.setItem('unisono_key_anthropic', 'demo');
  localStorage.setItem('unisono_dictation_history', JSON.stringify(h));
  sessionStorage.setItem('seeded', '1');
}, hist);
await pg.goto('http://127.0.0.1:8951/');
await pg.waitForTimeout(1500);
await pg.addStyleTag({ content: '*{caret-color:transparent!important} .toast,#toast,[role=status].toast,.status-toast,#status-banner{display:none!important} ::-webkit-scrollbar{display:none}' });

const ease = x => x < 0 ? 0 : x > 1 ? 1 : x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x+2, 3)/2;
async function frames(name, seconds, step) {
  const dir = path.join(OUT, 'frames-' + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round(seconds * FPS);
  for (let i = 0; i < n; i++) {
    await step(i / FPS);
    await pg.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.png'), animations: 'allow' });
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%04d.png'), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, 'web-' + name + '.mp4')]);
  console.log(name, n, 'frames');
}
// Pause every running animation and put it at a time (ms since it started).
const holdAnimations = ms => pg.evaluate(ms => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = Math.min(ms - (a.__t0 || 0), a.effect.getComputedTiming().endTime); } }, ms);
const scrollTo = y => pg.evaluate(y => { (document.scrollingElement).scrollTop = y; document.querySelectorAll('main, .main, .content').forEach(m => { if (m.scrollHeight > m.clientHeight) m.scrollTop = y; }); }, y);
const yOf = sel => pg.evaluate(sel => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().top + (document.scrollingElement.scrollTop) : 0; }, sel);

// ---- Clip 1: a note from the R1 lands in the dictation history -------------------------------------
if (!ONLY || ONLY === 'history') {
  await pg.click('.nav-item[data-view="dictation"] >> visible=true');
  await pg.waitForTimeout(600);
  const top = await yOf('#dict-history-title') - 150;
  let inserted = false, t0 = 0;
  await frames('history', 6.5, async t => {
    // 0–1.2 s glide down from the dictation card to the history
    await scrollTo(Math.round(ease(t / 1.2) * top));
    if (!inserted && t >= 1.6) {
      inserted = true; t0 = t * 1000;
      await pg.evaluate(([note, t0]) => {
        const S = window.Unisono; S.dictation.setHistory([note, ...S.dictation.getHistory()]);
        const li = document.querySelector('#dict-history .dict-history-item');
        const h = li.offsetHeight;
        li.style.overflow = 'hidden';
        const a1 = li.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
        const a2 = li.animate([{ backgroundColor: 'rgba(244,241,236,.10)' }, { backgroundColor: 'rgba(244,241,236,.10)', offset: .5 }, { backgroundColor: 'rgba(244,241,236,0)' }], { duration: 3200 });
        a1.__t0 = a2.__t0 = t0;
      }, [r1note, t0]);
    }
    await holdAnimations(t * 1000);
  });
  // Still: the note opened from the history (clean text and the raw toggle)
  await pg.evaluate(() => document.querySelector('#dict-history .dict-history-item button[aria-label="Show"], #dict-history .dict-history-item .icon-btn:nth-child(2)').click());
  await pg.waitForTimeout(900);
  await scrollTo(Math.max(0, await yOf('#dict-result') - 90));
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(OUT, 'web-note-open.png') });
}

// ---- Clip 2: a conversation from the R1 lands in the archive and opens -----------------------------
if (!ONLY || ONLY === 'archive') {
  await pg.evaluate(async T => {
    const S = window.Unisono, core = S.archiveCore;
    const mk = (id, fileName, createdAt, provider, segs, names) => core.entryFromProject({
      format: 'unisono', version: 1, fileName, provider, createdAt,
      speakers: names.map((n, i) => ({ id: String.fromCharCode(65 + i), name: n })),
      segments: segs.map(([sp, s, e, text]) => ({ speaker: sp, start: s, end: e, text })), markers: [], tasks: [], project: null
    }, { id });
    const old = [
      mk('a1', 'Site visit Hauptstrasse.m4a', new Date(T - 86400e3 * 2).toISOString(), 'gladia', [['A', 0, 9, 'We start on the ground floor, the new windows are in.'], ['B', 9, 20, 'Good, then the plasterers can begin on Monday.']], ['Speaker A', 'Speaker B']),
      mk('a2', 'Team call.webm', new Date(T - 86400e3 * 5).toISOString(), 'assembly', [['A', 0, 12, 'Short update from everyone, then the budget.']], ['Speaker A'])
    ];
    for (const e of old) { e.seconds = e.seconds || 600; await S.archive.applyRemote(e); }
  }, T);
  await pg.click('.nav-item[data-view="archive"] >> visible=true');
  await pg.waitForTimeout(700);
  const convo = { T, segs: [
    ['A', 0, 8.4, "Okay, let's start with the launch date. Are we still on track for the fifteenth?"],
    ['B', 8.4, 17.9, 'Mostly. The app is ready, the website needs two more days.'],
    ['A', 17.9, 24.6, 'Then we keep the fifteenth and move the newsletter to the sixteenth.'],
    ['B', 24.6, 31.2, "Fine. I'll tell the printer and update the plan today."],
  ] };
  const listTop = await yOf('#archive-list') - 260;
  let inserted = false;
  await frames('archive', 5.4, async t => {
    await scrollTo(Math.round(ease(t / 1.2) * listTop));
    if (!inserted && t >= 1.6) {
      inserted = true;
      await pg.evaluate(async ({ T, segs, t0 }) => {
        const S = window.Unisono; const d = new Date(T);
        const pad = n => String(n).padStart(2, '0');
        const entry = S.archiveCore.entryFromProject({ format: 'unisono', version: 1,
          fileName: `R1 ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 14-38.webm`, provider: 'elevenlabs', createdAt: d.toISOString(),
          speakers: [{ id: 'A', name: 'Speaker A' }, { id: 'B', name: 'Speaker B' }],
          segments: segs.map(([speaker, start, end, text]) => ({ speaker, start, end, text })),
          markers: [{ time: 17.9, label: 'Marker (R1)', kind: 'mark' }], tasks: [], project: null }, { id: 'ar-r1' });
        delete entry.hasAudio;
        await S.archive.applyRemote(entry);
        const li = [...document.querySelectorAll('#archive-list .archive-row')].find(r => r.textContent.includes('R1 '));
        const h = li.offsetHeight; li.style.overflow = 'hidden';
        const a1 = li.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
        const a2 = li.animate([{ backgroundColor: 'rgba(244,241,236,.10)' }, { backgroundColor: 'rgba(244,241,236,.10)', offset: .5 }, { backgroundColor: 'rgba(244,241,236,0)' }], { duration: 3200 });
        a1.__t0 = a2.__t0 = t0;
      }, { ...convo, t0: t * 1000 });
    }
    await holdAnimations(t * 1000);
  });
  await pg.evaluate(() => { for (const a of document.getAnimations()) a.finish(); });
  await pg.screenshot({ path: path.join(OUT, 'web-archive-end.png') });
  await pg.evaluate(() => [...document.querySelectorAll('#archive-list .archive-row')].find(r => r.textContent.includes('R1 ')).querySelector('.archive-open').click());
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: path.join(OUT, 'web-transcript.png') });
}
await b.close(); srv.close();
