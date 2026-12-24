const svg = (body, box = '0 0 32 32') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
export const icons = {
  torpedo: svg('<path d="M3 16c0-2.6 2-4 5-4h16l5-4v5.4l1.5 1.100v3l-1.5 1.100V24l-5-4H8c-3 0-5-1.4-5-4z"/>'),
  missile: svg('<path d="M27 5c-6 0-11 3-14.5 7.500L7 13l-3 4 5 .8 5.2 5.2.8 5 4-3 .5-5.500C24 16 27 11 27 5zM8 22l-4 6 6-4z"/>'),
  anti: svg('<path d="M19 3 23 7 12.500 17.500 13 21l-3 3-1.500-4.500L4 18l3-3 3.500.5z"/><path d="M25 13l1.200 3.300 3.300 1.200-3.300 1.200L25 22l-1.200-3.300-3.300-1.200 3.300-1.200z"/><path d="M6 26l3-3M4 22.500l2-2" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>'),
  decoy: svg('<circle cx="12" cy="19" r="6"/><circle cx="22" cy="11" r="4"/><circle cx="23" cy="22" r="2.6"/><circle cx="12" cy="7" r="2.2"/>'),
  scan: svg('<path d="M3 10.500c0-2 1.500-3.500 3.500-3.500H22l5-3v13l-5-3H6.500C4.500 14 3 12.500 3 10.500z"/><path d="M13 17 5 27M15.500 17v11M18 17l8 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  mine: svg('<path d="M13.5 9h5v18.500a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1zM14.300 7.500 15 3h2l.7 4.500z"/><path d="M13 10 3 14M19 10l10 4M13 11.500 6.500 19M19 11.500 25.500 19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>'),
  ping: svg('<circle cx="16" cy="16" r="3"/><path d="M16 8a8 8 0 0 1 8 8M16 3a13 13 0 0 1 13 13M16 24a8 8 0 0 1-8-8M16 29A13 13 0 0 1 3 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  repair: svg('<path d="M28 9.5 23.5 14 18 8.5 22.5 4a8 8 0 0 0-10 10.500L3.6 23.400a3.5 3.5 0 0 0 5 5L17.5 19.500A8 8 0 0 0 28 9.500z"/>'),
  blow: svg('<path d="M16 3l8 9h-5v7h-6v-7H8z"/><path d="M4 23c3 0 3 2 6 2s3-2 6-2 3 2 6 2 3-2 6-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  sub: svg('<path d="M2 13c0-3 3-5 8-5h7V4h7v4h13c5 0 9 2 12 4l5-3v8l-5-3c-3 2-7 4-12 4H10c-5 0-8-2-8-5z"/>', '0 0 56 20'),
  engine: svg('<path d="M16 13a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM15 2c6 0 7 4 4 8a7 7 0 0 0-6 .5C10 7 11 2 15 2zM30 15c0 6-4 7-8 4a7 7 0 0 0-.5-6C25 10 30 11 30 15zM17 30c-6 0-7-4-4-8a7 7 0 0 0 6-.5c3 3.5 2 8.5-2 8.500zM2 17c0-6 4-7 8-4a7 7 0 0 0 .5 6C7 22 2 21 2 17z"/>'),
  sonar: svg('<path d="M16 16 27 7A14 14 0 1 0 30 16z" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="12" cy="20" r="2.5"/>'),
  tubes: svg('<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="10" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="22" cy="22" r="6" fill="none" stroke="currentColor" stroke-width="3"/>'),
  rudder: svg('<path d="M6 4h7v24H6zM15 7l11 4v10l-11 4z"/>'),
  cover: svg('<path d="M1 28 9 14l4 5 6-13 12 22z"/><path d="M5 5.500a9 9 0 0 1 9-3M6.500 10a5 5 0 0 1 5-3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'),
  flood: svg('<path d="M16 3c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z"/>'),
};
