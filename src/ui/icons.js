const svg = (body, box = '0 0 32 32') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
// The nuclear symbol, and for the Deep SLBM the same one cut out of a solid disc. Both sit exactly in the middle. r: size of the place it has to fill
const trefoil = (x, y, r) => {
  const i = r * 0.34, c = r * 0.2, p = (a, q) => `${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`; let d = '';
  for (let k = 0; k < 3; k++) {
    const m = k * 120 - 90, a = ((m - 30) * Math.PI) / 180, b = ((m + 30) * Math.PI) / 180;
    d += `M${p(a, i)}L${p(a, r)}A${r} ${r} 0 0 1 ${p(b, r)}L${p(b, i)}A${i} ${i} 0 0 0 ${p(a, i)}Z`;
  }
  return `${d}M${x - c} ${y}a${c} ${c} 0 1 0 ${2 * c} 0a${c} ${c} 0 1 0 ${-2 * c} 0Z`;
};
export const symbol = (x, y, r, deep) => {
  const o = r * 0.8; if (!deep) return `<path class="k" d="${trefoil(x, y, r * 0.72)}"/>`;
  return `<path class="k" fill-rule="evenodd" d="M${x - o} ${y}a${o} ${o} 0 1 0 ${2 * o} 0a${o} ${o} 0 1 0 ${-2 * o} 0Z${trefoil(x, y, r * 0.64)}"/>`;
};
export const icons = {
  torpedo: svg('<path d="M3 16c0-2.6 2-4 5-4h16l5-4v5.4l1.5 1.100v3l-1.5 1.100V24l-5-4H8c-3 0-5-1.4-5-4z"/>'),
  missile: svg('<path d="M27 5c-6 0-11 3-14.5 7.500L7 13l-3 4 5 .8 5.2 5.2.8 5 4-3 .5-5.500C24 16 27 11 27 5zM8 22l-4 6 6-4z"/>'),
  hyper: svg('<path d="M29.500 2.500 24.600 4.200 11.800 15.300 8.200 15 4.500 18.700 9.300 19.400 12.600 22.700 13.300 27.500 17 23.800 16.700 20.200 27.800 7.400z"/><path d="M15 6.500C19 5.500 23 8 25 13.500M9.500 10C15 8.500 20.500 13 22.500 21.500" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" opacity=".75"/><path d="M7.500 24.500 3 29" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>'), // a dart going through its own shock wave
  anti: svg('<path d="M14 10.500V7H17.500M24 7H27.500V10.500M27.500 17V20.500H24M17.500 20.500H14V17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(16.900 17.100) rotate(225) scale(.480)" d="M0 0C2.200 1.900 3 3.900 3 6V14L6 17.200V20.400L3 19.200H-3L-6 20.400V17.200L-3 14V6C-3 3.900-2.200 1.900 0 0z"/><path transform="translate(11.400 21.700) rotate(45) scale(.520)" d="M0 0C1.300 1.500 1.900 3 1.900 4.500V7L4 9V10.400L1.900 9.700V13.500L4.500 16V18.400L1.900 17.400H-1.900L-4.500 18.400V16L-1.900 13.500V9.700L-4 10.400V9L-1.900 7V4.500C-1.900 3-1.300 1.500 0 0z"/>'), // a slim missile on its way to an incoming one that it has locked on to
  needle: svg('<path d="M31 16l-1.200-1.500h-1.300v.900L13 12.300H7V8L4 12.300v7.400L7 24v-4.300h6l15.500-3.100v.900h1.300z"/><path d="M3 13.800H.8v4.400H3z"/>'),
  nuketorp: svg('<path fill-rule="evenodd" d="M2 16c0-4 2.500-6.200 6-6.200h13.500l3.500 2V7.500h3v17h-3v-4.300l-3.500 2H8c-3.500 0-6-2.200-6-6.200zM11.500 10.900a5.100 5.100 0 1 0 0 10.200 5.100 5.100 0 1 0 0-10.200z"/><path d="M11.500 14.900a1.100 1.100 0 1 0 0 2.200 1.100 1.100 0 1 0 0-2.200zM10.600 14.400 9.300 12.200a4.400 4.400 0 0 1 4.400 0l-1.300 2.200a1.900 1.900 0 0 0-1.800 0zM13.400 16h2.500a4.400 4.400 0 0 1-2.200 3.800l-1.300-2.200a1.900 1.900 0 0 0 1-1.600zM9.600 16H7.100a4.400 4.400 0 0 0 2.200 3.800l1.300-2.200a1.900 1.900 0 0 1-1-1.600z"/>'), // a fat torpedo with the sign for radiation on it
  tomahawk: svg('<path d="M3 13.700h20c2.800 0 4.800 1 6 2.300-1.200 1.300-3.200 2.300-6 2.300H3z"/><path d="M12 13l-4-8h3.500l6.500 8zM12 19l-4 8h3.500l6.500-8zM3 13 1.500 8.500H4L7 13zM3 19l-1.500 4.500H4L7 19z"/>'),
  rockets: svg('<path d="M4 25.500h24V29H4zM8 25.500l2-6h12l2 6z"/><path d="M7.500 18 14 6.500l12.500 7L20 21z"/><path d="M15.500 5.200 17 2.500l2.600 1.500-1.500 2.700zM19.700 7.600l1.500-2.700 2.600 1.500-1.500 2.700zM23.900 10l1.500-2.700L28 8.800l-1.500 2.700z"/>'),
  buoy: svg('<path d="M8 21h16l-2.500 5h-11zM14.700 9h2.600v11h-2.600z"/><path d="M11.500 12.500a5.500 5.500 0 0 1 0-8M20.500 12.500a5.500 5.500 0 0 0 0-8M8 15a10 10 0 0 1 0-13M24 15a10 10 0 0 0 0-13M3 29c3 0 3-1.500 6.500-1.500S13 29 16 29s3-1.500 6.500-1.500S26 29 29 29" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  plane: svg('<path d="M16 2c1.300 0 2 2 2 4.500V12l11.500 7v2.500L18 18v7l4 3v1.800L16 28l-6 1.800V28l4-3v-7L2.500 21.500V19L14 12V6.500C14 4 14.700 2 16 2z"/><ellipse cx="16" cy="21.500" rx="5.500" ry="3.200"/>'),
  heli: svg('<path d="M2 7.500h22v1.800H14.500V12c4 0 7.500 3 7.500 6.500 0 1.500-1 2.500-2.500 2.500H11c-2.500 0-4-2-4.500-5L2.500 14V10.500h1.700L5.500 13H11V9.300H2zM6 23.500h17V25H6z" transform="translate(32 0) scale(-1 1)"/><path d="M17 25v4" stroke="currentColor" stroke-width="1.500"/><circle cx="17" cy="29.500" r="2"/>'),
  jet: svg('<path d="M16 1.500c.9 1.800 1.600 4.500 1.800 8l.5 2.500L28.500 20v2.600l-7.300-.9.400 1.300 4 3.700v2l-5.600-.8L18.500 30h-1.300L16 28l-1.200 2h-1.300L12 27.900l-5.600.8v-2l4-3.700.4-1.300-7.300.9V20l10.200-8 .5-2.500c.2-3.500.9-6.200 1.800-8z"/>'),
  cannon: svg('<path d="M2 12.500h9V11h5v2h14v1.600H16v1.200h14v1.600H16v1.200h14v1.600H16v2h-5v-1.500H2z"/>'),
  bomb: svg('<path d="M24.500 24.500c-2.500 2.500-6.500 1.500-9.500-1.500L9 17l-1.500 1.500-1.300-4L3.500 13 7 9.500 6.500 5.500l3 2.700L13 4.500l1.500 2.700 4 1.300L17 10l6 6c3 3 4 6 1.500 8.500z" transform="translate(2 2)"/>'),
  flare: svg('<circle cx="9" cy="20" r="3"/><circle cx="23" cy="20" r="3"/><circle cx="16" cy="26" r="2.300"/><path d="M16 3v7M16 10C15 13 12 15 10 16.500M16 10c1 3 4 5 6 6.500M16 11v11" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>'),
  jammer: svg('<path d="M16 12.500 22 27H10z"/><circle cx="16" cy="10" r="2.300"/><path d="M10.500 14.500a7 7 0 0 1 0-9M21.500 14.500a7 7 0 0 0 0-9M6.500 17.500a12 12 0 0 1 0-15M25.500 17.500a12 12 0 0 0 0-15" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>'),
  hellfire: svg('<path d="M29 5.500 25 6.500 8.500 20.500l3 3.500L28 10zM12.500 14.500l-1-4.500-3.500 3 .8 5zM18.500 21.500l4.500 1-3 3.500-5-.8zM7.500 21.500 4 28.500l6.500-4z"/>'),
  dip: svg('<path d="M15.100 1h1.800v15h-1.800z"/><path d="M12.500 16h7v5a3.500 3.500 0 0 1-7 0z"/><path d="M8.700 15a8 8 0 0 0 0 9M23.300 15a8 8 0 0 1 0 9M4.800 12.500a13 13 0 0 0 0 14M27.200 12.500a13 13 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  sam: svg('<path d="M25.500 3.500c.6 3.500-.5 6.500-3 9L12.800 22.200l.7 4.300-2.500-1.500-1.700-2.300-2.300-1.700-1.500-2.500 4.300.7L19.500 9.500z" transform="translate(-1 1)"/><path d="M6 25l-3.500 3.500M10 27l-2 3M4 21.500 1.500 23.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  icbm: svg(symbol(16, 16, 18.8, false)),
  deep: svg(symbol(16, 16, 17.9, true)),
  decoy: svg('<path d="M12.300 14.200a3.700 3.700 0 0 1 7.400 0v1.300h-7.400zM12.300 17.300h7.400v7.500a3.700 3.700 0 0 1-7.400 0z"/><path d="M8.600 15.500a7 7 0 0 0 0 8M23.400 15.500a7 7 0 0 1 0 8M4.600 12.500a12.500 12.500 0 0 0 0 14M27.400 12.500a12.500 12.500 0 0 1 0 14" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.100"/><circle cx="14.200" cy="6.800" r="1.900"/><circle cx="19" cy="3.600" r="2.500"/>'), // a noisy pod giving off bubbles
  scan: svg('<path d="M11.700 7.500V13.500A3 3 0 0 1 11.700 7.500zM13 7.500H24.300L27.300 9V12L24.300 13.500H13zM28.400 7H30.600V14H28.400z"/><path d="M9.200 13.500 1 26.900C5 26.600 6.300 25 9.500 25 11.800 25 13.300 25.900 15.200 26.800L11.300 14.600z" opacity=".42"/><path d="M1 28.700C5 28.700 6 26.500 9.500 26.500S15 29 19 29 24.500 25.800 31 25.800" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'), // the drone lighting up the sea floor ahead of it
  mine: svg('<path d="M13.5 9h5v18.500a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1zM14.300 7.500 15 3h2l.7 4.500z"/><path d="M13 10 3 14M19 10l10 4M13 11.500 6.500 19M19 11.500 25.500 19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>'),
  ping: svg('<circle cx="16" cy="16" r="3"/><path d="M16 8a8 8 0 0 1 8 8M16 3a13 13 0 0 1 13 13M16 24a8 8 0 0 1-8-8M16 29A13 13 0 0 1 3 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  repair: svg('<path d="M28 9.5 23.5 14 18 8.5 22.5 4a8 8 0 0 0-10 10.500L3.6 23.400a3.5 3.5 0 0 0 5 5L17.5 19.500A8 8 0 0 0 28 9.500z"/>'),
  array: svg('<path d="M4 9.600h5c5 0 2.500 16.200 8 16.200h11.500" fill="none" stroke="currentColor" stroke-width="1.900"/><path d="M1.500 6.800h7v5.600h-7z"/><circle cx="18" cy="25.800" r="2.400"/><circle cx="28.500" cy="25.800" r="2.400"/><path d="M19.500 19.300a6.500 6.500 0 0 1 7.500 0M16.500 13.800a12 12 0 0 1 13.500 0" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>'),
  quiet: svg('<path d="M4 12.500v7h5l7 6v-19l-7 6z"/><path d="M20.500 12.500l7 7M27.500 12.500l-7 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>'),
  plunge: svg('<path d="M16 29l8-9h-5v-7h-6v7H8z"/><path d="M4 7c3 0 3 2 6 2s3-2 6-2 3 2 6 2 3-2 6-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  blow: svg('<path d="M16 3l8 9h-5v7h-6v-7H8z"/><path d="M4 23c3 0 3 2 6 2s3-2 6-2 3 2 6 2 3-2 6-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  sub: svg('<path d="M2 13c0-3 3-5 8-5h7V4h7v4h13c5 0 9 2 12 4l5-3v8l-5-3c-3 2-7 4-12 4H10c-5 0-8-2-8-5z"/>', '0 0 56 20'),
  engine: svg('<path d="M16 13a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM15 2c6 0 7 4 4 8a7 7 0 0 0-6 .5C10 7 11 2 15 2zM30 15c0 6-4 7-8 4a7 7 0 0 0-.5-6C25 10 30 11 30 15zM17 30c-6 0-7-4-4-8a7 7 0 0 0 6-.5c3 3.5 2 8.5-2 8.500zM2 17c0-6 4-7 8-4a7 7 0 0 0 .5 6C7 22 2 21 2 17z"/>'),
  sonar: svg('<path d="M16 16 27 7A14 14 0 1 0 30 16z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="12" cy="20" r="2.5"/>'),
  tubes: svg('<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="10" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/>'),
  rudder: svg('<path d="M6 4h7v24H6zM15 7l11 4v10l-11 4z"/>'),
  cover: svg('<path d="M1 28 9 14l4 5 6-13 12 22z"/><path d="M5 5.500a9 9 0 0 1 9-3M6.500 10a5 5 0 0 1 5-3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'),
  flood: svg('<path d="M16 3c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z"/>'),
};
