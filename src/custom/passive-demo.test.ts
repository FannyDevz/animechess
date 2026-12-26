import { expect, it, vi } from 'vitest';
import { ROSTER, type PieceType } from './characters';

it('uji pasif di katalog menemukan momen untuk setiap pasif yang punya efek', async () => {
  vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
  const { passiveDemo, playable } = await import('./passive-demo');
  const all = (Object.keys(ROSTER) as PieceType[]).flatMap((type) => ROSTER[type].flatMap(({ id }) => (type === 'p' ? [false, true] : [false]).map((evolved) => [type, id, evolved] as const))).filter(([, id, evolved]) => playable(id, evolved));
  expect(all.length).toBeGreaterThan(50);
  expect(all.filter(([type, id, evolved]) => !passiveDemo(type, id, evolved)).map(([, id]) => id)).toEqual([]);
  vi.unstubAllGlobals();
}, 30_000);
