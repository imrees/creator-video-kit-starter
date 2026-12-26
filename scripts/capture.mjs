// Creator Video Kit: takes a public web page into a video project, in a hidden browser.
// Nothing on the user's screen is recorded.
//
//   node kit/capture.mjs plan.json shots    -> sharp stills of each section, plus where things sit on them
//   node kit/capture.mjs plan.json probe    -> one small still per moving segment, to frame it
//   node kit/capture.mjs plan.json          -> records the moving segments frame by frame, one MP4 each
//
// "shots" are the main road: a section of the page as one tall, sharp picture (2 or 3 times screen size), which the
// video then moves a camera over, at 60 frames a second, with a pointer drawn on top. Zooms stay sharp, the scroll is
// as smooth as the camera move, and it takes seconds. Use "segments" only for parts of a page that really move
// (a background video, an animated chart): those are filmed frame by frame.
//
// plan.json:
// {
//   "url": "https://example.com/", "width": 1440, "height": 900, "scale": 2, "out": "public",
//   "hide": [".chat-widget"],
//   "shots": [
//     {"name": "hero", "from": 0, "height": 900, "scale": 3, "targets": ["Get started", "Watch demo"]},
//     {"name": "pricing", "find": "Simple pricing", "from": -80, "height": 1100, "click": "Yearly", "targets": ["$19", "Start free"]}
//   ],
//   "segments": [{"name": "chart", "find": "Live numbers", "from": -60, "to": 200, "seconds": 5}]
// }
// "find" is the start of a heading or line on the page; "from" is pixels from its top (without "find", from the top
// of the page). "targets" are words on the page, from anywhere in a line (a button, a price, a phrase inside a
// paragraph): shots.json then gives the box of those words, and each line of them under "lines", so a pointer, a
// marker or a zoom lands exactly. "click" presses a tab
// or toggle with exactly that text first; anything inside a form is refused.
// Run it in the project folder (it needs puppeteer-core and the browser from `npx remotion browser ensure`).
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {done, findBrowser, fromProject, guard, loadKitEnv} from './lib.mjs';

guard('capture');

