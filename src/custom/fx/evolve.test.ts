import { describe, expect, it, vi } from 'vitest';
import { ROSTER } from '../characters';

describe('animasi evolusi', () => {
  it('setiap Pion punya animasi khas sendiri', async () => {
    vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
    const { EVOLUTIONS } = await import('./evolve');
    const own = ['naruto', 'tanjiro', 'deku']; // di heroes.ts
    const ids = (ROSTER.p as readonly { id: string }[]).map((h) => h.id);
    expect(ids.filter((id) => !own.includes(id) && !EVOLUTIONS[id])).toEqual([]);
    expect(Object.keys(EVOLUTIONS).filter((id) => !ids.includes(id))).toEqual([]);
    vi.unstubAllGlobals();
  });
});
