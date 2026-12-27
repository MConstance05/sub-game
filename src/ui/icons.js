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
  anti: svg('<path d="M14 10.500V7H17.500M24 7H27.500V10.500M27.500 17V20.500H24M17.500 20.500H14V17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path transform="translate(16.900 17.100) rotate(225) scale(.480)" d="M0 0C2.200 1.900 3 3.900 3 6V14L6 17.200V20.400L3 19.200H-3L-6 20.400V17.200L-3 14V6C-3 3.900-2.200 1.900 0 0z"/><path transform="translate(11.400 21.700) rotate(45) scale(.520)" d="M0 0C1.300 1.500 1.900 3 1.900 4.500V7L4 9V10.400L1.900 9.700V13.500L4.500 16V18.400L1.900 17.400H-1.900L-4.500 18.400V16L-1.900 13.500V9.700L-4 10.400V9L-1.900 7V4.500C-1.900 3-1.300 1.500 0 0z"/>'), // a slim missile on its way to an incoming one that it has locked on to
  needle: svg('<path d="M31 16l-1.200-1.500h-1.300v.900L13 12.300H7V8L4 12.300v7.400L7 24v-4.300h6l15.500-3.100v.900h1.300z"/><path d="M3 13.800H.8v4.400H3z"/>'),
  tomahawk: svg('<path d="M3 13.700h20c2.800 0 4.800 1 6 2.300-1.200 1.300-3.200 2.300-6 2.300H3z"/><path d="M12 13l-4-8h3.500l6.500 8zM12 19l-4 8h3.500l6.500-8zM3 13 1.500 8.500H4L7 13zM3 19l-1.500 4.500H4L7 19z"/>'),
  rockets: svg('<path d="M4 25.500h24V29H4zM8 25.500l2-6h12l2 6z"/><path d="M7.500 18 14 6.500l12.500 7L20 21z"/><path d="M15.500 5.200 17 2.500l2.600 1.500-1.500 2.700zM19.700 7.600l1.500-2.700 2.600 1.500-1.500 2.700zM23.900 10l1.500-2.700L28 8.800l-1.500 2.700z"/>'),
  buoy: svg('<path d="M8 21h16l-2.500 5h-11zM14.700 9h2.600v11h-2.600z"/><path d="M11.500 12.500a5.500 5.500 0 0 1 0-8M20.500 12.500a5.500 5.500 0 0 0 0-8M8 15a10 10 0 0 1 0-13M24 15a10 10 0 0 0 0-13M3 29c3 0 3-1.500 6.500-1.500S13 29 16 29s3-1.500 6.500-1.500S26 29 29 29" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  plane: svg('<path d="M16 2c1.300 0 2 2 2 4.500V12l11.500 7v2.500L18 18v7l4 3v1.800L16 28l-6 1.800V28l4-3v-7L2.500 21.500V19L14 12V6.500C14 4 14.700 2 16 2z"/><ellipse cx="16" cy="21.500" rx="5.500" ry="3.200"/>'),
  heli: svg('<path d="M2 7.500h22v1.800H14.500V12c4 0 7.500 3 7.500 6.500 0 1.500-1 2.500-2.500 2.500H11c-2.500 0-4-2-4.500-5L2.500 14V10.500h1.700L5.500 13H11V9.300H2zM6 23.500h17V25H6z" transform="translate(32 0) scale(-1 1)"/><path d="M17 25v4" stroke="currentColor" stroke-width="1.500"/><circle cx="17" cy="29.500" r="2"/>'),
  hellfire: svg('<path d="M29 5.500 25 6.500 8.500 20.500l3 3.500L28 10zM12.500 14.500l-1-4.500-3.500 3 .8 5zM18.500 21.500l4.500 1-3 3.500-5-.8zM7.500 21.500 4 28.500l6.500-4z"/>'),
  dip: svg('<path d="M15.100 1h1.800v15h-1.800z"/><path d="M12.500 16h7v5a3.500 3.500 0 0 1-7 0z"/><path d="M8.700 15a8 8 0 0 0 0 9M23.300 15a8 8 0 0 1 0 9M4.800 12.500a13 13 0 0 0 0 14M27.200 12.500a13 13 0 0 1 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  pad: svg('<circle cx="16" cy="16" r="12.500" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M10.500 9.500h3v5h5v-5h3v13h-3v-5h-5v5h-3z"/>'),
  sam: svg('<path d="M25.500 3.500c.6 3.500-.5 6.500-3 9L12.800 22.200l.7 4.300-2.500-1.500-1.700-2.300-2.300-1.700-1.500-2.500 4.300.7L19.500 9.500z" transform="translate(-1 1)"/><path d="M6 25l-3.500 3.500M10 27l-2 3M4 21.500 1.500 23.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  shield: svg('<path d="M16 1.500c3.200 3 4.800 6.500 4.800 10.500v11h-9.600V12C11.200 8 12.800 4.500 16 1.500z"/><path d="M10 17.500 5.500 23v4.500l5-2.500zM22 17.500l4.500 5.500v4.500l-5-2.500zM13 24.500h6l-1 3.500h-4z"/>'),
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
  destroyer: svg('<path d="M1 11h6l1-3h6V6h4v2h4V3l2-3 2 3v2h5v3h5l1 3h18l-4 7H5z"/>', '0 0 56 20'),
  guard: svg('<path d="M16 3 27 7v8c0 7-4.500 11.500-11 14C9.500 26.500 5 22 5 15V7z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M16 8v16c-4-2-6.500-5-6.500-9.500v-4z"/>'),
  asroc: svg('<path d="M27.500 3.500c-4 0-7.500 1.500-10.500 4.500l-8.500 8.500 6 6L23 14c3-3 4.500-6.500 4.500-10.500zM7 17.500l-4 1.500 3 3zM13.500 24l-1.500 4-3-3zM7.500 23.500 3 28"/><path d="M8 23l-4.500 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  gun: svg('<path d="M3 26h20v-4.500L20.500 13H9l-3 5.500H3z"/><path d="M19 15.500 30 9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'),
  salvo: svg('<path d="M5 28 14 9l3 1.500L8 29zM11 29.500 20 10l3 1.500-9 19.500z"/><path d="M17 6l1.500-3M23.500 7.500 26 4M28 12l3-1.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  guns: svg('<path d="M9 28h14v-6h-3v-7a4 4 0 0 0-8 0v7H9z"/><path d="M16 13 27 4M18 15.500 29 7" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>'),
  towed: svg('<path d="M2 8c6 0 7 11 13 11" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 16h9c2.500 0 4.500 1.300 5.500 3-1 1.700-3 3-5.500 3h-9z"/><path d="M19 12.500a8 8 0 0 1 9 0M19 25.500a8 8 0 0 0 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  engine: svg('<path d="M16 13a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM15 2c6 0 7 4 4 8a7 7 0 0 0-6 .5C10 7 11 2 15 2zM30 15c0 6-4 7-8 4a7 7 0 0 0-.5-6C25 10 30 11 30 15zM17 30c-6 0-7-4-4-8a7 7 0 0 0 6-.5c3 3.5 2 8.5-2 8.500zM2 17c0-6 4-7 8-4a7 7 0 0 0 .5 6C7 22 2 21 2 17z"/>'),
  sonar: svg('<path d="M16 16 27 7A14 14 0 1 0 30 16z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="12" cy="20" r="2.5"/>'),
  tubes: svg('<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="10" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/>'),
  rudder: svg('<path d="M6 4h7v24H6zM15 7l11 4v10l-11 4z"/>'),
  cover: svg('<path d="M1 28 9 14l4 5 6-13 12 22z"/><path d="M5 5.500a9 9 0 0 1 9-3M6.500 10a5 5 0 0 1 5-3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'),
  flood: svg('<path d="M16 3c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z"/>'),
};