const planPath = process.argv[2], mode = process.argv[3] ?? 'record';
if (!planPath || !['shots', 'probe', 'record'].includes(mode)) { console.error('usage: node kit/capture.mjs plan.json [shots|probe]'); process.exit(2); }
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const W = plan.width ?? 1440, H = plan.height ?? 900, DPR = plan.scale ?? 2, FPS = plan.fps ?? 30;
const OUT = plan.out ?? 'public';
if (!/^https?:\/\//.test(plan.url ?? '') && !process.env.CAPTURE_ALLOW_FILE) { console.error('plan.url must be an http(s) link'); process.exit(2); }
const items = mode === 'shots' ? plan.shots : plan.segments;
if (!Array.isArray(items) || items.length === 0) { console.error(`plan.${mode === 'shots' ? 'shots' : 'segments'} is empty`); process.exit(2); }
for (const s of items) if (!/^[a-z0-9][a-z0-9-]*$/.test(s.name ?? '')) { console.error(`name "${s.name}" must be lower-case letters, digits and hyphens`); process.exit(2); }

loadKitEnv();
const exe = findBrowser();
if (!exe) { console.error('No browser found. Run `npx remotion browser ensure` in this folder, then `bash kit/browser-check.sh`.'); process.exit(3); }
const puppeteer = (await fromProject('puppeteer-core')).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const browser = await puppeteer.launch({
  executablePath: exe, headless: true, defaultViewport: {width: W, height: H, deviceScaleFactor: DPR},
  args: ['--hide-scrollbars', ...(process.platform === 'linux' || process.env.CAPTURE_NO_SANDBOX ? ['--no-sandbox'] : [])],
});
try {
  const page = await browser.newPage();
  await page.goto(plan.url, {waitUntil: 'networkidle2', timeout: 90000});
  const hide = ['[class*="cookie" i]', '[id*="cookie" i]', '[class*="consent" i]', '[id*="consent" i]', 'iframe[title*="chat" i]', ...(plan.hide ?? [])];
  await page.addStyleTag({content: `html{scroll-behavior:auto!important} ${hide.join(',')}{display:none!important}`});

  // Scroll through once so lazy content loads and scroll-in effects have run, then return to the top.
  const sweep = async (a, b) => { for (let y = a; y < b; y += 400) { await page.evaluate((v) => scrollTo(0, v), y); await sleep(110); } };
  let docH = await page.evaluate(() => document.documentElement.scrollHeight);
  await sweep(0, docH); await page.evaluate(() => scrollTo(0, 0)); await sleep(1200);

  const anchorY = (text) => page.evaluate((t) => {
    const els = [...document.querySelectorAll('h1,h2,h3,h4,p,span,a,button,div,section')];
    const el = els.find((e) => e.children.length < 3 && e.textContent.trim().toLowerCase().startsWith(t.toLowerCase()) && e.getBoundingClientRect().height > 0);
    return el ? Math.round(el.getBoundingClientRect().top + scrollY) : null;
  }, text);
  const clickText = async (text) => {
    const ok = await page.evaluate((t) => {
      const els = [...document.querySelectorAll('a,button,[role="button"],[role="tab"],summary,label')];
      const el = els.find((e) => e.textContent.trim().toLowerCase() === t.toLowerCase() && e.getBoundingClientRect().height > 0);
      if (!el) return false;
      if (el.closest('form')) return 'form';
      if (el.tagName === 'A' && el.getAttribute('href') && !el.getAttribute('href').startsWith('#')) return 'link';
      el.click(); return true;
    }, text);
    if (ok === 'form') throw new Error(`"${text}" sits in a form: not clicked`);
    if (ok === 'link') throw new Error(`"${text}" is a link to another page: not clicked`);
    if (!ok) throw new Error(`nothing to click with the text "${text}"`);
    await sleep(900);
  };
  const report = [];

  if (mode === 'shots') {
    // Menus that stick to the top of the window would be stamped across a tall picture: let them sit in the page instead.
    await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { const p = getComputedStyle(e).position; if (p === 'fixed') e.style.setProperty('position', 'absolute', 'important'); else if (p === 'sticky') e.style.setProperty('position', 'relative', 'important'); } });
    const dir = path.join(OUT, 'shots'); fs.mkdirSync(dir, {recursive: true});
    for (const s of plan.shots) {
      try { if (s.click) await clickText(s.click); } catch (e) { report.push({name: s.name, error: e.message}); continue; }
      let base = 0;
      if (s.find) { base = await anchorY(s.find); if (base === null) { report.push({name: s.name, error: `text not found: "${s.find}"`}); continue; } }
      const scale = s.scale ?? DPR;
      await page.setViewport({width: W, height: H, deviceScaleFactor: scale}); await sleep(250);
      docH = await page.evaluate(() => document.documentElement.scrollHeight);
      const top = Math.max(0, Math.min(docH - 50, Math.round(base + (s.from ?? 0))));
      let height = Math.min(Math.round(s.height ?? H), docH - top);
      const cap = Math.floor(16000 / scale); let note;
      if (height > cap) { note = `cut to ${cap} px: a picture this sharp cannot be taller. Split the section into two shots.`; height = cap; }
      await sweep(top, top + height); await page.evaluate((v) => scrollTo(0, v), top); await sleep(700);
      const file = path.join(dir, `${s.name}.jpg`);
      await page.screenshot({path: file, type: 'jpeg', quality: 92, captureBeyondViewport: true, clip: {x: 0, y: top, width: W, height}});
      // Where the words themselves sit, line by line. A phrase in the middle of a paragraph has no element of its own,
      // so the box of an element is the wrong box: measure the text.
      const targets = await page.evaluate((list, top, height) => list.map((t) => {
        const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(t.trim().split(/\s+/).map(esc).join('\\s+'), 'i');
        const inShot = (r) => r.width > 0 && r.height > 0 && r.top + scrollY >= top - 2 && r.bottom + scrollY <= top + height + 2;
        // The smallest element whose own text holds the phrase.
        let host = null;
        for (const e of document.querySelectorAll('body *')) {
          if (e.closest('script,style,noscript')) continue;
          if (!re.test(e.textContent)) continue;
          const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) continue;
          if (r.bottom + scrollY < top - 2 || r.top + scrollY > top + height + 2) continue;
          if (!host || host.contains(e)) host = e;
        }
        if (!host) return {text: t, error: 'not found inside this shot'};
        // Map the match onto the text nodes under that element, and ask the browser for its rectangles.
        const nodes = []; const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let all = '';
        for (let n = w.nextNode(); n; n = w.nextNode()) { nodes.push({n, at: all.length}); all += n.nodeValue; }
        const m = re.exec(all); if (!m) return {text: t, error: 'found, but its text could not be measured'};
        const place = (pos) => { let k = nodes.length - 1; while (k > 0 && nodes[k].at > pos) k--; return [nodes[k].n, pos - nodes[k].at]; };
        const range = document.createRange(); range.setStart(...place(m.index)); range.setEnd(...place(m.index + m[0].length));
        const rects = [...range.getClientRects()].filter(inShot);
        if (!rects.length) return {text: t, error: 'found, but outside this shot'};
        const lines = [];
        for (const r of rects) { // pieces on the same line become one line
          const y = r.top + scrollY - top, L = lines.find((l) => Math.abs(l.y - y) < r.height * 0.6);
          if (L) { const x2 = Math.max(L.x + L.w, r.left + r.width); L.x = Math.min(L.x, r.left); L.w = x2 - L.x; L.h = Math.max(L.h, r.height); }
          else lines.push({x: r.left, y, w: r.width, h: r.height});
        }
        const R = (v) => Math.round(v * 10) / 10;
        lines.forEach((l) => { l.x = R(l.x); l.y = R(l.y); l.w = R(l.w); l.h = R(l.h); });
        const x = Math.min(...lines.map((l) => l.x)), y = Math.min(...lines.map((l) => l.y));
        const box = {x, y, w: R(Math.max(...lines.map((l) => l.x + l.w)) - x), h: R(Math.max(...lines.map((l) => l.y + l.h)) - y)};
        // A button or link whose whole label this is: its box is the thing to point at and press.
        const c = host.closest('a,button,[role="button"],[role="tab"],summary');
        let control = null;
        if (c && c.textContent.trim().length <= m[0].length * 1.3 + 2) { const b = c.getBoundingClientRect(); control = {x: R(b.left), y: R(b.top + scrollY - top), w: R(b.width), h: R(b.height)}; }
        return {text: t, ...(control ?? box), lines, kind: control ? 'control' : 'text'};
      }), s.targets ?? [], top, height);
      report.push({name: s.name, file: `shots/${s.name}.jpg`, width: W, height, scale, page_top: top, targets, ...(note ? {note} : {})});
    }
    fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify(report, null, 1));
    console.log(JSON.stringify({url: plan.url, page_height: docH, shots: report, list: path.join(dir, 'shots.json')}, null, 1));
    const bad = report.filter((r) => r.error).map((r) => `${r.name}: ${r.error}`).concat(report.flatMap((r) => (r.targets ?? []).filter((t) => t.error).map((t) => `${r.name}, "${t.text}": ${t.error}`)));
    done('CAPTURE', {status: bad.length ? 'look' : 'ok', shots: report.filter((r) => r.file).length, list: path.join(dir, 'shots.json'), problems: bad, say: bad.length ? 'fix the plan for what is listed and run it again' : 'now look at every picture before building on it'});
    if (bad.length) process.exitCode = 1;
  } else {
    const dirOut = path.join(OUT, 'rec'); fs.mkdirSync(dirOut, {recursive: true});
    const maxY = async () => (await page.evaluate(() => document.documentElement.scrollHeight)) - H;
    for (const s of plan.segments) {
      try { if (s.click) await clickText(s.click); } catch (e) { report.push({name: s.name, error: e.message}); continue; }
      let base = 0;
      if (s.find) { base = await anchorY(s.find); if (base === null) { report.push({name: s.name, error: `text not found: "${s.find}"`}); continue; } }
      const top = await maxY();
      const clamp = (v) => Math.max(0, Math.min(top, Math.round(v)));
      const a = clamp(base + (s.from ?? 0)), b = clamp(base + (s.to ?? s.from ?? 0));
      const seconds = s.seconds ?? 5, N = Math.max(2, Math.round(seconds * FPS));
      if (mode === 'probe') {
        await page.evaluate((v) => scrollTo(0, v), a); await sleep(700);
        await page.screenshot({path: `${dirOut}/probe_${s.name}.jpg`, type: 'jpeg', quality: 70});
        report.push({name: s.name, anchor: base, from: a, to: b, seconds, still: `${dirOut}/probe_${s.name}.jpg`});
        continue;
      }
      const dir = `${dirOut}/${s.name}`; fs.rmSync(dir, {recursive: true, force: true}); fs.mkdirSync(dir, {recursive: true});
      await page.evaluate((v) => scrollTo(0, v), a); await sleep(500);
      for (let i = 0; i < N; i++) {
        await page.evaluate((v) => scrollTo(0, v), a + (b - a) * ease(i / (N - 1)));
        await page.screenshot({path: `${dir}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88, optimizeForSpeed: true});
      }
      const mp4 = `${dirOut}/${s.name}.mp4`;
      const args = ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', mp4];
      let encoded = false;
      for (const [cmd, pre] of [['ffmpeg', []], ['npx', ['remotion', 'ffmpeg']]]) {
        try { execFileSync(cmd, [...pre, ...args], {stdio: ['ignore', 'ignore', 'pipe']}); encoded = true; break; } catch { /* try the next one */ }
      }
      if (encoded) { fs.rmSync(dir, {recursive: true}); report.push({name: s.name, frames: N, file: mp4}); }
      else report.push({name: s.name, frames: N, frames_dir: dir, note: 'no ffmpeg found: frames kept; use them as an image sequence in Remotion'});
    }
    console.log(JSON.stringify({url: plan.url, size: [W, H], scale: DPR, fps: FPS, page_height: docH, segments: report}, null, 2));
    const bad = report.filter((r) => r.error).map((r) => `${r.name}: ${r.error}`);
    done('CAPTURE', {status: bad.length ? 'look' : 'ok', mode, segments: report.length - bad.length, problems: bad});
    if (bad.length) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
