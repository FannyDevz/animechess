import { describe, expect, it, vi } from 'vitest';
import { ROSTER } from '../characters';

describe('animasi evolusi', () => {
  it('setiap Pion punya animasi khas sendiri', async () => {
    vi.stubGlobal('location', { search: '' }); // canvas.ts membaca ?fxslow saat dimuat
    const { EVOLUTIONS } = await import('./evolve');
    const own = ['naruto', 'tanjiro', 'deku', 'asta', 'zenitsu', 'denji', 'kirito', 'todoroki', 'mob', 'kaneki', 'anya', 'natsu', 'armin', 'lee', 'nezuko', 'sakura', 'rem', 'yor', 'hinata', 'megumi', 'usopp', 'inosuke', 'bakugo', 'chopper', 'yuno', 'mash']; // di heroes.ts
    const ids = (ROSTER.p as readonly { id: string }[]).map((h) => h.id);
    expect(ids.filter((id) => !own.includes(id) && !EVOLUTIONS[id])).toEqual([]);
    expect(Object.keys(EVOLUTIONS).filter((id) => !ids.includes(id))).toEqual([]);
    vi.unstubAllGlobals();
  });
});
