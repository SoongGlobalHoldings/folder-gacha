import { grades } from './catalog.mjs';
import { awards, batches, disks, freshGame, migrate, processors, SAVE_VERSION } from './growth.mjs';

const blockSize = 2048;

function readFolders(store) {
  const rows = [];
  return new Promise((resolve, reject) => {
    function next(range) {
      const req = store.getAll(range, blockSize);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const block = req.result;
        rows.push(...block);
        if (block.length < blockSize) resolve(rows);
        else next(IDBKeyRange.lowerBound(block.at(-1).id, true));
      };
    }
    next(null);
  });
}

const request = req => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export async function openStore() {
  // Keep the original database key so the SoongTools update retains existing saves.
  const opening = indexedDB.open('sungtools-folder-gacha', 1);
  opening.onupgradeneeded = () => {
    const db = opening.result;
    db.createObjectStore('state');
    db.createObjectStore('folders', { keyPath: 'id' });
  };
  const db = await request(opening);
  db.onversionchange = () => db.close();
  return {
    async load() {
      const tx = db.transaction(['state', 'folders']);
      const [state, folders] = await Promise.all([
        request(tx.objectStore('state').get('main')),
        readFolders(tx.objectStore('folders')),
      ]);
      const data = migrate(state ?? freshGame(), folders);
      if (data.migrated) {
        try {
          await this.write(data.state, data.folders, { expected: state.revision ?? 0 });
        } catch (error) {
          if (error.code === 'revision') return this.load();
          throw error;
        }
      }
      return data;
    },
    write(state, folders, { clear = false, remove = [], expected } = {}) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['state', 'folders'], 'readwrite');
        let conflict = false;
        tx.oncomplete = resolve;
        tx.onabort = () => reject(conflict ? Object.assign(new Error('다른 탭에서 데이터가 변경되었습니다.'), { code: 'revision' }) : tx.error);
        const meta = tx.objectStore('state');
        const read = meta.get('main');
        read.onsuccess = () => {
          const revision = read.result?.revision ?? 0;
          if (revision !== expected) {
            conflict = true;
            tx.abort();
            return;
          }
          state.revision = revision + 1;
          meta.put(state, 'main');
          const store = tx.objectStore('folders');
          if (clear) store.clear();
          let cursor = 0;
          const total = remove.length + folders.length;
          function writeBlock() {
            const end = Math.min(total, cursor + blockSize);
            let last;
            for (; cursor < end; cursor++) {
              last = cursor < remove.length ? store.delete(remove[cursor]) : store.put(folders[cursor - remove.length]);
            }
            if (cursor < total) last.onsuccess = writeBlock;
          }
          writeBlock();
        };
      });
    },
  };
}

export function validateSave(save) {
  const fail = () => { throw new Error('지원하지 않거나 손상된 세이브 파일입니다.'); };
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const date = n => natural(n) && n <= 8640000000000000;
  if (![1, SAVE_VERSION].includes(save?.version) || !Array.isArray(save.folders)) fail();
  const legacy = save.version === 1;
  const s = save.state;
  if (!s || !natural(s.total) || !natural(s.deleted) || !Array.isArray(s.counts) ||
      s.counts.length !== grades.length || !Array.isArray(s.unlocked) || !s.dex ||
      typeof s.dex !== 'object' || Array.isArray(s.dex)) fail();
  const clean = freshGame();
  clean.total = s.total;
  clean.deleted = s.deleted;
  clean.unlocked = [...new Set(s.unlocked.filter(id => Number.isInteger(id) && id >= 0 && id < (legacy ? 9 : awards.length)))];
  const entries = new Map(grades.flatMap((grade, index) => grade.names.map(name => [name, index])));
  const firstIds = new Set();
  for (const [name, entry] of Object.entries(s.dex)) {
    if (!entries.has(name) || !entry || !natural(entry.count) || !entry.count || !date(entry.first) ||
        !natural(entry.at) || !entry.at || entry.at > s.total || firstIds.has(entry.at)) fail();
    firstIds.add(entry.at);
    clean.dex[name] = { count: entry.count, first: entry.first, at: entry.at };
    clean.counts[entries.get(name)] += entry.count;
  }
  if (clean.counts.some((count, grade) => count !== s.counts[grade]) ||
      clean.counts.reduce((sum, count) => sum + count, 0) !== s.total ||
      s.deleted < s.total - save.folders.length) fail();
  const ids = new Set();
  const serials = new Set();
  const folders = save.folders.map(folder => {
    if (!folder || !entries.has(folder.name) || entries.get(folder.name) !== folder.grade ||
        !natural(folder.id) || folder.id === 0 || folder.id > s.total || ids.has(folder.id) ||
        !natural(folder.serial) || !folder.serial || folder.serial > clean.dex[folder.name]?.count ||
        !clean.dex[folder.name] || folder.id < clean.dex[folder.name].at ||
        (folder.serial === 1) !== (folder.id === clean.dex[folder.name].at) ||
        !date(folder.time) || typeof folder.trash !== 'boolean' || (!legacy && typeof folder.locked !== 'boolean')) fail();
    const key = folder.name + ':' + folder.serial;
    if (serials.has(key)) fail();
    ids.add(folder.id);
    serials.add(key);
    return { id: folder.id, grade: folder.grade, name: folder.name, serial: folder.serial, time: folder.time, trash: folder.trash, locked: folder.locked };
  });
  if (s.deleted < s.total - folders.length + folders.filter(folder => folder.trash).length) fail();
  if (legacy) {
    delete clean.schema;
    return migrate(clean, folders);
  }
  const g = s.growth;
  if (s.schema !== SAVE_VERSION || !g || !natural(g.cp) || !natural(g.disk) || g.disk >= disks.length ||
      !natural(g.cpu) || g.cpu >= processors.length || !natural(g.diskUpgrades) || g.diskUpgrades > g.disk ||
      !natural(g.erased) || g.erased > s.total - folders.length || typeof g.warned !== 'boolean' ||
      !date(g.defragUntil) || !natural(g.defragRuns) || !g.ready || typeof g.ready !== 'object' ||
      Array.isArray(g.ready)) fail();
  const ready = {};
  for (const [amount, time] of Object.entries(g.ready)) {
    if (!batches.some(batch => String(batch.amount) === amount && batch.ms > 0) || !date(time)) fail();
    ready[amount] = time;
  }
  clean.growth = {
    cp: g.cp, disk: g.disk, diskUpgrades: g.diskUpgrades, cpu: g.cpu, ready,
    warned: g.warned, erased: g.erased, defragUntil: g.defragUntil, defragRuns: g.defragRuns,
  };
  return { state: clean, folders, migrated: false };
}
