import { generate, grades, label, totalNames } from './catalog.mjs';
import { openStore, validateSave } from './storage.mjs';
import { folderIcon, heroArt, icon } from './icons.mjs';
import {
  awardNew, awards as achievements, batches, cleanupSummary, cooldownMs, creditCleanup,
  DEFRAG_AWARD_ID, defragStatus, disks, duplicateKeepers, freshGame, generationStatus, processors, rareGrade, SAVE_VERSION, startDefrag, upgrade,
} from './growth.mjs';
import { computerPage, configuredDuration, controlPage, defragPage, diskSize, duration, meter, propertyPage, tickDefrag } from './system-ui.mjs';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const query = $('#query');
const dialog = $('#rare-dialog');
const pages = [
  ['folders', '새 폴더', 'folder'], ['trash', '휴지통', 'trash'], ['dex', '수집 도감', 'book'],
  ['stats', '통계', 'stats'], ['awards', '업적', 'trophy'], ['computer', '내 컴퓨터', 'pc'],
  ['control', '제어판', 'settings'], ['settings', '데이터 관리', 'save'],
  ['defrag', '디스크 조각 모음', 'settings', 'control'], ['properties', '시스템 속성', 'pc', 'control'],
];
const size = 48;
const number = value => value.toLocaleString('ko-KR');
const percent = value => value.toFixed(2) + '%';
const formatDate = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeStyle: 'short' });
const collator = new Intl.Collator('ko');
const isFolderPage = () => page === 'folders' || page === 'trash';
let state = freshGame();
let folders = [];
let active = 0;
let store;
let busy = true;
let page = 'folders';
let history = [page];
let position = 0;
let view = 'grid';
let sort = 'new';
let filter = 'all';
let dexFilter = 'all';
let offset = 0;
let matches;
const selected = new Map();
let trashTotals;
let dialogAction;
const marquee = document.createElement('div');
marquee.className = 'selection-marquee';
marquee.hidden = true;
marquee.setAttribute('aria-hidden', 'true');
document.body.append(marquee);
let drag;
let suppressClick = false;

document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
$('#nav').innerHTML = pages.filter(([, , , parent]) => !parent).map(([id, name, glyph]) => '<button type="button" data-page="' + id + '">' + icon(glyph) + name + '</button>').join('');
const settings = [
  ['세이브 내보내기', '폴더, 휴지통, 도감과 통계를 JSON 파일로 저장합니다.', 'export', '내보내기'],
  ['세이브 불러오기', 'JSON 세이브 파일로 현재 데이터를 교체합니다.', 'import', '불러오기'],
  ['전체 데이터 초기화', '폴더와 수집 기록, 통계, 업적을 모두 지웁니다.', 'reset', '초기화'],
];

function button(action, title, css = '') {
  return '<button type="button" data-action="' + action + '" class="' + css + '">' + title + '</button>';
}
function goto(next) {
  if (next === page) return;
  history = history.slice(0, ++position);
  history.push(next);
  switchPage();
}
function switchPage() {
  page = history[position];
  query.value = '';
  filter = 'all';
  invalidate();
  render();
}
function invalidate() {
  matches = undefined;
  trashTotals = undefined;
  offset = 0;
  selected.clear();
}
function results() {
  if (matches) return matches;
  const search = query.value.trim().toLocaleLowerCase('ko');
  matches = folders.filter(folder => folder.trash === (page === 'trash') &&
    (filter === 'all' || folder.grade === Number(filter)) &&
    (!search || (folder.name + (folder.serial === 1 ? '' : ' (' + folder.serial + ')')).toLocaleLowerCase('ko').includes(search)));
  const newest = (a, b) => b.time - a.time || b.id - a.id;
  if (sort === 'name') matches.sort((a, b) => collator.compare(a.name, b.name) || a.serial - b.serial);
  else if (sort === 'rank') matches.sort((a, b) => b.grade - a.grade || newest(a, b));
  else matches.sort(newest);
  return matches;
}
const options = (entries, value) => entries.map(([id, title]) => '<option value="' + id + '"' + (String(id) === value ? ' selected' : '') + '>' + title + '</option>').join('');
const gradeOptions = [['all', '모든 등급'], ...grades.map((g, i) => [i, g.id])];

