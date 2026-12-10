import assert from 'node:assert/strict';
import { draw, fresh, generate, grades, label, totalNames } from './catalog.mjs';
import {
  awardNew, awardReduction, available, batches, capacity, cleanupSummary, cooldownMs, creditCleanup, defrag,
  defragStatus, disks, duplicateKeepers, freshGame, generationStatus, migrate, processors, SAVE_VERSION, startDefrag, upgrade,
} from './growth.mjs';
import { validateSave } from './storage.mjs';

const at = 1_800_000_000_000;
let seed = 123456789;
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}
assert.equal(totalNames, 94);
assert.equal(new Set(grades.flatMap(grade => grade.names)).size, totalNames);
const exact = grades.map(() => 0);
for (let slot = 0; slot < 10000; slot++) {
  let calls = 0;
  const result = draw(() => calls++ === 0 ? (slot + .5) / 10000 : 0);
  assert.equal(calls, 2);
  exact[result.grade]++;
}
assert.deepEqual(exact, [6999, 2000, 800, 190, 10, 1]);
const trials = 2_000_000;
const simulation = grades.map(() => 0);
for (let i = 0; i < trials; i++) simulation[draw(random).grade]++;
for (const [i, grade] of grades.entries()) {
  const p = grade.weight / 10000;
  assert.ok(Math.abs(simulation[i] - trials * p) < 5 * Math.sqrt(trials * p * (1 - p)));
}

const initial = freshGame();
assert.equal(capacity(initial), 128);
assert.equal(generationStatus(initial, batches[0], 0, at), 'ready');
assert.equal(generationStatus(initial, batches[1], 0, at), 'locked');
assert.equal(upgrade(initial, 'disk'), false);
const normal = generate(initial, 127, () => 0, at).map(f => ({ ...f, locked: false }));
const epic = { ...generate(initial, 1, () => .98, at)[0], locked: true };
assert.equal(epic.grade, 3);
assert.equal(generationStatus(initial, batches[0], 128, at), 'space');
assert.equal(generationStatus(initial, batches[1], 128, at), 'space');
assert.deepEqual(initial.growth.ready, {});
const first = normal[0];
assert.equal(label(normal[1]), first.name + ' (2)');
assert.equal(duplicateKeepers([...normal, epic]).get(first.name), first);
const toTrash = normal.map(f => ({ ...f, trash: true }));
assert.equal(available(initial, toTrash.length + 1), 0);
assert.equal(initial.growth.cp, 0);
assert.equal(available(initial, normal.length + 1), 0);
assert.equal(cleanupSummary([epic]).locked, 1);
assert.equal(cleanupSummary([epic]).cp, 0);
assert.equal(cleanupSummary([{ ...epic, locked: false }]).cp, 20);
const deletion = cleanupSummary(toTrash);
assert.equal(deletion.count, 127);
assert.equal(deletion.cp, 127);
initial.deleted += deletion.count;
creditCleanup(initial, deletion);
assert.equal(initial.dex[first.name].count, 127);
assert.equal(available(initial, 1), 127);
assert.equal(upgrade(initial, 'disk'), true);
assert.equal(upgrade(initial, 'disk'), false);
assert.equal(initial.growth.cp, 47);
assert.equal(capacity(initial), 512);

const gates = freshGame();
for (const batch of batches.slice(1, 4)) {
  gates.total = batch.total - 1;
  assert.equal(generationStatus(gates, batch, 0, at), 'locked');
  gates.total++;
  assert.notEqual(generationStatus(gates, batch, 0, at), 'locked');
}
assert.equal(generationStatus(gates, batches[4], 0, at), 'locked');
gates.dex = Object.fromEntries(grades.flatMap(g => g.names).map(name => [name, {}]));
gates.growth.disk = disks.length - 1;
assert.equal(generationStatus(gates, batches[4], 0, at), 'ready');

