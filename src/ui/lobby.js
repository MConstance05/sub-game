// The parts of the lobby that change whenever somebody joins, leaves or gets ready: the crew, and the button at the bottom.
// They are drawn apart from the rest, so that a slider somebody is moving is not taken from under their hand.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

export function crewHtml({ players, host }, meId) {
  const n = players.length;
  return players.map((p) => {
    const [state, cls] = !p.online ? ['Reconnecting', 'away'] : p.id === host ? ['Host', ''] : p.ready ? ['Ready', 'ready'] : ['Not ready', 'unready'];
    return `<li><i style="background:${p.color}"></i>${esc(p.name)}${p.id === meId ? ' (you)' : ''}<span>${p.craft ? 'Destroyer · ' : ''}<em class="${cls}">${state}</em></span>${host === meId && p.id !== meId ? `<button type="button" class="quiet" data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</li>`;
  }).join('') + (n < 4 ? `<li class="empty">${n === 1 ? 'Waiting for another captain to join' : `Room for ${4 - n} more`}</li>` : '');
}

// `few`: there is nobody to play against yet. `changed`: the host changed the match after this player was ready
export function goHtml({ players, host }, meId, few, changed) {
  const others = players.filter((p) => p.id !== host), away = others.filter((p) => !p.online), slow = others.filter((p) => p.online && !p.ready && p.id !== meId);
  const wait = [...(slow.length ? [`${list(slow.map((p) => esc(p.name)))} to ready up`] : []), ...(away.length ? [`${list(away.map((p) => esc(p.name)))} to reconnect`] : [])].join(', and for ');
  if (host === meId) return `<button class="primary" id="start" ${few || wait ? 'disabled' : ''}>Start match</button><p class="ask" role="status">${wait ? `Waiting for ${wait}.` : others.length ? 'Everyone is ready.' : ''}</p>`;
  const me = players.find((p) => p.id === meId), boss = esc(players.find((p) => p.id === host)?.name ?? 'the host');
  return me?.ready ? `<button class="wide" id="ready" aria-pressed="true">Not ready after all</button><p class="ask" role="status">You are ready. Waiting for ${wait || `${boss} to start the match`}.</p>`
    : `<button class="primary" id="ready" aria-pressed="false">Ready up</button><p class="ask ${changed ? 'changed' : ''}" role="status">${changed ? 'The host changed the match. Look it over, then ready up again.' : `${boss} can start the match once everyone is ready.`}</p>`;
}
