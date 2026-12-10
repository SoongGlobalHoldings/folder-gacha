export const grades = [
  { id: 'NORMAL', weight: 6999, color: '#f5c65c', light: '#ffe7a1', dark: '#ac7926', names: '참새 갈매기 거위 기러기 까마귀 까치 꿩 닭 병아리 비둘기 오리 제비 메추라기 구김새 금새 낌새 냄새 노새 눈깜짝할새 닷새 매무새 모양새 생김새 쓰임새 어느새 억새 옥새 요새 이음새 잎새 짜임새 추임새 틈새' },
  { id: 'UNCOMMON', weight: 2000, color: '#8fce81', light: '#c5ecac', dark: '#4d984f', names: '가마우지 개개비 고니 곤줄박이 꼬리치레 꾀꼬리 나무발발이 논병아리 느시 독수리 동고비 두견 두루미 따오기 딱따구리 뜸부기 마도요 말똥가리 매 밀화부리 발구지 부엉이 뻐꾸기 새홀리기 솔개 아비 양진이 어치 오목눈이 올빼미 왜가리 원앙 조롱이 종다리 지빠귀 직박구리 찌르레기 할미새사촌 해오라기' },
  { id: 'RARE', weight: 800, color: '#80b7f3', light: '#b9dbff', dark: '#5084c8', names: '화식조 극락조 넓적부리황새 물총새 팔색조 황조롱이 키위 벌새 케아 카카포' },
  { id: 'EPIC', weight: 190, color: '#b497ee', light: '#dac7ff', dark: '#7955bc', names: '도도 모아 여행비둘기 큰바다쇠오리 코끼리새 시조새 미크로랍토르 안키오르니스' },
  { id: 'LEGENDARY', weight: 10, color: '#ffb83f', light: '#ffe395', dark: '#ad6b1a', names: '티라노사우루스 벨로키랍토르 데이노니쿠스' },
  { id: 'SECRET', weight: 1, color: '#f797bf', light: '#ffcbe0', dark: '#b94e7b', names: '둘리' },
].map(grade => ({ ...grade, names: grade.names.split(' ') }));

export const birds = grades[0].names.slice(0, 13);
export const totalNames = grades.reduce((sum, grade) => sum + grade.names.length, 0);

export const achievements = [
  ['새 폴더', '최초 폴더 생성', s => s.total >= 1],
  ['조류 보호구역', '폴더 100개 생성', s => s.total >= 100],
  ['다운로드 폴더의 재앙', '폴더 1,000개 생성', s => s.total >= 1000],
  ['디지털 고고학자', 'EPIC 최초 획득', s => s.counts[3] > 0],
  ['쥬라기 파크', 'LEGENDARY 최초 획득', s => s.counts[4] > 0],
  ['쌍문동의 기적', '둘리 최초 획득', s => s.counts[5] > 0],
  ['파일 정리 실패', '폴더 10,000개 생성', s => s.total >= 10000],
  ['가비지 컬렉터', '폴더 1,000개 삭제', s => s.deleted >= 1000],
  ['조류학자', '일반 조류 도감 완성 (13종)', s => birds.every(name => s.dex[name])],
];

export function draw(random = Math.random) {
  let ticket = Math.floor(random() * 10000);
  const grade = grades.findIndex(entry => (ticket -= entry.weight) < 0);
  const names = grades[grade].names;
  return { grade, name: names[Math.floor(random() * names.length)] };
}

export function fresh() {
  return { total: 0, deleted: 0, counts: grades.map(() => 0), dex: {}, unlocked: [] };
}

export function generate(state, amount, random = Math.random, now = Date.now()) {
  return Array.from({ length: amount }, () => {
    const { grade, name } = draw(random);
    const id = ++state.total;
    state.counts[grade]++;
    const entry = state.dex[name] ??= { count: 0, first: now, at: id };
    const serial = ++entry.count;
    return { id, grade, name, serial, time: now, trash: false };
  });
}

export const label = folder => folder.name + (folder.serial > 1 ? ' (' + folder.serial.toLocaleString('en-US').replaceAll(',', '') + ')' : '');