const progress = freshGame();
progress.growth.cp = 1000000;
for (let i = 0; i < 3; i++) {
  assert.equal(upgrade(progress, 'disk'), true);
  assert.equal(upgrade(progress, 'cpu'), true);
}
const before = progress.growth.cp;
awardNew(progress, at);
assert.equal(progress.growth.cp - before, 10);
assert.equal(awardReduction(progress), 2);
assert.equal(awardNew(progress, at).length, 0);
const base = cooldownMs(progress, batches[2], at);
assert.equal(base, Math.round(15000 * .65 * .98));
progress.growth.ready[100] = at + base;
assert.equal(startDefrag(progress, at), true);
assert.equal(startDefrag(progress, at + 1), false);
assert.equal(defragStatus(progress, at + defrag.workMs - 1).phase, 'working');
assert.equal(defragStatus(progress, at + defrag.workMs).phase, 'active');
assert.equal(cooldownMs(progress, batches[2], at + defrag.workMs), Math.round(15000 * .65 * .98 * .5));
assert.equal(progress.growth.ready[100], at + base);
assert.equal(defragStatus(progress, at + defrag.workMs + defrag.effectMs).phase, 'waiting');
assert.equal(defragStatus(progress, progress.growth.defragUntil).phase, 'ready');
progress.growth.defragRuns = 10;
assert.equal(awardNew(progress, at).length, 0);
assert.equal(awardNew(progress, at + defrag.workMs).length, 1);
assert.equal(awardNew(progress, at + defrag.workMs).length, 0);
progress.unlocked.push(14, 16);
assert.equal(awardReduction(progress), 10);

assert.throws(() => migrate({ schema: SAVE_VERSION + 1 }, []));
const smallLegacy = fresh();
const smallFolders = generate(smallLegacy, 1000, random, at);
smallFolders[0].trash = true;
smallLegacy.deleted = 1;
smallLegacy.unlocked = [0, 1, 2, 7];
const old = validateSave({ version: 1, state: smallLegacy, folders: smallFolders });
assert.equal(old.migrated, true);
assert.equal(old.state.growth.cp, 0);
assert.equal(old.state.growth.cpu, 0);
assert.deepEqual(old.state.growth.ready, {});
assert.deepEqual(old.state.dex, smallLegacy.dex);
assert.ok(old.state.unlocked.includes(7));
assert.equal(capacity(old.state), 2048);
assert.equal(old.folders[0].trash, true);
assert.ok(old.folders.every(f => f.locked === (f.grade >= 3)));
old.state.growth.cp = 100;
startDefrag(old.state, at);
old.state.growth.ready[100] = at + 15000;
const restored = validateSave(JSON.parse(JSON.stringify({ version: SAVE_VERSION, state: old.state, folders: old.folders })));
assert.deepEqual(restored.state.growth, old.state.growth);
assert.deepEqual(restored.folders, old.folders);
assert.equal(generationStatus(restored.state, batches[2], 1000, at + 1), 'waiting');
assert.equal(generationStatus(restored.state, batches[1], 1000, at + 1), 'ready');
assert.equal(generationStatus(restored.state, batches[2], 1000, at + 15000), 'ready');
assert.equal(defragStatus(restored.state, at + 11000).phase, 'active');
assert.throws(() => validateSave({ version: 2, state: { ...old.state, growth: { ...old.state.growth, cpu: processors.length } }, folders: old.folders }));
assert.throws(() => validateSave({ version: 2, state: old.state, folders: [old.folders[0], old.folders[0]] }));

const large = fresh();
const largeFolders = generate(large, 200_000, random, at);
const migrated = validateSave({ version: 1, state: large, folders: largeFolders });
assert.equal(capacity(migrated.state), 524288);
assert.equal(migrated.folders.length, 200_000);
assert.equal(new Set(migrated.folders.map(f => f.name + ':' + f.serial)).size, 200_000);
assert.equal(generationStatus(migrated.state, batches[4], migrated.folders.length, at), 'ready');
console.table(grades.map((grade, i) => ({ rarity: grade.id, count: simulation[i], percent: (100 * simulation[i] / trials).toFixed(5) })));
console.log('Passed probability, progression, timers, cleanup, upgrades, legacy saves, v2 round-trip and 200,000-row checks.');
