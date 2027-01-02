// Makes docs/interface-study/controls.md from the list of keys, and the page "Findings and advice" from the documents: node design/interface/shell/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { CONTEXTS, clashes } from '../shared/bindings.js';
const D = new URL('../../../docs/interface-study/', import.meta.url), cell = (t) => (t || '').replace(/\|/g, '\\|');
const rows = Object.values(CONTEXTS).flatMap((c) => c.list), moved = rows.filter(([, , t, p]) => t && t !== p).length, bad = Object.keys(CONTEXTS).filter((c) => clashes(c).length);
writeFileSync(new URL('controls.md', D), `# Controls, today and proposed

Every control of the game, and a proposal with one set of ideas for all vehicles. **No live key has been changed.** This file is made from \`design/interface/shared/bindings.js\`: change the list and run \`node design/interface/shell/build.mjs\`.

## What is wrong today

| Fault | Example |
| --- | --- |
| One key, different meanings | E brings you back to the submarine, but in the jet it is the jammer. F is sonar, but in the jet flares, and while watching "follow". H is the towed array, and while watching it hides everything. L aims on the map, and is wanted for lights |
| One action, different keys | Defending yourself is 3 in the submarine, F in the jet and automatic in the helicopter. Stepping to the next target is X, or the arrows while watching |
| The mouse changes its meaning | The wheel zooms the map, except while placing a Deep SLBM, when it sets the depth. The right button takes a target off a plan, but sends a followed torpedo elsewhere |
| Can lose something by accident | A second press of H while the array comes in cuts it loose. Ctrl with W closes the browser tab |
| Hard to find | Shift 2, Shift U, Shift K, Z, holding 7, and Shift with the hatch plan are only in the long list of the pause menu |
| No key | The repair box, and settings outside a match |
| Can't be changed | Nothing can, which also shuts out other keyboards and players who need other keys |

## The ideas behind the proposal

1. **W, S, A, D, Space, C** move, and mean faster, slower, left, right, up, down in everything that moves, on foot too.
2. **1** is the main weapon, **2** the second, **3 defends you**, **4** to **9** are special, in every vehicle. Shift with a weapon is its other way of working, usually "by itself".
3. **F** is a sensor, **Q** the way of moving or shooting, **X** next target, **T** lock this, **V** ride along, **E** step in, step out, back to your boat, **M** map, **L** light, **O** the board of the vehicle.
4. **Esc** always goes one step back, and **right click** always undoes on the map.
5. Familiar keys stay. ${moved} of ${rows.filter((q) => q[2]).length} existing entries change.
6. Every context has its own list. The same key may be used in two contexts, never twice in one, and never against the keys that work everywhere. The settings screen of direction C shows such conflicts in red.

Checked by script: ${bad.length ? `conflicts left in ${bad.join(', ')}` : 'no conflicts in any context'}. Keys that the browser takes for itself (Ctrl with W, T or N) are not used.

## Changes that players will notice

| Where | What | Today | Proposed | Why |
| --- | --- | --- | --- | --- |
${Object.values(CONTEXTS).flatMap((c) => c.list.filter(([, , t, p]) => t && t !== p).map(([, a, t, p, w]) => `| ${c.name} | ${cell(a)} | ${cell(t)} | **${cell(p)}** | ${cell(w)} |`)).join('\n')}

For one version after the change, the old key still works and says where the new one is. Whoever wants the old set can choose "Keys as before" in the settings.

## Complete tables

${Object.values(CONTEXTS).map((c) => `### ${c.name}\n\n| What it does | Today | Proposed |\n| --- | --- | --- |\n${c.list.map(([, a, t, p]) => `| ${cell(a)} | ${cell(t) || 'none'} | ${t === p ? cell(p) : `**${cell(p)}**`} |`).join('\n')}`).join('\n\n')}

## For building it

- One table (R12 in the cleanup roadmap): action, context, standard key. Game, buttons, hints, guide and settings all read it.
- Keys are stored by their place on the keyboard (\`KeyboardEvent.code\`) and shown with the letter of the player's own layout.
- Stored settings get a version number (R23), so that later changes don't lose a player's choices.
- Controllers fit in as another column of the same table.
`);
// The few parts of Markdown that the documents use
const md = (t) => { const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\((.+?)\)/g, '$1'); const out = []; let table = null, list = null; const end = () => { if (table) { out.push(`<div class="scroll"><table><thead><tr>${table[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${table.slice(2).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); table = null; } if (list) { out.push(`<${list[0]}>${list[1].map((q) => `<li>${q}</li>`).join('')}</${list[0]}>`); list = null; } };
  for (const l of t.split('\n')) { if (l.startsWith('|')) { if (list) end(); (table ??= []).push(l.slice(1, -1).split('|').map((c) => e(c.trim()))); continue; } const li = l.match(/^(- |\d+\. )(.*)/); if (li) { if (table) end(); (list ??= [li[1] === '- ' ? 'ul' : 'ol', []])[1].push(e(li[2])); continue; } end(); const h = l.match(/^(#+) (.*)/); if (h) out.push(h[1].length < 3 ? `<h2>${e(h[2])}</h2>` : `<h3>${e(h[2])}</h3>`); else if (l.trim()) out.push(`<p>${e(l)}</p>`); } end(); return out.join(''); };
const get = (f) => readFileSync(new URL(f, D), 'utf8'), main = get('README.md').replace(/\| Read \|[\s\S]*?\n\n/, '').replace(/\*\*To try the prototypes[^\n]*\n/, '').replace('# Interface study\n', '# Advice and decisions\n');
writeFileSync(new URL('findings.js', import.meta.url), `// Made by build.mjs from docs/interface-study\nexport const FINDINGS = ${JSON.stringify(md(main) + md(get('audit.md')) + md(get('design-system.md')))};\n`);
