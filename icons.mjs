import { grades } from './catalog.mjs';

const paths = {
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  warning: '<path d="M12 3 2 20h20L12 3Zm0 6v4m0 3h.01"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"/>',
  folder: '<path d="M2.5 18V6a2 2 0 0 1 2-2h5l2 2H20a1.5 1.5 0 0 1 1.5 1.5V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2Z"/><path d="M3 9h18"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  pc: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  trash: '<path d="M4 7h16m-10 0V4h4v3m4 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  book: '<path d="M12 5v15m0-15C8 2 4 4 3 5v14c3-2 6-2 9 1 3-3 6-3 9-1V5c-1-1-5-3-9 0Z"/>',
  stats: '<path d="M4 4v16h16M8 15v-3m4 3V8m4 7V5"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 1 1-8 0Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8"/>',
  save: '<path d="M4 4h13l3 3v13H4Zm4 0v6h8V4M8 20v-6h8v6"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  small: '<path d="M4 6h4m4 0h8M4 12h4m4 0h8M4 18h4m4 0h8"/>',
  details: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18m-12-5v11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};

export const icon = name => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';

export function folderIcon(index = 0) {
  const { light, color, dark } = grades[index];
  return '<svg class="folder-icon" viewBox="0 0 58 48" fill="none" aria-hidden="true"><path d="M4 38V10a4 4 0 0 1 4-4h13l5 5h23a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill="' + light + '" stroke="' + dark + '"/><path d="M4 19a4 4 0 0 1 4-4h44a3 3 0 0 1 3 3.5l-3 20a4 4 0 0 1-4 3.5H8a4 4 0 0 1-4-4V19Z" fill="' + color + '" stroke="' + dark + '"/><path d="M8 19h42M9 38h39" stroke="' + light + '" stroke-linecap="round" opacity=".85"/></svg>';
}

export const heroArt = `<svg viewBox="0 0 320 188" fill="none" aria-hidden="true">
<circle cx="171" cy="95" r="79" fill="#eae1ff"/><circle cx="171" cy="95" r="65" stroke="#cdbcf8" stroke-dasharray="3 5"/>
<ellipse cx="168" cy="152" rx="80" ry="13" fill="#c6b1f7" opacity=".65"/>
<g transform="rotate(-13 139 100)"><path d="M78 135V63a8 8 0 0 1 8-8h35l12 12h55a8 8 0 0 1 8 8v60Z" fill="#b49bf2" stroke="#7653ce" stroke-width="2"/></g>
<g transform="rotate(10 193 99)"><path d="M132 135V57a7 7 0 0 1 7-7h33l11 11h54a7 7 0 0 1 7 7v67Z" fill="#c9b5fa" stroke="#8665d6" stroke-width="2"/><path d="M141 57h28l9 9h45" stroke="#eee6ff" stroke-width="2" stroke-linecap="round"/></g>
<path d="M101 146V84a8 8 0 0 1 8-8h32l12 12h69a8 8 0 0 1 8 8v50a7 7 0 0 1-7 7H108a7 7 0 0 1-7-7Z" fill="#ffe3a3" stroke="#a97329" stroke-width="2"/>
<path d="M101 101a7 7 0 0 1 7-7h121a7 7 0 0 1 7 8l-7 44a8 8 0 0 1-8 7H109a8 8 0 0 1-8-8Z" fill="#f7c761" stroke="#a97329" stroke-width="2"/><path d="M109 102h115m-113 43h108" stroke="#ffe5a5" stroke-width="2" stroke-linecap="round"/>
<path d="M167 110c0-11 14-13 18-4l8 3-8 4c-2 11-12 16-25 16h-18l10-10-5-5 20 1Z" fill="#a56d21" opacity=".84"/><circle cx="178" cy="107" r="1.2" fill="#fff2c4"/>
<path d="M65 67v18m-9-9h18m180-37v22m-11-11h22M264 111v14m-7-7h14M115 29v12m-6-6h12" stroke="#8663e2" stroke-width="2" stroke-linecap="round"/><circle cx="77" cy="115" r="3" fill="#ad90ee"/><circle cx="226" cy="30" r="3" fill="#ad90ee"/>
</svg>`;
