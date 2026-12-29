// The same again and again: whatever is left over after each round shows as a line that keeps climbing. opts.cycle: which; opts.rounds; opts.quick: nothing is drawn but the last pictures of each round
const { stage } = game, R = stage.renderer, P = __perf, real = performance.now.bind(performance), rows = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fight = async (o, seconds, step = 50) => { const b = bench.takeOver(game, o), draw = stage.render; stage.render = () => {}; for (let n = 0; b.time < seconds; n++) { b.next(undefined, step); if (n % 40 === 0) { stage.render = draw; b.next(undefined, 17); stage.render = () => {}; await sleep(0); } } stage.render = draw; b.next(undefined, 17); b.stop(); };
const CYCLES = {
  match: () => fight({ show: 'hyper' }, 12), weapons: () => fight({ show: null }, 34), carrier: () => fight({ show: 'carrierfight' }, 45), blasts: () => fight({ show: 'torpedoes' }, 20),
  maps: async () => { for (const map of ['small', 'medium', 'large']) await fight({ show: 'hyper', map }, 3); },
  guide: async () => { for (const id of ['sub', 'carrier', 'destroyer', 'cargo', 'jet', 'heli', 'plane', 'orbital', 'slbm', 'torpedo', 'mine', 'whale']) { game.guide.open(id); for (let i = 0; i < 6; i++) { game.frame(performance.now() + i * 50); await sleep(0); } } game.guide.close(); },
};
const tidy = async () => { for (let i = 0; i < 3; i++) { gc(); await sleep(60); } }, count = (o) => { let n = 0; o.traverse(() => n++); return n; };
const row = async (i) => { await tidy(); const m = P.memory(); rows.push({ i, at: Math.round(real()), heap: performance.memory.usedJSHeapSize, card: m.total, textures: m.textures + m.targets, buffers: m.buffers, geometries: R.info.memory.geometries, pictures: R.info.memory.textures, programs: R.info.programs.length, objects: count(stage.scene), nodes: document.getElementsByTagName('*').length, things: stage.objects.size }); };
game.pauseLoop(); const run = CYCLES[opts.cycle]; if (!run) throw new Error(`No round called ${opts.cycle}. There are: ${Object.keys(CYCLES).join(' ')}`);
for (let i = 0; i < (opts.rounds ?? 8); i++) { await run(i); await row(i); if (opts.say) log(`round ${i + 1} of ${opts.rounds}`); } return rows;
