// Builds the game for large.mjs and hosted.mjs: with a broker on this computer, and with two things the page of the host can ask for: larger snapshots, and players that stay near the surface and don't sink.
//   node tools/assess/padded.mjs <folder of the game> <folder for the build> [port of the broker]
// Any version can be built, so a fault can be tried before and after its fix. Never publish such a build.
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [root, out, port = '9077'] = process.argv.slice(2), at = path.resolve(root), { build } = await import(pathToFileURL(path.join(at, 'node_modules/vite/dist/node/index.js')));
Object.assign(process.env, { VITE_PEER_HOST: 'localhost', VITE_PEER_PORT: port, VITE_PEER_SECURE: 'false' }); process.chdir(at);
const PAD = `
{ let size = 0, keep = false; globalThis.addEventListener?.('message', (e) => { if (e.data && typeof e.data === 'object' && ('pad' in e.data || e.data.keep)) { size = e.data.pad ?? size; keep ||= !!e.data.keep; e.stopImmediatePropagation(); } });
  const was = Game.prototype.snapshotFor; Game.prototype.snapshotFor = function (id) { if (keep) for (const b of this.subs.values()) if (!b.bot && b.alive) { b.orderY = -12; b.hull = 100; } const s = was.call(this, id); const n = Math.floor(performance.now() / 250); if (size) s.pad = { n, size, text: (n + ' "ü漢🌊\\\\ ').repeat(size / 16 | 0) }; return s; }; }`;
const plugin = { name: 'pad', transform: (code, id) => (id.replaceAll('\\', '/').endsWith('/src/sim/game.js') ? code + PAD : null) };
await build({ root: at, logLevel: 'error', plugins: [plugin], worker: { format: 'es', plugins: () => [plugin] }, build: { outDir: path.resolve(process.env.INIT_CWD ?? '', out), emptyOutDir: true } });
