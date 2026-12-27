'use strict';
const paths={
  sliders:'M4 7h4m4 0h8M4 17h10m4 0h2 M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14M12 17h.01',
  export:'M12 3v11m-5-5 5 5 5-5M4 14v4q0 2 2 2h12q2 0 2-2v-4',
  down:'M6 9l6 6 6-6',trash:'M3 6h18M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6M14 10v6',
  folder:'M3 18V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM4 10h16',
  x:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',upload:'M12 15V3M7 8l5-5 5 5M4 14v4q0 2 2 2h12q2 0 2-2v-4',
  film:'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m-4 6h4M17 9h4m-4 6h4M7 12h10',
  media:'M3 17V7a2 2 0 0 1 2-2h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2M10 9l5 3-5 3Z',
  prev:'M5 5v14 M18 5 8 12l10 7z',next:'M19 5v14 M6 5l10 7-10 7z',
  prevFlag:'M11 6l-6 6 6 6m7-12-6 6 6 6',nextFlag:'M13 6l6 6-6 6M6 6l6 6-6 6',
  play:'M6 4.8Q6 3 7.6 4l12 7q1.6.95 0 2l-12 7Q6 21 6 19.2Z',
  pause:'M6 5h4v14H6zM14 5h4v14h-4z',stop:'M5 5h14v14H5z',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',mute:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',small:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  black:'M3 7V4h4m10 0h4v3m0 10v3h-4m-10 0H3v-3M7 8h10v8H7z',freeze:'M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3 7l18 10m-4 1 1-3 3-1M3 10l3-1 1-3M3 17 21 7m-4-1 1 3 3 1M3 14l3 1 1 3',
  sound:'M3 11v2m4-6v10m5-14v18m5-14v10m4-6v2',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v5M12 7h.01',
  check:'M5 12l4.5 4.5L19 7',yes:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M7 12l3.5 3.5L17 9',
  flag:'M5 21V4C10 0 15 8 20 4V15C15 19 10 11 5 15',
  reset:'M4 11a8 8 0 1 1 1 6M4 5v6h6',scan:'M4 8V5q0-1 1-1h3m8 0h3q1 0 1 1v3m0 8v3q0 1-1 1h-3m-8 0H5q-1 0-1-1v-3M2 12h20',
  doc:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',sheet:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11',
  keys:'M2 5h20v14H2zM5 9h.1M9 9h.1M13 9h.1M17 9h.1M5 12h.1M9 12h.1M13 12h.1M17 12h.1M8 15h8',
  error:'M3 18 11 4q1-1.5 2 0l8 14q.7 1.8-1 2H4q-1.7-.2-1-2Zm9-9v4m0 3h.01',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  mark:'M5 12l7-7 7 7-7 7Z'
};
function ico(name){
  const fill=['play','pause','stop','mark'].includes(name)?'currentColor':'none';
  return '<svg focusable="false" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="'+fill+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[name]||paths.flag)+'"/></svg>';
}
