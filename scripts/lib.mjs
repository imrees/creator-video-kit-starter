// Shared helpers for the Creator Video Kit scripts. No dependencies of its own:
// Remotion's packages are loaded from the project folder the scripts are run in.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

export const cwd = process.cwd();

// browser-check.sh writes kit-env.json when it had to fetch Linux libraries for the hidden browser.
export function loadKitEnv(dir = cwd) {
  const f = path.join(dir, 'kit-env.json');
  if (!fs.existsSync(f)) return;
  try {
    const e = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (e.LD_LIBRARY_PATH) process.env.LD_LIBRARY_PATH = [e.LD_LIBRARY_PATH, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  } catch { /* a broken file is the same as no file */ }
}

// Load a package from the project's own node_modules, wherever this script itself sits.
export async function fromProject(name) {
  const require = createRequire(path.join(cwd, 'package.json'));
  let resolved;
  try { resolved = require.resolve(name); }
  catch { fail(`"${name}" is not installed in this folder. Run npm install here first.`, 3); }
  return import(pathToFileURL(resolved).href);
}

export function fail(message, code = 1) { console.error('KIT ' + message); process.exit(code); }

// Every kit script ends with one line that starts with KIT. `done` prints it; `guard` makes sure a crash prints one too.
export function done(tag, data) { console.log(`KIT_${tag} ` + JSON.stringify(data)); }
export function guard(name) {
  const die = (e) => { console.error(`KIT ${name} stopped: ${String((e && e.message) || e).split('\n')[0]}`); process.exit(1); };
  process.on('uncaughtException', die); process.on('unhandledRejection', die);
}

export function args(defaults = {}) {
  const out = {...defaults, _: []};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith('--')) {
      const k = a[i].slice(2);
      const next = a[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true; else { out[k] = next; i++; }
    } else out._.push(a[i]);
  }
  return out;
}

function works(cmd, pre) { try { execFileSync(cmd, [...pre, '-version'], {stdio: 'ignore'}); return true; } catch { return false; } }
let ffCache;
// ffmpeg and ffprobe: the system's if there, otherwise the ones Remotion ships.
export function ff(tool = 'ffmpeg') {
  ffCache ??= {};
  if (ffCache[tool]) return ffCache[tool];
  if (works(tool, [])) return (ffCache[tool] = [tool, []]);
  if (works('npx', ['remotion', tool])) return (ffCache[tool] = ['npx', ['remotion', tool]]);
  fail(`${tool} was not found, and Remotion's own copy did not answer. Install Remotion in this folder first.`, 3);
}
export function run(tool, a, opts = {}) {
  const [cmd, pre] = ff(tool);
  const r = spawnSync(cmd, [...pre, ...a], {encoding: opts.encoding ?? 'utf8', maxBuffer: 1 << 30, ...opts});
  if (r.status !== 0 && !opts.allowFail) fail(`${tool} failed: ${String(r.stderr || '').trim().split('\n').slice(-3).join(' | ')}`);
  return r;
}
export function probe(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=index,codec_type,codec_name,start_time,nb_frames,r_frame_rate,width,height,sample_rate,channels', '-of', 'json', file]);
  return JSON.parse(r.stdout);
}

// Remotion's hidden browser. The file is called "chrome-headless-shell" on most systems and "headless_shell" on
// Linux arm64. Match the whole name: files such as LICENSE.headless_shell sit beside it.
const BROWSER_NAMES = new Set(['chrome-headless-shell', 'headless_shell', 'chrome-headless-shell.exe', 'headless_shell.exe']);
function isProgram(p) {
  try { const st = fs.statSync(p); if (!st.isFile()) return false; if (process.platform === 'win32') return true; fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; }
}
export function findBrowser(dir = cwd) {
  if (process.env.CHROME_PATH && isProgram(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const root = path.join(dir, 'node_modules/.remotion/chrome-headless-shell');
  if (fs.existsSync(root)) {
    const hits = fs.readdirSync(root, {recursive: true}).map((p) => path.join(root, String(p)))
      .filter((p) => BROWSER_NAMES.has(path.basename(p)) && isProgram(p));
    if (hits.length) return hits.sort((a, b) => a.length - b.length)[0];
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']) if (isProgram(p)) return p;
  return null;
}

// A fingerprint of everything the video is built from, so a changed source never reuses old pieces.
export function sourceHash(dirs = ['src', 'public'], extra = '') {
  const h = crypto.createHash('sha1'); h.update(extra);
  const seen = new Set();
  const walk = (d) => {
    let real; try { real = fs.realpathSync(d); } catch { return; }
    if (seen.has(real)) return; seen.add(real);
    for (const name of fs.readdirSync(d).sort()) {
      if (name === 'node_modules' || name === '.git') continue;
      const p = path.join(d, name);
      let st; try { st = fs.statSync(p); } catch { continue; }   // statSync follows links: a linked folder is walked, a linked file is measured
      if (st.isDirectory()) walk(p); else h.update(`${p}:${st.size}:${Math.round(st.mtimeMs)};`);
    }
  };
  dirs.forEach((d) => fs.existsSync(d) && walk(d));
  return h.digest('hex').slice(0, 16);
}

// Bundle once per source state; later steps and later runs reuse it.
export async function ensureBundle(entry, workDir) {
  const {bundle} = await fromProject('@remotion/bundler');
  const hash = sourceHash(['src', 'public'], entry);
  const dir = path.join(workDir, 'bundle');
  const mark = path.join(workDir, 'bundle.hash');
  if (fs.existsSync(dir) && fs.existsSync(mark) && fs.readFileSync(mark, 'utf8') === hash) return {serveUrl: dir, hash, fresh: false};
  fs.rmSync(dir, {recursive: true, force: true}); fs.mkdirSync(workDir, {recursive: true});
  await bundle({entryPoint: path.resolve(entry), outDir: dir});
  fs.writeFileSync(mark, hash);
  return {serveUrl: dir, hash, fresh: true};
}
