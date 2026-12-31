// The last step on the other computer (portable.mjs): puts what was measured into one folder, "results", with nothing in it that names the computer or its user
import fs from 'node:fs';
import path from 'node:path';
import { machine, ROOT } from './lib/env.mjs';

const to = path.join(ROOT, 'results'), from = path.join(ROOT, '.perf/sequence'), m = machine(); fs.mkdirSync(to, { recursive: true });
for (const f of fs.readdirSync(from)) if (/\.(json|log)$/.test(f)) fs.writeFileSync(path.join(to, f), fs.readFileSync(path.join(from, f), 'utf8').replaceAll(ROOT, '.').replaceAll(JSON.stringify(ROOT).slice(1, -1), '.'));
fs.writeFileSync(path.join(to, 'computer.json'), JSON.stringify(m, null, 1)); console.log(`\nFINISHED. Bring back this folder: ${to}\n${m.cpu}, ${m.card?.name ?? 'graphics of the processor'}, ${m.memoryGB} GB`);
