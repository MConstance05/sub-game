// The parts of the lobby that change whenever somebody joins, leaves or gets ready: the crew, and the button at the bottom.
// They are drawn apart from the rest, so that a slider somebody is moving is not taken from under their hand.
import { worthWatching } from '../sim/spectate.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
export const EYE = '<svg class="eye" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/></svg>'; // whoever only watches

export function crewHtml({ players, host }, meId) {
  const seats = players.filter((p) => !p.watch), watchers = players.filter((p) => p.watch), n = seats.length;
  const row = (p) => {
    const [state, cls] = !p.online ? ['Reconnecting', 'away'] : p.id === host ? [p.watch ? 'Host, spectator' : 'Host', ''] : p.watch ? ['Spectator', ''] : p.ready ? ['Ready', 'ready'] : ['Not ready', 'unready'];
    return `<li>${p.watch ? EYE : `<i style="background:${p.color}"></i>`}${esc(p.name)}${p.id === meId ? ' (you)' : ''}<span><em class="${cls}">${state}</em></span>${host === meId && p.id !== meId ? `<button type="button" class="quiet" data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</li>`;
  };
  return seats.map(row).join('') + (n < 4 ? `<li class="empty">${n === 1 && !watchers.length ? 'Waiting for another captain to join' : `Room for ${4 - n}${n ? ' more' : ' captains'}`}</li>` : '') + watchers.map(row).join('');
}

// Why the match can't start yet, apart from people who are not ready: nobody to play against, or nothing to watch. Otherwise ''
export function lacking({ players, rules }) {
  const n = players.filter((p) => !p.watch).length;
  if (!n) return worthWatching(rules) ? '' : 'With only spectators there has to be something to watch. Choose at least two computer submarines, or one and a warship.';
  return n < 2 && !rules?.bots.length ? (players.length > 1 ? 'There is nobody to play against yet.' : ' ') : '';
}

// `changed`: the host changed the match after this player was ready
export function goHtml({ players, host, rules }, meId, changed) {
  const seats = players.filter((p) => !p.watch), others = seats.filter((p) => p.id !== host), away = others.filter((p) => !p.online), slow = others.filter((p) => p.online && !p.ready && p.id !== meId);
  const wait = [...(slow.length ? [`${list(slow.map((p) => esc(p.name)))} to ready up`] : []), ...(away.length ? [`${list(away.map((p) => esc(p.name)))} to reconnect`] : [])].join(', and for '), lack = lacking({ players, rules });
  if (host === meId) return `<button class="primary" id="start" ${lack || wait ? 'disabled' : ''}>Start match</button><p class="ask" role="status">${wait ? `Waiting for ${wait}.` : lack ? lack.trim() : !seats.length ? 'The computer’s submarines fight each other.' : others.length ? 'Everyone is ready.' : ''}</p>`;
  const me = players.find((p) => p.id === meId), boss = esc(players.find((p) => p.id === host)?.name ?? 'the host');
  if (me?.watch) return `<p class="ask" role="status">You are a spectator. Waiting for ${wait || `${boss} to start the match`}.</p>`;
  return me?.ready ? `<button class="wide" id="ready" aria-pressed="true">Not ready after all</button><p class="ask" role="status">You are ready. Waiting for ${wait || `${boss} to start the match`}.</p>`
    : `<button class="primary" id="ready" aria-pressed="false">Ready up</button><p class="ask ${changed ? 'changed' : ''}" role="status">${changed ? 'The host changed the match. Look it over, then ready up again.' : `${boss} can start the match once everyone is ready.`}</p>`;
}