function render() {
  finishDrag();
  $('#location').textContent = pages.find(([id]) => id === page)[1];
  $('#back').disabled = position === 0;
  $('#forward').disabled = position === history.length - 1;
  query.disabled = !isFolderPage();
  $('#nav').querySelectorAll('button').forEach(el => {
    if (el.dataset.page === (pages.find(([id]) => id === page)[3] ?? page)) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  const found = Object.keys(state.dex).length;
  const completion = 100 * found / totalNames;
  $('#progress').value = completion;
  $('#progress-label').textContent = percent(completion);
  $('#progress-count').textContent = found + ' / ' + totalNames + '종 수집';
  if (isFolderPage()) {
    main.innerHTML = (page === 'folders' ? hero() : '<h1 class="panel-title">휴지통</h1><p class="subtitle">삭제한 폴더를 복원하거나 영구 삭제할 수 있습니다.</p>') + explorer();
  } else {
    main.innerHTML = ({
      dex: dexPage, stats: statsPage, awards: awardsPage, settings: settingsPage,
      computer: () => computerPage(state, folders.length, active),
      control: () => controlPage(state), defrag: () => defragPage(state),
      properties: () => propertyPage(state),
    })[page]();
  }
  if (busy) main.querySelectorAll('[data-mutate]').forEach(el => { el.disabled = true; });
  syncSelection();
  tick();
}
function updateStatus() {
  $('#status').textContent = isFolderPage() ? number(results().length) + '개 항목' +
    (selected.size ? ' · ' + number(selected.size) + '개 선택' : '') : '누적 생성 ' + number(state.total) + '개';
}
function hero() {
  return '<section class="hero"><div class="hero-content"><div class="hero-kicker">' + icon('folder') +
    ' SoongTools 폴더 유틸리티</div><h1>새폴더 가챠</h1><p>정리하려고 시작했습니다.</p><div class="generate">' +
    batches.map(({amount}) => '<button type="button" data-mutate data-action="generate" data-amount="' + amount + '" aria-label="' + number(amount) +
      '개 생성"><span>' + (amount === 1 ? icon('plus') + ' ' : '') + number(amount) +
      '개 생성</span><small></small></button>').join('') +
    '</div></div><div class="hero-art">' + heroArt + '</div></section><div class="drive-strip">' + meter(state, folders.length) +
    '<button class="secondary" data-goto="control">제어판</button></div><section class="probabilities" aria-label="등급별 등장 확률">' +
    grades.map((g, i) => '<div>' + folderIcon(i) + '<span><small>' + g.id + '</small><strong>' + percent(g.weight / 100) + '</strong></span></div>').join('') + '</section>';
}
function tick(now = Date.now()) {
  const generateButtons = main.querySelectorAll('[data-amount]');
  if (generateButtons.length) {
    const species = Object.keys(state.dex).length;
    generateButtons.forEach((button, index) => {
      const batch = batches[index];
      const status = generationStatus(state, batch, folders.length, now);
      const locked = batch.species ? '도감 ' + species + ' / ' + batch.species + '종' :
        '누적 ' + number(state.total) + ' / ' + number(batch.total) + '개';
      const captions = {
        locked, waiting: '쓰기 대기 · ' + duration(state.growth.ready[batch.amount] - now),
        space: '디스크 공간 부족', ready: batch.ms ? '쓰기 가능' : '즉시 생성',
      };
      button.disabled = busy || status === 'locked' || status === 'waiting';
      const caption = button.querySelector('small');
      if (caption.textContent !== captions[status]) caption.textContent = captions[status];
      button.title = status === 'locked' ? '해금 조건 · ' + locked :
        status === 'waiting' ? '디스크 쓰기 작업 대기 중' : captions[status];
    });
  }
  tickDefrag(main, state, busy, now);
  main.querySelectorAll('[data-effective]').forEach((cell, index) => {
    const ms = cooldownMs(state, batches[index], now);
    const caption = configuredDuration(ms);
    if (cell.textContent !== caption) cell.textContent = caption;
  });
}
function trashSummary() {
  return trashTotals ??= cleanupSummary(folders.filter(f => f.trash));
}
function explorer() {
  const list = results();
  const max = Math.max(1, Math.ceil(list.length / size));
  offset = Math.min(offset, max - 1);
  const shown = list.slice(offset * size, (offset + 1) * size);
  const tools = '<div class="toolbar"><select id="filter" aria-label="등급">' + options(gradeOptions, filter) +
    '</select><select id="sort" aria-label="정렬">' + options([['new', '생성일순'], ['name', '이름순'], ['rank', '희귀도순']], sort) +
    '</select><button type="button" data-action="select" ' + (!shown.length ? 'disabled' : '') + '>이 페이지 선택</button>' +
    '<button type="button" data-mutate data-selected data-action="' + (page === 'trash' ? 'restore' : 'trash') + '"' + (!selected.size ? ' disabled' : '') + '>' +
    (page === 'trash' ? '복원' : '삭제') + '</button>' +
    '<button type="button" data-mutate data-selection="purge" data-action="purge">영구 삭제</button>' +
    '<button type="button" data-mutate data-selection="lock" data-action="lock">잠금</button>' +
    '<button type="button" data-mutate data-selection="unlock" data-action="unlock">잠금 해제</button>' +
    (page === 'trash' ? '<button type="button" data-mutate data-action="empty" ' + (!trashSummary().count ? 'disabled' : '') + '>휴지통 비우기</button>' : '') +
    '<span class="spacer"></span>' + [['grid', '큰 아이콘'], ['small', '작은 아이콘'], ['details', '자세히 보기']].map(([mode, title]) =>
      '<button type="button" class="view-button" data-view="' + mode + '" title="' + title + '" aria-label="' + title + '" aria-pressed="' + (mode === view) + '">' + icon(mode) + '</button>').join('') + '</div>';
  return '<section aria-label="폴더 목록"><div class="heading"><h2>' + (page === 'trash' ? '삭제한 폴더' : '내 폴더') + '</h2><span class="count">' +
    number(list.length) + '개</span></div>' + tools + '<div class="cleanup-bar"><label>일괄 선택 <select id="bulk" aria-label="일괄 선택"' +
    (!list.length ? ' disabled' : '') + '><option value="">선택 방식</option><option value="all">' + (filter === 'all' ? '검색·필터 결과 전체' : '이 등급의 모든 결과') +
    '</option><option value="duplicates">중복 이름 전체</option><option value="keep">종류별 1개 남기기</option><option value="clear">선택 해제</option></select></label>' +
    '<span id="cleanup-preview"></span></div>' + (page === 'trash' ? '<div class="trash-total">휴지통 비우기 · ' + diskSize(trashSummary().count) +
      ' 반환 · +' + number(trashSummary().cp) + ' CP' + (trashSummary().locked ? ' · 잠금 ' + number(trashSummary().locked) + '개 제외' : '') + '</div>' : '') +
    '<div class="collection">' + (!shown.length ? empty() : view === 'details' ? details(shown) : grid(shown)) + '</div>' +
    (max > 1 ? '<div class="pager"><button type="button" data-action="prev" ' + (!offset ? 'disabled' : '') + '>이전</button><span>' +
    number(offset + 1) + ' / ' + number(max) + '</span><button type="button" data-action="next" ' + (offset + 1 === max ? 'disabled' : '') + '>다음</button></div>' : '') + '</section>';
}
function empty() {
  const noMatch = query.value.trim() || filter !== 'all';
  return '<div class="empty"><div class="empty-art">' + folderIcon(3) + '</div><strong>' +
    (noMatch ? '조건에 맞는 폴더가 없습니다' : page === 'trash' ? '휴지통이 비어 있습니다' : '아직 생성된 폴더가 없습니다') + '</strong><p>' +
    (noMatch ? '검색어 또는 등급 필터를 바꿔보세요.' : page === 'trash' ? '삭제한 폴더는 여기에 표시됩니다.' : '위의 생성 버튼을 눌러 첫 번째 폴더를 만들어 보세요.') + '</p></div>';
}
function checkbox(folder) {
  return '<input type="checkbox" data-id="' + folder.id + '" aria-label="' + label(folder) + ' 선택"' + (selected.has(folder.id) ? ' checked' : '') + '>';
}
function lockBadge(folder) {
  return folder.locked ? ' <span class="lock-mark" role="img" aria-label="잠긴 폴더" title="잠긴 폴더">' + icon('lock') + '</span>' : '';
}
function grid(list) {
  return '<div class="grid ' + view + '">' + list.map(folder => '<label class="tile ' + (selected.has(folder.id) ? 'selected' : '') +
    '">' + checkbox(folder) + folderIcon(folder.grade) + '<span class="filename">' + label(folder) + lockBadge(folder) + '</span></label>').join('') + '</div>';
}
function details(list) {
  return '<div class="details"><table class="table"><thead><tr><th scope="col">선택</th><th scope="col">이름</th><th scope="col">등급</th><th scope="col">생성 날짜</th></tr></thead><tbody>' +
    list.map(f => '<tr class="' + (selected.has(f.id) ? 'selected' : '') + '"><td>' + checkbox(f) + '</td><td>' + folderIcon(f.grade) + ' ' + label(f) + lockBadge(f) +
      '</td><td>' + grades[f.grade].id + '</td><td>' + formatDate.format(f.time) + '</td></tr>').join('') + '</tbody></table></div>';
}
function dexPage() {
  const found = Object.keys(state.dex).length;
  const summary = '<div class="cards">' + grades.map(g => {
    const count = g.names.filter(name => state.dex[name]).length;
    return '<button class="rarity-button" type="button" data-grade="' + g.id + '" aria-pressed="' + (dexFilter === g.id) + '">' +
      g.id + '<br>' + count + ' / ' + g.names.length + ' · ' + percent(count / g.names.length * 100) + '</button>';
  }).join('') + '</div>';
  const rows = grades.flatMap((g, index) => dexFilter === 'all' || g.id === dexFilter ? g.names.map(name => {
    const data = state.dex[name];
    return [folderIcon(index) + ' ' + (!data && g.id === 'SECRET' ? '???' : name), g.id, data ? number(data.count) + '개' : '<span class="missing">미획득</span>',
      data ? formatDate.format(data.first) : '—', data ? number(data.at) + '회차' : '—'];
  }) : []);
  return '<h1 class="panel-title">수집 도감</h1><p class="subtitle">전체 ' + found + ' / ' + totalNames + '종 · ' + percent(found / totalNames * 100) +
    ' · 같은 등급을 다시 누르면 전체 도감이 표시됩니다.</p>' + summary + table(['폴더 이름', '등급', '누적 획득', '최초 획득 일시', '최초 획득 회차'], rows);
}
function table(headers, rows) {
  return '<div class="section-table"><table class="table"><thead><tr>' + headers.map(title => '<th scope="col">' + title + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
function statsPage() {
  const best = state.counts.findLastIndex(count => count > 0);
  const firstBest = best < 0 ? null : grades[best].names.filter(name => state.dex[name]).sort((a, b) => state.dex[a].at - state.dex[b].at)[0];
  const cards = [['누적 폴더 생성', number(state.total) + '개'], ['현재 보유 폴더', number(active) + '개'], ['누적 삭제', number(state.deleted) + '개'], ['v1.1 영구 삭제', number(state.growth.erased) + '개'],
    ['최고 희귀도', best < 0 ? '—' : grades[best].id], ['도감 완성률', percent(Object.keys(state.dex).length / totalNames * 100)]];
  return '<h1 class="panel-title">통계</h1><p class="subtitle">' + (firstBest ? '최고 희귀도 최초 획득 · ' + firstBest + ' · ' +
    number(state.dex[firstBest].at) + '회차 · ' + formatDate.format(state.dex[firstBest].first) : '폴더를 생성하면 획득 통계가 표시됩니다.') +
    '</p><div class="cards">' + cards.map(([title, value]) => '<div class="card"><small>' + title + '</small><strong>' + value + '</strong></div>').join('') +
    '</div>' + table(['등급', '누적 획득', '실제 획득 비율', '이론상 확률'], grades.map((g, i) => [folderIcon(i) + ' ' + g.id, number(state.counts[i]) + '개',
      state.total ? percent(state.counts[i] / state.total * 100) : '—', percent(g.weight / 100)]));
}
function awardsPage() {
  const hasLegacy = state.unlocked.includes(7);
  return '<h1 class="panel-title">업적</h1><p class="subtitle">' + state.unlocked.length + ' / ' + (achievements.length - Number(!hasLegacy)) + ' 달성</p>' +
    achievements.map(([title, description, , reward], i) => {
      if (i === 7 && !hasLegacy) return '';
      const won = state.unlocked.includes(i);
      return '<div class="achievement ' + (won ? 'unlocked' : '') + '"><div><strong>' + title + '</strong><br><small>' +
        (i === 5 && !state.dex[grades[5].names[0]] ? 'SECRET 최초 획득' : description) + (reward?.cp ? ' · 보상 ' + reward.cp + ' CP' : reward?.reduction ?
          ' · 처리 시간 ' + reward.reduction + '% 감소' : '') + '</small></div><small>' + (won ? '달성' : '미달성') + '</small></div>';
    }).join('');
}
function settingsPage() {
  return '<h1 class="panel-title">데이터 관리</h1><p class="subtitle">진행 상황은 이 브라우저에 자동 저장됩니다.</p>' + settings.map(([title, description, action, caption]) =>
    '<div class="settings-row"><div><strong>' + title + '</strong><p>' + description + '</p></div><button type="button" class="secondary ' + (action === 'reset' ? 'danger' : '') +
    '" data-mutate data-action="' + action + '">' + caption + '</button></div>').join('');
}
function toast(title, description) {
  const el = document.createElement('div');
  el.className = 'toast';
  const strong = document.createElement('strong');
  strong.textContent = title;
  el.append(strong, document.createTextNode(description));
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4800);
}
function reveal(list) {
  const rare = new Map();
  for (const f of list) {
    if (f.grade < 4) continue;
    const entry = rare.get(f.name) ?? { grade: f.grade, count: 0 };
    entry.count++;
    rare.set(f.name, entry);
  }
  if (!rare.size) return;
  const secret = list.some(f => f.grade === 5);
  dialog.innerHTML = folderIcon(secret ? 5 : 4) + '<h2 id="rare-heading">' + (secret ? 'SECRET 폴더 획득' : 'LEGENDARY 폴더 획득') + '</h2><p>' +
    (secret ? '호이! 초능력으로 폴더를 생성했습니다.' : '전설 등급의 폴더가 생성되었습니다.') + '</p><ul>' +
    Array.from(rare, ([name, entry]) => '<li>' + name + ' · ' + number(entry.count) + '개</li>').join('') +
    '</ul><form method="dialog"><button class="primary" autofocus>확인</button></form>';
  dialog.showModal();
}
function install(data) {
  state = data.state;
  folders = data.folders;
  active = folders.reduce((sum, folder) => sum + Number(!folder.trash), 0);
  invalidate();
}

function notice(title, message, onAccept, label = '확인', cancelLabel = '취소') {
  $('#system-heading').textContent = title;
  $('#system-message').textContent = message;
  $('#system-ok').textContent = label;
  $('#system-cancel').hidden = !onAccept;
  $('#system-cancel').textContent = cancelLabel;
  dialogAction = onAccept;
  const systemDialog = $('#system-dialog');
  systemDialog.returnValue = '';
  systemDialog.showModal();
}
$('#system-dialog').addEventListener('close', e => {
  const action = dialogAction;
  dialogAction = undefined;
  if (e.target.returnValue === 'accept') action?.();
});
const guidePrefix = 'soongtools.folder-gacha.guide.v1.';
const guideSeen = new Set();
function guideOnce(key, title, message, action, label) {
  if (dialog.open || $('#system-dialog').open || guideSeen.has(key)) return;
  try { if (localStorage.getItem(guidePrefix + key)) return; } catch { /* session fallback */ }
  notice(title, message, action, label, '나중에');
  guideSeen.add(key);
  try { localStorage.setItem(guidePrefix + key, '1'); } catch { /* session fallback */ }
}
function guideCleanup() {
  if (page !== 'folders' || active < 5 || state.growth.erased ||
      !folders.some(folder => !folder.trash && !folder.locked)) return;
  guideOnce('cleanup', '폴더를 정리해 보세요',
    '필요 없는 폴더를 선택하고 영구 삭제하면 디스크 공간이 돌아오고 정리 포인트(CP)를 얻어요. 일반 삭제는 휴지통으로만 이동해요.');
}
function guideUpgrade() {
  if (!state.growth.cp || state.growth.diskUpgrades || state.growth.cpu) return;
  const disk = disks[state.growth.disk + 1];
  const cpu = processors[state.growth.cpu + 1];
  const prices = [disk && '디스크 ' + number(disk.cost) + ' CP', cpu && '프로세서 ' + number(cpu.cost) + ' CP'].filter(Boolean).join(' · ');
  guideOnce('upgrade', 'CP로 업그레이드해 보세요',
    '제어판에서 CP로 디스크 용량을 늘리거나 대량 생성 시간을 줄일 수 있어요. ' + prices,
    () => goto('control'), '제어판 열기');
}
async function mutate(prepare) {
  if (busy || !store || dialog.open || $('#system-dialog').open) return;
  finishDrag();
  busy = true;
  main.querySelectorAll('[data-mutate]').forEach(el => { el.disabled = true; });
  $('#save-status').textContent = '저장 중…';
  let effect;
  let newly = [];
  try {
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    const change = await prepare(structuredClone(state));
    newly = awardNew(change.state);
    await store.write(change.state, change.write, { ...change.options, expected: state.revision ?? 0 });
    state = change.state;
    change.apply();
    if (change.keepSelection) trashTotals = undefined;
    else invalidate();
    effect = change.effect;
    $('#save-status').textContent = '저장 완료';
  } catch (error) {
    newly = [];
    if (error.code === 'revision') dialogAction = undefined;
    $('#save-status').textContent = '저장 실패';
    toast('변경사항을 저장하지 못했습니다', error.message);
    try { install(await store.load()); } catch { /* keep the previously loaded data */ }
  } finally {
    busy = false;
    render();
  }
  newly.forEach(i => toast('업적 달성 · ' + achievements[i][0], achievements[i][1]));
  effect?.();
}
const metadataChange = state => ({ state, write: [], keepSelection: true, apply() {} });

function make(amount) {
  const batch = batches.find(entry => entry.amount === amount);
  const status = generationStatus(state, batch, folders.length, Date.now());
  if (status === 'space') {
    const warn = () => notice('디스크 공간 부족', '디스크 공간이 부족합니다. 불필요한 폴더를 삭제하고 휴지통을 비우십시오.');
    if (state.growth.warned) warn();
    else void mutate(next => {
      next.growth.warned = true;
      return { ...metadataChange(next), effect: warn };
    });
    return;
  }
  if (status !== 'ready') return;
  void mutate(next => {
    const now = Date.now();
    if (batch.ms) next.growth.ready[amount] = now + cooldownMs(next, batch, now);
    const created = generate(next, amount, Math.random, now);
    for (const folder of created) folder.locked = folder.grade >= rareGrade;
    return { state: next, write: created, apply() { folders.push(...created); active += amount; },
      effect() { toast('폴더 생성 완료', amount === 1 ? label(created[0]) : number(amount) + '개 폴더가 추가되었습니다.'); reveal(created); guideCleanup(); } };
  });
}
function updateFolders(targets, change) {
  const edits = targets.map(f => ({ ...f, ...change }));
  const byId = new Map(edits.map(f => [f.id, f]));
  return { edits, apply() {
    for (let i = 0; i < folders.length; i++) {
      const update = byId.get(folders[i].id);
      if (update) folders[i] = update;
    }
  } };
}
function move(trash) {
  const targets = Array.from(selected.values()).filter(f => f.trash !== trash && (!trash || !f.locked));
  if (!targets.length) return;
  void mutate(next => {
    const { edits, apply } = updateFolders(targets, { trash });
    if (trash) next.deleted += edits.length;
    return { state: next, write: edits, apply() { apply(); active += (trash ? -1 : 1) * edits.length; } };
  });
}
function setLock(locked) {
  const targets = Array.from(selected.values()).filter(f => f.locked !== locked);
  if (!targets.length) return;
  void mutate(next => {
    const { edits, apply } = updateFolders(targets, { locked });
    return { state: next, write: edits, apply };
  });
}
function purge(allTrash = false) {
  const source = allTrash ? folders.filter(f => f.trash) : Array.from(selected.values());
  const targets = source.filter(f => !f.locked);
  if (!targets.length) return;
  const summary = cleanupSummary(targets);
  const body = number(summary.count) + '개 폴더를 영구 삭제합니다. 반환 용량 ' + diskSize(summary.count) +
    ' · 획득 예정 ' + number(summary.cp) + ' CP.';
  const commit = () => void mutate(next => {
    creditCleanup(next, summary);
    const remove = targets.map(f => f.id);
    const ids = new Set(remove);
    const fromActive = targets.reduce((sum, f) => sum + Number(!f.trash), 0);
    next.deleted += fromActive;
    return {
      state: next, write: [], options: { remove }, apply() {
        folders = folders.filter(f => !ids.has(f.id));
        active -= fromActive;
      },
      effect() { toast('영구 삭제 완료', diskSize(summary.count) + ' 반환 · +' + number(summary.cp) + ' CP'); guideUpgrade(); },
    };
  });
  if (summary.rare) notice('희귀 폴더 영구 삭제 확인', body + ' EPIC 이상 ' + number(summary.rare) + '개가 포함되어 있습니다.', commit, '영구 삭제');
  else notice(allTrash ? '휴지통 비우기' : '영구 삭제 확인', body, commit, '영구 삭제');
}
function runDefrag() {
  if (defragStatus(state, Date.now()).phase !== 'ready') return;
  void mutate(next => {
    startDefrag(next, Date.now());
    return metadataChange(next);
  });
}
function buy(key) {
  void mutate(next => {
    upgrade(next, key);
    return metadataChange(next);
  });
}
function replace(data) {
  void mutate(() => ({ state: data.state, write: data.folders, options: { clear: true }, apply() { install(data); } }));
}
function exportSave() {
  const blob = new Blob([JSON.stringify({ version: SAVE_VERSION, state, folders })], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'SoongTools-save-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#nav').addEventListener('click', e => {
  const nav = e.target.closest('[data-page]');
  if (nav) goto(nav.dataset.page);
});
$('#back').onclick = () => { if (position > 0) { position--; switchPage(); } };
$('#forward').onclick = () => { if (position < history.length - 1) { position++; switchPage(); } };
query.addEventListener('input', () => { invalidate(); render(); });
function syncSelection() {
  main.querySelectorAll('[data-id]').forEach(input => {
    const checked = selected.has(Number(input.dataset.id));
    input.checked = checked;
    input.closest('.tile, tr').classList.toggle('selected', checked);
  });
  const action = $('[data-selected]');
  if (action) {
    const summary = cleanupSummary(selected.values());
    action.disabled = busy || !(page === 'trash' ? selected.size : summary.count);
    const preview = $('#cleanup-preview');
    preview.textContent = selected.size ? diskSize(summary.count) + ' 반환 · +' + number(summary.cp) + ' CP' +
      (summary.locked ? ' · 잠금 ' + number(summary.locked) + '개 제외' : '') : '폴더를 선택하면 반환 용량과 CP가 표시됩니다.';
    for (const button of main.querySelectorAll('[data-selection]')) {
      const enabled = button.dataset.selection === 'unlock' ? summary.locked : summary.count;
      button.disabled = busy || !enabled;
    }
  }
  updateStatus();
}

function finishDrag(restore = false) {
  if (!drag) return;
  const { pointer, initialSelection, started } = drag;
  drag = undefined;
  marquee.hidden = true;
  if (main.hasPointerCapture(pointer)) main.releasePointerCapture(pointer);
  if (started && restore) {
    selected.clear();
    initialSelection.forEach((folder, id) => selected.set(id, folder));
    syncSelection();
  }
}

main.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.isPrimary) return;
  suppressClick = false;
  if (e.pointerType === 'touch' || busy || e.target.closest('input, .empty')) return;
  const collection = e.target.closest('.collection');
  if (!collection || !collection.querySelector('[data-id]')) return;
  drag = {
    pointer: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    collection,
    initialSelection: new Map(selected),
    visible: new Map(results().slice(offset * size, (offset + 1) * size).map(f => [f.id, f])),
    additive: e.ctrlKey || e.metaKey || e.shiftKey,
    started: false,
  };
});

window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pointer) return;
  if (!drag.started) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.started = true;
    suppressClick = true;
    main.setPointerCapture(e.pointerId);
    marquee.hidden = false;
  }
  const bounds = drag.collection.getBoundingClientRect();
  const left = Math.max(bounds.left, Math.min(drag.x, e.clientX));
  const top = Math.max(bounds.top, Math.min(drag.y, e.clientY));
  const right = Math.min(bounds.right, Math.max(drag.x, e.clientX));
  const bottom = Math.min(bounds.bottom, Math.max(drag.y, e.clientY));
  Object.assign(marquee.style, {
    left: left + 'px', top: top + 'px',
    width: Math.max(1, right - left) + 'px', height: Math.max(1, bottom - top) + 'px',
  });
  selected.clear();
  if (drag.additive) drag.initialSelection.forEach((folder, id) => selected.set(id, folder));
  drag.collection.querySelectorAll('[data-id]').forEach(input => {
    const rect = input.closest('.tile, tr').getBoundingClientRect();
    if (rect.left < right && rect.right > left && rect.top < bottom && rect.bottom > top) {
      const id = Number(input.dataset.id);
      selected.set(id, drag.visible.get(id));
    }
  });
  syncSelection();
});

