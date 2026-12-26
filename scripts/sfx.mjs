// Creator Video Kit: one set of small sounds per channel, so every video sounds like the same person made it.
//
//   node kit/sfx.mjs                                   puts the set into public/sfx: the channel's own sounds from
//                                                      Brand/sfx where they exist, the kit's plain ones for the rest
//   node kit/sfx.mjs save --job pop --file "<sound>" --source "Envato: Soft Pop" --licence "project licence"
//                                                      makes a sound the channel's own (trimmed, one level, locked)
//   node kit/sfx.mjs list                              which of the twelve are the channel's own
//
// Twelve jobs, one sound each, the same in every video:
//   whoosh  a card or a change of layout      click    a press on a button        rise   before a reveal
//   pop     something appears                 delete   something is thrown away   thud   a number or a total lands
//   tick    a point, a counter                success  it worked                  write  handwriting, typing on a card
//   clock   a wait, a countdown               wrong    it did not                 close  the closing card
//
// A set is chosen once and then left alone. `save` refuses to replace a sound unless you add --replace, which needs the
// user's word. Options: --brand "<Creator Kit/Brand>"  --out public/sfx
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('sfx');
const o = args({out: 'public/sfx', brand: path.join(os.homedir(), 'Documents/Creator Kit/Brand')});
const S = 48000, noise = (color, seed) => `anoisesrc=color=${color}:amplitude=0.9:seed=${seed}:r=${S}`, tone = (e) => `aevalsrc='${e}':s=${S}`;
const KIT = { // [input, filter, seconds]
  whoosh: [noise('pink', 7), "highpass=f=300,lowpass=f=5200,volume='0.9*pow(sin(PI*t/0.42),2)':eval=frame,afade=t=out:st=0.32:d=0.1", 0.42],
  pop: [tone('0.8*sin(2*PI*(520*t-900*t*t))*exp(-28*t)'), 'lowpass=f=3000', 0.16],
  tick: ['sine=frequency=2100', "volume='exp(-90*t)':eval=frame,highpass=f=900", 0.06],
  click: [tone('0.7*sin(2*PI*1500*t)*exp(-160*t)+0.5*sin(2*PI*900*(t-0.055))*exp(-150*(t-0.055))*gte(t,0.055)'), 'highpass=f=400', 0.13],
  delete: [tone('0.6*sin(2*PI*(420*t-560*t*t))*exp(-9*t)'), 'lowpass=f=1800,afade=t=out:st=0.24:d=0.06', 0.3],
  success: [tone('0.42*sin(2*PI*660*t)*exp(-9*t)+0.42*sin(2*PI*990*(t-0.11))*exp(-7*(t-0.11))*gte(t,0.11)'), 'lowpass=f=4200', 0.55],
  wrong: [tone('0.5*sin(2*PI*196*t)*exp(-9*t)+0.5*sin(2*PI*156*(t-0.14))*exp(-8*(t-0.14))*gte(t,0.14)'), 'lowpass=f=1400', 0.5],
  rise: [tone('0.35*sin(2*PI*(220*t+260*t*t))*min(1\\,t/0.5)'), 'afade=t=out:st=0.62:d=0.08,lowpass=f=4000', 0.7],
  thud: [tone('0.95*sin(2*PI*(95*t-70*t*t))*exp(-16*t)'), 'lowpass=f=700', 0.3],
  write: [noise('white', 11), "highpass=f=1800,lowpass=f=6500,volume='0.35*pow(abs(sin(PI*t*7.5)),1.6)*(0.7+0.3*sin(2*PI*t*2.3))':eval=frame,afade=t=out:st=0.7:d=0.1", 0.8],
  clock: [tone('0.6*sin(2*PI*1900*t)*exp(-140*t)+0.5*sin(2*PI*1400*(t-0.5))*exp(-140*(t-0.5))*gte(t,0.5)'), 'highpass=f=700', 1.0],
  close: [tone('0.3*sin(2*PI*330*t)*exp(-2.6*t)+0.24*sin(2*PI*495*t)*exp(-3*t)+0.18*sin(2*PI*660*t)*exp(-3.6*t)'), 'afade=t=in:d=0.02,lowpass=f=3200,afade=t=out:st=1.2:d=0.2', 1.4],
};
const jobs = Object.keys(KIT), dir = path.join(String(o.brand), 'sfx'), book = path.join(dir, 'set.json');
const set = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : {};
const own = (j) => set[j] && fs.existsSync(path.join(dir, set[j].file)) ? path.join(dir, set[j].file) : null;
const cmd = o._[0] ?? 'make';

if (cmd === 'list') done('SFX', {status: 'ok', set: Object.fromEntries(jobs.map((j) => [j, own(j) ? {own: set[j].file, source: set[j].source} : 'the kit\'s plain sound']))});
else if (cmd === 'save') {
  if (!jobs.includes(String(o.job))) fail('--job must be one of: ' + jobs.join(', '), 2);
  if (!o.file || !fs.existsSync(String(o.file))) fail('give the sound: --file "<path>"', 2);
  if (!o.source || !o.licence) fail('say where it came from: --source "..." --licence "..."', 2);
  if (own(o.job) && !o.replace) fail(`the channel already has its own "${o.job}". Its sounds stay the same in every video; only the user can change one (then add --replace).`, 2);
  fs.mkdirSync(dir, {recursive: true});
  // no silence before it (a sound must land on its frame), two seconds at most, every sound at the same peak
  const file = `${o.job}.wav`, tmp = path.join(dir, `.${o.job}.wav`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', String(o.file), '-t', '4', '-vn', '-af', 'silenceremove=start_periods=1:start_threshold=-42dB,atrim=0:2,afade=t=out:st=1.9:d=0.1', '-ar', String(S), '-ac', '2', tmp]);
  const m = String(run('ffmpeg', ['-hide_banner', '-nostats', '-i', tmp, '-af', 'volumedetect', '-f', 'null', '-'], {allowFail: true}).stderr).match(/max_volume: (-?[\d.]+) dB/);
  if (!m) { fs.rmSync(tmp, {force: true}); fail('this file has no sound in it', 2); }
  run('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-af', `volume=${(-3 - Number(m[1])).toFixed(2)}dB`, path.join(dir, file)]); fs.rmSync(tmp, {force: true});
  set[o.job] = {file, source: String(o.source), licence: String(o.licence), saved: new Date().toISOString().slice(0, 10)};
  fs.writeFileSync(book, JSON.stringify(set, null, 2));
  done('SFX', {status: 'ok', job: o.job, file: path.join(dir, file), seconds: Number(Number(probe(path.join(dir, file)).format.duration).toFixed(2)), left_plain: jobs.filter((j) => !own(j)), say: 'saved as the channel\'s own sound for this job'});
} else {
  fs.mkdirSync(o.out, {recursive: true}); const mine = [];
  for (const j of jobs) {
    const to = path.join(o.out, j + '.wav'), have = own(j);
    if (have) { fs.copyFileSync(have, to); mine.push(j); continue; }
    const [input, filter, seconds] = KIT[j];
    run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', input, '-t', String(seconds), '-af', filter + ',alimiter=limit=0.7', '-ar', String(S), '-ac', '2', to]);
  }
  done('SFX', {status: 'ok', folder: o.out, sounds: jobs, channel_own: mine, say: `twelve sounds are in ${o.out}, ${mine.length ? mine.length + ' of them the channel\'s own' : 'all of them the kit\'s plain ones'}: keep each one quiet (volume 0.3 to 0.5) and use one per event`});
}
