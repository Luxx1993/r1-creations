// Android Start tab (re-render): the R1 note slides in at the top of "Recent dictations". Dark, English.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/usr/lib/node_modules/')('playwright');
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const FPS = 25, OUT = process.argv[2] || 'out';
fs.rmSync(OUT + '/frames', { recursive: true, force: true }); fs.mkdirSync(OUT + '/frames', { recursive: true });
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await pg.goto('file://' + process.cwd() + '/start.html'); await pg.evaluate(() => document.fonts.ready);
await pg.evaluate(() => setup({ dark: true, en: true, stage: true, stats: ['1,284', '312', '4'], items: [
  { text: 'Reminder: send the revised floor plan to Anna before Friday and ask about the parking spaces.', ago: '3 h ago' },
  { text: 'Ideas for the newsletter: shorter intro, one photo per story, the event dates at the top.', ago: '18 Dec 2026' } ] }));
await pg.screenshot({ path: OUT + '/android-still.png' });
let inserted = false;
const n = Math.round(4.5 * FPS);
for (let i = 0; i < n; i++) {
  const t = i / FPS;
  if (!inserted && t >= 1.2) {
    inserted = true;
    await pg.evaluate(t0 => {
      const li = addItem({ text: 'Note for tomorrow: call the printer about the flyers, move the team call to Thursday at 10 and ask Sam for the budget numbers.', ago: 'just now' });
      const h = li.offsetHeight;
      const a1 = li.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
      const a2 = li.animate([{ backgroundColor: 'rgba(242,238,232,.08)' }, { backgroundColor: 'rgba(242,238,232,.08)', offset: .5 }, { backgroundColor: 'rgba(242,238,232,0)' }], { duration: 3000 });
      a1.__t0 = a2.__t0 = t0;
    }, t * 1000);
  }
  await pg.evaluate(ms => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = Math.min(ms - (a.__t0 || 0), a.effect.getComputedTiming().endTime); } }, t * 1000);
  await pg.screenshot({ path: `${OUT}/frames/${String(i).padStart(4, '0')}.png` });
}
await pg.screenshot({ path: OUT + '/android-end.png' });
await b.close();
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', OUT + '/frames/%04d.png', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT + '/android-note.mp4']);
console.log('frames', n);
