// Pictures of the outside as somebody sees it who walks on deck, in the sail or on the bridge, in a real match at the surface. Works without a graphics card (a picture takes some seconds):
//   EYE="name=x,z,yaw,pitch[,deck|grate|bridge[,height of the feet]] name=..." OPEN=fore,aft,sail,door node tools/boat/aboard.mjs tools/boat/eye.mjs <folder> --size 1600x900
//   A view inside: name=x,z,yaw,pitch,in,2.9,aft:0.6 stands on that floor, with the lower hatch of that way so far open (0 shut, 0.3 unlocked, 1 open)
// Metres of the boat: x starboard, z aft. yaw 0 looks to the bow, 1.57 to starboard, 3.14 to the stern; pitch below 0 looks down. OPEN: these hatches stand open. STAGE=30: a depth in metres instead of the surface. SPEED=9: metres a second
const views = (process.env.EYE ?? 'deck=0.8,-33,3.1,-0.05').split(/\s+/).filter(Boolean).map((v) => { const [name, q] = v.split('='), [x, z, yaw = 0, pitch = 0, where = 'deck', y, lid] = q.split(','); return { name, x: +x, z: +z, yaw: +yaw, pitch: +pitch, where, y: y === undefined ? null : +y, lid: lid?.split(':') }; });
const open = (process.env.OPEN ?? '').split(',').filter(Boolean).flatMap((k) => (k === 'door' ? ['door.sail'] : [`hatch.${k}.top`]));
export default async ({ page, shoot, run }) => {
  const press = (id) => page.evaluate((id) => { const b = document.querySelector(id); b?.click(); return !!b; }, id); // not by mouse: a slow picture never holds still for it
  await press('#alone'); await run(0.5); await press('#all'); await press('#solo');
  await page.waitForFunction(() => window.game.interp.latest?.me?.alive && window.game.stage.objects.get('me')?.visible, null, { timeout: 120000 }); await run(1);
  await page.evaluate(([d, speed]) => { window.game.stage.setQuality('high'); if (speed) { // somewhere with half a kilometre of deep sea ahead, or it runs aground while the pictures are made
      const t = window.game.stage.terrain; let best = null; for (let i = 0; i < 400; i++) { const x = (Math.random() - 0.5) * 1800, z = (Math.random() - 0.5) * 1800, h = Math.random() * 6.28; let top = -999; for (let f = -100; f < 700; f += 50) for (const k of [-150, 0, 150]) top = Math.max(top, t.heightAt(x + Math.sin(h) * f + Math.cos(h) * k, z - Math.cos(h) * f + Math.sin(h) * k)); if (!best || top < best.top) best = { top, at: [x, z, h] }; }
      window.game.session.worker.postMessage({ stage: { at: best.at } }); }
    const keep = () => window.game.session.worker.postMessage({ stage: { depth: d, speed, whole: 100 } }); keep(); setInterval(keep, 200); /* the others in the match go on shooting, and open hatches let the sea in */ window.aboard.enter(true); const s = window.aboard.ship; if (s.who.post) s.use(); }, [+(process.env.STAGE ?? 4.7), process.env.SPEED ? +process.env.SPEED : undefined]); await run(3);
  const ids = await page.evaluate((open) => { const h = window.aboard.ship.deck.hatches; window.stuck = setInterval(() => h.tell({ stuck: Object.fromEntries(open.map((id) => [id, 'gone'])) }), 5); return [...h.list.keys()]; }, open); for (const id of open) if (!ids.includes(id)) console.log('there is no hatch', id, 'only', ids.join(' '));
  for (const v of views) {
    const put = () => page.evaluate((v) => { const d = window.aboard.ship.deck, t = d.top, L = t.shape; window.clearInterval(window.held); const set = () => { if (v.lid) { const h = d.hatches.get(`hatch.${v.lid[0]}.low`); h.v = h.want = +v.lid[1]; } if (v.where === 'in') { const w = window.aboard.ship.who; t.where = null; w.at = [v.x, v.y ?? 2.9, v.z]; w.yaw = v.yaw; w.pitch = v.pitch; return; } t.where = v.where; t.going = null; t.trunk = v.where === 'ladder' ? 'sail' : null; t.at = [v.x, v.y ?? (v.where === 'grate' ? 7.95 : v.where === 'bridge' ? 12.28 : L.heightAt(v.x, v.z)), v.z]; t.yaw = window.aboard.ship.who.yaw = v.yaw; t.pitch = window.aboard.ship.who.pitch = v.pitch; }; set(); window.held = setInterval(set, 2); }, v);
    await put(); await run(1.2); await shoot(v.name);
  }
  console.log('shader programs', await page.evaluate(() => window.game.stage.renderer.info.programs.length));
};
