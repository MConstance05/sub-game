// The walk as one web page that loads nothing else, to be opened on a computer without the project.
//   node tools/boat/page.mjs [--out .perf/walk-page/index.html]
// Everything is inside: code, lettering, people. It is a page for reviewing, never part of the public game, whose build knows nothing of it.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const i = process.argv.indexOf('--out'), file = path.resolve(i < 0 ? '.perf/walk-page/index.html' : process.argv[i + 1]), from = path.resolve('src/dev/walk/index.html');
const { output } = await build({ configFile: false, base: './', logLevel: 'warn', publicDir: false, build: { write: false, target: 'es2022', assetsInlineLimit: () => true, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 9000, rollupOptions: { input: from, output: { codeSplitting: false } } } });
const js = output.filter((o) => o.type === 'chunk'), css = output.filter((o) => o.fileName.endsWith('.css')), html = output.find((o) => o.fileName.endsWith('.html')), rest = output.filter((o) => !js.includes(o) && !css.includes(o) && o !== html);
if (js.length !== 1 || rest.length) throw new Error(`Not one page: ${output.map((o) => o.fileName).join(', ')}`);
const page = String(html.source).replace(/<script[^>]*src=[^>]*><\/script>/g, '').replace(/<link[^>]*rel="stylesheet"[^>]*>/g, () => `<style>${css.map((c) => c.source).join('\n')}</style>`).replace('</body>', () => `<script type="module">${js[0].code.replace(/<\/script/g, '<\\/script').replace(/<!--/g, '<\\!--')}</script></body>`);
fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, page); console.log(`${file}  ${(page.length / 1e6).toFixed(2)} MB`);
