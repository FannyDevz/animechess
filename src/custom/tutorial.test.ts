import { expect, it } from 'vitest';
import { actionsFor, advance, apply, legalActions, pieceAt, type Action } from './engine';
import { boardOf, LESSONS } from './tutorial';

/** Jawaban yang diminta tiap pelajaran; harus tetap sah kalau aturan jurus berubah. */
const ANSWERS: ((a: Action) => boolean)[] = [
  (a) => a.kind === 'move' && a.to === 'e4',
  (a) => a.kind === 'move' && a.to === 'e6',
  (a) => a.kind === 'attack' && a.tier === 1,
  (a) => a.kind === 'move' && a.from === 'a2',
  (a) => a.kind === 'skill' && a.targets[0] === 'b6',
  (a) => a.kind === 'move' && a.to === 'a8',
];

it.each(LESSONS.map((lesson, i) => [lesson.title, lesson, ANSWERS[i]] as const))('pelajaran "%s" bisa diselesaikan, dan langkah lain ditolak', (_, lesson, answer) => {
  const before = boardOf(lesson);
  const all = legalActions(before);
  const action = all.find(answer)!;
  expect(action).toBeDefined();
  const after = apply(before, action);
  expect(lesson.ok(action, before, after)).toBe(true);
  // Pemain pemula bisa memilih langkah lain: paling sedikit satu harus dianggap bukan jawabannya (kecuali pelajaran bergerak).
  expect(all.some((a) => !lesson.ok(a, before, apply(before, a)))).toBe(true);
  for (const square of lesson.focus) expect(pieceAt(before, square)).toBeDefined();
  if (!lesson.reply) return;
  expect(actionsFor(after, lesson.reply.from)).toContainEqual(lesson.reply);
  const saved = advance(after, lesson.reply);
  expect(saved.pieces.some((p) => p.hero === 'gojo')).toBe(true);
  expect(saved.procs).toContainEqual(expect.objectContaining({ hero: 'gojo' }));
});

it('balasan musuh tetap sah untuk semua langkah yang diterima', () => {
  const lesson = LESSONS.find((l) => l.reply)!;
  const before = boardOf(lesson);
  for (const a of legalActions(before).filter((x) => lesson.ok(x, before, before))) expect(actionsFor(apply(before, a), lesson.reply!.from)).toContainEqual(lesson.reply);
});
