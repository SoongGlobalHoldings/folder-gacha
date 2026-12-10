import { awardReduction, available, batches, capacity, defrag, defragStatus, disks, processors } from './growth.mjs';

export const number = n => n.toLocaleString('ko-KR');
export function diskSize(mb) {
  if (mb >= 1048576 && mb % 1048576 === 0) return number(mb / 1048576) + ' TB';
  if (mb >= 1024 && mb % 1024 === 0) return number(mb / 1024) + ' GB';
  return number(mb) + ' MB';
}

export function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds < 60 ? seconds + '초' : Math.floor(seconds / 60) + '분 ' + seconds % 60 + '초';
}

export function configuredDuration(ms) {
  if (!ms) return '없음';
  const minutes = Math.floor(ms / 60000);
  const seconds = ms % 60000 / 1000;
  const tail = seconds.toLocaleString('ko-KR', { maximumFractionDigits: 3 }) + '초';
  return minutes ? minutes + '분' + (seconds ? ' ' + tail : '') : tail;
}

export function meter(state, used) {
  const total = capacity(state);
  return '<div class="drive-meter"><div><strong>로컬 디스크 (C:)</strong><span>' + diskSize(available(state, used)) +
    ' 남음</span></div><progress max="' + total + '" value="' + Math.min(used, total) + '" aria-label="가상 디스크 사용량"></progress><small>' +
    diskSize(used) + ' 사용 / ' + diskSize(total) + ' 전체</small></div>';
}
export function computerPage(state, used, active) {
  return '<h1 class="panel-title">내 컴퓨터</h1><p class="subtitle">하드 디스크 드라이브</p><section class="system-card">' +
    meter(state, used) + '<div class="system-metrics"><span>폴더 <strong>' + number(active) + '개</strong></span><span>휴지통 <strong>' +
    number(used - active) + '개</strong></span><span>정리 포인트 <strong>' + number(state.growth.cp) + ' CP</strong></span></div>' +
    '<div class="system-links"><button class="secondary" data-goto="folders">디스크 열기</button><button class="secondary" data-goto="properties">시스템 속성</button></div></section>';
}
function upgradeCard(state, key, levels, title, format) {
  const current = state.growth[key];
  const next = levels[current + 1];
  return '<section class="system-card"><h2>' + title + '</h2><p>현재 <strong>' + format(levels[current], current) + '</strong></p>' +
    (next ? '<p>다음 단계 <strong>' + format(next, current + 1) + '</strong></p><button class="primary" data-mutate data-action="upgrade" data-upgrade="' +
      key + '"' + (state.growth.cp < next.cost ? ' disabled' : '') + '>업그레이드 · ' + number(next.cost) + ' CP</button>' :
      '<p>최대 단계에 도달했습니다.</p>') + '</section>';
}
export function controlPage(state) {
  return '<div class="heading"><h1 class="panel-title">제어판</h1><span class="cp-chip">' + number(state.growth.cp) + ' CP</span></div>' +
    '<div class="system-grid">' +
    upgradeCard(state, 'disk', disks, '디스크 용량', level => diskSize(level.mb)) +
    upgradeCard(state, 'cpu', processors, '프로세서', (level, index) => index + '단계 · 처리 시간 ' + level.reduction + '% 감소') +
    '</div><div class="system-links"><button class="secondary" data-goto="defrag">디스크 조각 모음</button>' +
    '<button class="secondary" data-goto="properties">시스템 속성</button></div>';
}
export function defragPage(state) {
  return '<div class="heading"><h1 class="panel-title">디스크 조각 모음</h1><span class="cp-chip">' + number(state.growth.cp) +
    ' CP</span></div><section class="system-card"><h2>로컬 디스크 (C:)</h2><p>' + duration(defrag.workMs) + ' 작업 후 ' +
    duration(defrag.effectMs) + ' 동안 새 대량 생성 작업의 처리 시간이 ' + Math.round((1 - defrag.multiplier) * 100) + '% 감소합니다.</p><div class="defrag-blocks" aria-hidden="true">' +
    '<i></i>'.repeat(32) + '</div><progress id="defrag-progress" max="100" value="0" aria-label="조각 모음 진행률"></progress>' +
    '<p id="defrag-status"></p><button class="primary" data-mutate data-action="defrag">조각 모음 실행 · ' + number(defrag.cost) + ' CP</button></section>';
}
export function propertyPage(state) {
  return '<h1 class="panel-title">시스템 속성</h1><div class="system-card"><dl class="properties"><dt>디스크</dt><dd>' +
    state.growth.disk + '단계 · ' + diskSize(capacity(state)) + '</dd><dt>프로세서</dt><dd>' + state.growth.cpu +
    '단계 · ' + processors[state.growth.cpu].reduction + '% 감소</dd><dt>업적 효과</dt><dd>' + awardReduction(state) +
    '% 감소</dd><dt>조각 모음</dt><dd id="defrag-status"></dd></dl><table class="table"><thead><tr><th>생성 수량</th>' +
    '<th>기본 처리 시간</th><th>현재 적용 시간</th></tr></thead><tbody>' + batches.map(batch => '<tr><td>' +
    number(batch.amount) + '개</td><td>' + configuredDuration(batch.ms) + '</td><td data-effective="' +
    batch.amount + '"></td></tr>').join('') + '</tbody></table></div>';
}
export function tickDefrag(root, state, busy, now) {
  const status = root.querySelector('#defrag-status');
  if (!status) return;
  const { phase, remaining } = defragStatus(state, now);
  const labels = { ready: '실행 가능', working: '조각 모음 진행 중', active: '최적화 적용 중', waiting: '재사용 대기 중' };
  status.textContent = labels[phase] + (remaining ? ' · ' + duration(remaining) : '');
  const run = root.querySelector('[data-action="defrag"]');
  if (!run) return;
  run.disabled = busy || phase !== 'ready' || state.growth.cp < defrag.cost;
  const work = phase === 'working' ? 1 - remaining / defrag.workMs : Number(phase === 'active' || phase === 'waiting');
  root.querySelector('#defrag-progress').value = work * 100;
  root.querySelectorAll('.defrag-blocks i').forEach((block, index) => block.classList.toggle('done', index < Math.floor(work * 32)));
}
