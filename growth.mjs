import { achievements, fresh, totalNames } from './catalog.mjs';

export const SAVE_VERSION = 2;
export const batches = [
  { amount: 1, total: 0, ms: 0 },
  { amount: 10, total: 100, ms: 1000 },
  { amount: 100, total: 1000, ms: 15000 },
  { amount: 1000, total: 10000, ms: 180000 },
  { amount: 10000, species: totalNames, ms: 600000 },
];
export const disks = [
  { mb: 128, cost: 0 }, { mb: 512, cost: 80 }, { mb: 2048, cost: 300 },
  { mb: 8192, cost: 1200 }, { mb: 32768, cost: 5000 }, { mb: 131072, cost: 20000 },
  { mb: 524288, cost: 80000 }, { mb: 2097152, cost: 320000 },
];
export const processors = [
  { reduction: 0, cost: 0 }, { reduction: 10, cost: 100 }, { reduction: 20, cost: 400 },
  { reduction: 35, cost: 1500 }, { reduction: 50, cost: 6000 }, { reduction: 65, cost: 25000 },
  { reduction: 80, cost: 100000 },
];
export const cleanupPoints = [1, 2, 5, 20, 100, 1000];
export const rareGrade = 3;
export const defrag = { cost: 50, workMs: 10000, effectMs: 120000, recoveryMs: 300000, multiplier: 0.5 };
export const maxAwardReduction = 10;

// Legacy achievement IDs stay fixed. ID 7 is visible only for users who already earned it.
export const awards = [
  ...achievements.map((award, id) => id === 7 ? ['가비지 컬렉터 (v1)', award[1], () => false] : award),
  ['저장공간 부족', '최초 용량 부족 경고', s => s.growth.warned],
  ['가비지 컬렉터', '폴더 1,000개 영구 삭제', s => s.growth.erased >= 1000, { cp: 10 }],
  ['하드웨어 매니아', '디스크 업그레이드 3회', s => s.growth.diskUpgrades >= 3, { cp: 10 }],
  ['시스템 관리자', '프로세서 업그레이드 3회', s => s.growth.cpu >= 3, { reduction: 2 }],
  ['디스크 관리 전문가', '조각 모음 10회 완료', (s, now) => s.growth.defragRuns - Number(now < s.growth.defragUntil - defrag.effectMs - defrag.recoveryMs) >= 10, { reduction: 3 }],
  ['디지털 데이터센터', '128GB 디스크 달성', s => s.growth.disk >= 5, { reduction: 2 }],
  ['빅데이터', '누적 100,000개 생성', s => s.total >= 100000, { cp: 25 }],
  ['숭늉그룹 전산실', '누적 1,000,000개 생성', s => s.total >= 1000000, { reduction: 3 }],
];
export const DEFRAG_AWARD_ID = awards.findIndex(([title]) => title === '디스크 관리 전문가');
export const unlockedFor = (s, batch) => batch.species ? Object.keys(s.dex).length >= batch.species : s.total >= batch.total;
export const capacity = s => disks[s.growth.disk].mb;
export const available = (s, used) => Math.max(0, capacity(s) - used);
export const awardReduction = s => Math.min(maxAwardReduction,
  s.unlocked.reduce((sum, id) => sum + (awards[id]?.[3]?.reduction ?? 0), 0));

export function awardNew(s, now = Date.now(), pay = true) {
  const newly = awards.flatMap(([, , test], id) => !s.unlocked.includes(id) && test(s, now) ? [id] : []);
  for (const id of newly) {
    s.unlocked.push(id);
    if (pay) s.growth.cp += awards[id][3]?.cp ?? 0;
  }
  return newly;
}

export function blankGrowth(disk = 0) {
  return { cp: 0, disk, diskUpgrades: 0, cpu: 0, ready: {}, warned: false, erased: 0, defragUntil: 0, defragRuns: 0 };
}

export const freshGame = () => ({ ...fresh(), schema: SAVE_VERSION, growth: blankGrowth() });

export function migrate(state, folders) {
  if (state.schema === SAVE_VERSION) return { state, folders, migrated: false };
  if (state.schema !== undefined && state.schema !== 1) throw new Error('이 버전에서 열 수 없는 세이브입니다.');
  const tier = disks.findIndex(disk => disk.mb >= folders.length);
  const next = { ...state, schema: SAVE_VERSION, growth: blankGrowth(tier < 0 ? disks.length - 1 : tier) };
  awardNew(next, Date.now(), false);
  for (const folder of folders) folder.locked = folder.grade >= rareGrade;
  return { state: next, folders, migrated: true };
}

export function defragStatus(s, now) {
  const readyAt = s.growth.defragUntil;
  const effectEnd = readyAt - defrag.recoveryMs;
  const workEnd = effectEnd - defrag.effectMs;
  if (now < workEnd) return { phase: 'working', remaining: workEnd - now };
  if (now < effectEnd) return { phase: 'active', remaining: effectEnd - now };
  if (now < readyAt) return { phase: 'waiting', remaining: readyAt - now };
  return { phase: 'ready', remaining: 0 };
}
export function cooldownMs(s, batch, now) {
  const boost = defragStatus(s, now).phase === 'active' ? defrag.multiplier : 1;
  return Math.round(batch.ms * (1 - processors[s.growth.cpu].reduction / 100) * (1 - awardReduction(s) / 100) * boost);
}
export function generationStatus(s, batch, used, now) {
  if (!batch || !unlockedFor(s, batch)) return 'locked';
  if ((s.growth.ready[batch.amount] ?? 0) > now) return 'waiting';
  if (available(s, used) < batch.amount) return 'space';
  return 'ready';
}
export function startDefrag(s, now) {
  if (s.growth.cp < defrag.cost || defragStatus(s, now).phase !== 'ready') return false;
  s.growth.cp -= defrag.cost;
  s.growth.defragRuns++;
  s.growth.defragUntil = now + defrag.workMs + defrag.effectMs + defrag.recoveryMs;
  return true;
}
export function upgrade(s, key) {
  const levels = key === 'disk' ? disks : key === 'cpu' ? processors : [];
  const next = levels[s.growth[key] + 1];
  if (!next || s.growth.cp < next.cost) return false;
  s.growth.cp -= next.cost;
  s.growth[key]++;
  if (key === 'disk') s.growth.diskUpgrades++;
  return true;
}
export function cleanupSummary(folders) {
  const summary = { count: 0, cp: 0, rare: 0, locked: 0 };
  for (const f of folders) {
    if (f.locked) {
      summary.locked++;
      continue;
    }
    summary.count++;
    summary.cp += cleanupPoints[f.grade];
    summary.rare += Number(f.grade >= rareGrade);
  }
  return summary;
}
export function creditCleanup(s, summary) {
  s.growth.cp += summary.cp;
  s.growth.erased += summary.count;
}
export function duplicateKeepers(folders) {
  const keep = new Map();
  for (const folder of folders) {
    const current = keep.get(folder.name);
    if (!current || (folder.locked && !current.locked) ||
        (folder.locked === current.locked && folder.id < current.id)) keep.set(folder.name, folder);
  }
  return keep;
}
