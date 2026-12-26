// Creator Video Kit: give the disk space back once a video is approved. A project for a short video can take 3 GB.
//
//   node kit/tidy.mjs "<project folder>"          what could go, and how big it is. Nothing is removed.
//   node kit/tidy.mjs "<project folder>" --yes    after the user's yes: removes only that
//
// Only things the kit can make again are ever touched: node_modules, the pieces of old renders, the bundle and the draft.
// The recordings, the plan, the code, the checks and the finished video stay.
import fs from 'node:fs';
import path from 'node:path';
import {args, done, fail, guard} from './lib.mjs';

guard('tidy');
const o = args({}), dir = o._[0] && path.resolve(String(o._[0]));
if (!dir || !fs.existsSync(path.join(dir, 'package.json')) || !fs.existsSync(path.join(dir, 'kit'))) fail('give a project folder made by this kit (it holds package.json and kit/)', 2);
const size = (p) => { const st = fs.lstatSync(p); if (st.isSymbolicLink()) return 0; return st.isDirectory() ? fs.readdirSync(p).reduce((n, f) => n + size(path.join(p, f)), 0) : st.size; };
const out = path.join(dir, 'out'), list = [path.join(dir, 'node_modules')];
if (fs.existsSync(out)) for (const f of fs.readdirSync(out)) if (f.startsWith('.pieces-') || /-draft\.mp4$/i.test(f)) list.push(path.join(out, f));
const found = list.filter((p) => fs.existsSync(p) && !fs.lstatSync(p).isSymbolicLink()).map((p) => ({what: path.relative(dir, p), mb: Math.round(size(p) / 1e6)})), mb = found.reduce((n, f) => n + f.mb, 0);
if (o.yes) for (const f of found) fs.rmSync(path.join(dir, f.what), {recursive: true, force: true});
done('TIDY', {status: 'ok', removed: !!o.yes, found, total_mb: mb, say: o.yes ? `${mb} MB given back. To change this video later, run npm install in the project first.` : found.length ? `offer it once the video is approved: "This project takes ${mb} MB I can make again. Clear it?" Remove it only after a yes.` : 'nothing to clear'});
