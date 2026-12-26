import { expect, it, vi } from 'vitest';
import { ROSTER, type PieceType } from './characters';

it('uji pasif di katalog menemukan momen untuk setiap pasif yang punya efek', async () => {
  vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
  const { passiveDemo, playable } = await import('./passive-demo');
  const all = (Object.keys(ROSTER) as PieceType[]).flatMap((type) => ROSTER[type].map(({ id }) => [type, id] as const)).filter(([, id]) => playable(id));
  expect(all.length).toBeGreaterThan(50);
  expect(all.filter(([type, id]) => !passiveDemo(type, id)).map(([, id]) => id)).toEqual([]);
  vi.unstubAllGlobals();
});