window.addEventListener('pointerup', e => {
  if (e.pointerId === drag?.pointer) finishDrag();
});
window.addEventListener('pointercancel', e => {
  if (e.pointerId === drag?.pointer) finishDrag(true);
});
main.addEventListener('lostpointercapture', e => {
  if (e.pointerId === drag?.pointer) finishDrag(true);
});
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drag?.started) {
    e.preventDefault();
    finishDrag(true);
  }
});
window.addEventListener('blur', () => finishDrag(true));
main.addEventListener('click', e => {
  if (!suppressClick || e.detail === 0) return;
  suppressClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

function bulkSelect(mode) {
  selected.clear();
  if (mode === 'all') {
    for (const f of results()) if (!f.locked) selected.set(f.id, f);
  } else if (mode === 'duplicates' || mode === 'keep') {
    const directory = folders.filter(f => f.trash === (page === 'trash'));
    const counts = new Map();
    for (const f of directory) counts.set(f.name, (counts.get(f.name) ?? 0) + 1);
    const keep = mode === 'keep' ? duplicateKeepers(directory) : null;
    for (const f of results()) {
      if (!f.locked && counts.get(f.name) > 1 && keep?.get(f.name) !== f) selected.set(f.id, f);
    }
  }
  syncSelection();
}
main.addEventListener('change', e => {
  const input = e.target;
  if (input.id === 'sort') { sort = input.value; invalidate(); render(); $('#sort')?.focus(); }
  if (input.id === 'filter') { filter = input.value; invalidate(); render(); $('#filter')?.focus(); }
  if (input.id === 'bulk') {
    if (input.value) bulkSelect(input.value);
    input.value = '';
  }
  if (!input.dataset.id) return;
  const id = Number(input.dataset.id);
  if (input.checked) selected.set(id, results().slice(offset * size, (offset + 1) * size).find(f => f.id === id));
  else selected.delete(id);
  syncSelection();
});
main.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.goto) { goto(el.dataset.goto); return; }
  if (el.dataset.view) { view = el.dataset.view; render(); return; }
  if (el.dataset.grade) {
    dexFilter = dexFilter === el.dataset.grade ? 'all' : el.dataset.grade;
    render();
    return;
  }
  const action = el.dataset.action;
  if (action === 'select') {
    const visible = results().slice(offset * size, (offset + 1) * size);
    const all = visible.every(f => selected.has(f.id));
    for (const f of visible) { if (all) selected.delete(f.id); else selected.set(f.id, f); }
    render();
  }
  if (action === 'prev' || action === 'next') { offset += action === 'prev' ? -1 : 1; render(); }
  if (busy || !store) return;
  if (action === 'generate') make(Number(el.dataset.amount));
  if (action === 'trash' || action === 'restore') move(action === 'trash');
  if (action === 'empty' || action === 'purge') purge(action === 'empty');
  if (action === 'lock' || action === 'unlock') setLock(action === 'lock');
  if (action === 'upgrade') buy(el.dataset.upgrade);
  if (action === 'defrag') runDefrag();
  if (action === 'export') exportSave();
  if (action === 'import') $('#import-file').click();
  if (action === 'reset' && confirm('전체 데이터를 초기화할까요? 이 작업은 되돌릴 수 없습니다.')) replace({ state: freshGame(), folders: [] });
});
$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || busy) return;
  try {
    const data = validateSave(JSON.parse(await file.text()));
    if (!busy && confirm('불러온 세이브로 현재 진행 상황을 교체할까요?')) replace(data);
  } catch (error) {
    toast('세이브 불러오기 실패', error instanceof SyntaxError ? '올바른 JSON 파일을 선택하세요.' : error.message);
  }
});
render();
try {
  store = await openStore();
  install(await store.load());
  busy = false;
  $('#save-status').textContent = '로컬 저장 준비 완료';
} catch (error) {
  $('#save-status').textContent = '저장소 연결 실패';
  $('.brand-right').textContent = '저장소 연결 실패';
  toast('저장소를 열 수 없습니다', error.message);
}
render();

// Refresh only the live controls. Defrag completion can also be detected after a reload.
setInterval(() => {
  const now = Date.now();
  tick(now);
  if (!busy && store && !dialog.open && !$('#system-dialog').open && !state.unlocked.includes(DEFRAG_AWARD_ID) &&
      achievements[DEFRAG_AWARD_ID][2](state, now)) {
    void mutate(metadataChange);
  }
}, 250);
